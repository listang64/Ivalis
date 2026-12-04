// =========================================================================
//  L'ANONYMISATION
// =========================================================================
//  Une seule fonction de texte (`texte`) s'applique PARTOUT : aux valeurs, aux
//  clés des maps, aux identifiants et aux chemins des documents. Un même
//  identifiant devient donc le même pseudonyme partout, et les références
//  entre documents restent justes (« P_01 » → « JOUEUR_01 » dans une clé de
//  `Bourses_Joueurs` comme dans le champ `ID_Joueur` d'un personnage).
//
//  Ce qui est remplacé :
//    · les numéros de joueur (Joueurs/{P_xx})       → JOUEUR_01, JOUEUR_02…
//    · les identifiants de compte (Uid, Comptes/{uid}) → COMPTE_01…
//    · les noms des joueurs et des comptes (mot entier, sans casse ni accents)
//                                                  → Joueur_1, Compte_1…
//    · les adresses e-mail, clés d'API (Google, OpenAI), jetons (JWT, Bearer),
//      clés privées                                → [email exclu], [clé exclue]…
//    · le nom du compte Cloudinary dans les URL    → compte_cloudinary
//    · l'identifiant du projet Firebase             → projet_firebase
//  Ce qui est écarté (le champ garde sa place, sa valeur devient
//  { "__exclu": "<raison>" }) : mots de passe, e-mails, jetons, clés, secrets
//  techniques, téléphones, adresses IP, la Clé de Rune.
//
//  La table de correspondance n'est JAMAIS écrite : seules les quantités le sont.
// =========================================================================

const sansAccent = (t) => String(t || "").normalize("NFD").replace(/[̀-ͯ]/g, "");
const echapper = (t) => String(t).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const deux = (n) => String(n).padStart(2, "0");

// Les noms de champs écartés (comparés sans accents, sans casse, sans « _ - . »).
// « Secret_Mental » (le secret d'un PNJ) est une donnée du jeu : il reste.
const CHAMPS_EXCLUS = [
    [/^(motdepasse|mdp|password|passwd|pwd|passe)/, "mot de passe"],
    [/(email|courriel|^mail$|mailadresse)/, "e-mail"],
    [/(token|jeton|bearer|refresh|accesskey|sessionid)/, "jeton"],
    [/(apikey|cleapi|clesapi|clefapi|apisecret|clientsecret|secretkey|privatekey|cleprivee|clesecrete)/, "clé"],
    [/^secret$/, "secret"],
    [/^(cle|cles|clef)(rune|runique|gemini|openai|cloudinary|google|firebase|ia)?$/, "clé"],
    [/(telephone|phone|portable|adresseip|ipaddress|^ip$)/, "coordonnées"],
    [/^(credential|credentials|identifiants?connexion)$/, "identifiants de connexion"]
];
const nomDeChampCompare = (nom) => sansAccent(nom).toLowerCase().replace(/[_\-. ]/g, "");
export function raisonExclusion(nom) {
    const n = nomDeChampCompare(nom);
    if (!n || n === "secretmental") return null;
    const trouve = CHAMPS_EXCLUS.find(([re]) => re.test(n));
    return trouve ? trouve[1] : null;
}

// Les motifs de secrets dans un texte.
const MOTIFS_SECRETS = [
    [/-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/g, "[clé privée exclue]", "cles"],
    [/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, "[email exclu]", "emails"],
    [/AIza[0-9A-Za-z_-]{30,}/g, "[clé exclue]", "cles"],
    [/\bsk-(?:proj-|live-|test-)?[A-Za-z0-9_-]{16,}/g, "[clé exclue]", "cles"],
    [/\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}/g, "[jeton exclu]", "jetons"],
    [/\bBearer\s+[A-Za-z0-9._~+/-]{16,}=*/g, "Bearer [jeton exclu]", "jetons"],
    [/\bya29\.[A-Za-z0-9._-]{16,}/g, "[jeton exclu]", "jetons"]
];
// Le nom du compte Cloudinary dans une URL (res.cloudinary.com/<compte>/…, api.cloudinary.com/v1_1/<compte>/…).
const MOTIF_CLOUDINARY = /((?:res|api)\.cloudinary\.com\/(?:v1_1\/)?)([A-Za-z0-9_-]+)(?=\/)/g;

