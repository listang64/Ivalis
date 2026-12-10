// v273 — LES VILLAGES DES CARTES RÉGIONALES (MIA_VILLAGE).
//
// Nico : en DEV, sur une carte régionale, un nombre et « Générer les
// villages » : des pastilles rouges carrées, semi-transparentes, au hasard
// (hors des nuages), qu'on déplace et dont on règle la taille. « Valider » :
// le carré est découpé dans la carte, une IA y dessine au centre un petit
// village antique dans le style de la carte sans toucher aux bords, le calque
// est reposé au même endroit ; le village devient un lieu en base, nommé et
// décrit par une IA selon le lore. Un grand « Patientez » pendant ce temps.
//
// Sur la VRAIE page ; Firestore en mémoire ; Gemini, OpenAI et Cloudinary
// remplacés par de faux serveurs qui ENREGISTRENT ce qu'on leur envoie : on
// vérifie la découpe, la consigne (le lore, le centre, le masque, « low »), le
// calque composé (bords transparents, couleurs accordées), la fiche en base.
//
// (v564) Nico : « vire tout ce qui était en rapport avec les map régionales » : les pastilles, MIA_VILLAGE, le
// choix, le redessin et la suppression en DEV sont partis ; le banc vérifie leur absence et ce qui reste (le lore,
// l'affichage des lieux, le masque et l'accord des couleurs du calque).
import fs from 'fs';
import http from 'http';
import path from 'path';

