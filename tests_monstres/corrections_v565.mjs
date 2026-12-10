// v565 — REMETTRE LE MONDE À ZÉRO (Paramètres › L'atelier, en DEV).
// Nico : « Tu peux pas faire plutôt un bouton qui reset les lieux et PNJ dans la partie en cours ? Bien sûr on garde
// Thémès et les deux PNJ de mon camp, mais le reste peut être reboot, et comme ça on répare propre sans avoir besoin de
// migration. » Ses choix : tous les lieux (Eraldur compris), le récit aussi, les images aussi.
// Lancer : node tests_monstres/corrections_v565.mjs
import fs from 'fs';
import path from 'path';

const RACINE = process.env.IVALIS_RACINE || '/home/user/Ivalis';
let echecs = 0;
const verifier = (l, c, d = "") => { if (!c) echecs++; console.log(`  ${l.padEnd(96)} ${c ? "OK" : "ÉCHEC"} ${d}`); };
const titre = (t) => console.log("\n" + t);
const section = async (corps) => { try { await corps(); } catch (e) { verifier("la section a pu tourner", false, String(e && e.message || e).slice(0, 160)); } };
const lire = (f) => { try { return fs.readFileSync(path.join(RACINE, f), 'utf-8'); } catch (e) { return ""; } };

// =========================================================================
titre("1. LE CODE");
// =========================================================================
await section(async () => {
  const ix = lire("index.html"), gp = lire("grimoire_parametres.js"), rm = lire("remise_monde.js");
  const vTrace = Number((lire('trace_combat.js').match(/VERSION_IVALIS\s*=\s*(\d+)/) || [])[1]), vJson = JSON.parse(lire('version.json') || "{}").version;
  // (v566) Les versions ont monté depuis : au moins celles de la v565.
  verifier("version 565 ou plus (trace_combat.js, version.json)", vTrace >= 565 && vJson >= 565, `${vTrace} / ${vJson}`);
  verifier("index.html : grimoire_parametres.js?v=13, trace_combat.js?v=434 ou plus", Number((ix.match(/grimoire_parametres\.js\?v=(\d+)/) || [])[1]) >= 13 && Number((ix.match(/trace_combat\.js\?v=(\d+)/) || [])[1]) >= 434);
  verifier("Paramètres › L'atelier : « Remettre le monde à zéro », en DEV seulement, module chargé à la demande",
           /\["remise", "Remettre le monde à zéro", \(\) => montrer\("remise"\), \{ dev: true \}\]/.test(gp) && /import\("\.\/remise_monde\.js\?v=\d+"\)/.test(gp) && !/remise_monde\.js/.test(ix));
  verifier("le module : une sauvegarde téléchargée avant le premier effacement", rm.indexOf("telechargerSauvegarde(sauvegarde(plan") > 0 && rm.indexOf("telechargerSauvegarde(sauvegarde(plan") < rm.indexOf("lot.delete("));
  verifier("…le mode DEV et la partie en cours exigés", /Le mode DEV est nécessaire/.test(rm) && /p !== window\.ID_PARTIE_COURANTE/.test(rm));
});

