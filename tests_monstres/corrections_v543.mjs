// v543 — LE GRIMOIRE EN GRAND ÉCRAN, SUR DEUX COLONNES ; SES ZONES COMME L'APERÇU DE LA FORGE ; LES PAGES DU LIVRE.
// Nico : « met la fenêtre grimoire en grand écran, et met les techniques sur deux colonnes. De plus le dessin
// des zones n'affiche que les zones effectives, comme dans l'aperçu d'une compétence de la forge. De plus tu
// vas me changer les textures des pages du livre (en gardant les mêmes dimensions, change juste l'image) :
// page gauche … page droite … »
//
// Ce banc joue la vraie page (index.html) dans Chromium, avec une base Firestore en mémoire.
// Lancer : node tests_monstres/corrections_v543.mjs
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


// Les dessins de zone d'un encart : les cases dessinées, en coordonnées (q, r) autour du centre, et le lanceur gris.
const GRIS = "rgba(160, 160, 160, 0.75)";
const attendre = (ms = 120) => p.waitForTimeout(ms);
const zones = (nom) => p.evaluate(({ nom, GRIS }) => {
  const art = [...document.querySelectorAll("#modale-grimoire-techniques .gt-technique")].find(a => a.querySelector(".gt-technique-nom").textContent.trim() === nom);
  if (!art) return null;
  return [...art.querySelectorAll(".gt-zone")].map(f => {
    const pgs = [...f.querySelectorAll("svg polygon")];
    const hex = (pg) => { const pts = pg.getAttribute("points").split(" ").map(c => c.split(",").map(Number));
      const x = pts.reduce((s, c) => s + c[0], 0) / 6, y = pts.reduce((s, c) => s + c[1], 0) / 6;
      const q = Math.round(x / 27), r = Math.round(y / (18 * Math.sqrt(3)) - q / 2); return `${q},${r}`; };
    return {
      prises: pgs.filter(pg => pg.getAttribute("fill") !== GRIS).map(hex).sort(),
      lanceur: pgs.filter(pg => pg.getAttribute("fill") === GRIS).map(hex),
      legende: (f.querySelector("figcaption") || {}).textContent || ""
    };
  });
}, { nom, GRIS });

titre("1. LE GRIMOIRE EN GRAND ÉCRAN");
await section(async () => {
  const r = await p.evaluate(() => { const b = document.getElementById("modale-grimoire-techniques").getBoundingClientRect(); return { l: b.left, t: b.top, w: b.width, h: b.height, vw: innerWidth, vh: innerHeight }; });
  verifier("la fenêtre couvre tout l'écran", Math.abs(r.l) < 1 && Math.abs(r.t) < 1 && Math.abs(r.w - r.vw) < 1 && Math.abs(r.h - r.vh) < 1, JSON.stringify(r));
});

titre("2. LES TECHNIQUES SUR DEUX COLONNES");
await section(async () => {
  await p.selectOption(".gt-tri select", "arme");
  const pos = () => p.evaluate(() => [...document.querySelectorAll("#modale-grimoire-techniques .gt-section")]
    .find(s => /Arme légère/.test(s.querySelector("h4").textContent))
    .querySelectorAll(".gt-technique").length && [...[...document.querySelectorAll("#modale-grimoire-techniques .gt-section")]
    .find(s => /Arme légère/.test(s.querySelector("h4").textContent)).querySelectorAll(".gt-technique")]
    .map(a => { const b = a.getBoundingClientRect(); return { l: Math.round(b.left), t: Math.round(b.top), w: Math.round(b.width) }; }));
  const c = await pos();
  verifier("Arme légère (3 techniques) : deux côte à côte, la 3e dessous à gauche",
    c.length === 3 && c[0].t === c[1].t && c[1].l > c[0].l + c[0].w - 1 && c[2].l === c[0].l && c[2].t > c[0].t, JSON.stringify(c));
  const titreSection = await p.evaluate(() => { const s = document.querySelector("#modale-grimoire-techniques .gt-section"); return [s.querySelector("h4").getBoundingClientRect().width, s.getBoundingClientRect().width]; });
  verifier("le titre de section garde toute la largeur", Math.abs(titreSection[0] - titreSection[1]) < 2, JSON.stringify(titreSection));
  await p.setViewportSize({ width: 390, height: 800 }); await attendre(200);
  const t = await pos();
  verifier("sur téléphone : une seule colonne", t.length === 3 && t[0].l === t[1].l && t[1].t > t[0].t, JSON.stringify(t));
  await p.setViewportSize({ width: 1194, height: 834 }); await attendre(200);
});