const RACINE = process.env.IVALIS_RACINE || '/home/user/Ivalis';
let echecs = 0;
const verifier = (l, c, d = "") => { if (!c) echecs++; console.log(`  ${l.padEnd(76)} ${c ? "OK" : "ÉCHEC"} ${d}`); };
const titre = (t) => console.log("\n" + t);
const section = async (corps) => { try { await corps(); } catch (e) { verifier("la section a pu tourner", false, String(e && e.message || e).slice(0, 140)); } };
const lire = (f) => fs.readFileSync(path.join(RACINE, f), 'utf-8');

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json' };
const serveur = http.createServer((req, res) => {
  const chemin = path.join(RACINE, decodeURIComponent(req.url.split('?')[0]));
  if (!chemin.startsWith(RACINE) || !fs.existsSync(chemin) || fs.statSync(chemin).isDirectory()) { res.writeHead(404); res.end('non trouvé'); return; }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(chemin)] || 'text/plain' }); res.end(fs.readFileSync(chemin));
});
await new Promise(r => serveur.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${serveur.address().port}`;
const FAUX_APP = `export const initializeApp = () => ({}); export const getApp = () => ({});`;
const FAUX_FIRESTORE = `
  export const initializeFirestore = () => ({}); export const getFirestore = () => ({});
  export const doc = (_db, ...chemin) => ({ chemin: chemin.join("/") });
  export const collection = (_db, ...c) => ({ col: c.join("/") });
  const docs = () => (window.__docs = window.__docs || {});
  export const getDoc = async (ref) => { const d = docs()[ref.chemin]; return { exists: () => !!d, data: () => JSON.parse(JSON.stringify(d || {})) }; };
  export const getDocs = async () => ({ forEach: () => {}, docs: [], empty: true });
  export const setDoc = async (ref, data, options) => { (window.__ecrits = window.__ecrits || []).push({ chemin: ref.chemin, data: JSON.parse(JSON.stringify(data)), options }); };
  export const updateDoc = async (ref, data) => { (window.__majs = window.__majs || []).push({ chemin: ref.chemin, data }); };
  export const deleteDoc = async (ref) => { (window.__suppressions = window.__suppressions || []).push(ref.chemin); }; export const addDoc = async () => ({ id: "n" });
  export const deleteField = () => "x"; export class FieldPath { constructor(...s){this.s=s;} }
  export const arrayUnion = (...v) => v; export const arrayRemove = (...v) => v;
  export const increment = (n) => n; export const serverTimestamp = () => Date.now();
  export const onSnapshot = () => () => {};
  export const query = (...a) => ({a}); export const where = (...a) => ({a}); export const orderBy = (...a) => ({a}); export const limit = (...a) => ({a});
  export const writeBatch = () => ({ set(){}, update(){}, delete(){}, commit: async () => {} });
  export const runTransaction = async (_d, fn) => fn({ get: async()=>({exists:()=>true,data:()=>({})}), update(){}, set(){} });
  export const Timestamp = { now: () => Date.now() };
`;
// Une carte du monde et des cartes régionales de démonstration.
const MONDE = `<svg xmlns="http://www.w3.org/2000/svg" width="3840" height="2160"><defs><linearGradient id="m" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#4f7a9a"/><stop offset="1" stop-color="#2d4a63"/></linearGradient></defs><rect width="3840" height="2160" fill="url(#m)"/><path d="M600 500 C1200 300 2200 400 3000 800 C3400 1300 2800 1900 1900 1800 C1000 1750 300 1300 600 500Z" fill="#b9a46a"/><path d="M900 700 C1300 600 1500 800 1400 1000 C1200 1150 900 1050 900 700Z" fill="#3f6b34"/><text x="1150" y="880" font-size="60" fill="#fff" font-family="serif">Forêt</text></svg>`;
const REGION = `<svg xmlns="http://www.w3.org/2000/svg" width="2400" height="1500"><defs><radialGradient id="r" cx="0.5" cy="0.5" r="0.7"><stop offset="0" stop-color="#6f9a4f"/><stop offset="1" stop-color="#2f4d26"/></radialGradient></defs><rect width="2400" height="1500" fill="url(#r)"/>${Array.from({length:60},(_,i)=>`<circle cx="${(i*397)%2400}" cy="${(i*263)%1500}" r="${30+(i*17)%60}" fill="#244a1c" opacity="0.8"/>`).join("")}<path d="M0 1100 C600 1000 1200 1250 2400 1050" stroke="#3b6fa0" stroke-width="40" fill="none"/><rect x="1500" y="420" width="120" height="90" fill="#8a5a33"/></svg>`;
const { chromium } = await import('/opt/node22/lib/node_modules/playwright/index.mjs');
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1194, height: 834 } });
await p.route('**', r => r.request().url().startsWith(base) ? r.continue() : r.abort());
await p.route('**/firebase-app.js', r => r.fulfill({ contentType: 'text/javascript', headers: {'Access-Control-Allow-Origin':'*'}, body: FAUX_APP }));
await p.route('**/firebase-firestore.js', r => r.fulfill({ contentType: 'text/javascript', headers: {'Access-Control-Allow-Origin':'*'}, body: FAUX_FIRESTORE }));
await p.route('**res.cloudinary.com**', r => {
  const u = r.request().url();
  const corps = /map_wx8s89/.test(u) ? MONDE : /IMG_1[89]|IMG_2189|IMG_22(29|30|31)/.test(u) ? REGION : `<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"/>`;
  r.fulfill({ contentType: 'image/svg+xml', headers: {'Access-Control-Allow-Origin':'*'}, body: corps });
});
const erreurs = []; p.on('pageerror', e => erreurs.push(e.message));
await p.goto(base + '/index.html'); await p.waitForTimeout(1500);
// --- LES FAUX SERVEURS D'IA ---------------------------------------------------
const appels = { gemini: [], openai: [], cloudinary: [], terrain: [] };
let geminiEnPanne = 0, delaiDessin = 0, numeroVillage = 0, dessinB64 = null;
const NOMS = ["Tharsys", "Ophyra", "Kalmène", "Drysos", "Phénarée", "Ilvane"];
await p.route('**generativelanguage.googleapis.com/**', async r => {
  const corpsGemini = JSON.parse(r.request().postData() || "{}");
  // (v339) Avant d'inventer un village, MIA_TERRAIN lit la carte sous la pastille (une image
  // jointe, pas d'instruction système) : on lui répond un terrain, sans compter un village.
  if (!corpsGemini.systemInstruction) {
    appels.terrain.push(corpsGemini);
    return r.fulfill({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' },
      body: JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify({ terrain: "forêt dense", sous_le_groupe: "Des fougères sous de grands chênes.", resume_mj: "Une forêt dense." }) }] } }] }) });
  }
  appels.gemini.push(corpsGemini);
  if (geminiEnPanne > 0) { geminiEnPanne--; return r.fulfill({ status: 500, contentType: 'application/json', body: '{"error":"panne"}' }); }
  const nom = NOMS[numeroVillage++ % NOMS.length];
  const v = { nom, description: `Un village de Gobs, ${nom}, caché sous les frondaisons.`, securite: "Moyenne", peuple: "Gobs",
              visuel: `a cluster of mossy wooden huts on stilts around a fire pit (${nom})` };
  r.fulfill({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' },
              body: JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(v) }] } }] }) });
});
await p.route('**api.openai.com/**', async r => {
  const corps = r.request().postDataBuffer() || Buffer.alloc(0);
  appels.openai.push({ url: r.request().url(), corps: corps.toString('latin1') });
  if (delaiDessin) await new Promise(res => setTimeout(res, delaiDessin));
  r.fulfill({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify({ data: [{ b64_json: dessinB64 }] }) });
});
const heberges = {};
await p.route('**api.cloudinary.com/**', async r => {
  const corps = (r.request().postDataBuffer() || Buffer.alloc(0)).toString('latin1');
  const fichier = (corps.match(/name="file"\r\n\r\n(data:image\/png;base64,[A-Za-z0-9+/=]+)/) || [])[1] || "";
  const nom = "village_" + (appels.cloudinary.length + 1);
  appels.cloudinary.push({ corps, fichier });
  heberges[nom] = fichier;
  r.fulfill({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' },
              body: JSON.stringify({ secure_url: `https://res.cloudinary.com/demo/image/upload/v1/Villages_Regions/${nom}.png` }) });
});
// Les calques hébergés reviennent tels qu'envoyés (avant la route générique).
await p.route('**res.cloudinary.com/demo/**', r => {
  const nom = (r.request().url().match(/(village_\d+)\.png/) || [])[1];
  const b64 = ((heberges[nom] || "").split(",")[1]) || "";
  r.fulfill({ status: 200, contentType: 'image/png', headers: { 'Access-Control-Allow-Origin': '*' }, body: Buffer.from(b64, 'base64') });
});

