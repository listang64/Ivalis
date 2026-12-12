// v544 — LA DOUBLE PAGE DE LA CARTE DU MONDE GARDE L'ANCIENNE TEXTURE.
// Nico : « les anciennes images de fond de page, remets-les uniquement pour la double page map global ».
//
// Ce banc joue la vraie page (index.html) dans Chromium.
// Lancer : node tests_monstres/corrections_v544.mjs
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



const fond = () => p.evaluate(() => {
  const essai = (classes) => { const d = document.createElement("div"); d.className = classes; d.style.cssText = "position:fixed;left:0;top:0;width:300px;height:400px";
    document.body.appendChild(d); const cs = getComputedStyle(d, "::before");
    const r = { image: cs.backgroundImage, taille: cs.backgroundSize, transform: cs.transform }; d.remove(); return r; };
  return {
    carteG: essai("page-grimoire page-papier gauche page-carte"), carteD: essai("page-grimoire page-papier droite page-carte"),
    pageG: essai("page-grimoire page-papier gauche page-vierge"), pageD: essai("page-grimoire page-papier droite page-vierge"),
    recitG: essai("page-papier gauche page-suite"), recitD: essai("page-papier droite page-suite"),
    regionG: essai("page-grimoire page-papier gauche page-region")
  };
});

titre("1. LA CARTE DU MONDE : LES NOUVELLES TEXTURES");
await section(async () => {
  const f = await fond();
  verifier("carte gauche sans miroir", f.carteG.image === f.pageG.image && f.carteG.transform === "none");
  verifier("carte droite sans miroir", f.carteD.image === f.pageD.image && f.carteD.transform === "none");
  verifier("récit seul avec motifs", f.recitG.image.includes("q_auto,f_auto/8BECB4B0") && f.recitD.image.includes("q_auto,f_auto/31ECBF7F"));
  verifier("mêmes dimensions (100 % 100 %)", f.carteG.taille === "100% 100%" && f.carteD.taille === "100% 100%");
  const vraie = await p.evaluate(() => [...document.querySelectorAll(".page-carte")].map(e => e.className));
  verifier("la double page de la carte est bien celle de pageCarte (grimoire.js)", /el\.className = `page-grimoire page-papier \$\{cote\} page-carte`;/.test(lire("grimoire.js")), JSON.stringify(vraie));
});

titre("2. LES AUTRES PAGES GARDENT LES NOUVELLES TEXTURES (v543)");
await section(async () => {
  const f = await fond();
  // (v568) Nico : « change les images […] des pages utilisées dans le livre » : les nouvelles textures.
  verifier("page gauche ordinaire : page_gauche, sans retournement", /v1797002681\/3A860DB7-C59A-466C-96F3-89BA5A8939C4_latm2f\.png/.test(f.pageG.image) && f.pageG.transform === "none", JSON.stringify(f.pageG));
  verifier("page droite ordinaire : page_droite", /v1797002685\/page_droite_v2_qvgmzt\.png/.test(f.pageD.image), JSON.stringify(f.pageD));
  verifier("les pages d'une région ne sont pas la carte du monde : nouvelle texture", /v1797002681\/3A860DB7-C59A-466C-96F3-89BA5A8939C4_latm2f\.png/.test(f.regionG.image), JSON.stringify(f.regionG));
});

titre("3. LIVRAISON");
await section(async () => {
  const html = lire("index.html");
  const v = (f) => Number((new RegExp(f.replace(/\./g, "\\.") + "\\?v=(\\d+)").exec(html) || [])[1]);
  verifier("grimoire.css a changé de version", v("grimoire.css") >= 39);
  const version = JSON.parse(lire("version.json")).version, trace = Number((/VERSION_IVALIS = (\d+);/.exec(lire("trace_combat.js")) || [])[1]);
  verifier("version 544 ou plus (version.json, trace_combat.js)", version >= 544 && trace >= 544, `${version} / ${trace}`);
});

verifier("aucune erreur de page", erreurs.length === 0, erreurs.slice(0, 3).join(" | "));
await b.close(); serveur.close();
console.log(`\n${echecs === 0 ? "TOUT EST VERT" : echecs + " ÉCHEC(S)"}`);
process.exit(echecs ? 1 : 0);
