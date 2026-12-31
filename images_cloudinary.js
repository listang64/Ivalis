// =========================================================================
//  IVALIS — L'ADAPTATEUR CLOUDINARY DU SERVICE DES IMAGES (v566)
// =========================================================================
//  Tout ce qui sait comment Cloudinary range, transforme et reçoit les images est ICI, et seulement ici
//  (images_service.js n'en sait rien). Le jour de R2 + Sharp, un adaptateur « r2 » offrira les mêmes fonctions
//  (lire, ecrire, urlDe, deposer, supprimer) et CONFIG.fournisseur changera : le reste du jeu ne bougera pas.
//
//  · LES ESPACES : img (les images), son (les sons) et musique (les musiques) ; chacun dit sur quel compte et sous
//    quel type de ressource Cloudinary il vit. Les comptes ne sont écrits nulle part ailleurs dans le jeu.
//  · lire(url) : une adresse Cloudinary découpée { compte, ressource, livraison, transformations, version, chemin,
//    espace } (null si ce n'en est pas une). Les transformations ne viennent jamais qu'en tête, avant la version.
//  · ecrire(d, regle) : l'adresse rebâtie. Les découpes et recadrages déjà présents restent ; la compression,
//    le format et la largeur suivent la règle (une largeur déjà posée est gardée) ; la règle « aucune » rend
//    l'original. Le compte et la version restent ceux de l'adresse : les anciennes données ne changent pas.
//  · urlDe(espace, chemin, regle) : l'adresse d'un identifiant (sans version).
//  · deposer / supprimer : l'envoi et la destruction signés ; la signature vient du service (le serveur d'images,
//    sinon signerLocalement, l'ancienne signature avec les clés du navigateur, en attendant le serveur).
//  Script sans import ni export, chargé juste après images_service.js (index.html) ou importé après lui.
// =========================================================================
(function () {
    "use strict";
    const G = globalThis;
    if (!G.IMAGES || G.IMAGES.fournisseurs.cloudinary) return;

    const ESPACES = {
        img:     { compte: "dlkjq4kvg", ressource: "image" },
        son:     { compte: "dlkjq4kvg", ressource: "video" },
        musique: { compte: "dbcducaxm", ressource: "video" }
    };
    const HOTE = "https://res.cloudinary.com/";
    const API = "https://api.cloudinary.com/v1_1/";

    // Le cadrage et son repli forment un bloc. Ne pas déplacer la largeur du repli
    // hors de la condition si une adresse déjà optimisée repasse par IMAGES.url.
    const VISAGE = "if_fc_gt_0/c_thumb,g_face,z_0.68,w_240,h_240/if_else/c_limit,w_480/if_end";
    const etapesVisage = VISAGE.split("/");
    // Une transformation simple : des clés d'une à trois lettres (w_2400, c_limit, q_auto, dpr_2).
    const estTransformation = (seg) => !seg.includes(".") && seg.split(",").every(p => /^[a-z]{1,3}_[^,/]+$/.test(p));
    // Ce qui ne fait que compresser, changer de format ou réduire (le reste découpe, recadre, ajoute un effet).
    const CLES_LIVRAISON = new Set(["w", "h", "q", "f", "dpr"]);
    const estLivraison = (comp) => comp.split(",").every(p => {
        const k = p.slice(0, p.indexOf("_")), v = p.slice(p.indexOf("_") + 1);
        return CLES_LIVRAISON.has(k) || (k === "c" && (v === "limit" || v === "scale"));
    });

    function espaceDe(compte, ressource) {
        const e = Object.entries(ESPACES).find(([, c]) => c.compte === compte && c.ressource === ressource);
        return e ? e[0] : (ressource === "video" ? "son" : "img");
    }

    function lire(url) {
        const m = /^https?:\/\/res\.cloudinary\.com\/([^/]+)\/(image|video|raw)\/(upload|private|authenticated)\/(.+)$/.exec(String(url || ""));
        if (!m) return null;
        const [, compte, ressource, livraison, reste] = m;
        const q = reste.indexOf("?");
        const requete = q >= 0 ? reste.slice(q) : "";
        const segments = (q >= 0 ? reste.slice(0, q) : reste).split("/").filter(Boolean);
        const transformations = [];
        while (segments.length > 1 && estTransformation(segments[0])) {
            if (etapesVisage.every((etape, i) => etape === segments[i])) {
                transformations.push(VISAGE);
                segments.splice(0, etapesVisage.length);
            } else transformations.push(segments.shift());
        }
        const version = segments.length > 1 && /^v\d+$/.test(segments[0]) ? segments.shift() : "";
        const chemin = segments.join("/");
        if (!chemin) return null;
        return { compte, ressource, livraison, transformations, version, chemin, requete, espace: espaceDe(compte, ressource) };
    }

    const QUALITES = { auto: "q_auto", meilleure: "q_auto:best" };
    // Les transformations d'une règle, ajoutées à celles déjà présentes.
    function fusionner(existantes, r) {
        if (!r || !Object.keys(r).length) return [];                       // « aucune » : l'original
        const structure = existantes.filter(c => !estLivraison(c));
        const livraison = {};
        existantes.filter(estLivraison).forEach(c => c.split(",").forEach(p => {
            const k = p.slice(0, p.indexOf("_"));
            if (!(k in livraison)) livraison[k] = p;
        }));
        const ajouter = (c) => { if (!structure.includes(c)) structure.push(c); };
        // Les créatures dont le visage n'est pas reconnu sont cadrées côté livre.
        if (r.ajustement === "visage") ajouter(VISAGE);
        // Gravures sur papier blanc : conserver un vrai canal alpha sur les feuilles en 3D.
        if (r.fondTransparent) ajouter("e_make_transparent:15");
        if (r.rognage) ajouter(`c_crop,x_${Math.round(r.rognage.x || 0)},y_${Math.round(r.rognage.y || 0)},w_${Math.round(r.rognage.largeur)},h_${Math.round(r.rognage.hauteur)}`);
        if (r.ajustement === "remplir" && r.largeur && r.hauteur) ajouter(`c_fill,g_center,w_${Math.round(r.largeur)},h_${Math.round(r.hauteur)}`);
        if (r.ajustement === "limite" && r.largeur && !livraison.w) { livraison.w = `w_${Math.round(r.largeur)}`; livraison.c = "c_limit"; }
        // Les anciennes URL peuvent figer une qualité ou un format. Appliquer la règle demandée.
        if (r.qualite && QUALITES[r.qualite]) livraison.q = QUALITES[r.qualite];
        if (r.format) livraison.f = `f_${r.format}`;
        const comp = ["w", "h", "c", "q", "f", "dpr"].filter(k => livraison[k]).map(k => livraison[k]).join(",");
        return comp ? [...structure, comp] : structure;
    }

    function ecrire(d, r) {
        const tete = [...fusionner(d.transformations || [], r), d.version].filter(Boolean);
        return `${HOTE}${d.compte}/${d.ressource}/${d.livraison || "upload"}/${tete.length ? tete.join("/") + "/" : ""}${d.chemin}${d.requete || ""}`;
    }
    function urlDe(espace, chemin, r) {
        const e = ESPACES[espace] || ESPACES.img;
        return ecrire({ compte: e.compte, ressource: e.ressource, livraison: "upload", transformations: [], version: "", chemin }, r);
    }

    // --- LA SIGNATURE LOCALE (l'ancienne façon, en attendant le serveur d'images) -------------------------------------------
    const local = (k) => { try { return ((G.localStorage && G.localStorage.getItem(k)) || "").trim(); } catch (e) { return ""; } };
    const clesLocales = () => ({ compte: local("ivalis_CLOUDINARY_CLOUD_NAME"), cle: local("ivalis_CLOUDINARY_API_KEY"), secret: local("ivalis_CLOUDINARY_API_SECRET") });
    function clesLocalesPresentes() { const c = clesLocales(); return !!(c.compte && c.cle && c.secret); }
    async function sha1(texte) {
        const buffer = await crypto.subtle.digest("SHA-1", new TextEncoder().encode(texte));
        return Array.from(new Uint8Array(buffer)).map(b => b.toString(16).padStart(2, "0")).join("");
    }
    // La chaîne signée par Cloudinary : les paramètres triés, « clé=valeur » joints par &, puis le secret.
    const chaineASigner = (params) => Object.keys(params).sort().map(k => `${k}=${params[k]}`).join("&");
    async function signerLocalement(operation, params) {
        const c = clesLocales();
        if (!c.compte || !c.cle || !c.secret) throw Object.assign(new Error("Clés Cloudinary absentes de ce navigateur."), { refuse: true });
        const timestamp = Math.floor(Date.now() / 1000).toString();
        return { ...params, timestamp, signature: await sha1(chaineASigner({ ...params, timestamp }) + c.secret), cle_api: c.cle, compte: c.compte };
    }

    // --- DÉPOSER, SUPPRIMER ----------------------------------------------------------------------------------------------
    // L'espace dit le type de ressource (« image » ou « video » : les sons, v654).
    const envoi = (s, espace, geste) => `${API}${s.compte}/${(ESPACES[espace] || ESPACES.img).ressource}/${geste}`;
    async function deposer(source, { dossier, cle, espace }, signer) {
        const params = cle ? { public_id: cle } : (dossier ? { folder: dossier } : {});
        const s = await signer("deposer", params);
        const form = new FormData();
        form.append("file", source); form.append("api_key", s.cle_api);
        form.append("timestamp", s.timestamp); form.append("signature", s.signature);
        if (params.public_id) form.append("public_id", params.public_id);
        else if (params.folder) form.append("folder", params.folder);
        const rep = await fetch(envoi(s, espace, "upload"), { method: "POST", body: form });
        // Saturé (429, 5xx) : on pourra réessayer ; une réponse sans adresse : l'image est refusée.
        if (rep.status === 429 || rep.status >= 500) throw Object.assign(new Error(`Cloudinary saturé (HTTP ${rep.status})`), { sature: true });
        const json = await rep.json().catch(() => null);
        if (!json || !json.secure_url) throw Object.assign(new Error("Cloudinary : " + JSON.stringify(json).slice(0, 200)), { refuse: true });
        const d = lire(json.secure_url);
        return { chemin: d ? d.chemin : String(json.public_id || ""), original: json.secure_url };
    }
    async function supprimer(cle, signer, espace) {
        const s = await signer("supprimer", { public_id: cle });
        const form = new FormData();
        form.append("public_id", cle); form.append("api_key", s.cle_api);
        form.append("timestamp", s.timestamp); form.append("signature", s.signature);
        const rep = await fetch(envoi(s, espace, "destroy"), { method: "POST", body: form });
        if (!rep.ok) throw new Error(`Cloudinary : suppression refusée (HTTP ${rep.status})`);
    }

    G.IMAGES.enregistrerFournisseur("cloudinary", {
        ESPACES, lire, ecrire, urlDe, fusionner, chaineASigner, deposer, supprimer, signerLocalement, clesLocalesPresentes
    });
})();
