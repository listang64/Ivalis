// =========================================================================
//  L'ANALYSE : SCHÉMA, CHAMPS ABSENTS, STRUCTURES, HÉRITAGES, ANOMALIES
// =========================================================================
//  Elle lit les documents DÉJÀ anonymisés (ceux qui seront écrits) : rien de
//  ce qu'elle produit ne peut contenir une donnée écartée.
//
//  · Les clés de map qui sont des identifiants (« GAME_123 » dans
//    `Reputations`, « PNJ_0412_Myrto » dans `Camp.Membres`…) sont
//    regroupées sous « {id} » : le schéma décrit la forme, pas chaque clé.
//  · Un champ dont le nom n'apparaît nulle part dans le code du jeu (les .js
//    à la racine du dépôt) est signalé « absent du code actuel » : un champ
//    hérité d'une ancienne version, le plus souvent.
//  · Les anomalies suivent les règles du jeu relevées dans
//    AUDIT_ENTITES_MONDE.md. Celles qui croisent deux collections ne sont
//    fiables que sur un export complet (sans --limite).
// =========================================================================

// Une clé de map qui est un identifiant (pas un nom de champ).
const MOTIF_ID = /^(GAME_\d+|PERSO_\d+|PNJ_.+|L_\d{3,}_.*|B-\d+|JOUEUR_\d+|COMPTE_\d+|P_\d+|INST_\d+|BL_.+|CLASSE_.+|\d+(\.\d+)?|.+~.+)$/;
export const estCleIdentifiant = (k) => MOTIF_ID.test(String(k));

// « Reputations.GAME_1.Score » → « Reputations.{id}.Score ».
export function cheminGenerique(chemin) {
    return String(chemin).split(".").map(seg => {
        const tableau = seg.endsWith("[]") ? "[]" : "";
        const nom = tableau ? seg.slice(0, -2) : seg;
        return (estCleIdentifiant(nom) ? "{id}" : nom) + tableau;
    }).join(".");
}
const parentDe = (chemin) => { const i = chemin.lastIndexOf("."); return i < 0 ? "" : chemin.slice(0, i); };
const dernierSegment = (chemin) => chemin.split(".").pop().replace(/\[\]$/g, "");

// Les mots du code du jeu : { mots: Set, fichiers: n } ; `fichiers` : [{ nom, texte }].
export function motsDuCode(fichiers) {
    const mots = new Set();
    for (const f of fichiers || []) for (const m of String(f.texte).match(/[A-Za-z_][A-Za-z0-9_]*/g) || []) mots.add(m);
    return { mots, fichiers: (fichiers || []).length };
}

// LE SCHÉMA D'UNE COLLECTION. `docs` : [{ id, champs, types }].
export function schemaCollection(docs, code) {
    const total = docs.length;
    const champs = {};           // chemin générique → { presents, types: { t: n } }
    const structures = new Map(); // signature → n
    for (const d of docs) {
        const vus = new Map();   // chemin générique → Set de types (une fois par document)
        for (const [chemin, type] of Object.entries(d.types || {})) {
            const g = cheminGenerique(chemin);
            if (!vus.has(g)) vus.set(g, new Set());
            type.split("|").forEach(t => vus.get(g).add(t));
        }
        for (const [g, types] of vus) {
            const c = champs[g] || (champs[g] = { presents: 0, types: {} });
            c.presents++;
            types.forEach(t => { c.types[t] = (c.types[t] || 0) + 1; });
        }
        const signature = Object.keys(d.champs || {}).map(k => estCleIdentifiant(k) ? "{id}" : k).sort().join(", ");
        structures.set(signature, (structures.get(signature) || 0) + 1);
    }
    for (const [g, c] of Object.entries(champs)) {
        const parent = parentDe(g);
        const base = parent ? (champs[parent] ? champs[parent].presents : total) : total;
        c.absents = Math.max(0, base - c.presents);
        c.sur = base;
        const nom = dernierSegment(g);
        if (code && code.fichiers && nom !== "{id}" && !code.mots.has(nom)) c.absent_du_code = true;
        if (Object.keys(c.types).filter(t => t !== "null").length > 1) c.types_meles = true;
    }
    const liste = [...structures.entries()].sort((a, b) => b[1] - a[1]).map(([s, n]) => ({ champs: s ? s.split(", ") : [], documents: n }));
    return { documents: total, champs, structures: liste };
}