await p.evaluate(() => {
  window.jouerSonClic = () => {}; window.confirm = () => true;
  ["GEMINI_API_KEY", "OPENAI_API_KEY", "CLOUDINARY_CLOUD_NAME", "CLOUDINARY_API_KEY", "CLOUDINARY_API_SECRET"].forEach(k => localStorage.setItem("ivalis_" + k, "cle-" + k));
  localStorage.setItem("ivalis_DEV_MODE", "on");
  document.querySelectorAll('body > div[id^="ecran-"]').forEach(e => e.style.display = e.id === "ecran-jeu" ? "block" : "none");
  window.recadrerCarte();
  if (typeof window.actualiserRegionsDev === "function") window.actualiserRegionsDev();
  window.appliquerRegionsDeLaBase({ Prochain_Numero: 14, Regions: { 1: { Numero: 1, Points: [{ x: 850, y: 620 }, { x: 1450, y: 620 }, { x: 1450, y: 1080 }, { x: 850, y: 1080 }] } } });
  if (typeof window.appliquerCartesRegionalesDeLaBase === "function") window.appliquerCartesRegionalesDeLaBase([]);
  if (typeof window.appliquerVillagesDeLaBase === "function") window.appliquerVillagesDeLaBase([]);
});
// Le « dessin » de l'IA : un terrain vert un peu trop clair (l'accord des
// couleurs doit le ramener), et des huttes brunes au centre.
dessinB64 = await p.evaluate(() => {
  const t = document.createElement("canvas"); t.width = t.height = 1024; const x = t.getContext("2d");
  x.fillStyle = "rgb(130, 170, 100)"; x.fillRect(0, 0, 1024, 1024);
  x.fillStyle = "rgb(110, 70, 40)"; for (let i = 0; i < 9; i++) x.fillRect(400 + (i % 3) * 80, 400 + Math.floor(i / 3) * 80, 52, 40);
  return t.toDataURL("image/png").split(",")[1];
});
await p.evaluate(() => window.ouvrirCarteRegionale(1, { sansTransition: true }));
await p.waitForTimeout(600);

