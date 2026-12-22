// =========================================================================
//  IVALIS — LE SERVICE DES IMAGES (v566)
// =========================================================================
//  Nico : « Je souhaite continuer à utiliser Cloudinary actuellement, mais je
//  prévois de migrer ultérieurement vers Cloudflare R2 pour le stockage et
//  Sharp pour les transformations d'images. Prépare l'architecture dès
//  maintenant : centraliser toutes les opérations d'images dans un service
//  unique ; un adaptateur Cloudinary interchangeable ; des identifiants
//  d'images indépendants du fournisseur ; pas d'URL Cloudinary codées en dur ;
//  les règles de compression, recadrage et redimensionnement centralisées ;
//  garder les références aux images originales ; la compatibilité avec les
//  anciennes données Firestore ; les identifiants et clés secrètes côté
//  serveur. Ne réalise pas encore la migration vers R2. »
//
//  CE QUE LE JEU APPELLE (window.IMAGES, ou globalThis.IMAGES) :
//    · url(ref, regle)        l'adresse à afficher : `ref` est un identifiant (« img:Lieux/xyz.png ») OU une
//                             ancienne URL (celles déjà écrites dans Firestore) ; `regle` : un nom de REGLES, une
//                             largeur (nombre) ou un objet { largeur, hauteur, ajustement, rognage, qualite, format }.
//    · original(ref)          l'adresse de l'image originale, sans aucune transformation.
//    · id(ref) / cle(ref)     l'identifiant indépendant du fournisseur / la clé de stockage (sans extension).
//    · deposer(source, { dossier, remplacer, regle, espace }) → { id, url, original, cle } : envoie une image
//                             (espace « son » : un son, v654).
//    · deposerRetouchee(source, { dossier, retoucher }) : le dépôt en deux temps des images détourées.
//    · supprimer(ref)         efface une image hébergée (rien si l'adresse n'est pas à nous).
//    · pret()                 peut-on déposer ? (serveur de signature configuré, ou anciennes clés locales).
//
//  UN IDENTIFIANT : « <espace>:<chemin> ». L'espace dit quelle sorte de fichier (img : les images, son : les sons,
//  musique : les musiques) ; le chemin est la clé de stockage avec son extension (« Lieux/abc123.png »). Aucun nom de
//  compte, aucune version, aucune transformation : demain, R2 rangera le même fichier sous la même clé.
//
//  LES FOURNISSEURS : un adaptateur s'enregistre (enregistrerFournisseur) avec lire / ecrire / urlDe / deposer /
//  supprimer. Aujourd'hui Cloudinary (images_cloudinary.js) ; demain R2 + Sharp, sans toucher au reste du jeu.
//
//  LES SECRETS : le service demande une signature (signer) au serveur d'images (serveur_images/, CONFIG.serveur)
//  quand il est configuré : le secret ne quitte jamais le serveur. Tant qu'il n'est pas déployé, l'adaptateur garde
//  l'ancienne signature avec les clés du navigateur (Paramètres › clés), pour que rien ne cesse de marcher.
//
//  Script SANS import ni export : il se charge en <script> classique (index.html, avant tout le reste) et s'importe
//  aussi comme module (`import "./images_service.js"`) depuis les modules purs que les bancs lancent sous Node.
// =========================================================================
(function () {
    "use strict";
    const G = globalThis;
    if (G.IMAGES && G.IMAGES.__service) return;

    // --- LA CONFIGURATION -----------------------------------------------------------------------------------------
    // serveur : l'adresse du serveur de signature (serveur_images/LISEZ_MOI.md) une fois déployé. Vide : les anciennes
    // clés du navigateur signent encore. (localStorage « ivalis_SERVEUR_IMAGES » la remplace sur un appareil, pour
    // essayer le serveur avant de le donner à tout le monde.)
    const CONFIG = { fournisseur: "cloudinary", serveur: "" };
    const lireLocal = (k) => { try { return ((G.localStorage && G.localStorage.getItem(k)) || "").trim(); } catch (e) { return ""; } };
    const adresseServeur = () => (lireLocal("ivalis_SERVEUR_IMAGES") || CONFIG.serveur || "").replace(/\/+$/, "");

    // --- LES RÈGLES : COMPRESSION, RECADRAGE, REDIMENSIONNEMENT (une seule table) ----------------------------------
    // qualite : "auto" (compression automatique) ou "meilleure" ; format : "auto" (le meilleur format pour l'appareil) ;
    // ajustement : "limite" (réduit sans jamais agrandir) ou "remplir" (recadre au centre pour remplir largeur × hauteur) ;
    // rognage : { x, y, largeur, hauteur } découpé dans l'original, avant le reste.
    const AUTO = { qualite: "auto", format: "auto" };
    const REGLES = Object.freeze({
        standard: Object.freeze({ ...AUTO }),                                        // toute image affichée
        pion:     Object.freeze({ ...AUTO, largeur: 700, ajustement: "limite" }),    // pions, jetons, studio
        portrait: Object.freeze({ ...AUTO, largeur: 900, ajustement: "limite" }),    // portraits du combat
        plateau:  Object.freeze({ ...AUTO, largeur: 2200, ajustement: "limite" }),   // fonds de carte de combat
        loupe:    Object.freeze({ ...AUTO }),                                        // la loupe : l'original, compressé
        png:      Object.freeze({ format: "png" }),                                  // pour l'API d'édition d'images (pas d'AVIF)
        aucune:   Object.freeze({})                                                  // l'image telle quelle
    });
    function regle(r) {
        if (r == null || r === "") return REGLES.standard;
        if (typeof r === "string") { if (!REGLES[r]) throw new Error("Règle d'image inconnue : " + r); return REGLES[r]; }
        if (typeof r === "number") return { ...AUTO, largeur: r, ajustement: "limite" };
        const o = { ...AUTO, ...r };
        if (o.largeur && !o.ajustement) o.ajustement = "limite";
        return o;
    }

    // --- LES FOURNISSEURS --------------------------------------------------------------------------------------------
    const fournisseurs = {};
    function enregistrerFournisseur(nom, impl) { fournisseurs[nom] = impl; }
    const actif = () => fournisseurs[CONFIG.fournisseur] || null;
    // Le fournisseur qui reconnaît une adresse (une ancienne donnée peut venir de n'importe lequel).
    function lireAdresse(url) {
        if (typeof url !== "string" || !/^https?:\/\//.test(url)) return null;
        for (const [nom, f] of Object.entries(fournisseurs)) {
            const d = f.lire && f.lire(url);
            if (d) return { nom, f, d };
        }
        return null;
    }

    // --- LES IDENTIFIANTS ----------------------------------------------------------------------------------------------
    const RE_ID = /^(img|son|musique):(.+)$/;
    const estId = (ref) => typeof ref === "string" && RE_ID.test(ref);
    function decouper(ref) { const m = RE_ID.exec(ref); return m ? { espace: m[1], chemin: m[2] } : null; }
    // L'identifiant d'une image (un identifiant, ou une adresse d'un fournisseur connu) ; "" pour le reste.
    function id(ref) {
        if (!ref) return "";
        if (estId(ref)) return ref;
        const a = lireAdresse(ref);
        return a ? `${a.d.espace}:${a.d.chemin}` : "";
    }
    // La clé de stockage, sans extension (l'identifiant public de Cloudinary) : la même image, quelles que soient ses
    // transformations ou sa version. "" si l'adresse n'est pas à nous.
    function cle(ref) {
        const i = id(ref);
        if (!i) return "";
        const chemin = decouper(i).chemin.split("?")[0];
        const point = chemin.lastIndexOf(".");
        return point > 0 && !chemin.slice(point).includes("/") ? chemin.slice(0, point) : chemin;
    }

    // --- LES ADRESSES ----------------------------------------------------------------------------------------------------
    // L'adresse à afficher. Une ancienne adresse garde son compte et sa version (rien ne change pour les données déjà
    // écrites) ; ses découpes et recadrages restent, seules la compression et la largeur suivent la règle.
    // Les adresses qui ne sont pas à nous (data:, blob:, fichiers locaux, autres sites) passent telles quelles.
    function url(ref, r) {
        if (!ref) return ref;
        if (estId(ref)) {
            const f = actif();
            if (!f) return "";
            const { espace, chemin } = decouper(ref);
            return f.urlDe(espace, chemin, regle(r));
        }
        const a = lireAdresse(ref);
        return a ? a.f.ecrire(a.d, regle(r)) : ref;
    }
    // L'original : la même image, sans aucune transformation.
    function original(ref) { return url(ref, "aucune"); }

    // --- LA SIGNATURE (les secrets restent au serveur) ---------------------------------------------------------------------
    // Rend { signature, timestamp, cle_api, compte, ...params } pour l'opération demandée ("deposer" ou "supprimer").
    async function signer(operation, params) {
        const serveur = adresseServeur();
        if (serveur) {
            const jeton = typeof G.jetonCompteIvalis === "function" ? await G.jetonCompteIvalis() : "";
            const rep = await fetch(serveur + "/signer", {
                method: "POST",
                headers: { "Content-Type": "application/json", ...(jeton ? { Authorization: "Bearer " + jeton } : {}) },
                body: JSON.stringify({ fournisseur: CONFIG.fournisseur, operation, params })
            });
            const json = await rep.json().catch(() => ({}));
            if (!rep.ok || !json.signature) throw Object.assign(new Error("Serveur d'images : " + (json.erreur || rep.status)), { refuse: rep.status < 500 });
            return json;
        }
        const f = actif();
        if (!f || typeof f.signerLocalement !== "function") throw Object.assign(new Error("Aucune signature possible (ni serveur, ni clés)."), { refuse: true });
        return f.signerLocalement(operation, params);
    }
    // Peut-on déposer une image ? (le serveur configuré, ou les anciennes clés locales).
    function pret() {
        if (adresseServeur()) return true;
        const f = actif();
        return !!(f && typeof f.clesLocalesPresentes === "function" && f.clesLocalesPresentes());
    }

    // --- DÉPOSER, SUPPRIMER -----------------------------------------------------------------------------------------------
    // source : une adresse (http, data:) ou un Blob/File. dossier : le dossier de rangement (« Lieux », « PNJ »…).
    // remplacer : un identifiant, une adresse ou une clé à écraser (même clé, nouveau contenu).
    // espace : la sorte de fichier (« img » par défaut ; « son » pour un son, v654).
    async function deposer(source, { dossier = "", remplacer = "", regle: r, espace = "img" } = {}) {
        const f = actif();
        if (!f) throw new Error("Aucun fournisseur d'images.");
        const cleARemplacer = remplacer ? (cle(remplacer) || String(remplacer)) : "";
        const rep = await f.deposer(source, { dossier, cle: cleARemplacer, espace }, signer);
        const i = `${espace}:${rep.chemin}`;
        return { id: i, cle: cle(i), original: rep.original, url: url(rep.original, r) };
    }
    // Le dépôt en deux temps des images à retoucher (le détourage du fond magenta des portraits, des pions…) :
    // l'image d'abord déposée telle quelle (le pont : une adresse dont on peut lire les pixels), retouchée par
    // `retoucher(adresse)`, puis redéposée sous la même clé. Rend le dépôt final, sinon celui du pont, sinon null.
    async function deposerRetouchee(source, { dossier = "", retoucher, regle: r } = {}) {
        let pont = null;
        try { pont = await deposer(source, { dossier }); } catch (e) { console.error("[Images] Le pont (premier dépôt) :", e); }
        const retouchee = await retoucher(pont ? pont.original : source);
        try { return { ...(await deposer(retouchee, pont ? { remplacer: pont.cle, regle: r } : { dossier, regle: r })), retouchee: true }; }
        catch (e) { console.error("[Images] Le dépôt final :", e); }
        return pont ? { ...pont, url: url(pont.original, r), retouchee: false } : null;
    }
    // Efface une image hébergée. Ne lève jamais : rend false si rien n'a pu être effacé (adresse étrangère, pas de
    // signature possible, réseau), comme l'ancienne fonction de suppression.
    async function supprimer(ref) {
        const c = cle(ref);
        if (!c) return false;
        const a = estId(ref) ? null : lireAdresse(ref);
        const f = a ? a.f : actif();
        if (!f || typeof f.supprimer !== "function" || !pret()) return false;
        try { await f.supprimer(c, signer, decouper(id(ref)).espace); console.log(`[Images] Image supprimée : ${c}`); return true; }
        catch (e) { console.error("[Images] La suppression de l'image :", e); return false; }
    }

    // --- LES IMAGES DE LA PAGE (index.html : data-image, data-image-regle) ----------------------------------------------------
    function remplirPage(racine) {
        const r = racine || (G.document || null);
        if (!r || typeof r.querySelectorAll !== "function") return;
        r.querySelectorAll("[data-image]").forEach((el) => {
            const regleEl = el.getAttribute("data-image-regle");
            const voulue = url(el.getAttribute("data-image"), regleEl && /^\d+$/.test(regleEl) ? Number(regleEl) : (regleEl || undefined));
            if (voulue && el.getAttribute("src") !== voulue) el.setAttribute("src", voulue);
        });
    }
    // Les fonds des feuilles de style : --image-<nom> sur :root (grimoire.css, style.css).
    function variablesCss(table) {
        const racine = G.document && G.document.documentElement;
        if (!racine) return;
        Object.entries(table).forEach(([nom, ref]) => racine.style.setProperty(nom, `url("${url(ref)}")`));
    }

    G.IMAGES = {
        __service: true, CONFIG, REGLES, regle, enregistrerFournisseur, fournisseurs,
        estId, id, cle, url, original, signer, pret, deposer, deposerRetouchee, supprimer, remplirPage, variablesCss
    };
})();
