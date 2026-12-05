// v540 — L'EXPORT ANONYMISÉ DE LA BASE DEPUIS LE JEU (Paramètres › L'atelier), SANS RIEN INSTALLER.
// Nico : « fais-moi cet export directement dans mon jeu, dans paramètres, que je n'aie rien à installer ».
// Le banc : (1) le ZIP (lu par un lecteur indépendant, CRC compris) ; (2) l'export du navigateur
// (lib/navigateur.mjs) sur une fausse base « SDK web » : lecture seule, anonymisation, sous-collections,
// RP privés jamais lus, mode limité ; (3) le code : aucune fonction d'écriture, le jeu ne charge l'export
// qu'à la demande ; (4) dans Chromium, la vraie page des Paramètres (grimoire_parametres.js) et le vrai
// export_firestore.js, Firebase remplacé par une fausse base : l'entrée, le refus hors admin, le
// lancement, le ZIP téléchargé et son contenu. Aucun accès à Firestore.
// Lancer : node tests_monstres/corrections_v540.mjs
import fs from 'fs';
import path from 'path';
import { pathToFileURL } from 'url';

const RACINE = process.env.IVALIS_RACINE || '/home/user/Ivalis';
const OUTIL = path.join(RACINE, 'outils', 'export-firestore');
let echecs = 0;
const verifier = (l, c, d = "") => { if (!c) echecs++; console.log(`  ${l.padEnd(84)} ${c ? "OK" : "ÉCHEC"} ${d}`); };
const titre = (t) => console.log("\n" + t);
const section = async (corps) => { try { await corps(); } catch (e) { verifier("la section a pu tourner", false, String(e && e.stack || e).slice(0, 300)); } };
const importer = (f) => import(pathToFileURL(path.join(OUTIL, f)).href);

// Un lecteur de ZIP indépendant de lib/zip.mjs (fichiers stockés) : { nom: texte }.
function lireZip(octets) {
    const b = Buffer.from(octets);
    const fin = b.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
    if (fin < 0) throw new Error("pas de fin de répertoire");
    const nb = b.readUInt16LE(fin + 10);
    let p = b.readUInt32LE(fin + 16);
    const sortie = {}, crcs = {};
    for (let i = 0; i < nb; i++) {
        if (b.readUInt32LE(p) !== 0x02014b50) throw new Error("répertoire central abîmé");
        const methode = b.readUInt16LE(p + 10), crc = b.readUInt32LE(p + 16), taille = b.readUInt32LE(p + 20);
        const ln = b.readUInt16LE(p + 28), le = b.readUInt16LE(p + 30), lc = b.readUInt16LE(p + 32), local = b.readUInt32LE(p + 42);
        const nom = b.slice(p + 46, p + 46 + ln).toString('utf-8');
        if (methode !== 0) throw new Error("méthode " + methode);
        const debut = local + 30 + b.readUInt16LE(local + 26) + b.readUInt16LE(local + 28);
        sortie[nom] = b.slice(debut, debut + taille).toString('utf-8');
        crcs[nom] = crc;
        p += 46 + ln + le + lc;
    }
    return { fichiers: sortie, crcs };
}