// =========================================================================
//  LE NAVIGATEUR : la vraie page des Paramètres, une fausse base en mémoire
// =========================================================================
const FAUX_FIRESTORE = `
  export const initializeFirestore = () => ({}); export const getFirestore = () => ({});
  export const doc = (_db, ...chemin) => ({ chemin: chemin.join("/") });
  export const collection = (_db, ...c) => ({ col: c.join("/") });
  const SUPPR = { __supprimer: true };
  const docs = () => (window.__docs = window.__docs || {});
  const cloner = (v) => v === undefined ? undefined : JSON.parse(JSON.stringify(v));
  const estMap = (v) => v && typeof v === "object" && !Array.isArray(v) && !v.__supprimer;
  function fusionner(cible, src) {
    Object.entries(src).forEach(([k, v]) => {
      if (v && v.__supprimer) { delete cible[k]; return; }
      if (estMap(v)) { if (!estMap(cible[k])) cible[k] = {}; fusionner(cible[k], v); return; }
      cible[k] = cloner(v);
    });
  }
  function nettoyer(v) { if (estMap(v)) { Object.keys(v).forEach(k => { if (v[k] && v[k].__supprimer) delete v[k]; else nettoyer(v[k]); }); } return v; }
  function ecrire(chemin, data, mode) {
    const d = docs();
    if (mode === "set") d[chemin] = nettoyer(cloner(Object.fromEntries(Object.entries(data).filter(([k, v]) => !(v && v.__supprimer)))));
    else if (mode === "merge") { d[chemin] = d[chemin] || {}; fusionner(d[chemin], data); }
    else if (mode === "update") {
      if (!d[chemin]) throw new Error("document absent : " + chemin);
      Object.entries(data).forEach(([cle, v]) => {
        const parts = cle.split("."); let o = d[chemin];
        for (let i = 0; i < parts.length - 1; i++) { if (!estMap(o[parts[i]])) o[parts[i]] = {}; o = o[parts[i]]; }
        const f = parts[parts.length - 1];
        if (v && v.__supprimer) delete o[f]; else o[f] = nettoyer(cloner(v));
      });
    }
    if (chemin.startsWith("Systeme_Parties/") && chemin.split("/").length === 2 && window.__relaisPartie && typeof window.appliquerVoyageDeLaPartie === "function") {
      const copie = cloner(d[chemin]);
      setTimeout(() => window.appliquerVoyageDeLaPartie(copie), 0);
    }
  }
  export const getDoc = async (ref) => { const d = docs()[ref.chemin]; return { exists: () => !!d, data: () => cloner(d || {}) }; };
  export const query = (c, ...contraintes) => ({ col: c.col, contraintes });
  export const where = (champ, op, valeur) => ({ type: "where", champ, op, valeur });
  export const orderBy = (champ) => ({ type: "orderBy", champ }); export const limit = (n) => ({ type: "limit", n });
  export const getDocs = async (q) => {
    const col = q.col; const w = (q.contraintes || []).filter(c => c && c.type === "where");
    const liste = Object.entries(docs()).filter(([k]) => k.startsWith(col + "/") && k.split("/").length === col.split("/").length + 1)
      .filter(([, v]) => w.every(c => c.op === "==" ? v[c.champ] === c.valeur : c.op === "in" ? c.valeur.includes(v[c.champ]) : true))
      .map(([k, v]) => ({ id: k.split("/").pop(), ref: { chemin: k }, data: () => cloner(v) }));
    return { forEach: (f) => liste.forEach(f), docs: liste, empty: liste.length === 0, size: liste.length };
  };
  export const setDoc = async (ref, data, options) => { ecrire(ref.chemin, data, options && options.merge ? "merge" : "set"); };
  export const updateDoc = async (ref, data) => { ecrire(ref.chemin, data, "update"); };
  export const deleteDoc = async (ref) => { delete docs()[ref.chemin]; };
  let n = 0;
  export const addDoc = async (c, data) => { const id = "m" + (++n) + "_" + Date.now(); docs()[c.col + "/" + id] = cloner(data); (window.__ajouts = window.__ajouts || []).push({ col: c.col, id, data: cloner(data) }); return { id }; };
  export const deleteField = () => SUPPR; export class FieldPath { constructor(...s){this.s=s;} }
  export const arrayUnion = (...v) => v; export const arrayRemove = (...v) => v;
  export const increment = (k) => k; export const serverTimestamp = () => Date.now();
  export const onSnapshot = () => () => {};
  export const writeBatch = () => { const ops = []; return { set(r, d, o){ ops.push(() => ecrire(r.chemin, d, o && o.merge ? "merge" : "set")); }, update(r, d){ ops.push(() => ecrire(r.chemin, d, "update")); },
    delete(r){ ops.push(() => { delete docs()[r.chemin]; }); }, commit: async () => { ops.forEach(f => f()); } }; };
  export const runTransaction = async (_d, fn) => {
    const ops = [];
    const tx = { get: async (r) => { const d = docs()[r.chemin]; return { exists: () => !!d, data: () => cloner(d || {}) }; },
                 update(r, d) { ops.push(() => ecrire(r.chemin, d, "update")); return tx; },
                 set(r, d, o) { ops.push(() => ecrire(r.chemin, d, o && o.merge ? "merge" : "set")); return tx; } };
    const res = await fn(tx);
    ops.forEach(f => f());
    return res;
  };
  export const Timestamp = { now: () => Date.now() };
`;
const PAGE = `<!doctype html><html><head><meta charset="utf-8"><link rel="stylesheet" href="grimoire_parametres.css?v=4"></head><body>
  <div id="g" style="--u:4px"></div><div id="d" style="--u:4px"></div>
  <script>
    window.verifierMdpParametres = async () => true;
    let chap = null;
    window.GRIMOIRE = { chapitre: () => chap, enPartie: () => true, page: () => 3, pageChapitre: () => null,
      scene: () => document.body, livre: () => document.body, dessins: { cadreMain: () => "" },
      ouvrirChapitre(c) { chap = c; this.remplirChapitre(c); },
      remplirChapitre(c) { const P = window.GRIMOIRE_PARAMETRES; P.ranger(); const [g, d] = P.html();
        document.getElementById("g").innerHTML = g; document.getElementById("d").innerHTML = d;
        P.rempli(document.getElementById("g"), document.getElementById("d")); } };
    document.addEventListener("click", (ev) => { const c = ev.target.closest("[data-action]"); if (c && c.dataset.action.indexOf("param-") === 0) window.GRIMOIRE_PARAMETRES.agir(c); });
  </script>
  <script src="images_service.js"></script><script src="images_cloudinary.js"></script>
  <script src="grimoire_parametres.js?v=13"></script></body></html>`;