// --- LES ANOMALIES -----------------------------------------------------------
const STATUTS_PNJ = new Set(["Vivant", "Mort"]);
const SECURITES = new Set(["Inconnue", "Faible", "Moyenne", "Élevée", "Cauchemar"]);
const norm = (t) => String(t || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
const fini = (v) => typeof v === "number" && Number.isFinite(v);

// `donnees` : { modele: [{ id, chemin, parent, champs }] } ; `complet` : export sans limite.
export function anomalies(donnees, complet) {
    const sortie = [];
    const noter = (collection, document, regle, detail, croisee = false) =>
        sortie.push({ collection, document, regle, detail, ...(croisee ? { fiable: complet } : {}) });
    const ids = (m) => new Set((donnees[m] || []).map(d => d.id));
    const lieux = ids("Monde_Lieux"), batiments = ids("Monde_Batiment"), parties = ids("Systeme_Parties"), personnages = ids("Personnages");
    const pnjs = ids("Monde_PNJ");
    const lieuDuBatiment = new Map((donnees.Monde_Batiment || []).map(d => [d.id, d.champs.ID_Lieu]));
    const races = new Set(["humain", ...(donnees.Monde_Races || []).map(d => norm(d.champs.Nom))]);
    const avecLieux = (donnees.Monde_Lieux || []).length > 0, avecBat = (donnees.Monde_Batiment || []).length > 0;

    for (const d of donnees.Monde_Lieux || []) {
        const c = d.champs, m = "Monde_Lieux";
        if (!d.id.startsWith("L")) noter(m, d.id, "identifiant_sans_prefixe_L", "le jeu ne reconnaît un lieu qu'à son « L » initial");
        const n = c.Carte_Regionale;
        if (!(Number.isInteger(n) && n >= 1 && n <= 13)) noter(m, d.id, "carte_regionale_invalide", `Carte_Regionale = ${JSON.stringify(n)} : jamais chargé sur la carte`);
        const p = c.Position_Region;
        if (!p || !fini(p.x) || !fini(p.y) || !(fini(p.taille) && p.taille > 0)) noter(m, d.id, "position_invalide", "Position_Region absente ou incomplète : ignoré par la carte");
        if (!c.URL_Calque_Region) noter(m, d.id, "sans_calque", "URL_Calque_Region vide : invisible sur la carte");
        if (c.URL_Calque_Region && c.Calque_Plein !== true) noter(m, d.id, "ancien_calque", "Calque_Plein absent ou faux : calque d'avant v281");
        if (c.Niveau_De_Securite !== undefined && !SECURITES.has(c.Niveau_De_Securite)) noter(m, d.id, "securite_hors_liste", `Niveau_De_Securite = ${JSON.stringify(c.Niveau_De_Securite)}`);
        if (c.Reputations !== undefined && (typeof c.Reputations !== "object" || Array.isArray(c.Reputations) || c.Reputations === null)) noter(m, d.id, "reputations_mal_formees", "Reputations n'est pas une map");
    }
    for (const d of donnees.Monde_Batiment || []) {
        const c = d.champs, m = "Monde_Batiment";
        if (!d.id.startsWith("B")) noter(m, d.id, "identifiant_sans_prefixe_B", "le jeu ne reconnaît un bâtiment qu'à son « B » initial");
        if (c.ID_Batiment !== undefined && c.ID_Batiment !== d.id) noter(m, d.id, "id_batiment_different", `ID_Batiment = ${JSON.stringify(c.ID_Batiment)}`);
        if (!c.ID_Lieu) noter(m, d.id, "sans_lieu", "ID_Lieu vide : bâtiment orphelin");
        else if (avecLieux && !lieux.has(c.ID_Lieu)) noter(m, d.id, "lieu_introuvable", `ID_Lieu = ${c.ID_Lieu}`, true);
        if (!c.Nom_Batiment) noter(m, d.id, "sans_nom", "Nom_Batiment vide");
    }
    const nomsParPartie = new Map();
    for (const d of donnees.Monde_PNJ || []) {
        const c = d.champs, m = "Monde_PNJ";
        if (!c.Nom_PNJ) noter(m, d.id, "sans_nom", "Nom_PNJ vide");
        if (!c.ID_Partie) noter(m, d.id, "sans_partie", "ID_Partie vide : PNJ visible et partagé par toutes les parties (avant v330, ou global)");
        else if (parties.size && !parties.has(c.ID_Partie)) noter(m, d.id, "partie_introuvable", `ID_Partie = ${c.ID_Partie}`, true);
        if (c.Version_Creation === undefined) noter(m, d.id, "sans_version_creation", "Version_Creation absent : PNJ d'avant v409");
        if (c.Memoires_Groupes !== undefined) noter(m, d.id, "memoires_groupes", "Memoires_Groupes : champ hérité, lu mais plus écrit par le jeu");
        if (!STATUTS_PNJ.has(c.Statut)) noter(m, d.id, "statut_hors_liste", `Statut = ${JSON.stringify(c.Statut)}`);
        if (c.Race && !races.has(norm(c.Race).replace(/s$/, "")) && !races.has(norm(c.Race))) noter(m, d.id, "race_inconnue", `Race = ${c.Race} (absente de Monde_Races)`, true);
        if (c.ID_Lieu && avecLieux && !lieux.has(c.ID_Lieu)) noter(m, d.id, "lieu_introuvable", `ID_Lieu = ${c.ID_Lieu}`, true);
        if (c.ID_Batiment) {
            if (avecBat && !batiments.has(c.ID_Batiment)) noter(m, d.id, "batiment_introuvable", `ID_Batiment = ${c.ID_Batiment}`, true);
            else if (lieuDuBatiment.has(c.ID_Batiment) && lieuDuBatiment.get(c.ID_Batiment) !== c.ID_Lieu)
                noter(m, d.id, "batiment_d_un_autre_lieu", `ID_Batiment ${c.ID_Batiment} appartient à ${lieuDuBatiment.get(c.ID_Batiment)}, ID_Lieu = ${c.ID_Lieu || "(vide)"}`, true);
        }
        if (c.Tenue !== undefined && (!c.Tenue || typeof c.Tenue !== "object" || ["titre", "description", "type", "palette"].some(k => !(k in c.Tenue))))
            noter(m, d.id, "tenue_incomplete", "Tenue sans les quatre clés titre, description, type, palette");
        const cle = `${c.ID_Partie || ""}|${norm(c.Nom_PNJ)}`;
        if (c.Nom_PNJ) { if (!nomsParPartie.has(cle)) nomsParPartie.set(cle, []); nomsParPartie.get(cle).push(d.id); }
    }
    for (const [cle, liste] of nomsParPartie) if (liste.length > 1)
        noter("Monde_PNJ", liste.join(", "), "nom_en_double", `même nom dans la même partie (${cle.split("|")[0] || "sans partie"})`);

    for (const d of donnees.Systeme_Parties || []) {
        const l = d.champs.Lieu_Actuel;
        if (l && l.startsWith("L") && avecLieux && !lieux.has(l)) noter("Systeme_Parties", d.id, "lieu_actuel_introuvable", `Lieu_Actuel = ${l}`, true);
        if (l && l.startsWith("B") && avecBat && !batiments.has(l)) noter("Systeme_Parties", d.id, "lieu_actuel_introuvable", `Lieu_Actuel = ${l}`, true);
    }
    const amesParPartie = new Map();
    for (const d of donnees["Systeme_Parties/*/Ames"] || []) {
        if (!amesParPartie.has(d.parent)) amesParPartie.set(d.parent, new Set());
        amesParPartie.get(d.parent).add(d.id);
        if (pnjs.size + personnages.size && !pnjs.has(d.id) && !personnages.has(d.id))
            noter("Systeme_Parties/*/Ames", `${d.parent}/Ames/${d.id}`, "ame_orpheline", "ni PNJ ni personnage de ce nom", true);
    }
    for (const d of donnees["Systeme_Parties/*/Liens"] || []) {
        const c = d.champs;
        if (c.de && c.vers && d.id !== `${c.de}~${c.vers}`) noter("Systeme_Parties/*/Liens", `${d.parent}/Liens/${d.id}`, "cle_de_lien", `clé ≠ « de~vers » (${c.de}~${c.vers})`);
        const ames = amesParPartie.get(d.parent);
        if (ames && ames.size) ["de", "vers"].forEach(k => {
            if (c[k] && !ames.has(c[k])) noter("Systeme_Parties/*/Liens", `${d.parent}/Liens/${d.id}`, "lien_sans_ame", `${k} = ${c[k]} sans âme dans la partie`, true);
        });
    }
    return sortie;
}

// Les anomalies, comptées par collection et par règle.
export function resumeAnomalies(liste) {
    const r = {};
    for (const a of liste) {
        const c = r[a.collection] || (r[a.collection] = {});
        c[a.regle] = (c[a.regle] || 0) + 1;
    }
    return r;
}