// LA FAUSSE BASE « SDK WEB » : les mêmes fonctions que celles qu'export_firestore.js importe.
const DONNEES = {
    "Joueurs": [{ id: "P_01", data: { Nom: "Séraphine", Uid: "uidSERA" } }, { id: "P_02", data: { Nom_Joueur: "Gontran" } }],
    "Comptes": [{ id: "uidSERA", data: { Nom: "Séraphine", Email: "sera@exemple.fr", Uid: "uidSERA", Role: "admin" } }],
    "Monde_Lieux": [1, 2, 3, 4, 5].map(i => ({ id: `L_0000${i}_Bourg`, data: { Nom_Du_Lieu: "Bourg " + i, Carte_Regionale: 2,
        Reputations: { GAME_1: { Score: 3, Par: "P_01" } } } })),
    "Monde_PNJ": [{ id: "PNJ_77", data: { Nom: "Brann", ID_Partie: "GAME_1", Histoire: "Il doit une dette à Aldebrand et à Séraphine.",
        Image: "https://res.cloudinary.com/moncompte/image/upload/v1/pnj.png", Cle_API: "sk-abcdefghijklmnopqrstuvwx" } }],
    "Systeme_Parties": [{ id: "GAME_1", data: { ID_Joueurs: ["P_01", "P_02"], Lieu_Actuel: "L_00001_Bourg", Createur_Uid: "uidSERA" } }],
    "Systeme_Parties/GAME_1/Ames": [{ id: "PNJ_77", data: { Humeur: "sombre", Envers: { P_02: 4 } } }],
    "Systeme_Parties/GAME_1/Souvenirs": [{ id: "S1", data: { Texte: "Gontran a sauvé Brann.", Poids: 0.5 } }],
    "Systeme_Parties/GAME_1/RP_Prives": [{ id: "R1", data: { Texte: "conversation privée" } }],
    "Systeme_Parties/GAME_1/Discussions": [{ id: "D1", data: { Texte: "discussion privée" } }]
};
const FAUX_SDK = `
const D = window.__DONNEES__;
window.__LECTURES__ = [];
export const documentId = () => ({ t: "id" });
export const collection = (db, chemin) => ({ chemin });
export const orderBy = (c) => ({ t: "orderBy", c });
export const limit = (n) => ({ t: "limit", n });
export const startAfter = (s) => ({ t: "startAfter", id: s.id });
export const query = (col, ...c) => ({ chemin: col.chemin, c });
export async function getDocs(q) {
    window.__LECTURES__.push(q.chemin);
    let l = (D[q.chemin] || []).slice().sort((a, b) => a.id < b.id ? -1 : 1);
    for (const k of q.c) if (k.t === "startAfter") l = l.filter(d => d.id > k.id);
    const lim = q.c.find(k => k.t === "limit"); if (lim) l = l.slice(0, lim.n);
    return { docs: l.map(d => ({ id: d.id, ref: { path: q.chemin + "/" + d.id }, data: () => JSON.parse(JSON.stringify(d.data)) })) };
}`;
// La même, pour Node.
function fauxSdkNode(donnees, lectures) {
    return {
        documentId: () => ({ t: "id" }), collection: (db, chemin) => ({ chemin }), orderBy: (c) => ({ t: "orderBy", c }),
        limit: (n) => ({ t: "limit", n }), startAfter: (s) => ({ t: "startAfter", id: s.id }), query: (col, ...c) => ({ chemin: col.chemin, c }),
        getDocs: async (q) => {
            lectures.push(q.chemin);
            let l = (donnees[q.chemin] || []).slice().sort((a, b) => a.id < b.id ? -1 : 1);
            for (const k of q.c) if (k.t === "startAfter") l = l.filter(d => d.id > k.id);
            const lim = q.c.find(k => k.t === "limit"); if (lim) l = l.slice(0, lim.n);
            return { docs: l.map(d => ({ id: d.id, ref: { path: q.chemin + "/" + d.id }, data: () => JSON.parse(JSON.stringify(d.data)) })) };
        }
    };
}
const SECRETS = ["Séraphine", "Gontran", "Aldebrand", "sera@exemple.fr", "uidSERA", "moncompte", "sk-abcdefghijklmnopqrstuvwx", "projet-test-123ex",
                 "conversation privée", "discussion privée", "P_01", "P_02"];
const restes = (texte) => SECRETS.filter(s => texte.includes(s));

titre("1. Le ZIP");
await section(async () => {
    const { creerZip, crc32 } = await importer('lib/zip.mjs');
    const fichiers = { "dossier/a.json": '{"é":"ü"}\n', "dossier/b.md": "# Titre\n".repeat(500), "vide.txt": "" };
    const z = creerZip(fichiers, new Date(2026, 11, 4, 10, 30, 12));
    const lu = lireZip(z);
    verifier("trois fichiers relus à l'identique (UTF-8, dossier)", JSON.stringify(lu.fichiers) === JSON.stringify(fichiers));
    verifier("CRC32 : valeur de référence (« 123456789 » → cbf43926)", crc32(new TextEncoder().encode("123456789")).toString(16) === "cbf43926");
    verifier("CRC32 de chaque fichier juste", Object.entries(fichiers).every(([n, t]) => lu.crcs[n] === crc32(new TextEncoder().encode(t))));
});