const FAUX_CONFIG = `export const db = {};`;
const base = "http://banc.local";
const { chromium } = await import('/opt/node22/lib/node_modules/playwright/index.mjs');
const navigateur = await chromium.launch();
const contexte = await navigateur.newContext({ acceptDownloads: true, viewport: { width: 1200, height: 900 } });
const p = await contexte.newPage();
const erreurs = []; p.on('pageerror', e => erreurs.push(String(e)));
await p.route('**', r => {
  const u = new URL(r.request().url());
  if (u.href === "https://www.gstatic.com/firebasejs/9.23.0/firebase-firestore.js") return r.fulfill({ contentType: 'text/javascript', headers: { 'Access-Control-Allow-Origin': '*' }, body: FAUX_FIRESTORE });
  if (u.origin !== base) return r.abort();
  if (u.pathname === "/" || u.pathname === "/index.html") return r.fulfill({ contentType: 'text/html', body: PAGE });
  if (u.pathname === "/firebase-config.js") return r.fulfill({ contentType: 'text/javascript', body: FAUX_CONFIG });
  const f = path.join(RACINE, decodeURIComponent(u.pathname));
  if (!f.startsWith(RACINE) || !fs.existsSync(f)) return r.fulfill({ status: 404, body: "" });
  return r.fulfill({ contentType: /\.css$/.test(f) ? 'text/css' : /\.m?js$/.test(f) ? 'text/javascript' : 'text/plain', body: fs.readFileSync(f) });
});
await p.goto(base + "/index.html");
const IMG = (n, t = "") => `https://res.cloudinary.com/demo/image/upload/${t}v17/Ivalis/${n}.png`;
await p.evaluate((IMG) => {
  const I = (n, t) => IMG.replace("__N__", n).replace("__T__", t || "");
  window.ID_PARTIE_COURANTE = "P1";
  window.VERSION_IVALIS = 565;
  window.PERSOS_PARTIE = [{ idPersonnage: "H1" }];
  window.DATE_EN_JEU_ACTUELLE = { jour: 12, annee: 3 };
  window.__images = [];
  // (v566) Les images passent par le service des images (images_service.js), chargé comme dans index.html.
  window.IMAGES.supprimer = async (u) => { window.__images.push(u); return true; };
  const d = window.__docs = {};
  // La partie en cours : une expédition en route, un lieu, une mission, un voyage, des repères de l'éclaireur.
  d["Systeme_Parties/P1"] = { Mot_De_Passe: "MDP_SECRET_42", Lieu_Actuel: "L_ERALDUR", Situation: "Dans un lieu", Position_Groupe: { Region: 5, x: 0.2, y: 0.2 },
    Mission_En_Cours: { Lieu_Id: "L_NOTRE" }, Voyage_Groupe: { Etat: "marche" }, Analyse_Terrain: { Cle: "x" }, Suiveurs: [{ id: "PNJ_X" }, { id: "PNJ_ILIA" }],
    Decouvertes_Amorcees: 1,
    Expedition: { En_Cours: true, Numero: 3, Provisions: 4, Chariot: 2, Jours: 2, Membres: ["H1", "PNJ_ILIA"] },
    Camp: { Position: { Region: 3, x: 0.5, y: 0.5 }, Caisse: 50, Provisions: 10, Prochaine_Expedition: 3, Lieux_Reperes: [{ Id: "LR1", Statut: "a_resoudre" }], Eclaireur_Trouvailles: { Cle: "k", N: 2 },
      Membres: { PNJ_THEMES_P1: { Narrateur: true }, H1: { Type: "heros", Nom: "Thorin" }, PNJ_ILIA: { Type: "pnj", Nom: "Ilia" }, PNJ_DOROS: { Type: "pnj", Nom: "Doros" } } } };
  // Une autre partie : son camp et ses PNJ ne bougent pas.
  d["Systeme_Parties/P2"] = { Mot_De_Passe: "MDP_SECRET_42", Lieu_Actuel: "L_LEUR", Camp: { Membres: { PNJ_THEMES_P2: { Narrateur: true }, PNJ_AUTRE: { Type: "pnj" } } } };
  d["Monde_Lieux/L_ERALDUR"] = { Nom_Du_Lieu: "Eraldur", URL_Cloudinary: I("eraldur"), Reputation_Min: 2 };
  d["Monde_Lieux/L_NOTRE"] = { Nom_Du_Lieu: "Notre gué", ID_Partie: "P1", Origine: "POI", URL_Cloudinary: I("gue", "q_auto,f_auto/"), URL_Calque_Region: I("gue_calque") };
  d["Monde_Lieux/L_LEUR"] = { Nom_Du_Lieu: "Leur tour", ID_Partie: "P2", URL_Cloudinary: "" };
  d["Monde_Batiment/B1"] = { Nom_Batiment: "La taverne", ID_Lieu: "L_ERALDUR", URL_Cloudinary: I("taverne") };
  d["Monde_PNJ/PNJ_THEMES_P1"] = { Nom_PNJ: "Thémès", ID_Partie: "P1", Narrateur: true, URL_Cloudinary: I("themes"), Memoires: { P1: "Il se souvient d'Eraldur.", P9: "autre" } };
  d["Monde_PNJ/PNJ_ILIA"] = { Nom_PNJ: "Ilia", ID_Partie: "P1", ID_Lieu: "L_ERALDUR", URL_Cloudinary: I("ilia"), Images_Camp: [{ url: I("ilia_camp"), pose: "debout" }] };
  d["Monde_PNJ/PNJ_DOROS"] = { Nom_PNJ: "Doros", ID_Partie: "P1", URL_Cloudinary: I("doros") };
  d["Monde_PNJ/PNJ_X"] = { Nom_PNJ: "Hermia", ID_Partie: "P1", ID_Lieu: "L_ERALDUR", URL_Cloudinary: I("hermia"), Pion: I("hermia_pion") };
  d["Monde_PNJ/PNJ_VIEUX"] = { Nom_PNJ: "Vieux Bran", URL_Cloudinary: I("bran") };
  d["Monde_PNJ/PNJ_THEMES_P2"] = { Nom_PNJ: "Thémès", ID_Partie: "P2", URL_Cloudinary: I("themes2") };
  d["Monde_PNJ/PNJ_AUTRE"] = { Nom_PNJ: "Kallia", ID_Partie: "P2", URL_Cloudinary: I("kallia") };
  d["Personnages/H1"] = { Prenom: "Thorin", URL_Cloudinary: I("thorin") };
  const S = "Systeme_Parties/P1/";
  d[S + "Decouvertes/L_ERALDUR"] = { Etat: "visite" };
  d[S + "Ames/PNJ_X"] = { type: "pnj" }; d[S + "Ames/PNJ_ILIA"] = { type: "pnj" }; d[S + "Ames/PNJ_THEMES_P1"] = { type: "pnj" };
  d[S + "Liens/PNJ_THEMES_P1~H1"] = { de: "PNJ_THEMES_P1", vers: "H1" }; d[S + "Liens/PNJ_ILIA~PNJ_DOROS"] = { de: "PNJ_ILIA", vers: "PNJ_DOROS" };
  d[S + "Liens/PNJ_X~H1"] = { de: "PNJ_X", vers: "H1" }; d[S + "Liens/H1~PNJ_X"] = { de: "H1", vers: "PNJ_X" };
  d[S + "Souvenirs/s1"] = { ame: "PNJ_ILIA", texte: "La taverne d'Eraldur." };
  d[S + "RP_Prives/r1"] = { Pnj: "PNJ_X" }; d[S + "RP_Prives/r1/Messages/m1"] = { Texte: "Bonjour." };
  d[S + "Discussions/x1"] = { idPnj: "PNJ_X" }; d[S + "Guilde/Mission"] = { Mission: { Id: "M1" } }; d[S + "Missions_Terminees/M0"] = { Statut: "reussie" };
  d[S + "Conseil_Messages/c1"] = { Texte: "Le conseil." }; d[S + "Social/etat"] = { tour: 4 }; d[S + "Instances/lieu__L_ERALDUR"] = { id: "L-1" };
  d[S + "Presence/J1"] = { Le: 1 };
  d["Messages_Chat/m1"] = { ID_Partie: "P1", Texte: "Vous entrez à Eraldur.", Image: I("scene1") };
  d["Messages_Chat/m2"] = { ID_Partie: "P1", Texte: "Thémès sourit.", Portrait: I("themes", "q_auto,f_auto/") };
  d["Messages_Chat/m3"] = { ID_Partie: "P2", Texte: "Une autre histoire.", Image: I("scene_p2") };
  d["Recits_Chapitres/C1"] = { ID_Partie: "P1", Numero: 1, Titre: "Eraldur" }; d["Recits_Chapitres/C2"] = { ID_Partie: "P2", Numero: 1 };
  d["Recits_Textes/C1"] = { Entrees: [{ type: "illustration", image: { Url: I("illus1") } }, { type: "illustration", image: { Url: I("thorin", "w_400/") } }] };
  d["Recits_Textes/C2"] = { Entrees: [{ type: "illustration", image: { Url: I("illus_p2") } }] };
  d["Carte_Livre/Zones"] = { Zones: { "7": { Numero: 7, Region: 3 } } }; d["Cartes_Regionales/3"] = { Description: "Les plaines." };
}, IMG("__N__", "__T__"));
const etat = () => p.evaluate(() => JSON.parse(JSON.stringify(window.__docs)));
const avant = await etat();
const ouvrir = async () => {
  await p.evaluate(() => { window.COMPTE_JOUEUR = { admin: true }; window.GRIMOIRE_PARAMETRES.ouvrir(); });
  await p.fill('#grimoire-mdp-param', 'x'); await p.click('#grimoire-param-deverrouiller');
  await p.waitForSelector('#grimoire-param-export');
};

