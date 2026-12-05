// v542 — LE DESSIN DES ZONES DANS LES ENCARTS DU GRIMOIRE.
// Nico : « rajoute dans les encarts du grimoire le dessin des zones. »
// Chaque action à zone d'une technique a sa petite grille, comme l'éditeur de zone de la Forge :
// cases prises en rouge, le lanceur (⚔️) au centre, gris, ou rouge s'il est dans sa zone (un soin) — sauf à distance.
//
// Ce banc joue la vraie page (index.html) dans Chromium, avec une base Firestore en mémoire.
// Lancer : node tests_monstres/corrections_v542.mjs
import fs from 'fs';
import http from 'http';
import path from 'path';

const RACINE = process.env.IVALIS_RACINE || '/home/user/Ivalis';
let echecs = 0;
const verifier = (l, c, d = "") => { if (!c) echecs++; console.log(`  ${l.padEnd(84)} ${c ? "OK" : "ÉCHEC"} ${d}`); };
const titre = (t) => console.log("\n" + t);
const section = async (corps) => { try { await corps(); } catch (e) { verifier("la section a pu tourner", false, String(e && e.message || e).slice(0, 200)); } };
const lire = (f) => { try { return fs.readFileSync(path.join(RACINE, f), 'utf-8'); } catch (e) { return ""; } };

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json' };
const serveur = http.createServer((req, res) => {
  const chemin = path.join(RACINE, decodeURIComponent(req.url.split('?')[0]));
  if (!chemin.startsWith(RACINE) || !fs.existsSync(chemin) || fs.statSync(chemin).isDirectory()) { res.writeHead(404); res.end('non trouvé'); return; }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(chemin)] || 'text/plain' }); res.end(fs.readFileSync(chemin));
});
await new Promise(r => serveur.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${serveur.address().port}`;
const FAUX_APP = `export const initializeApp = () => ({}); export const getApp = () => ({});`;
// Firestore en mémoire : window.__docs { "Col/id": data } ; les écritures et les effacements y sont notés.
const FAUX_FIRESTORE = `
  export const initializeFirestore = () => ({}); export const getFirestore = () => ({});
  export const doc = (_db, ...s) => ({ chemin: s.join("/"), id: s[s.length - 1] });
  export const collection = (_db, ...c) => ({ col: c.join("/") });
  const docs = () => (window.__docs = window.__docs || {});
  const instantane = (chemin) => { const d = docs()[chemin]; return { id: chemin.split("/").pop(), exists: () => !!d, data: () => d ? JSON.parse(JSON.stringify(d)) : undefined }; };
  export const getDoc = async (ref) => instantane(ref.chemin);
  export const getDocs = async (q) => {
    const col = (q && (q.col || (q.a && q.a[0] && q.a[0].col))) || "";
    if (window.__echecLecture && col === window.__echecLecture) throw new Error("hors ligne");
    const liste = Object.keys(docs()).filter(c => c.startsWith(col + "/") && !c.slice(col.length + 1).includes("/")).map(instantane);
    return { docs: liste, empty: !liste.length, size: liste.length, forEach: (f) => liste.forEach(f) };
  };
  export const setDoc = async (ref, data) => { (window.__ecrits = window.__ecrits || []).push({ chemin: ref.chemin, data: JSON.parse(JSON.stringify(data)) }); docs()[ref.chemin] = JSON.parse(JSON.stringify(data)); };
  export const updateDoc = async (ref, data) => { docs()[ref.chemin] = Object.assign(docs()[ref.chemin] || {}, data); };
  export const deleteDoc = async (ref) => { (window.__effaces = window.__effaces || []).push(ref.chemin); delete docs()[ref.chemin]; };
  export const addDoc = async () => ({ id: "n" });
  export const deleteField = () => "x"; export class FieldPath { constructor(...s){this.s=s;} }
  export const arrayUnion = (...v) => v; export const arrayRemove = (...v) => v;
  export const increment = (n) => n; export const serverTimestamp = () => Date.now();
  export const onSnapshot = () => () => {};
  export const query = (...a) => ({ a, col: a[0] && a[0].col });
  export const where = (...a) => ({a}); export const orderBy = (...a) => ({a});
  export const limit = (...a) => ({a}); export const startAfter = (...a) => ({a}); export const documentId = () => "__id__";
  export const writeBatch = () => ({ update(){}, set(){}, delete(){}, commit: async()=>{} });
  export const runTransaction = async (_d, fn) => fn({ get: async()=>({exists:()=>true,data:()=>({})}), update(){}, set(){} });
  export const Timestamp = { now: () => Date.now() };
`;

const { chromium } = await import('/opt/node22/lib/node_modules/playwright/index.mjs');
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1194, height: 834 } });
await p.route('**', r => r.request().url().startsWith(base) ? r.continue() : r.abort());
await p.route('**/firebase-app.js', r => r.fulfill({ contentType: 'text/javascript', headers: {'Access-Control-Allow-Origin':'*'}, body: FAUX_APP }));
await p.route('**/firebase-firestore.js', r => r.fulfill({ contentType: 'text/javascript', headers: {'Access-Control-Allow-Origin':'*'}, body: FAUX_FIRESTORE }));
await p.route('**/firebase-auth.js', r => r.fulfill({ contentType: 'text/javascript', headers: {'Access-Control-Allow-Origin':'*'},
  body: `export const getAuth = () => ({}); export const onAuthStateChanged = () => () => {}; export const signOut = async () => {};
         export const signInWithEmailAndPassword = async () => ({}); export const createUserWithEmailAndPassword = async () => ({});
         export const sendPasswordResetEmail = async () => {}; export const setPersistence = async () => {}; export const browserLocalPersistence = {};
         export const GoogleAuthProvider = class {}; export const signInWithPopup = async () => ({}); export const sendEmailVerification = async () => {};` }));
const erreurs = []; p.on('pageerror', e => erreurs.push(e.message));
await p.goto(base + '/index.html'); await p.waitForTimeout(1800);


const EFFETS = {
  EFF_ATT_L: { Nom: "Attaque légère", Cout_PT: "2", Modificateur: "DEXTÉRITÉ", Type_Mecanique: "Action/Global", Type_Mecanique_2: "Physique", Valeur: 5, Pourcent_Base: 0, Pourcent_Max: 0, Tours: 0, Effet_Base: "Inflige 5 dégâts physiques." },
  EFF_ATT_MAG: { Nom: "Attaque Magique", Cout_PT: "2", Modificateur: "INTELLIGENCE", Type_Mecanique: "Action/Global", Type_Mecanique_2: "Magique", Valeur: 5, Pourcent_Base: 0, Pourcent_Max: 0, Tours: 0, Effet_Base: "Inflige 5 dégâts magiques." },
  EFF_SOIN_T: { Nom: "Soin", Cout_PT: "2", Modificateur: "SAGESSE", Type_Mecanique: "Action/Global", Type_Mecanique_2: "Magique", Valeur: 5, Pourcent_Base: 0, Pourcent_Max: 0, Tours: 0, Effet_Base: "Soigne 5 PV." },
  EFF_DIST_T: { Nom: "Distance", Cout_PT: "1", Modificateur: "AUCUN", Type_Mecanique: "Spatial", Type_Mecanique_2: "Aucun", Valeur: 1, Pourcent_Base: 0, Pourcent_Max: 0, Tours: 0, Effet_Base: "Portée +1." }
};
const carte = (id, Nom, Arme, actions) => [`Grimoire_Techniques/${id}`, { Nom, Arme, Element: "Aucun", Fatigue: 10, Initiative: 90, Onglet: "joueurs",
  Effets_Compiles: actions.map(a => ({ nom: EFFETS[a.baseEffetId].Nom, desc: EFFETS[a.baseEffetId].Effet_Base, isMod: false })),
  Composants: { actions: actions.map((a, i) => ({ idInst: "A" + i, count: 1, mods: {}, zoneHexes: [], baseDuree: 0, modsDuree: {}, ...a })) } }];
const GRIMOIRE = Object.fromEntries([
  carte("T_BALAYAGE", "Balayage", "Arme légère CAC", [{ baseEffetId: "EFF_ATT_L", zoneHexes: [{ q: 1, r: 0 }, { q: 1, r: -1 }] }]),
  carte("T_PLUIE", "Pluie lointaine", "Magie", [{ baseEffetId: "EFF_ATT_MAG", mods: { EFF_DIST_T: 1 }, zoneHexes: [{ q: 0, r: 0 }, { q: 1, r: 0 }, { q: 0, r: 1 }] }]),
  carte("T_VOLEE", "Volée", "Arme légère Distance", [{ baseEffetId: "EFF_ATT_L", zoneHexes: [{ q: 2, r: 0 }] }]),
  carte("T_AURA", "Aura apaisante", "Magie", [{ baseEffetId: "EFF_SOIN_T", zoneHexes: [{ q: 0, r: 0 }, { q: 0, r: -1 }] }]),
  carte("T_DOUBLE", "Coup double", "Arme légère CAC", [{ baseEffetId: "EFF_ATT_L", zoneHexes: [{ q: 1, r: 0 }] }, { baseEffetId: "EFF_SOIN_T", zoneHexes: [{ q: -1, r: 0 }] }]),
  carte("T_SEUL", "Coup sec", "Arme légère CAC", [{ baseEffetId: "EFF_ATT_L" }])
]);

await p.evaluate(({ EFFETS, GRIMOIRE }) => {
  window.jouerSonClic = () => {};
  window.EFFETS_BDD_CACHE = JSON.parse(JSON.stringify(EFFETS));
  window.completerEffetsDeSecours(window.EFFETS_BDD_CACHE);
  window.__docs = { ...JSON.parse(JSON.stringify(GRIMOIRE)) };
}, { EFFETS, GRIMOIRE });
await p.evaluate(() => window.GRIMOIRE_TECHNIQUES.ouvrir({ mode: "atelier" }));
await p.waitForTimeout(400);

// Pour chaque encart : ses dessins de zone (cases prises, lanceur, légende, position des cases prises).
const zones = (nom) => p.evaluate((nom) => {
  const art = [...document.querySelectorAll("#modale-grimoire-techniques .gt-technique")].find(a => a.querySelector(".gt-technique-nom").textContent.trim() === nom);
  if (!art) return null;
  const centre = (pg) => { const pts = pg.getAttribute("points").split(" ").map(c => c.split(",").map(Number));
    return [pts.reduce((s, c) => s + c[0], 0) / 6, pts.reduce((s, c) => s + c[1], 0) / 6]; };
  return [...art.querySelectorAll(".gt-zone")].map(f => {
    const svg = f.querySelector("svg"), pgs = [...svg.querySelectorAll("polygon")];
    const vb = svg.getAttribute("viewBox").split(" ").map(Number);
    const milieu = pgs.find(pg => { const [x, y] = centre(pg); return Math.abs(x - vb[2] / 2) < 0.5 && Math.abs(y - vb[3] / 2) < 0.5; });
    const [mx, my] = centre(milieu);
    return {
      cases: pgs.length,
      prises: pgs.filter(pg => pg.dataset.zone === "1").map(pg => { const [x, y] = centre(pg); return [Math.round((x - mx) / 15 * 10) / 10, Math.round((y - my) * 10) / 10]; }),
      milieu: milieu.getAttribute("fill"),
      lanceur: /⚔️/.test(svg.textContent),
      legende: (f.querySelector("figcaption") || {}).textContent || "",
      largeur: svg.getBoundingClientRect().width
    };
  });
}, nom);

// (v543) Le dessin de la zone est celui de l'aperçu de la Forge (dessinZoneCarte : les cases prises seulement) :
// la grille complète que vérifient les sections 1 à 4 n'existe plus — corrections_v543.mjs prend le relais.
const grilleV542 = !/dessinZoneCarte/.test(lire("grimoire_techniques.js"));
if (!grilleV542) console.log("\n(v543 : le dessin des zones est celui de l'aperçu de la Forge — sections 1 à 4 vérifiées par corrections_v543.mjs)");
titre("1. UNE ZONE AU CORPS-À-CORPS : LES CASES PRISES ET LE LANCEUR");
if (grilleV542) await section(async () => {
  const z = await zones("Balayage");
  verifier("un dessin, la grille de l'éditeur de zone (19 cases)", z && z.length === 1 && z[0].cases === 19, JSON.stringify(z));
  verifier("2 cases prises, aux places de (1,0) et (1,-1)", z[0].prises.length === 2 && z[0].prises.every(([dq]) => dq === 1)
    && z[0].prises.some(([, dy]) => Math.abs(dy - 8.7) < 0.2) && z[0].prises.some(([, dy]) => Math.abs(dy + 8.7) < 0.2), JSON.stringify(z[0].prises));
  verifier("le lanceur au centre : gris, ⚔️", z[0].milieu === "gray" && z[0].lanceur);
  verifier("la légende nomme l'action", z[0].legende === "Attaque légère", z[0].legende);
  verifier("un petit dessin (moins de 120 px de large)", z[0].largeur > 40 && z[0].largeur < 120, String(z[0].largeur));
});

titre("2. À DISTANCE : PAS DE LANCEUR AU CENTRE");
if (grilleV542) await section(async () => {
  const pluie = await zones("Pluie lointaine");
  verifier("Distance sur l'action : 3 cases prises, le centre compris, sans ⚔️", pluie.length === 1 && pluie[0].prises.length === 3 && !pluie[0].lanceur && pluie[0].milieu !== "gray", JSON.stringify(pluie));
  const volee = await zones("Volée");
  verifier("arme à distance : la case (2,0), sans ⚔️", volee.length === 1 && volee[0].prises.length === 1 && volee[0].prises[0][0] === 2 && !volee[0].lanceur, JSON.stringify(volee));
});

titre("3. LE LANCEUR DANS SA PROPRE ZONE (UN SOIN)");
if (grilleV542) await section(async () => {
  const z = await zones("Aura apaisante");
  verifier("le centre est pris (rouge) et garde ⚔️, comme dans la Forge", z.length === 1 && z[0].prises.length === 2 && z[0].prises.some(([dq, dy]) => dq === 0 && dy === 0) && z[0].lanceur && z[0].milieu !== "gray", JSON.stringify(z));
});

titre("4. PLUSIEURS ACTIONS À ZONE, ET AUCUNE");
if (grilleV542) await section(async () => {
  const z = await zones("Coup double");
  verifier("un dessin par action à zone, chacun légendé", z.length === 2 && z[0].legende === "Attaque légère" && z[1].legende === "Soin"
    && z[0].prises[0][0] === 1 && z[1].prises[0][0] === -1, JSON.stringify(z));
  const seul = await zones("Coup sec");
  verifier("sans zone : pas de dessin", Array.isArray(seul) && seul.length === 0);
});

titre("5. LIVRAISON");
await section(async () => {
  const html = lire("index.html");
  const v = (f) => Number((new RegExp(f.replace(/\./g, "\\.") + "\\?v=(\\d+)").exec(html) || [])[1]);
  verifier("grimoire_techniques.js et .css ont changé de version", v("grimoire_techniques.js") >= 2 && v("grimoire_techniques.css") >= 2);
  const version = JSON.parse(lire("version.json")).version, trace = Number((/VERSION_IVALIS = (\d+);/.exec(lire("trace_combat.js")) || [])[1]);
  verifier("version 542 ou plus (version.json, trace_combat.js)", version >= 542 && trace >= 542, `${version} / ${trace}`);
});

verifier("aucune erreur de page", erreurs.length === 0, erreurs.slice(0, 3).join(" | "));
await b.close(); serveur.close();
console.log(`\n${echecs === 0 ? "TOUT EST VERT" : echecs + " ÉCHEC(S)"}`);
process.exit(echecs ? 1 : 0);
