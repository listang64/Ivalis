// v524 — LES NOUVELLES RÈGLES DE L'EXPÉDITION ET DU PERSONNAGE : chacun joue son héros principal (il prend sa place tout
// seul) ; un joueur seul connecté remplit les trois places (le + y met un PNJ du camp) avant de partir ; au plus 3 PNJ dans
// l'expédition ; un seul personnage créé par joueur (le nouveau efface l'ancien : « Remplacer son personnage ») ; plus de
// « Recruter un mercenaire » dans la gestion, plus de « Revenir au camp » dans l'expédition.
// Lancer : node tests_monstres/corrections_v524.mjs
import fs from 'fs';
import http from 'http';
import path from 'path';

const RACINE = process.env.IVALIS_RACINE || '/home/user/Ivalis';
let echecs = 0;
const verifier = (l, c, d = "") => { if (!c) echecs++; console.log(`  ${l.padEnd(76)} ${c ? "OK" : "ÉCHEC"} ${d}`); };
const titre = (t) => console.log("\n" + t);
const section = async (corps) => { try { await corps(); } catch (e) { verifier("la section a pu tourner", false, String(e && e.message || e).slice(0, 160)); } };
const lire = (f) => { try { return fs.readFileSync(path.join(RACINE, f), 'utf-8'); } catch (e) { return ""; } };

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.jpg': 'image/jpeg' };
const serveur = http.createServer((req, res) => {
  const chemin = path.join(RACINE, decodeURIComponent(req.url.split('?')[0]));
  if (!chemin.startsWith(RACINE) || !fs.existsSync(chemin) || fs.statSync(chemin).isDirectory()) { res.writeHead(404); res.end('non trouvé'); return; }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(chemin)] || 'text/plain' }); res.end(fs.readFileSync(chemin));
});
await new Promise(r => serveur.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${serveur.address().port}`;
const FAUX_APP = `export const initializeApp = () => ({}); export const getApp = () => ({});`;
// Firestore en mémoire : les écritures (setDoc, updateDoc aux chemins pointés,
// deleteField, les lots, les transactions) changent window.__docs, et toute
// écriture de la partie revient au jeu comme l'écoute la lui donnerait.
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
    (window.__journal = window.__journal || []).push({ chemin, mode, data: JSON.parse(JSON.stringify(data, (k, v) => v && v.__supprimer ? "<supprimé>" : v)) });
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
      .map(([k, v]) => ({ id: k.split("/").pop(), ref: { chemin: k }, data: () => cloner(v) }))
      .sort((a, b) => (a.data().Timestamp || 0) - (b.data().Timestamp || 0));
    return { forEach: (f) => liste.forEach(f), docs: liste, empty: liste.length === 0, size: liste.length };
  };
  export const setDoc = async (ref, data, options) => { ecrire(ref.chemin, data, options && options.merge ? "merge" : "set"); (window.__ecrits = window.__ecrits || []).push({ chemin: ref.chemin, data: JSON.parse(JSON.stringify(data)), options }); };
  export const updateDoc = async (ref, data) => { ecrire(ref.chemin, data, "update"); (window.__majs = window.__majs || []).push({ chemin: ref.chemin, data: JSON.parse(JSON.stringify(data, (k, v) => v && v.__supprimer ? "<supprimé>" : v)) }); };
  export const deleteDoc = async (ref) => { delete docs()[ref.chemin]; (window.__suppressions = window.__suppressions || []).push(ref.chemin); };
  let n = 0;
  export const addDoc = async (c, data) => { const id = "m" + (++n) + "_" + Date.now(); docs()[c.col + "/" + id] = cloner(data); (window.__ajouts = window.__ajouts || []).push({ col: c.col, id, data: cloner(data) }); return { id }; };
  export const deleteField = () => SUPPR; export class FieldPath { constructor(...s){this.s=s;} }
  export const arrayUnion = (...v) => v; export const arrayRemove = (...v) => v;
  export const increment = (k) => k; export const serverTimestamp = () => Date.now();
  export const onSnapshot = () => () => {};
  export const writeBatch = () => { const ops = []; return { set(r, d, o){ ops.push(() => ecrire(r.chemin, d, o && o.merge ? "merge" : "set")); }, update(r, d){ ops.push(() => ecrire(r.chemin, d, "update")); },
    delete(r){ ops.push(() => { delete docs()[r.chemin]; (window.__suppressions = window.__suppressions || []).push(r.chemin); }); }, commit: async () => { ops.forEach(f => f()); } }; };
  export const runTransaction = async (_d, fn) => {
    window.__transactions = (window.__transactions || 0) + 1;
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




const CP = await import(path.join(RACINE, 'camp_pur.js'));

titre("1. LES RÈGLES (camp_pur.js)");
await section(async () => {
  const camp = { Membres: { PNJ_THEMES_P1: { Type: "pnj", Nom: "Thémès" }, PNJ_A: { Type: "pnj", Nom: "A" }, PNJ_B: { Type: "pnj", Nom: "B" }, PNJ_C: { Type: "pnj", Nom: "C" }, PNJ_D: { Type: "pnj", Nom: "D" }, H1: { Type: "heros", Joueur: "J1" } } };
  const exp = (pl, s = []) => ({ Montee: true, En_Cours: false, Emplacements: pl, Suiveurs: s });
  const H = { Perso: "H1", Joueur: "J1" }, P = (id) => ({ Perso: id, Joueur: "J1", Pnj: true });
  verifier("un PNJ à une place : refusé à plusieurs joueurs connectés, permis à un joueur seul", /seul/.test(CP.peutPlacerPnj(exp([H, null, null]), camp, 1, "PNJ_A", false)) && CP.peutPlacerPnj(exp([H, null, null]), camp, 1, "PNJ_A", true) === "");
  verifier("…ni Thémès, ni un PNJ qui part déjà", CP.peutPlacerPnj(exp([H, null, null]), camp, 1, "PNJ_THEMES_P1", true) !== "" && CP.peutPlacerPnj(exp([H, null, null], ["PNJ_A"]), camp, 1, "PNJ_A", true) !== "");
  verifier("au plus 3 PNJ (places et suiveurs comprises)", CP.pnjEnExpedition(exp([H, P("PNJ_A"), P("PNJ_B")], ["PNJ_C"])) === 3
    && /3 PNJ/.test(CP.peutEmmener(exp([H, P("PNJ_A"), P("PNJ_B")], ["PNJ_C"]), camp, "PNJ_D")) && CP.peutEmmener(exp([H, null, null], ["PNJ_A", "PNJ_B"]), camp, "PNJ_C") === ""
    && /3 PNJ/.test(CP.peutEmmener(exp([H, null, null], ["PNJ_A", "PNJ_B", "PNJ_C"]), camp, "PNJ_D")) && /3 PNJ/.test(CP.peutPlacerPnj(exp([H, null, P("PNJ_A")], ["PNJ_B", "PNJ_C"]), camp, 1, "PNJ_D", true)));
  verifier("le héros principal d'un joueur connecté prend la première place libre, une seule fois", CP.placeAutoDuHeros(exp([null, null, null]), "J1", "H1") === 0
    && CP.placeAutoDuHeros(exp([P("PNJ_A"), null, null]), "J1", "H1") === 1 && CP.placeAutoDuHeros(exp([null, H, null]), "J1", "H1") === -1 && CP.placeAutoDuHeros({ ...exp([null, null, null]), En_Cours: true }, "J1", "H1") === -1);
  const d = (pl) => ({ Camp: { ...camp, Position: { x: 0.5, y: 0.5, Region: 1 }, Intendant: "PNJ_D" }, Position_Groupe: { x: 0.5, y: 0.5, Region: 1 }, Expedition: exp(pl) });
  verifier("seul connecté : pas de départ avant les trois places remplies", /trois places/.test(CP.refusDepartDuCamp(d([H, P("PNJ_A"), null]), 0.06, { seul: true })) && CP.refusDepartDuCamp(d([H, P("PNJ_A"), P("PNJ_B")]), 0.06, { seul: true }) === "");
  verifier("…à plusieurs, une place prise suffit", CP.refusDepartDuCamp(d([H, null, null]), 0.06, { seul: false }) === "");
});

titre("2. LA GESTION ET LA PAGE DE L'EXPÉDITION ; LE BOUTON DES MEMBRES");
await section(async () => {
  const g = lire("grimoire_gestion.js"), gr = lire("grimoire_groupe.js"), m = lire("grimoire_membres.js");
  verifier("plus de « Recruter un mercenaire » dans la gestion du camp", !/>Recruter un mercenaire/.test(g) && !/data-gc="acheter"/.test(g));
  verifier("plus de « Revenir au camp » dans les feuilles de l'expédition", !/Revenir au camp/.test(gr) && !/data-gp="camp"/.test(gr));
  verifier("plus de héros de compagnons absents à emmener", !/herosDesAbsents|absents-place/.test(gr) && !/herosDesAbsents/.test(lire("expedition.js")));
  verifier("« Remplacer son personnage » (au lieu de « Créer un personnage »), qui prévient que l'ancien sera effacé", />Remplacer son personnage \(DEV\)</.test(m) && /sera effacé/.test(m) && !/Créer un personnage \(DEV\)/.test(m));
});

const { chromium } = await import('/opt/node22/lib/node_modules/playwright/index.mjs');
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1194, height: 834 } });
await p.route('**', r => r.request().url().startsWith(base) ? r.continue() : r.abort());
await p.route('**/firebase-app.js', r => r.fulfill({ contentType: 'text/javascript', headers: {'Access-Control-Allow-Origin':'*'}, body: FAUX_APP }));
await p.route('**/firebase-firestore.js', r => r.fulfill({ contentType: 'text/javascript', headers: {'Access-Control-Allow-Origin':'*'}, body: FAUX_FIRESTORE }));
const erreurs = []; p.on('pageerror', e => erreurs.push(e.message));
await p.goto(base + '/index.html'); await p.waitForTimeout(1500);
const preparer = (connectes) => p.evaluate((connectes) => {
  window.alert = () => {}; window.confirm = () => true; localStorage.setItem("ID_JOUEUR_COURANT", "J1");
  window.__docs = window.__docs || {}; window.ID_PARTIE_COURANTE = "P1";
  const camp = { Position: { Region: 7, x: 0.5, y: 0.5 }, Intendant: "PNJ_C", Membres: { PNJ_THEMES_P1: { Type: "pnj", Nom: "Thémès" }, PNJ_A: { Type: "pnj", Nom: "Ara" }, PNJ_B: { Type: "pnj", Nom: "Bek" }, PNJ_C: { Type: "pnj", Nom: "Cyr" },
    H1: { Type: "heros", Joueur: "J1" }, H2: { Type: "heros", Joueur: "J2" } } };
  window.__docs["Systeme_Parties/P1"] = { Camp: camp, Expedition: { Numero: 1, Montee: true, En_Cours: false, Emplacements: [null, null, null], Suiveurs: [] }, Heros_Principaux: { J1: "H1", J2: "H2" }, Position_Groupe: { Region: 7, x: 0.5, y: 0.5 } };
  window.PARTIE_DATA = window.__docs["Systeme_Parties/P1"]; window.appliquerCampDeLaPartie(window.PARTIE_DATA);
  window.PERSOS_JOUEURS_PARTIE = [{ idPersonnage: "H1", idJoueur: "J1", prenom: "Thorin", statut: "Vivant", creeLe: 1 }, { idPersonnage: "H2", idJoueur: "J2", prenom: "Lyra", statut: "Vivant", creeLe: 1 }];
  ["A", "B", "C"].forEach(n => { window.__docs["Monde_PNJ/PNJ_" + n] = { Nom_PNJ: n, Statut: "Vivant", Classe: "Guerrier", Caracs: { force: 12 } }; });
  window.CAMP.joueursConnectes = async () => new Set(connectes);
}, connectes);
const exp = () => p.evaluate(() => JSON.parse(JSON.stringify(window.__docs["Systeme_Parties/P1"].Expedition)));

titre("3. DANS LA PARTIE : LA PLACE DU HÉROS, LES PNJ D'UN JOUEUR SEUL, LE DÉPART");
await section(async () => {
  await preparer(["J1", "J2"]);
  await p.evaluate(async () => { await window.EXPEDITION.relireSeul(); await window.EXPEDITION.placerSonHeros(); });
  let e = await exp();
  verifier("connecté, son héros principal prend sa place tout seul", e.Emplacements[0] && e.Emplacements[0].Perso === "H1" && !e.Emplacements[0].Pnj, JSON.stringify(e.Emplacements));
  const refus = await p.evaluate(() => window.EXPEDITION.prendrePlace(1, "PNJ_A"));
  /* (v536) Nico : « connecté avec mon frère, il reste un slot de dispo, je ne peux pas rajouter de PNJ » : à deux, la place
     que personne n'occupera peut prendre un PNJ du camp (corrections_v536). */
  verifier("(v536) à deux joueurs connectés, un PNJ du camp peut prendre la place qui restera libre", !/seul/.test(refus), refus);
  await p.evaluate(() => window.EXPEDITION.quitterPlace && window.EXPEDITION.quitterPlace(1));
  const laisser = await p.evaluate(() => window.EXPEDITION.quitterPlace(0));
  verifier("son héros principal part d'office (pas de « laisser la place »)", /d'office/.test(laisser), laisser);
  await preparer(["J1"]);
  await p.evaluate(async () => { window.__docs["Systeme_Parties/P1"].Expedition.Emplacements = [{ Perso: "H1", Joueur: "J1" }, null, null]; await window.EXPEDITION.relireSeul(); });
  const r1 = await p.evaluate(() => window.EXPEDITION.prendrePlace(1, "PNJ_A"));
  e = await exp();
  const fiche = await p.evaluate(() => (window.__docs["Personnages/PNJ_A"] || {}).ID_Joueur);
  verifier("seul connecté : le + met un PNJ du camp à une place ; c'est lui qui le joue", r1 === "" && e.Emplacements[1] && e.Emplacements[1].Perso === "PNJ_A" && e.Emplacements[1].Pnj && e.Emplacements[1].Joueur === "J1" && fiche === "J1", r1 + " " + JSON.stringify(e.Emplacements) + " " + fiche);
  const depart = await p.evaluate(() => window.EXPEDITION.refusDepart());
  verifier("…et il ne part pas tant que les trois places ne sont pas remplies", /trois places/.test(depart), depart);
  const r2 = await p.evaluate(() => window.EXPEDITION.prendrePlace(2, "PNJ_B"));
  const depart2 = await p.evaluate(() => window.EXPEDITION.refusDepart());
  verifier("…trois places remplies : il peut partir", r2 === "" && depart2 === "", r2 + " / " + depart2);
  const s1 = await p.evaluate(() => window.EXPEDITION.emmener("PNJ_C"));
  const s2 = await p.evaluate(async () => { window.__docs["Monde_PNJ/PNJ_D"] = { Nom_PNJ: "D", Statut: "Vivant" }; window.__docs["Systeme_Parties/P1"].Camp.Membres.PNJ_D = { Type: "pnj", Nom: "Dan" }; return window.EXPEDITION.emmener("PNJ_D"); });
  verifier("au plus 3 PNJ : deux à des places, un seul suiveur de plus", s1 === "" && /3 PNJ/.test(s2), s1 + " / " + s2);
});

titre("4. UN SEUL PERSONNAGE CRÉÉ : LE NOUVEAU REMPLACE L'ANCIEN");
await section(async () => {
  await preparer(["J1"]);
  const r = await p.evaluate(async () => {
    window.__docs["Personnages/H1"] = { ID_Partie: "P1", ID_Joueur: "J1", Prenom_Personnage: "Thorin" };
    window.__docs["Personnages/H2"] = { ID_Partie: "P1", ID_Joueur: "J2", Prenom_Personnage: "Lyra" };
    window.__docs["Personnages/PNJ_A"] = { ID_Partie: "P1", ID_Joueur: "J1", Libre_Pour_Tous: true };
    window.PERSOS_JOUEURS_PARTIE.push({ idPersonnage: "PNJ_A", idJoueur: "J1", librePourTous: true, statut: "Vivant" }, { idPersonnage: "NEUF", idJoueur: "J1", statut: "Vivant", creeLe: 9 });
    const partis = await window.remplacerAnciensPersonnages("J1", "NEUF", "P1");
    const d = window.__docs;
    return { partis, h1: !!d["Personnages/H1"], h2: !!d["Personnages/H2"], pnj: !!d["Personnages/PNJ_A"], principal: d["Systeme_Parties/P1"].Heros_Principaux.J1, membre: !!d["Systeme_Parties/P1"].Camp.Membres.H1 };
  });
  verifier("l'ancien personnage du joueur effacé (fiche, place au camp) ; le nouveau est son héros principal", r.partis.join() === "H1" && !r.h1 && !r.membre && r.principal === "NEUF", JSON.stringify(r));
  verifier("…ceux des autres joueurs et les PNJ du camp ne bougent pas", r.h2 && r.pnj, JSON.stringify(r));
  const recrue = await p.evaluate(async () => {
    window.__docs["Personnages/H2"] = { ID_Partie: "P1", ID_Joueur: "J2" };
    window.__docs["Systeme_Parties/P1"].Camp.Recrutement_En_Cours = { Par: "J2", Le: 1 };
    window.PARTIE_DATA = window.__docs["Systeme_Parties/P1"];
    const partis = await window.remplacerAnciensPersonnages("J2", "RECRUE", "P1");
    return { partis, h2: !!window.__docs["Personnages/H2"] };
  });
  verifier("la recrue du clan (créée pour le groupe) n'efface rien", recrue.partis.length === 0 && recrue.h2, JSON.stringify(recrue));
  verifier("à la fin d'une création, le remplacement est appelé (app.js)", /if \(estNouveau && donnees\.idPartie && donnees\.idJoueur\) \{\s*try \{ await remplacerAnciensPersonnages\(donnees\.idJoueur, idPersonnage, donnees\.idPartie\); \}/.test(lire("app.js")));
});
verifier("aucune erreur de page", !erreurs.length, erreurs.join(" | ").slice(0, 300));

await b.close(); serveur.close();
console.log(echecs ? `\n❌ ${echecs} échec(s)` : "\n✅ Tous les contrôles passent.");
process.exit(echecs ? 1 : 0);