// =========================================================================
titre("2. L'ENTRÉE : EN DEV SEULEMENT ; L'APERÇU NE TOUCHE À RIEN");
// =========================================================================
await section(async () => {
  await ouvrir();
  verifier("hors DEV : pas d'entrée « Remettre le monde à zéro »", !(await p.$('#grimoire-param-remise')));
  await p.evaluate(() => { localStorage.setItem("ivalis_DEV_MODE", "on"); window.GRIMOIRE_PARAMETRES.ouvrir(); });
  if (await p.$('#grimoire-mdp-param')) { await p.fill('#grimoire-mdp-param', 'x'); await p.click('#grimoire-param-deverrouiller'); }
  await p.waitForSelector('#grimoire-param-export');
  verifier("en DEV : l'entrée paraît dans L'atelier", /Remettre le monde à zéro/.test(await p.textContent('[data-cat="atelier"]')));
  await p.click('#grimoire-param-remise');
  await p.waitForSelector('#grimoire-remise-apercu');
  const g = await p.textContent('#g');
  verifier("la page : ce qui part, ce qui reste, la sauvegarde avant tout", /Remettre le monde à zéro/.test(g) && /Thémès et les PNJ membres du camp/.test(g) && /sauvegarde/.test(g));
  verifier("pas encore de bouton « Tout effacer » avant l'aperçu", !(await p.$('#grimoire-remise-effacer')));
  await p.click('#grimoire-remise-apercu');
  await p.waitForSelector('#grimoire-remise-effacer', { timeout: 10000 });
  const bilan = await p.textContent('#grimoire-remise-bilan'), gardes = await p.textContent('#grimoire-remise-gardes');
  verifier("l'aperçu : 3 lieux (Eraldur compris), 1 bâtiment, 2 PNJ (Hermia, Vieux Bran)", /3 lieu\(x\) : .*Eraldur/.test(bilan) && /1 bâtiment/.test(bilan) && /2 PNJ : Hermia, Vieux Bran/.test(bilan), bilan.replace(/\s+/g, " ").slice(0, 200));
  verifier("…le récit (1 chapitre, 2 messages), le registre, les âmes et les liens, 9 images", /1 chapitre\(s\), 2 message\(s\)/.test(bilan) && /registre des lieux connus \(1\), 1 âme\(s\), 2 lien\(s\), 1 souvenir/.test(bilan) && /9 image\(s\)/.test(bilan),
           bilan.replace(/\s+/g, " ").slice(200, 420));
  verifier("ce qui reste : Thémès, Ilia et Doros (et les 2 PNJ du camp de l'autre partie)", /3 PNJ du camp : Thémès, Ilia, Doros \(et 2 des camps d'autres parties\)/.test(gardes), gardes.replace(/\s+/g, " "));
  verifier("l'aperçu n'a rien écrit ni effacé", JSON.stringify(await etat()) === JSON.stringify(avant) && (await p.evaluate(() => window.__images.length)) === 0);
});

// =========================================================================
titre("3. SANS LE MOT « EFFACER », RIEN NE PART");
// =========================================================================
await section(async () => {
  await p.evaluate(() => { window.prompt = () => "oui"; });
  await p.click('#grimoire-remise-effacer');
  await p.waitForTimeout(300);
  verifier("une autre réponse que EFFACER : rien n'est touché, le journal le dit", JSON.stringify(await etat()) === JSON.stringify(avant) && /Rien n'a été effacé/.test(await p.textContent('#grimoire-remise-journal')));
});

// =========================================================================
titre("4. AVEC « EFFACER » : LA SAUVEGARDE D'ABORD, PUIS LE MONDE REPART DE ZÉRO");
// =========================================================================
let apres = null, sauvegarde = null;
await section(async () => {
  await p.evaluate(() => { window.prompt = () => "effacer"; });
  const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 15000 }), p.click('#grimoire-remise-effacer')]);
  sauvegarde = fs.readFileSync(await dl.path(), 'utf-8');
  await p.waitForSelector('#grimoire-remise-recharger', { timeout: 15000 });
  apres = await etat();
  const s = JSON.parse(sauvegarde);
  verifier("la sauvegarde téléchargée : toutes les fiches effacées, l'état d'avant de la partie", /^ivalis_sauvegarde_avant_remise_\d{4}-\d\d-\d\d\.json$/.test(dl.suggestedFilename()) && s.partie === "P1"
           && s.fiches["Monde_Lieux/L_ERALDUR"] && s.fiches["Monde_PNJ/PNJ_X"] && s.fiches["Recits_Textes/C1"] && s.partie_avant.Lieu_Actuel === "L_ERALDUR", dl.suggestedFilename());
  verifier("…sans aucun mot de passe de partie", !/MDP_SECRET_42/.test(sauvegarde));
  const cles = (pre) => Object.keys(apres).filter(k => k.startsWith(pre)).map(k => k.slice(pre.length)).sort();
  verifier("tous les lieux et tous les bâtiments sont effacés (Eraldur compris)", cles("Monde_Lieux/").length === 0 && cles("Monde_Batiment/").length === 0);
  verifier("PNJ : restent Thémès, Ilia, Doros et le camp de l'autre partie ; Hermia et Vieux Bran partent",
           JSON.stringify(cles("Monde_PNJ/")) === JSON.stringify(["PNJ_AUTRE", "PNJ_DOROS", "PNJ_ILIA", "PNJ_THEMES_P1", "PNJ_THEMES_P2"]), cles("Monde_PNJ/").join(" "));
  verifier("les PNJ gardés : plus de lieu, plus de souvenirs de cette partie (ceux d'une autre restent)", apres["Monde_PNJ/PNJ_ILIA"].ID_Lieu === "" && !("P1" in apres["Monde_PNJ/PNJ_THEMES_P1"].Memoires)
           && apres["Monde_PNJ/PNJ_THEMES_P1"].Memoires.P9 === "autre" && apres["Monde_PNJ/PNJ_ILIA"].Images_Camp.length === 1);
  const S = "Systeme_Parties/P1/";
  verifier("la partie : registre, souvenirs, RP privés (et leurs messages), discussions, conseil, mission, social, instances effacés",
           ["Decouvertes/", "Souvenirs/", "RP_Prives/", "Discussions/", "Conseil_Messages/", "Guilde/", "Missions_Terminees/", "Social/", "Instances/"].every(x => cles(S + x).length === 0));
  verifier("…les âmes et les liens des gardés restent, ceux d'Hermia partent ; la présence des joueurs reste",
           JSON.stringify(cles(S + "Ames/")) === JSON.stringify(["PNJ_ILIA", "PNJ_THEMES_P1"]) && JSON.stringify(cles(S + "Liens/")) === JSON.stringify(["PNJ_ILIA~PNJ_DOROS", "PNJ_THEMES_P1~H1"]) && cles(S + "Presence/").length === 1,
           cles(S + "Liens/").join(" "));
  const msgP1 = Object.entries(apres).filter(([k, v]) => k.startsWith("Messages_Chat/") && v.ID_Partie === "P1").map(([, v]) => v);
  verifier("le récit : un seul message, « Vous êtes au camp. » ; le chapitre et ses pages effacés ; ceux de l'autre partie restent",
           msgP1.length === 1 && msgP1[0].Texte === "Vous êtes au camp." && msgP1[0].Auteur_ID === "MJ" && !apres["Recits_Chapitres/C1"] && !apres["Recits_Textes/C1"]
           && !!apres["Messages_Chat/m3"] && !!apres["Recits_Chapitres/C2"] && !!apres["Recits_Textes/C2"]);
  const d = apres["Systeme_Parties/P1"];
  verifier("le groupe au camp : position du camp, plus de lieu, de mission ni de voyage", d.Lieu_Actuel === "" && d.Situation === "Dans la nature" && JSON.stringify(d.Position_Groupe) === JSON.stringify({ Region: 3, x: 0.5, y: 0.5 })
           && !("Mission_En_Cours" in d) && !("Voyage_Groupe" in d) && !("Analyse_Terrain" in d), JSON.stringify(d.Position_Groupe));
  verifier("l'expédition rentre (le chariot avec elle : 10 + 4 + 2 ressources) ; plus de repère ni de compte de l'éclaireur", !("Expedition" in d) && d.Camp.Provisions === 16 && d.Camp.Dernier_Retour && d.Camp.Dernier_Retour.Numero === 3
           && !("Lieux_Reperes" in d.Camp) && !("Eclaireur_Trouvailles" in d.Camp), String(d.Camp.Provisions));
  verifier("le camp garde ses membres et sa caisse ; seule Ilia suit encore ; le mot de passe est intact", JSON.stringify(Object.keys(d.Camp.Membres).sort()) === JSON.stringify(["H1", "PNJ_DOROS", "PNJ_ILIA", "PNJ_THEMES_P1"])
           && d.Camp.Caisse === 50 && JSON.stringify(d.Suiveurs) === JSON.stringify([{ id: "PNJ_ILIA" }]) && d.Mot_De_Passe === "MDP_SECRET_42");
  const inchanges = ["Systeme_Parties/P2", "Personnages/H1", "Carte_Livre/Zones", "Cartes_Regionales/3", "Monde_PNJ/PNJ_AUTRE", "Monde_PNJ/PNJ_THEMES_P2", "Monde_PNJ/PNJ_DOROS"];
  verifier("intacts : l'autre partie, les héros, les boîtes des régions et leurs descriptions", inchanges.every(k => JSON.stringify(apres[k]) === JSON.stringify(avant[k])), inchanges.filter(k => JSON.stringify(apres[k]) !== JSON.stringify(avant[k])).join(" "));
  const imgs = (await p.evaluate(() => window.__images)).map(u => u.replace(/^.*\/Ivalis\//, "").replace(".png", "")).sort();
  verifier("les images effacées : celles des fiches parties, jamais une image encore portée (Thémès, Ilia, Thorin, l'autre partie)",
           JSON.stringify(imgs) === JSON.stringify(["bran", "eraldur", "gue", "gue_calque", "hermia", "hermia_pion", "illus1", "scene1", "taverne"]), imgs.join(" "));
  verifier("la page : « C'est fait », recharger (pour tous les joueurs)", /C'est fait/.test(await p.textContent('#d')) && /Terminé : 3 lieu\(x\), 1 bâtiment\(s\), 2 PNJ/.test(await p.textContent('#grimoire-remise-journal')));
});

// =========================================================================
titre("5. LES GARDE-FOUS");
// =========================================================================
await section(async () => {
  const r = await p.evaluate(async () => {
    const M = window.REMISE_MONDE, out = {};
    try { await M.remettreAZero("P2"); out.autre = "passé"; } catch (e) { out.autre = e.message; }
    localStorage.removeItem("ivalis_DEV_MODE");
    try { await M.remettreAZero("P1"); out.dev = "passé"; } catch (e) { out.dev = e.message; }
    localStorage.setItem("ivalis_DEV_MODE", "on");
    window.combatRPActif = () => true;
    try { await M.remettreAZero("P1", { telechargerSauvegarde: () => {} }); out.combat = "passé"; } catch (e) { out.combat = e.message; }
    out.cle = [M.cleImage("https://res.cloudinary.com/x/image/upload/q_auto,f_auto/v12/PNJ/a.webp"), M.cleImage("https://res.cloudinary.com/x/image/upload/PNJ/a.png")];
    return out;
  });
  verifier("une autre partie que celle en cours : refusé", /Seule la partie en cours/.test(r.autre), r.autre);
  verifier("hors DEV : refusé", /mode DEV/.test(r.dev), r.dev);
  verifier("pendant un combat : refusé", /combat est en cours/.test(r.combat), r.combat);
  verifier("la même image, transformée ou non, est reconnue (q_auto,f_auto, version)", r.cle[0] === "PNJ/a" && r.cle[1] === "PNJ/a", JSON.stringify(r.cle));
  verifier("aucune erreur dans la page", erreurs.length === 0, erreurs.slice(0, 3).join(" | "));
});

await navigateur.close();
console.log(echecs === 0 ? "\nTOUS LES CONTRÔLES PASSENT" : `\n${echecs} CONTRÔLE(S) EN ÉCHEC`);
process.exit(echecs === 0 ? 0 : 1);