titre("2. L'export du navigateur (lib/navigateur.mjs) sur une fausse base « SDK web »");
let zipComplet = null;
await section(async () => {
    const { exporterDepuisLeJeu } = await importer('lib/navigateur.mjs');
    const lectures = [];
    const r = await exporterDepuisLeJeu({ db: {}, F: fauxSdkNode(DONNEES, lectures), projet: "projet-test-123ex", nomsEnPlus: ["Aldebrand"],
                                          maintenant: new Date("2026-12-04T10:00:00Z") });
    zipComplet = r;
    const { fichiers } = lireZip(r.zip);
    const noms = Object.keys(fichiers);
    verifier("nom du ZIP horodaté", r.nom === "export-firestore-2026-12-04-10-00-00.zip", r.nom);
    verifier("un JSON par collection + Ames, Liens, Souvenirs, Social, Evenements_Sociaux", noms.length === 19
        && noms.every(n => n.startsWith("export-firestore-2026-12-04-10-00-00/")) && noms.some(n => n.endsWith("/Systeme_Parties__Souvenirs.json")), String(noms.length));
    verifier("SCHEMA_FIRESTORE.md et STATISTIQUES_FIRESTORE.json", noms.some(n => n.endsWith("/SCHEMA_FIRESTORE.md")) && noms.some(n => n.endsWith("/STATISTIQUES_FIRESTORE.json")));
    verifier("RP_Prives et Discussions jamais lus", !lectures.some(c => /RP_Prives|Discussions/.test(c)), lectures.filter(c => /GAME_1/.test(c)).join(" "));
    verifier("Joueurs et Comptes lus (anonymisation) mais pas exportés", lectures.includes("Joueurs") && lectures.includes("Comptes")
        && !noms.some(n => /\/(Joueurs|Comptes)\.json$/.test(n)));
    const tout = Object.values(fichiers).join("\n");
    verifier("aucun nom, e-mail, uid, compte Cloudinary, clé, projet ni conversation privée", restes(tout).length === 0, restes(tout).join(", "));
    const pnj = JSON.parse(fichiers[noms.find(n => n.endsWith("/Monde_PNJ.json"))]).documents[0].champs;
    verifier("Histoire : noms remplacés (Joueur_N, Personne_N), le reste gardé", /dette à Personne_\d+ et à Joueur_\d+\./.test(pnj.Histoire), pnj.Histoire);
    verifier("Cle_API écartée, sa place gardée", pnj.Cle_API && pnj.Cle_API.__exclu, JSON.stringify(pnj.Cle_API));
    const partie = JSON.parse(fichiers[noms.find(n => n.endsWith("/Systeme_Parties.json"))]).documents[0].champs;
    verifier("références de la partie cohérentes (JOUEUR_01, JOUEUR_02, lieu gardé, COMPTE_01)",
        JSON.stringify(partie.ID_Joueurs) === '["JOUEUR_01","JOUEUR_02"]' && partie.Lieu_Actuel === "L_00001_Bourg" && partie.Createur_Uid === "COMPTE_01", JSON.stringify(partie));
    const lieu = JSON.parse(fichiers[noms.find(n => n.endsWith("/Monde_Lieux.json"))]).documents[0].champs;
    verifier("clé de map P_01 → JOUEUR_01, même table partout", lieu.Reputations.GAME_1.Par === "JOUEUR_01");
    const ame = JSON.parse(fichiers[noms.find(n => n.endsWith("/Systeme_Parties__Ames.json"))]).documents[0];
    verifier("sous-collection : parent et clé JOUEUR_02", ame.parent === "Systeme_Parties/GAME_1" && ame.champs.Envers.JOUEUR_02 === 4);
    const stats = JSON.parse(fichiers[noms.find(n => n.endsWith("/STATISTIQUES_FIRESTORE.json"))]);
    verifier("statistiques : outil « dans le jeu », export complet, vérification finale à zéro",
        /dans le jeu/.test(stats.outil) && stats.export_complet === true && stats.verification_finale.identifiants === 0 && stats.verification_finale.noms === 0 && stats.verification_finale.secrets === 0,
        JSON.stringify(stats.verification_finale));
    verifier("statistiques : nombre à virgule noté double, entier noté integer",
        stats.collections["Systeme_Parties/*/Souvenirs"].champs.Poids.types.double === 1 && stats.collections.Monde_Lieux.champs.Carte_Regionale.types.integer === 5,
        JSON.stringify([stats.collections["Systeme_Parties/*/Souvenirs"].champs.Poids.types, stats.collections.Monde_Lieux.champs.Carte_Regionale.types]));

    const lectures2 = [];
    const r2 = await exporterDepuisLeJeu({ db: {}, F: fauxSdkNode(DONNEES, lectures2), projet: "projet-test-123ex", limite: 2 });
    const s2 = JSON.parse(Object.entries(lireZip(r2.zip).fichiers).find(([n]) => n.endsWith("/STATISTIQUES_FIRESTORE.json"))[1]);
    verifier("mode limité : 2 lieux sur 5, limite notée, anomalies non fiables",
        s2.collections.Monde_Lieux.documents === 2 && s2.limite === 2 && s2.export_complet === false && s2.anomalies.fiables === false);
});