// =========================================================================
titre("1. LE LORE, PAR RÉGION (lore_ivalis.js)");
// =========================================================================
await section(async () => {
  const r = await p.evaluate(() => ({ foret: window.loreDeLaRegion(1), desert: window.loreDeLaRegion(5), pointe: window.loreDeLaRegion(10), mont: window.loreDeLaRegion(3) }));
  verifier("la forêt des murmures : les Gobs, les contrebandiers, les Gobs géants", /berceau des Gobs/.test(r.foret) && /contrebandiers/.test(r.foret) && /Gobs géants/.test(r.foret));
  verifier("le désert d'Etheria : les Éthérés nomades, la guerre avec les humains", /Éthérés/.test(r.desert) && /nomades/.test(r.desert) && /guerre/.test(r.desert));
  verifier("la pointe des sentinelles : sa cité, Arcaï (le Concordia magique)", /Arcaï/.test(r.pointe) && /Concordia magique/.test(r.pointe));
  verifier("partout : l'Ordre d'Ivalis et l'univers antique", [r.foret, r.desert, r.mont].every(t => /Ordre d'Ivalis/.test(t) && /Antique Fantastique/.test(t)));
  verifier("une région sans lore écrit le dit (l'IA reste cohérente avec le monde)", /Pas encore de lore/.test(r.mont));
});

// =========================================================================
titre("2-3. (v564) PLUS DE PASTILLES NI DE CRÉATION DE VILLAGES EN DEV");
// =========================================================================
// (v564) Nico : « vire tout ce qui était en rapport avec les map régionales ». Les pastilles rouges, « Générer les
// villages », MIA_VILLAGE et « Patientez » sont partis avec l'outil DEV des cartes régionales. Restent l'affichage
// des lieux (VILLAGES_REGIONAUX), le masque et l'accord des couleurs du calque (fabriquerCalqueLieu, pour les POI).
await section(async () => {
  const r = await p.evaluate(() => ({ bloc: !!document.getElementById("regions-dev-villages"), boutons: ["btn-generer-villages", "btn-valider-villages", "btn-retirer-pastilles"].filter(id => document.getElementById(id)),
    fonctions: ["genererPastillesVillages", "pastillesVillages", "retirerPastillesVillages", "creerVillagesRegion"].filter(f => typeof window[f] === "function") }));
  verifier("(v564) ni partie « Villages » dans la popup DEV, ni boutons des pastilles", !r.bloc && r.boutons.length === 0, JSON.stringify(r.boutons));
  verifier("(v564) plus de fonctions des pastilles ni de création en lot", r.fonctions.length === 0, JSON.stringify(r.fonctions));
  // Pour la suite : deux lieux déjà en base, avec leur calque.
  heberges.village_1 = "data:image/png;base64," + dessinB64;
  await p.evaluate(() => window.appliquerVillagesDeLaBase([
    { id: "L_10001_Tharsys", data: { Nom_Du_Lieu: "Tharsys", Carte_Regionale: 1, Calque_Plein: true, Position_Region: { x: 0.3, y: 0.4, taille: 0.04 }, URL_Calque_Region: "https://res.cloudinary.com/demo/image/upload/v1/Villages_Regions/village_1.png" } },
    { id: "L_10002_Ophyra", data: { Nom_Du_Lieu: "Ophyra", Carte_Regionale: 1, Calque_Plein: true, Position_Region: { x: 0.7, y: 0.6, taille: 0.04 }, URL_Calque_Region: "https://res.cloudinary.com/demo/image/upload/v1/Villages_Regions/village_1.png" } }]));
  await p.waitForTimeout(300);
  verifier("les lieux de la base paraissent toujours", await p.evaluate(() => document.querySelectorAll(".village-region").length === 2));
});

// =========================================================================
titre("4. LE MASQUE DU DESSIN (gardé pour les calques des POI)");
// =========================================================================
await section(async () => {
  // Le masque : transparent au cœur, opaque aux bords.
  const m = await p.evaluate(() => { const t = window.masqueCentreVillage(); const d = t.getContext("2d").getImageData(0, 0, 1024, 1024).data; const a = (x, y) => d[(y * 1024 + x) * 4 + 3]; return { centre: a(512, 512), bord: a(10, 512), coin: a(5, 5), mi: a(512, 250) }; });
  verifier("le masque : le cœur est à dessiner, les bords protégés", m.centre === 0 && m.mi === 0 && m.bord === 255 && m.coin === 255, JSON.stringify(m));
});

// =========================================================================
titre("5. LE CALQUE : LES BORDS NE BOUGENT PAS, LES COULEURS S'ACCORDENT");
// =========================================================================
await section(async () => {
  // (v564) Mesuré directement sur la composition (plus de création en lot pour fournir un calque) : une carte grise (100)
  // et un dessin trop clair (120) — le dessin est ramené à la carte ; les bords restent transparents.
  const g = await p.evaluate(() => {
    const plein = (v) => { const t = document.createElement("canvas"); t.width = t.height = 1024; const x = t.getContext("2d"); x.fillStyle = `rgb(${v},${v},${v})`; x.fillRect(0, 0, 1024, 1024); return t; };
    const { toile, gain } = window.composerCalqueVillage(plein(120), plein(100), 512);
    const x = toile.getContext("2d"), n = toile.width, a = (i, j) => x.getImageData(i, j, 1, 1).data;
    const bande = []; for (let k = 0; k < n; k += Math.max(1, n >> 5)) { bande.push(a(k, 1)[3], a(1, k)[3], a(k, n - 2)[3], a(n - 2, k)[3]); }
    return { n, gain, centre: Array.from(a(n >> 1, n >> 1)), bandeMax: Math.max(...bande) };
  });
  verifier("le calque est un carré", g.n >= 256 && g.n <= 1024, `${g.n} px`);
  verifier("ses bords sont entièrement transparents : la carte d'origine s'y voit telle quelle", g.bandeMax === 0, `alpha max au bord ${g.bandeMax}`);
  verifier("son centre est plein (le dessin)", g.centre[3] === 255, JSON.stringify(g.centre));
  verifier("les couleurs du dessin sont accordées à celles de la carte autour", g.gain.every(v => Math.abs(v - 100 / 120) < 0.01) && Math.abs(g.centre[0] - 100) <= 1, JSON.stringify(g));
  const d = await p.evaluate(() => {
    const v = Object.values(window.VILLAGES_REGIONAUX)[0], c = window.cadrageCarteRegion();
    const el = document.querySelector(`.village-region[data-id="${v.id}"]`).getBoundingClientRect();
    return { attendu: { x: c.panX + v.x * c.largeur * c.zoom, y: c.panY + v.y * c.hauteur * c.zoom, cote: v.taille * c.hauteur * c.zoom },
             obtenu: { x: el.left + el.width / 2, y: el.top + el.height / 2, cote: el.width } };
  });
  verifier("le calque est posé exactement à la place du lieu", Math.abs(d.attendu.x - d.obtenu.x) < 1 && Math.abs(d.attendu.y - d.obtenu.y) < 1 && Math.abs(d.attendu.cote - d.obtenu.cote) < 1, JSON.stringify(d));
});

// =========================================================================
titre("6. EN JEU : LE NOM AU SURVOL ; SOUS LES NUAGES, RIEN");
// =========================================================================
await section(async () => {
  const r = await p.evaluate(() => {
    localStorage.removeItem("ivalis_DEV_MODE"); window.actualiserRegionsDev();
    const v = Object.values(window.VILLAGES_REGIONAUX)[0];
    const el = document.querySelector(`.village-region[data-id="${v.id}"]`);
    el.dispatchEvent(new PointerEvent("pointerenter", { clientX: 300, clientY: 300 }));
    const tip = document.getElementById("tooltip-lieu-map");
    const sortie = { nom: v.nom, tip: tip && tip.style.display, texte: tip && document.getElementById("tooltip-lieu-nom").textContent, sansImage: !!tip && tip.classList.contains("sans-image") && tip.offsetHeight < 80, pastilles: document.querySelectorAll(".pastille-village").length,
                     popup: !!document.getElementById("regions-dev-villages") };
    el.dispatchEvent(new PointerEvent("pointerleave"));
    sortie.apres = tip && tip.style.display;
    // Un village posé là où étaient des nuages (v286 : il n'y en a plus) : visible.
    const cache = { ...Object.values(window.VILLAGES_REGIONAUX)[0] };
    window.appliquerVillagesDeLaBase([...Object.values(window.VILLAGES_REGIONAUX).map(x => ({ id: x.id, data: { Nom_Du_Lieu: x.nom, Carte_Regionale: 1, Position_Region: { x: x.x, y: x.y, taille: x.taille }, URL_Calque_Region: x.calque } })),
      { id: "L_99999_Sous_les_nuages", data: { Nom_Du_Lieu: "Sous les nuages", Carte_Regionale: 1, Position_Region: { x: 0.08, y: 0.5, taille: 0.08 }, URL_Calque_Region: cache.calque } }]);
    const elCache = document.querySelector('.village-region[data-id="L_99999_Sous_les_nuages"]');
    sortie.cache = !elCache || elCache.classList.contains("cache") || getComputedStyle(elCache).pointerEvents === "none";
    // Un village d'une autre carte ne s'affiche pas ici.
    window.appliquerVillagesDeLaBase([{ id: "L_88888_Ailleurs", data: { Nom_Du_Lieu: "Ailleurs", Carte_Regionale: 5, Position_Region: { x: 0.5, y: 0.5, taille: 0.08 }, URL_Calque_Region: "x" } }]);
    sortie.ailleurs = document.querySelectorAll(".village-region").length;
    localStorage.setItem("ivalis_DEV_MODE", "on"); window.actualiserRegionsDev();
    return sortie;
  });
  verifier("le survol d'un village dit son nom (l'infobulle des lieux, en étiquette sans image)", r.tip === "block" && r.texte === r.nom && r.sansImage, r.texte);
  verifier("…et s'efface en partant", r.apres === "none");
  verifier("hors DEV : ni pastilles, ni outils de villages", r.pastilles === 0 && !r.popup);
  verifier("(v286) plus de nuages régionaux : aucun village ne se cache", r.cache === false);
  verifier("le village d'une autre carte ne s'affiche pas ici", r.ailleurs === 0);
});

// =========================================================================
titre("7. (v564) EN DEV : PLUS DE CHOIX, DE REDESSIN NI DE SUPPRESSION SUR LA CARTE RÉGIONALE");
// =========================================================================
await section(async () => {
  await p.evaluate(() => window.appliquerVillagesDeLaBase([{ id: "L_11111_Tharsys", data: { Nom_Du_Lieu: "Tharsys", Carte_Regionale: 1, Peuple_Dominant: "Gobs", Niveau_De_Securite: "Moyenne",
    Visuel_Village: "huts", Calque_Plein: true, Position_Region: { x: 0.6, y: 0.5, taille: 0.1 }, URL_Calque_Region: "https://res.cloudinary.com/demo/image/upload/v1/Villages_Regions/village_1.png" } }]));
  const b = await p.evaluate(() => { const r = document.querySelector('.village-region[data-id="L_11111_Tharsys"]').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  await p.evaluate(() => { window.__suppressions = []; window.__ecrits = []; });
  await p.mouse.click(b.x, b.y);
  await p.waitForTimeout(200);
  const r = await p.evaluate(() => ({ sel: !!document.querySelector(".village-region.selectionne"),
    elements: ["villages-dev-selection", "btn-village-redessiner", "btn-village-supprimer", "villages-dev-etat"].filter(id => document.getElementById(id)),
    fonctions: ["redessinerVillageRegion", "supprimerVillageRegion", "creerVillagesRegion"].filter(f => typeof window[f] === "function"),
    ecrits: window.__ecrits.length, suppressions: (window.__suppressions || []).length }));
  verifier("(v564) un clic en DEV ne choisit plus le village", !r.sel);
  verifier("(v564) ni sélection, ni « Redessiner », ni « Supprimer » (boutons et fonctions)", r.elements.length === 0 && r.fonctions.length === 0, JSON.stringify([r.elements, r.fonctions]));
  verifier("(v564) rien n'est écrit ni supprimé en base", r.ecrits === 0 && r.suppressions === 0, JSON.stringify(r));
});

// =========================================================================
titre("8. LES VERSIONS");
// =========================================================================
await section(async () => {
  const html = lire('index.html');
  const vTrace = Number((lire('trace_combat.js').match(/VERSION_IVALIS\s*=\s*(\d+)/) || [])[1]);
  const vJson = JSON.parse(lire('version.json')).version;
  verifier("version 273 ou plus (trace_combat.js, version.json)", vTrace >= 273 && vJson === vTrace, `${vTrace} / ${vJson}`);
  verifier("lore_ivalis.js et villages_regionaux.js chargés après les cartes régionales",
           /cartes_regionales\.js\?v=\d+[\s\S]*lore_ivalis\.js\?v=\d+[\s\S]*villages_regionaux\.js\?v=\d+/.test(html) && Number((html.match(/style\.css\?v=(\d+)/) || [])[1]) >= 104);
});

verifier("aucune erreur dans la page", erreurs.length === 0, erreurs.slice(0, 3).join(" | "));
await b.close(); serveur.close();
console.log(echecs === 0 ? "\nTOUS LES CONTRÔLES PASSENT" : `\n${echecs} CONTRÔLE(S) EN ÉCHEC`);
process.exit(echecs === 0 ? 0 : 1);
