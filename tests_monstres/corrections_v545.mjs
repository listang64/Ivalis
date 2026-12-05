// v545 — LA PLIURE DU LIVRE UN PEU PLUS SOMBRE.
// Nico : « en dessous des pages actives j'ai l'impression d'avoir encore en trompe-l'œil des vieilles pages
// jaunes de l'ancien skin. Tu confirmes ou c'est l'image du livre du dessous ? Assombris aussi légèrement la
// fente du milieu du livre. »
// (Vérifié : ce sont les pages peintes dans l'image du livre, images/grimoire/livre_ouvert.webp — pas l'ancienne
// texture, que plus aucune page n'utilise hors carte du monde.)
//
// Ce banc joue la vraie page (index.html) dans Chromium.
// Lancer : node tests_monstres/corrections_v545.mjs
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




// Une page posée sur un papier uni : la luminosité de sa pliure, et loin d'elle.
const mesure = () => p.evaluate(() => new Promise(fin => {
  const fondPapier = "rgb(214, 190, 146)";
  const boite = document.createElement("div");
  boite.style.cssText = `position:fixed;left:0;top:0;width:800px;height:400px;z-index:99999;background:${fondPapier};display:flex`;
  boite.innerHTML = `<div class="page-grimoire page-papier gauche page-essai" style="position:relative;width:400px;height:400px"></div>
                     <div class="page-grimoire page-papier droite page-essai" style="position:relative;width:400px;height:400px"></div>`;
  document.body.appendChild(boite);
  const st = document.createElement("style"); st.textContent = ".page-essai::before{background:none !important}"; document.head.appendChild(st);
  const g = getComputedStyle(boite.children[0], "::after").backgroundImage, d = getComputedStyle(boite.children[1], "::after").backgroundImage;
  requestAnimationFrame(() => requestAnimationFrame(() => fin({ g, d })));
}));

titre("1. LA PLIURE : UN PEU PLUS SOMBRE, SANS TOUCHER AU RESTE DE LA PAGE");
await section(async () => {
  const r = await mesure();
  const alphas = (t) => [...t.matchAll(/rgba\([^)]*,\s*([\d.]+)\)/g)].map(m => Number(m[1]));
  verifier("page gauche : paliers 0,84 / 0,62 / 0,42 / 0,25 / 0,1 / 0 (au lieu de 0,72 / 0,52 / 0,34 / 0,2 / 0,08)", JSON.stringify(alphas(r.g)) === JSON.stringify([0.84, 0.62, 0.42, 0.25, 0.1, 0]), JSON.stringify(alphas(r.g)));
  verifier("page droite : les mêmes paliers", JSON.stringify(alphas(r.d)) === JSON.stringify([0.84, 0.62, 0.42, 0.25, 0.1, 0]), JSON.stringify(alphas(r.d)));
  verifier("l'ombre part toujours du dos (à droite de la page gauche, à gauche de la page droite)", /to left/.test(r.g) || /270deg/.test(r.g), r.g.slice(0, 40));
  const png = await p.screenshot({ clip: { x: 0, y: 0, width: 800, height: 400 } });
  const lum = await p.evaluate(async (b64) => {
    const img = new Image(); img.src = "data:image/png;base64," + b64; await img.decode();
    const c = document.createElement("canvas"); c.width = img.width; c.height = img.height; const x = c.getContext("2d"); x.drawImage(img, 0, 0);
    const L = (px) => { const d = x.getImageData(px, 200, 1, 1).data; return 0.299 * d[0] + 0.587 * d[1] + 0.114 * d[2]; };
    return { creuxG: L(399), creuxD: L(401), a20: L(420), loin: L(650), papier: L(100) };
  }, png.toString("base64"));
  verifier("le creux de la pliure est sombre (bien plus que le papier)", lum.creuxG < 70 && lum.creuxD < 70 && lum.papier > 180, JSON.stringify(lum));
  verifier("la lumière revient : à 20 px plus clair qu'au creux, au-delà de 40 % de la page rien ne change", lum.a20 > lum.creuxD + 20 && Math.abs(lum.loin - lum.papier) < 2, JSON.stringify(lum));
  await p.evaluate(() => document.querySelectorAll(".page-essai").forEach(e => e.parentElement.remove()));
});

titre("2. LIVRAISON");
await section(async () => {
  const html = lire("index.html");
  const v = (f) => Number((new RegExp(f.replace(/\./g, "\\.") + "\\?v=(\\d+)").exec(html) || [])[1]);
  verifier("grimoire.css a changé de version", v("grimoire.css") >= 40);
  const version = JSON.parse(lire("version.json")).version, trace = Number((/VERSION_IVALIS = (\d+);/.exec(lire("trace_combat.js")) || [])[1]);
  verifier("version 545 ou plus (version.json, trace_combat.js)", version >= 545 && trace >= 545, `${version} / ${trace}`);
});

verifier("aucune erreur de page", erreurs.length === 0, erreurs.slice(0, 3).join(" | "));
await b.close(); serveur.close();
console.log(`\n${echecs === 0 ? "TOUT EST VERT" : echecs + " ÉCHEC(S)"}`);
process.exit(echecs ? 1 : 0);