titre("3. Le code : lecture seule, chargé à la demande");
await section(async () => {
    const interdit = /\b(setDoc|updateDoc|deleteDoc|addDoc|writeBatch|deleteField|runTransaction|arrayUnion|increment)\b/;
    const fichiers = ['export_firestore.js', 'outils/export-firestore/lib/navigateur.mjs', 'outils/export-firestore/lib/construction.mjs', 'outils/export-firestore/lib/zip.mjs'];
    const fautes = fichiers.filter(f => fs.readFileSync(path.join(RACINE, f), 'utf-8').split('\n').some(l => !/^\s*\/\//.test(l) && interdit.test(l)));
    verifier("aucune fonction d'écriture Firestore dans l'export du jeu", fautes.length === 0, fautes.join(" "));
    const ef = fs.readFileSync(path.join(RACINE, 'export_firestore.js'), 'utf-8');
    const importe = (ef.match(/import\s*\{([^}]*)\}\s*from\s*"https:\/\/www\.gstatic\.com\/firebasejs\/9\.23\.0\/firebase-firestore\.js"/) || [])[1] || "";
    verifier("export_firestore.js n'importe du SDK que des lectures", importe.split(",").map(s => s.trim()).sort().join(",") === "collection,documentId,getDocs,limit,orderBy,query,startAfter", importe.replace(/\s+/g, " "));
    verifier("la même instance Firestore que le jeu (firebase-config.js?v=2)", /from "\.\/firebase-config\.js\?v=2"/.test(ef)
        && fs.readFileSync(path.join(RACINE, 'app.js'), 'utf-8').includes('firebase-config.js?v=2'));
    const html = fs.readFileSync(path.join(RACINE, 'index.html'), 'utf-8');
    verifier("index.html ne charge pas l'export au démarrage", !/export_firestore\.js/.test(html));
    const gp = fs.readFileSync(path.join(RACINE, 'grimoire_parametres.js'), 'utf-8');
    verifier("Paramètres : import à la demande de export_firestore.js", /import\("\.\/export_firestore\.js\?v=\d+"\)/.test(gp));
    const v = (f) => (html.match(new RegExp(f.replace('.', '\\.') + '\\?v=(\\d+)')) || [])[1];
    verifier("index.html : grimoire_parametres.js v10, grimoire_parametres.css v4 (ou plus récentes)", Number(v('grimoire_parametres.js')) >= 10 && Number(v('grimoire_parametres.css')) >= 4,
        `${v('grimoire_parametres.js')} / ${v('grimoire_parametres.css')}`);
    verifier("l'outil Windows écrit toujours sur le disque par la même construction", /construireExport/.test(fs.readFileSync(path.join(OUTIL, 'lib/export.mjs'), 'utf-8')));
});

titre("4. Dans Chromium : la page des Paramètres et le téléchargement");
await section(async () => {
    const { chromium } = await import('/opt/node22/lib/node_modules/playwright/index.mjs');
    const navigateur = await chromium.launch();
    const base = "http://banc.local";
    const PAGE = `<!doctype html><html><head><meta charset="utf-8"><link rel="stylesheet" href="grimoire_parametres.css?v=4"></head><body>
      <div id="g" style="--u:4px"></div><div id="d" style="--u:4px"></div>
      <script type="module" src="comptes.js?v=6"></script>
      <script>
        window.__DONNEES__ = ${JSON.stringify(DONNEES)};
        window.verifierMdpParametres = async () => true;
        let chap = null;
        window.GRIMOIRE = { chapitre: () => chap, enPartie: () => false, page: () => 3, pageChapitre: () => null,
          scene: () => document.body, livre: () => document.body, dessins: { cadreMain: () => "" },
          ouvrirChapitre(c) { chap = c; this.remplirChapitre(c); },
          remplirChapitre(c) { const P = window.GRIMOIRE_PARAMETRES; P.ranger(); const [g, d] = P.html();
            document.getElementById("g").innerHTML = g; document.getElementById("d").innerHTML = d;
            P.rempli(document.getElementById("g"), document.getElementById("d")); } };
        document.addEventListener("click", (ev) => { const c = ev.target.closest("[data-action]"); if (c && c.dataset.action.indexOf("param-") === 0) window.GRIMOIRE_PARAMETRES.agir(c); });
      </script>
      <script src="grimoire_parametres.js?v=10"></script></body></html>`;
    const FAUX_CONFIG = `export const db = { app: { options: { projectId: "projet-test-123ex" } } };`;
    const FAUX_COMPTES = `export const ANCIENS_JOUEURS = Object.freeze({ a: { id: "P_09", nom: "Aldebrand", role: "admin" } });`;

    const essai = async (admin) => {
        const contexte = await navigateur.newContext({ acceptDownloads: true, viewport: { width: 1200, height: 900 } });
        const p = await contexte.newPage();
        const erreurs = [];
        p.on('pageerror', e => erreurs.push(String(e)));
        const demandes = [];
        await p.route('**', r => {
            const u = new URL(r.request().url());
            demandes.push(u.href);
            if (u.href === "https://www.gstatic.com/firebasejs/9.23.0/firebase-firestore.js") return r.fulfill({ contentType: 'text/javascript', headers: { 'Access-Control-Allow-Origin': '*' }, body: FAUX_SDK });
            if (u.origin !== base) return r.abort();
            if (u.pathname === "/" || u.pathname === "/index.html") return r.fulfill({ contentType: 'text/html', body: PAGE });
            if (u.pathname === "/firebase-config.js") return r.fulfill({ contentType: 'text/javascript', body: FAUX_CONFIG });
            if (u.pathname === "/comptes.js") return r.fulfill({ contentType: 'text/javascript', body: FAUX_COMPTES });
            const f = path.join(RACINE, decodeURIComponent(u.pathname));
            if (!f.startsWith(RACINE) || !fs.existsSync(f)) return r.fulfill({ status: 404, body: "" });
            const type = /\.css$/.test(f) ? 'text/css' : /\.m?js$/.test(f) ? 'text/javascript' : 'text/plain';
            return r.fulfill({ contentType: type, body: fs.readFileSync(f) });
        });
        await p.goto(base + "/index.html");
        await p.evaluate((a) => { window.COMPTE_JOUEUR = { admin: a }; window.GRIMOIRE_PARAMETRES.ouvrir(); }, admin);
        await p.fill('#grimoire-mdp-param', 'x');
        await p.click('#grimoire-param-deverrouiller');
        await p.waitForSelector('#grimoire-param-export');
        const chargeAvant = demandes.some(u => /export_firestore\.js/.test(u));
        const atelier = await p.textContent('[data-cat="atelier"]');
        await p.click('#grimoire-param-export');
        await p.waitForSelector('.titre-parametres');
        return { contexte, p, erreurs, demandes, chargeAvant, atelier };
    };

    // Hors admin : la page dit pourquoi, et rien n'est lancé.
    const n = await essai(false);
    const texteN = await n.p.textContent('#d');
    verifier("non-admin : « Réservé à un compte administrateur », pas de bouton", /Réservé à un compte administrateur/.test(texteN) && !(await n.p.$('#grimoire-export-lancer')));
    await n.contexte.close();

    const a = await essai(true);
    verifier("l'entrée « Exporter la base (anonymisée) » dans L'atelier", /Exporter la base \(anonymisée\)/.test(a.atelier));
    verifier("export_firestore.js pas chargé avant le clic", !a.chargeAvant);
    verifier("la page : titre, lecture seule expliquée, champ du nombre, bouton", /Exporter la base/.test(await a.p.textContent('#g')) && /Lecture seule/.test(await a.p.textContent('#g'))
        && !!(await a.p.$('#grimoire-export-limite')) && !!(await a.p.$('#grimoire-export-lancer')));
    await a.p.fill('#grimoire-export-limite', '0');
    await a.p.click('#grimoire-export-lancer');
    verifier("0 refusé avec un message", /entier positif/.test(await a.p.textContent('#d')));
    await a.p.fill('#grimoire-export-limite', '');
    const [telechargement] = await Promise.all([a.p.waitForEvent('download', { timeout: 20000 }), a.p.click('#grimoire-export-lancer')]);
    const nom = telechargement.suggestedFilename();
    const octets = fs.readFileSync(await telechargement.path());
    await a.p.waitForSelector('#grimoire-export-telecharger', { timeout: 10000 });
    const { fichiers } = lireZip(octets);
    const tout = Object.values(fichiers).join("\n");
    verifier("ZIP téléchargé : export-firestore-<date>.zip, 19 fichiers", /^export-firestore-\d{4}-\d\d-\d\d-\d\d-\d\d-\d\d\.zip$/.test(nom) && Object.keys(fichiers).length === 19, `${nom} ${Object.keys(fichiers).length}`);
    verifier("contenu anonymisé (le nom de comptes.js masqué aussi)", restes(tout).length === 0 && /Personne_\d+/.test(tout), restes(tout).join(", "));
    const lectures = await a.p.evaluate(() => window.__LECTURES__);
    verifier("dans le navigateur : RP_Prives et Discussions jamais lus", lectures.length > 10 && !lectures.some(c => /RP_Prives|Discussions/.test(c)), String(lectures.length));
    const page = await a.p.textContent('#d');
    verifier("la page : « Export prêt », vérification finale sans reste, journal", /Export prêt/.test(page) && /aucun identifiant, nom ni secret restant/.test(page) && (await a.p.$$('#grimoire-export-journal li')).length > 5);
    const [encore] = await Promise.all([a.p.waitForEvent('download', { timeout: 10000 }), a.p.click('#grimoire-export-telecharger')]);
    verifier("« Télécharger le ZIP » le redonne (iPad)", encore.suggestedFilename() === nom);
    verifier("aucune erreur dans la page ; rien d'autre que la fausse base contactée", a.erreurs.length === 0
        && a.demandes.every(u => u.startsWith(base) || u === "https://www.gstatic.com/firebasejs/9.23.0/firebase-firestore.js"), a.erreurs.join(" | ").slice(0, 200));
    await a.p.click('[data-action="param-menu"]');
    verifier("« ← Retour aux paramètres » ramène aux catégories", !!(await a.p.$('#grimoire-param-export')));
    await a.contexte.close();
    await navigateur.close();
});

console.log(echecs ? `\n❌ ${echecs} échec(s)` : "\n✔️  Tout est vert");
process.exit(echecs ? 1 : 0);