// Un motif « mot entier » pour un identifiant (les lettres et chiffres autour l'interdisent ; « _ » est permis).
const motifIdentifiant = (id) => new RegExp(`(?<![A-Za-z0-9])${echapper(id)}(?![A-Za-z0-9])`, "g");
// Un motif « mot entier » pour un nom, sans casse ni accents (« Élise » trouve « elise » et « ÉLISE »).
function motifNom(nom) {
    const lettres = [...sansAccent(nom)].map(c => {
        const base = c.toLowerCase();
        const variantes = { a: "aàâäáã", e: "eéèêë", i: "iîïíì", o: "oôöóò", u: "uùûüú", c: "cç", y: "yÿ", n: "nñ" }[base];
        return variantes ? `[${variantes}${variantes.toUpperCase()}]` : echapper(c);
    }).join("");
    return new RegExp(`(?<![\\p{L}\\p{N}])${lettres}(?![\\p{L}\\p{N}])`, "giu");
}

// L'ANONYMISEUR. `o` :
//   joueurs : [{ id: "P_01", noms: ["…"], uids: ["…"] }]   (lu dans Joueurs, jamais exporté)
//   comptes : [{ uid, noms: [], emails: [] }]              (lu dans Comptes, jamais exporté)
//   projet : l'identifiant du projet Firebase
//   nomsEnPlus : d'autres noms à masquer (option --noms-a-masquer)
//   garderUrlsCloudinary : true pour laisser le nom du compte dans les URL
export function creerAnonymiseur(o = {}) {
    const compteurs = { identifiants_joueurs: 0, identifiants_comptes: 0, noms_remplaces: 0, emails: 0, cles: 0, jetons: 0,
                        urls_cloudinary: 0, projet: 0, champs_exclus: {}, noms_trop_courts_ignores: 0 };
    const remplacements = [];   // [motif, remplaçant, compteur], dans l'ordre d'application
    const deja = new Set();
    const ajouter = (motif, par, compteur, cle) => { if (deja.has(cle)) return; deja.add(cle); remplacements.push([motif, par, compteur]); };

    // Les joueurs, dans l'ordre de leurs numéros ; leurs comptes avec eux.
    const joueurs = [...(o.joueurs || [])].filter(j => j && j.id).sort((a, b) => String(a.id).localeCompare(String(b.id), "fr", { numeric: true }));
    const pseudoUid = new Map();
    let nCompte = 0;
    const uidVers = (uid) => { if (!pseudoUid.has(uid)) pseudoUid.set(uid, `COMPTE_${deux(++nCompte)}`); return pseudoUid.get(uid); };
    const noms = [];   // [nom, remplaçant]
    joueurs.forEach((j, i) => {
        const pseudo = `JOUEUR_${deux(i + 1)}`;
        ajouter(motifIdentifiant(j.id), pseudo, "identifiants_joueurs", "id:" + j.id);
        (j.uids || []).filter(Boolean).forEach(u => uidVers(u));
        (j.noms || []).filter(Boolean).forEach(n => noms.push([n, `Joueur_${i + 1}`]));
    });
    (o.comptes || []).forEach(c => {
        if (!c || !c.uid) return;
        const pseudo = uidVers(c.uid);
        (c.noms || []).filter(Boolean).forEach(n => noms.push([n, pseudo.replace("COMPTE_", "Compte_").replace(/_0(\d)$/, "_$1")]));
    });
    pseudoUid.forEach((pseudo, uid) => ajouter(motifIdentifiant(uid), pseudo, "identifiants_comptes", "uid:" + uid));
    (o.nomsEnPlus || []).filter(Boolean).forEach((n, i) => noms.push([n, `Personne_${i + 1}`]));
    // Les noms longs d'abord (« Jean-Marc » avant « Jean »). Trop courts (moins de 3 lettres) : ignorés, comptés.
    const vus = new Set();
    noms.sort((a, b) => b[0].length - a[0].length).forEach(([nom, par]) => {
        const net = String(nom).trim();
        const cle = sansAccent(net).toLowerCase();
        if (!net || vus.has(cle)) return;
        vus.add(cle);
        if ([...net].length < 3) { compteurs.noms_trop_courts_ignores++; return; }
        ajouter(motifNom(net), par, "noms_remplaces", "nom:" + cle);
    });
    if (o.projet) ajouter(motifIdentifiant(o.projet), "projet_firebase", "projet", "projet");

    function texte(t) {
        let s = String(t);
        for (const [motif, par, compteur] of MOTIFS_SECRETS) {
            s = s.replace(motif, () => { compteurs[compteur]++; return par; });
        }
        if (!o.garderUrlsCloudinary) {
            s = s.replace(MOTIF_CLOUDINARY, (m, debut, compte) => {
                if (compte === "compte_cloudinary" || compte === "image" || compte === "video" || compte === "raw") return m;
                compteurs.urls_cloudinary++;
                return debut + "compte_cloudinary";
            });
        }
        for (const [motif, par, compteur] of remplacements) {
            motif.lastIndex = 0;
            s = s.replace(motif, () => { compteurs[compteur]++; return par; });
        }
        return s;
    }
    // Un champ à écarter ? (son nom, et pour un « Uid » : une valeur inconnue de la table)
    function champExclu(nom, valeur) {
        let raison = raisonExclusion(nom);
        const n = nomDeChampCompare(nom);
        if (!raison && (n === "uid" || n === "userid" || n === "authuid") && typeof valeur === "string" && !pseudoUid.has(valeur)) raison = "identifiant de compte";
        if (raison) compteurs.champs_exclus[nom] = (compteurs.champs_exclus[nom] || 0) + 1;
        return raison;
    }
    return {
        texte,
        cle: (k) => texte(k),
        identifiant: (id) => texte(id),
        chemin: (p) => String(p).split("/").map(texte).join("/"),
        champExclu,
        bilan: () => JSON.parse(JSON.stringify(compteurs)),
        // Pour la vérification finale (les valeurs d'origine ne sortent jamais d'ici).
        restes: (sortie) => {
            const trouves = { identifiants: 0, noms: 0, secrets: 0 };
            for (const [motif, , compteur] of remplacements) {
                motif.lastIndex = 0;
                const n = (sortie.match(motif) || []).length;
                if (compteur === "noms_remplaces") trouves.noms += n; else trouves.identifiants += n;
            }
            for (const [motif] of MOTIFS_SECRETS) { motif.lastIndex = 0; trouves.secrets += (sortie.match(motif) || []).length; }
            return trouves;
        }
    };
}

// Ce que l'on garde de Joueurs et de Comptes pour construire la table (rien d'autre n'en sort).
const CHAMPS_NOMS = /^(nom|noms|pseudo|prenom|nomjoueur|nomutilisateur|name|displayname|username)$/;
export function personneDepuisDocument(id, donnees) {
    const d = donnees || {};
    const noms = [], uids = [], emails = [];
    for (const [k, v] of Object.entries(d)) {
        const n = nomDeChampCompare(k);
        if (typeof v !== "string" || !v.trim()) continue;
        if (CHAMPS_NOMS.test(n)) noms.push(v.trim());
        else if (n === "uid" || n === "userid") uids.push(v.trim());
        else if (n.includes("email") || n.includes("mail")) emails.push(v.trim());
    }
    return { id, noms, uids, emails };
}
