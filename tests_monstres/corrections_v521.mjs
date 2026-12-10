// v521 — LE CAMP : ses images se chargent en fond dès la partie chargée (plus de couches qui apparaissent sous les yeux) ;
// le prompt des avatars (hachures grossières comme le décor, encre soutenue, aucune couleur) ; le bouton DEV ne refait
// plus que les deux avatars de Thémès.
// Lancer : node tests_monstres/corrections_v521.mjs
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




titre("1. LES IMAGES DU CAMP : COMPRESSÉES, ET CHARGÉES EN FOND");
await section(async () => {
  const cs = lire("camp_scene.js"), cj = lire("camp.js");
  const couches = (cs.match(/export const COUCHES = \[([\s\S]*?)\];/) || [])[1] || "";
  verifier("les six couches du camp et les boutons : q_auto,f_auto", (couches.match(/IMAGES\.url\("img:[^"]+"\)/g) || []).length === 6 && /const imageBouton = [^\n]*IMAGES\.url\([^\n]*, 600\)/.test(cs)); // (v566) le service des images : la règle standard est q_auto,f_auto
  verifier("le noir attend les images jusqu'à 8 s (au lieu de 3)", /ATTENTE_IMAGES_MAX = 8000/.test(cs));
  verifier("camp.js lance le chargement en fond quand la partie a un camp", /prechargerEnFond\(\)/.test(cj) && /export async function prechargerEnFond/.test(cs));
});

const { chromium } = await import('/opt/node22/lib/node_modules/playwright/index.mjs');
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1194, height: 834 } });
const demandees = [];
p.on('request', r => { if (/res\.cloudinary\.com|https:\/\/img\//.test(r.url())) demandees.push(r.url()); });
await p.route('**', r => r.request().url().startsWith(base) ? r.continue() : r.abort());
await p.route('**/firebase-app.js', r => r.fulfill({ contentType: 'text/javascript', headers: {'Access-Control-Allow-Origin':'*'}, body: FAUX_APP }));
await p.route('**/firebase-firestore.js', r => r.fulfill({ contentType: 'text/javascript', headers: {'Access-Control-Allow-Origin':'*'}, body: FAUX_FIRESTORE }));
const erreurs = []; p.on('pageerror', e => erreurs.push(e.message));
await p.goto(base + '/index.html'); await p.waitForTimeout(1500);
await p.evaluate(() => {
  window.jouerSonClic = () => {}; window.alert = () => {}; window.confirm = () => true;
  localStorage.setItem("ID_JOUEUR_COURANT", "J1"); localStorage.setItem("ivalis_DEV_MODE", "on");
  window.__docs = window.__docs || {}; window.ID_PARTIE_COURANTE = "P1";
  const camp = { Position: { Region: 7, x: 0.5, y: 0.5 }, Membres: { PNJ_THEMES_P1: { Type: "pnj", Nom: "Thémès" }, PNJ_ARA: { Type: "pnj", Nom: "Ara" }, PNJ_BEK: { Type: "pnj", Nom: "Bek" } } };
  window.__docs["Systeme_Parties/P1"] = { Camp: camp };
  window.PARTIE_DATA = window.__docs["Systeme_Parties/P1"]; window.appliquerCampDeLaPartie(window.PARTIE_DATA);
  window.PERSOS_JOUEURS_PARTIE = [];
  ["THEMES_P1", "ARA", "BEK"].forEach(n => { window.__docs["Monde_PNJ/PNJ_" + n] = { Nom_PNJ: n === "THEMES_P1" ? "Thémès" : n, Statut: "Vivant", URL_Cloudinary: `https://img/${n}.png`,
    Images_Camp: [{ url: `https://img/vieux_${n}.png`, pose: "x" }, { url: `https://img/vieux2_${n}.png`, pose: "y" }] }; });
});

titre("2. LE CHARGEMENT EN FOND, UNE FOIS PAR PARTIE");
await section(async () => {
  const r = await p.evaluate(async () => ({ un: await window.CAMP_SCENE.prechargerEnFond(), deux: await window.CAMP_SCENE.prechargerEnFond(), ouvert: window.CAMP_SCENE.ouvert() }));
  const couches = await p.evaluate(() => window.CAMP_SCENE.COUCHES);
  const avatars = ["THEMES_P1", "ARA", "BEK"].flatMap(n => [`vieux_${n}`, `vieux2_${n}`]);
  verifier("sans ouvrir le camp : ses couches et les deux images de chaque membre demandées au navigateur", r.un && !r.ouvert && couches.every(c => demandees.includes(c)) && avatars.every(a => demandees.some(u => u.includes(a))), JSON.stringify(r) + " " + demandees.length);
  verifier("…une seule fois par partie", r.deux === false);
});

titre("3. LE PROMPT DES AVATARS : LE TRAIT DU DÉCOR, L'ENCRE SOUTENUE, AUCUNE COULEUR");
await section(async () => {
  const pr = await p.evaluate(() => window.CAMP_AVATARS.promptImageCamp("Ara", "porter du bois", true, "", "", "de face"));
  verifier("des hachures larges, espacées et bien visibles ; pas d'ombrage fin ni de micro-détails ; un dessin simplifié",
    /hachures parallèles ou croisées LARGES, ESPACÉES ET BIEN VISIBLES/.test(pr) && /Pas d'ombrage fin/.test(pr) && /SIMPLIFIÉ/.test(pr) && /PRIORITAIRE SUR LE DÉTAIL DU STYLE/.test(pr));
  verifier("aussi foncé que le décor, jamais pâle ; les clairs en beige de parchemin, jamais blancs", /jamais pâle, délavé ou grisé/.test(pr) && /jamais du blanc/.test(pr));
  verifier("strictement monochrome : aucune couleur, même si la référence en a", /STRICTEMENT MONOCHROME/.test(pr) && /ni rose, ni violet, ni bleu, ni vert, ni rouge, ni or/.test(pr) && /Même si l'image de référence est en couleur/.test(pr));
  verifier("…le tout avant la règle du fond magenta", pr.indexOf("STRICTEMENT MONOCHROME") < pr.indexOf("MAGENTA FLUO"));
});

titre("4. LE BOUTON DEV : LES DEUX AVATARS DE THÉMÈS SEULEMENT");
await section(async () => {
  await p.evaluate(() => {
    window.__prompts = []; window.__oubliees = [];
    window.peutIllustrerLesObjets = () => true;
    window.imageVersBlobPng = async () => new Blob(["x"], { type: "image/png" });
    window.dessinerAvecReferences = async (a, bb, prompt) => { window.__prompts.push(prompt); return new Blob(["y"], { type: "image/png" }); };
    window.hebergerDetoure = async () => `https://img/neuf_${window.__prompts.length}.png`;
    window.oublierImages = async (urls) => { window.__oubliees.push(...urls); };
  });
  const r = await p.evaluate(async () => {
    window.__suivi = [];
    await window.CAMP_AVATARS.refaireAvatarsCamp({ sansConfirmer: true, suivre: (f) => window.__suivi.push(f) });
    for (let k = 0; k < 200 && !(window.__suivi.slice(-1)[0] || {}).fini; k++) await new Promise(r => setTimeout(r, 100));
    const im = (n) => (window.__docs["Monde_PNJ/PNJ_" + n].Images_Camp || []).map(i => i.url);
    return { suivi: window.__suivi, themes: im("THEMES_P1"), ara: im("ARA"), bek: im("BEK"), prompts: window.__prompts.length, oubliees: window.__oubliees };
  });
  const fin = r.suivi.slice(-1)[0] || {};
  /* (v530) Nico : « refais le bouton DEV pour qu'il refasse l'avatar de tous les personnages du camp » (corrections_v530). */
  verifier("Thémès : ses deux anciennes images effacées, deux nouvelles", fin.fini && fin.total === 3 && fin.faits === 3 && r.themes.length === 2 && r.themes.every(u => /neuf_/.test(u)) && r.oubliees.length === 6, JSON.stringify(r));
  verifier("…(v530) les autres membres aussi (6 dessins en tout)", r.ara.every(u => /neuf_/.test(u)) && r.bek.every(u => /neuf_/.test(u)) && r.prompts === 6, JSON.stringify([r.ara, r.bek, r.prompts]));
  verifier("le bouton du camp dit « Refaire les avatars du camp »", /data-outil="avatars"[^>]*>Refaire les avatars du camp</.test(lire("camp_scene.js")));
});
verifier("aucune erreur de page", !erreurs.length, erreurs.join(" | ").slice(0, 300));

await b.close(); serveur.close();
console.log(echecs ? `\n❌ ${echecs} échec(s)` : "\n✅ Tous les contrôles passent.");
process.exit(echecs ? 1 : 0);