titre("3. LES ZONES : SEULEMENT LES CASES EFFECTIVES, COMME L'APERÇU DE LA FORGE");
await section(async () => {
  const bal = await zones("Balayage");
  verifier("corps-à-corps : les 2 cases prises, et le lanceur gris au centre — rien d'autre", bal.length === 1
    && JSON.stringify(bal[0].prises) === JSON.stringify(["1,-1", "1,0"]) && JSON.stringify(bal[0].lanceur) === JSON.stringify(["0,0"]), JSON.stringify(bal));
  verifier("légendé du nom de l'action", bal[0].legende === "Attaque légère", bal[0].legende);
  const pluie = await zones("Pluie lointaine");
  verifier("Distance sur l'action : les 3 cases, pas de lanceur", pluie.length === 1 && pluie[0].prises.length === 3 && pluie[0].lanceur.length === 0, JSON.stringify(pluie));
  const volee = await zones("Volée");
  verifier("arme à distance : la seule case (2,0)", volee.length === 1 && JSON.stringify(volee[0].prises) === JSON.stringify(["2,0"]) && volee[0].lanceur.length === 0, JSON.stringify(volee));
  const aura = await zones("Aura apaisante");
  verifier("un soin sur soi : le centre pris (pas gris), et sa case voisine", aura.length === 1 && JSON.stringify(aura[0].prises) === JSON.stringify(["0,-1", "0,0"]) && aura[0].lanceur.length === 0, JSON.stringify(aura));
  const dbl = await zones("Coup double");
  verifier("deux actions à zone : deux dessins, chacun sa case et le lanceur", dbl.length === 2
    && JSON.stringify(dbl.map(z => z.prises)) === JSON.stringify([["1,0"], ["-1,0"]]) && dbl.every(z => z.lanceur.length === 1)
    && dbl[0].legende === "Attaque légère" && dbl[1].legende === "Soin", JSON.stringify(dbl));
  const seul = await zones("Coup sec");
  verifier("sans zone : pas de dessin", Array.isArray(seul) && seul.length === 0);
  const meme = await p.evaluate(() => {
    const t = { Composants: { actions: [{ zoneHexes: [{ q: 1, r: 0 }, { q: 1, r: -1 }] }] }, Effets_Compiles: [] };
    const art = [...document.querySelectorAll(".gt-technique")].find(a => /Balayage/.test(a.textContent));
    const signe = (svg) => [svg.getAttribute("viewBox"), ...[...svg.querySelectorAll("polygon")].map(pg => pg.getAttribute("points") + "|" + pg.getAttribute("fill"))].join(";");
    const ref = document.createElement("div"); ref.innerHTML = window.dessinZoneCarte(t, "#7a5634", 18);
    return signe(art.querySelector(".gt-zone svg")) === signe(ref.querySelector("svg"));
  });
  verifier("exactement le dessin de l'aperçu de la Forge (dessinZoneCarte, encre #7a5634, hexagones de 18)", meme);
});

titre("4. LES PAGES DU LIVRE : LES NOUVELLES TEXTURES, MÊMES DIMENSIONS");
await section(async () => {
  const r = await p.evaluate(() => {
    const essai = (cote) => { const d = document.createElement("div"); d.className = `page-grimoire page-papier ${cote}`; d.style.cssText = "position:fixed;left:0;top:0;width:300px;height:400px";
      document.body.appendChild(d); const cs = getComputedStyle(d, "::before");
      const r = { image: cs.backgroundImage, taille: cs.backgroundSize, transform: cs.transform, inset: [cs.top, cs.left, cs.right, cs.bottom].join(" ") }; d.remove(); return r; };
    return { g: essai("gauche"), d: essai("droite") };
  });
  // (v568) Nico : « change les images […] des pages utilisées dans le livre » : les nouvelles textures.
  verifier("page gauche : page_gauche (q_auto,f_auto), sans retournement", /q_auto,f_auto\/v1797002681\/3A860DB7-C59A-466C-96F3-89BA5A8939C4_latm2f\.png/.test(r.g.image) && r.g.transform === "none", JSON.stringify(r.g));
  verifier("page droite : page_droite (q_auto,f_auto)", /q_auto,f_auto\/v1797002685\/page_droite_v2_qvgmzt\.png/.test(r.d.image), JSON.stringify(r.d));
  verifier("mêmes dimensions : étirée sur toute la page (100 % 100 %, inset 0)", r.g.taille === "100% 100%" && r.d.taille === "100% 100%" && r.g.inset === "0px 0px 0px 0px", r.g.taille + " / " + r.g.inset);
  // (v566) Les images passent par le service des images (images_service.js) : les identifiants incluent la version fournie.
  verifier("préchargées avec les images du livre (grimoire.js)", /pageGauche: globalThis\.IMAGES\.url\("img:v1797002681\/3A860DB7-C59A-466C-96F3-89BA5A8939C4_latm2f\.png"\)/.test(lire("grimoire.js")) && /pageDroite: globalThis\.IMAGES\.url\("img:v1797002685\/page_droite_v2_qvgmzt\.png"\)/.test(lire("grimoire.js")));
});

titre("5. LIVRAISON");
await section(async () => {
  const html = lire("index.html");
  const v = (f) => Number((new RegExp(f.replace(/\./g, "\\.") + "\\?v=(\\d+)").exec(html) || [])[1]);
  verifier("les fichiers touchés ont changé de version", v("grimoire_techniques.js") >= 3 && v("grimoire_techniques.css") >= 3 && v("grimoire.css") >= 38 && v("grimoire.js") >= 55);
  const version = JSON.parse(lire("version.json")).version, trace = Number((/VERSION_IVALIS = (\d+);/.exec(lire("trace_combat.js")) || [])[1]);
  verifier("version 543 ou plus (version.json, trace_combat.js)", version >= 543 && trace >= 543, `${version} / ${trace}`);
});

verifier("aucune erreur de page", erreurs.length === 0, erreurs.slice(0, 3).join(" | "));
await b.close(); serveur.close();
console.log(`\n${echecs === 0 ? "TOUT EST VERT" : echecs + " ÉCHEC(S)"}`);
process.exit(echecs ? 1 : 0);
