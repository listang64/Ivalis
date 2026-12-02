// v534 — LES ENCARTS DU CAMP de Nico (le code collé) ; LA LOUPE ALLÉGÉE pour l'iPad : plus aucun effet de loupe dans
// le verre (ni copie grossie, ni cercle redécoupé à chaque image, ni papier flouté), des transformations et des fondus.
// Lancer : node tests_monstres/corrections_v534.mjs
import fs from 'fs';
import http from 'http';
import path from 'path';

const RACINE = process.env.IVALIS_RACINE || '/home/user/Ivalis';
let echecs = 0;
const verifier = (l, c, d = "") => { if (!c) echecs++; console.log(`  ${l.padEnd(78)} ${c ? "OK" : "ÉCHEC"} ${d}`); };
const lire = (f) => { try { return fs.readFileSync(path.join(RACINE, f), 'utf-8'); } catch (e) { return ""; } };
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json' };
const serveur = http.createServer((req, res) => {
  const chemin = path.join(RACINE, decodeURIComponent(req.url.split('?')[0]));
  if (!chemin.startsWith(RACINE) || !fs.existsSync(chemin) || fs.statSync(chemin).isDirectory()) { res.writeHead(404); res.end('non trouvé'); return; }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(chemin)] || 'text/plain' }); res.end(fs.readFileSync(chemin));
});
await new Promise(r => serveur.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${serveur.address().port}`;
const FAUX_APP = `export const initializeApp = () => ({}); export const getApp = () => ({}); export const BANC_IVALIS = true;`;
// Une petite base en mémoire : ce qui s'écrit (setDoc, addDoc, updateDoc) se relit (getDoc, transactions).
const FAUX_FIRESTORE = `
  const docs = () => (window.__docs = window.__docs || {});
  export const initializeFirestore = () => ({}); export const getFirestore = () => ({});
  export const doc = (_db, ...c) => ({ chemin: c.join("/") }); export const collection = (_db, ...c) => ({ col: c.join("/") });
  export const getDoc = async (r) => { const d = docs()[r.chemin]; return { exists: () => !!d, data: () => d || {}, id: r.chemin.split("/").pop() }; };
  export const query = (c) => c; export const where = () => ({}); export const orderBy = () => ({}); export const limit = () => ({});
  export const getDocs = async () => ({ forEach() {}, docs: [], empty: true, size: 0 });
  export const setDoc = async (r, d) => { docs()[r.chemin] = d; (window.__sets = window.__sets || []).push({ chemin: r.chemin, data: d }); };
  export const updateDoc = async (r, d) => { (window.__majs = window.__majs || []).push({ chemin: r.chemin, data: d }); docs()[r.chemin] = Object.assign({}, docs()[r.chemin] || {}, d); };
  export const deleteDoc = async () => {};
  export const addDoc = async (c, d) => { (window.__ajouts = window.__ajouts || []).push({ col: c.col, data: d }); const id = "A" + window.__ajouts.length; docs()[c.col + "/" + id] = d; return { id }; };
  export const onSnapshot = () => () => {}; export const writeBatch = () => ({ set() {}, update() {}, delete() {}, commit: async () => {} });
  export const runTransaction = async (_db, f) => f({ get: async (r) => { const d = docs()[r.chemin]; return { exists: () => !!d, data: () => d || {} }; },
      update: (r, d) => { (window.__majs = window.__majs || []).push({ chemin: r.chemin, data: d, tx: true }); docs()[r.chemin] = Object.assign({}, docs()[r.chemin] || {}, d); } });
  export const increment = (k) => k; export const deleteField = () => null;
  export const arrayUnion = (...v) => v; export const arrayRemove = (...v) => v; export const serverTimestamp = () => Date.now();
  export class FieldPath {} export const Timestamp = { now: () => Date.now() };
`;
const CAPTURES = process.env.V373_CAPTURES || "";
const { chromium } = await import('/opt/node22/lib/node_modules/playwright/index.mjs');
const b = await chromium.launch();
// La table (le banc n'a pas Internet) : du bois dessiné sur place, 1672 × 941.
const TABLE = await (async () => { const pg = await b.newPage(); const u = await pg.evaluate(() => { const c = document.createElement("canvas"); c.width = 1672; c.height = 941;
  const x = c.getContext("2d"); x.fillStyle = "#130c06"; x.fillRect(0, 0, 1672, 941); x.fillStyle = "#7a4a26"; x.fillRect(170, 55, 1470, 835); return c.toDataURL("image/png"); });
  await pg.close(); return Buffer.from(u.split(",")[1], "base64"); })();
// Les cartes régionales (le banc n'a pas Internet) : dessinées sur place ; le
// désert d'Etheria (5) et l'île aux marchés (7) en paysage, les autres en portrait.
const dessinerCarte = async (w, h, teinte, texte) => { const pg = await b.newPage(); const u = await pg.evaluate(([w, h, teinte, texte]) => { const c = document.createElement("canvas"); c.width = w; c.height = h;
  const x = c.getContext("2d"); x.fillStyle = teinte; x.fillRect(0, 0, w, h); x.strokeStyle = "#3a2210"; x.lineWidth = 12; x.strokeRect(20, 20, w - 40, h - 40);
  x.fillStyle = "#3a2210"; x.font = "bold 90px serif"; x.fillText(texte, 80, h / 2); return c.toDataURL("image/png"); }, [w, h, teinte, texte]);
  await pg.close(); return Buffer.from(u.split(",")[1], "base64"); };
const CARTE_PORTRAIT = await dessinerCarte(1000, 1400, "#c9b48a", "PORTRAIT");
const CARTE_PAYSAGE = await dessinerCarte(1800, 1100, "#b9c48a", "PAYSAGE");
const imagesDemandees = [];
const p = await b.newPage({ viewport: { width: 1194, height: 834 }, deviceScaleFactor: CAPTURES ? 2 : 1 });
// Les IA (Gemini), simulées : le Narrateur lite, les annonces, le titre d'un chapitre.
const appelsIA = [];
let iaEnPanne = false, refusPlume = false, panneCle1 = false;
await p.route('**', r => { const u = r.request().url();
  if (u.startsWith(base)) return r.continue();
  if (/BG_tjiigl/.test(u)) return r.fulfill({ status: 200, contentType: 'image/png', body: TABLE });
  if (/res\.cloudinary\.com\/.*IMG_(1894|1892|1900|1893|1897|1903|1979|2189|1984|1977|1981|2229|2230|2231|2238|2239|2240|2241|2242|2243|2244|2248)_/.test(u)) { imagesDemandees.push(u); return r.fulfill({ status: 200, contentType: 'image/png', headers: { 'Access-Control-Allow-Origin': '*' }, body: /IMG_1893|IMG_1903|IMG_2231/.test(u) ? CARTE_PAYSAGE : CARTE_PORTRAIT }); }
  return r.abort(); });
await p.route('**/firebase-app.js', r => r.fulfill({ contentType: 'text/javascript', headers: {'Access-Control-Allow-Origin':'*'}, body: FAUX_APP }));
await p.route('**/firebase-firestore.js', r => r.fulfill({ contentType: 'text/javascript', headers: {'Access-Control-Allow-Origin':'*'}, body: FAUX_FIRESTORE }));
await p.route('**/generativelanguage.googleapis.com/**', r => {
  const corps = JSON.parse(r.request().postData() || "{}");
  const sys = ((corps.systemInstruction || {}).parts || [{}])[0].text || "", txt = (((corps.contents || [])[0] || {}).parts || [{}])[0].text || "";
  const cle = new URL(r.request().url()).searchParams.get("key");
  appelsIA.push({ url: r.request().url(), sys, txt, cle, config: corps.generationConfig || {} });
  if (panneCle1 && cle === "cle-banc") return r.fulfill({ status: 402, contentType: 'application/json', headers: {'Access-Control-Allow-Origin':'*'}, body: '{"error":{"message":"Your prepayment credits are depleted"}}' });
  if (refusPlume && /gemini-3\.8-flash/.test(r.request().url())) return r.fulfill({ status: 404, contentType: 'application/json', headers: {'Access-Control-Allow-Origin':'*'}, body: '{"error":{"message":"inconnu"}}' });
  if (iaEnPanne) return r.fulfill({ status: 500, contentType: 'application/json', headers: {'Access-Control-Allow-Origin':'*'}, body: '{"error":{"message":"panne"}}' });
  let rep = "Je vois Thorin lever sa chope bien haut ; il trinque, avec un sourire qui ne présage rien de bon, « à la santé de ce vieux grincheux de Varos ! »";
  if (/donnes leur titre aux chapitres/.test(sys)) rep = "La tournée du nain";
  else if (/annonce du jeu/.test(sys)) rep = "Le jour se lève sur la route, et je compte nos pas.";
  r.fulfill({ status: 200, contentType: 'application/json', headers: {'Access-Control-Allow-Origin':'*'},
    body: JSON.stringify({ candidates: [{ content: { parts: [{ text: rep }] } }], usageMetadata: { totalTokenCount: 120 } }) });
});
const erreurs = []; p.on('pageerror', e => erreurs.push(e.message)); p.on('console', m => { if (m.type() === 'error' && /Grimoire/.test(m.text())) console.log('CONSOLE', m.text()); });
await p.goto(base + '/index.html'); await p.waitForTimeout(1200);
const titre = (t) => console.log("\n" + t);
const section = async (f) => { try { await f(); } catch (e) { verifier("la section a pu tourner", false, String(e && e.message || e).slice(0, 180)); } };
const etat = () => p.evaluate(() => window.grimoireEtat());
const page = () => p.evaluate(() => window.GRIMOIRE_PAGEFLIP.getCurrentPageIndex());
const attendreQue = async (f, ms = 6000) => { for (let i = 0; i < ms / 100; i++) { if (await f()) return true; await p.waitForTimeout(100); } return false; };
const cliquer = (sel) => p.evaluate((sel) => document.querySelector(sel).click(), sel);
const centre = (sel) => p.evaluate((sel) => { const el = document.querySelector(sel); if (!el) return null; const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height }; }, sel);
const dans = (x, y, sel) => p.evaluate(([x, y, sel]) => { const el = document.elementFromPoint(x, y); return !!(el && el.closest(sel)); }, [x, y, sel]);
const dessus = (x, y) => p.evaluate(([x, y]) => { const el = document.elementFromPoint(x, y); return el ? (el.id || "") + "|" + (el.className && el.className.baseVal !== undefined ? el.className.baseVal : el.className) : "rien"; }, [x, y]);
const angleDe = (t) => { const m = /matrix\(([-\d.e]+), ([-\d.e]+)/.exec(t || ""); return m ? Math.atan2(Number(m[2]), Number(m[1])) * 180 / Math.PI : 0; };
const relayer = (msgs, initial) => p.evaluate(([m, i]) => window.livreRecitMessages(m, { initial: i }), [msgs, !!initial]);

// Le joueur J1 joue Thorin ; J2 joue Lyra.
await p.evaluate(() => {
  localStorage.setItem("ID_JOUEUR_COURANT", "J1"); localStorage.setItem("ivalis_GEMINI_API_KEY", "cle-banc"); localStorage.setItem("ivalis_GEMINI_API_KEY_2", "cle-seconde");
  window.__sons = []; window.__clics = 0; window.__appels = []; window.__entrees = []; window.__tours = 0; window.__jets = []; window.__vieux = [];
  window.jouerSonEvenement = (id) => { window.__sons.push([id, Date.now()]); return true; };
  window.jouerSonClic = () => { window.__clics++; };
  window.fermerToutesLesFenetres = () => {};
  window.COMPTE_JOUEUR = { nom: "Ben", email: "ben@ivalis.fr", admin: false };
  window.LISTE_PARTIES_CACHE = [{ id: "P1", nom: "Les Lames d'Héra" }];
  const heros = [{ idPersonnage: "H1", idJoueur: "J1", prenom: "Thorin", nom: "Ironfoot", race: "Nain", classe: "Guerrier", actif: true, urlCloudinary: "portrait-thorin.png" },
                 { idPersonnage: "H2", idJoueur: "J2", prenom: "Lyra", nom: "Sombreval", actif: true, urlCloudinary: "" }];
  window.PERSOS_JOUEURS_PARTIE = heros; window.PERSOS_PARTIE = heros.slice();
  window.PORTES_GRIMOIRE = {
    verifierCle: async () => true, creerPartie: async () => "P_NEUVE",
    verifierMdpPartie: async (id, m) => ({ ok: m === "sel" }),
    entrerDansPartie: (id) => { window.__entrees.push(id); window.ID_PARTIE_COURANTE = id; document.getElementById("ecran-jeu").style.display = "block"; }
  };
  ["ouvrirChatbox", "ouvrirMenuPersonnages", "ouvrirPopupRencontre", "ouvrirParametres"].forEach(n => { window[n] = () => window.__appels.push(n); });
  window.declencherTourIA = async () => { window.__tours++; };
  window.__vraiJet = window.lancerJetPourHeros;
  window.lancerJetPourHeros = async (id, c) => { window.__jets.push([id, c]); return true; };
  // L'ancien chat : ce qu'il ferait par-dessus le livre.
  window.lancerRecitDynamique = () => window.__vieux.push("parchemin");
  window.majRecitDynamique = () => window.__vieux.push("parchemin+");
  window.annoncerJetsDemandes = () => window.__vieux.push("bandeau");
  const attente = window.afficherEcranAttente;
  window.afficherEcranAttente = (t) => { window.__vieux.push("attente:" + (t || "")); };
  document.querySelectorAll('body > div[id^="ecran-"]').forEach(e => { if (e.id !== "ecran-grimoire") e.style.display = "none"; });
  window.afficherGrimoire();
});
await p.waitForTimeout(1300);
await p.evaluate(() => window.ouvrirGrimoire());
await p.waitForTimeout(1200);


// Les boîtes de la carte du livre (dans le désordre) : 1 la forêt, 3 le désert (paysage),
// 7 le mont Pletia, 8 l'île aux marchés (paysage). Le groupe est dans le désert (5).
const boite = (n, x, y) => ({ numero: n, points: [{ x, y }, { x: x + 140, y }, { x: x + 140, y: y + 110 }, { x, y: y + 110 }] });
await p.evaluate((zones) => {
  window.ZONES_LIVRE = zones;
  window.__nuages = 0;
  const vraies = window.jouerTraverseeNuages;
  window.jouerTraverseeNuages = async (o) => { window.__nuages++; return vraies ? vraies(o) : null; };
}, { 8: boite(8, 1000, 520), 1: boite(1, 180, 200), 3: boite(3, 380, 560), 7: boite(7, 1150, 220) });
await cliquer("#grimoire-btn-charger");
await p.waitForTimeout(700);
await cliquer('#grimoire-liste-parties [data-id="P1"]');
await p.waitForTimeout(150);
await p.fill("#grimoire-mdp-partie", "sel");
await p.evaluate(() => window.appliquerVoyageDeLaPartie && window.appliquerVoyageDeLaPartie({ Position_Groupe: { Region: 5, x: 0.42, y: 0.55 } }));
await cliquer("#grimoire-valider-partie");
await p.evaluate(() => window.appliquerVoyageDeLaPartie && window.appliquerVoyageDeLaPartie({ Position_Groupe: { Region: 5, x: 0.42, y: 0.55 } }));
const pose = () => attendreQue(() => p.evaluate(() => window.GRIMOIRE_PAGEFLIP.getState() === "read" && !window.GRIMOIRE.defileEnCours()), 8000);
const monteeSur = (n) => attendreQue(() => p.evaluate((n) => window.GRIMOIRE_REGIONS.montee() === n && window.carteRegionaleOuverte() === n, n), 8000);
const vueDuLivre = () => p.evaluate(() => {
  const v = document.getElementById("vue-carte-region"), l = document.getElementById("grimoire-livre").getBoundingClientRect();
  if (!v) return null;
  const r = v.getBoundingClientRect(), c = window.cadrageCarteRegion();
  return { parent: v.parentNode.id, dansLeLivre: v.classList.contains("dans-le-livre"), cachee: getComputedStyle(v).visibility === "hidden", affichee: getComputedStyle(v).display !== "none",
           place: [(r.left - l.left) / l.width, (r.top - l.top) / l.height, r.width / l.width, r.height / l.height], zoom: c.zoom, base: c.base, numero: c.numero,
           carte: (() => { const im = document.getElementById("carte-region-image").getBoundingClientRect(); return [im.left - r.left, im.top - r.top, im.width, im.height, r.width, r.height]; })() };
});


const geo = () => p.evaluate(() => {
  const r = (el) => { if (!el) return null; const b = el.getBoundingClientRect(); return { l: b.left, t: b.top, r: b.right, b: b.bottom, w: b.width, h: b.height }; };
  return { livre: r(document.getElementById("grimoire-livre")), vue: r(document.getElementById("vue-carte-region")), pliure: r(document.getElementById("region-pliure")) };
});

const cap = async (nom) => { if (CAPTURES) await p.screenshot({ path: CAPTURES + "/" + nom + ".png" }); };
// Le voyage de la partie, comme Firestore le relaie.
const POS = { Region: 5, x: 0.42, y: 0.55 };
const VOTANTS = [{ id: "J1", nom: "Ben" }, { id: "J2", nom: "Nico" }];
const voyageRegion = (etat, extra) => Object.assign({ Id: "V1", Type: "region", Etat: etat, Depart: POS, Arrivee: { Region: 5, x: 0.6, y: 0.4, Nom: "Puits de Kesh" },
  Jours: 2, Jour: 1, Etapes: [0.5, 1], Aspect: 1, Longueur: 0.3, Debut_Marche: Date.now(), Votants: VOTANTS, Votes: {}, Initiateur: { id: "J1", nom: "Ben" }, Trace: [{ x: 0.42, y: 0.55 }, { x: 0.6, y: 0.4 }] }, extra || {});
const relayerVoyage = (v) => p.evaluate((d) => window.appliquerVoyageDeLaPartie(d), v ? { Position_Groupe: POS, Voyage_Groupe: v } : { Position_Groupe: POS });
// La double page du désert (5), sa carte vivante posée (le livre peut encore partir vers le récit à l'entrée).
const surLeDesert = async () => {
  for (let k = 0; k < 3; k++) {
    await p.evaluate(() => window.GRIMOIRE_REGIONS.ouvrir(5));
    const ok = await attendreQue(() => p.evaluate(() => window.GRIMOIRE_REGIONS.montee() === 5 && window.carteRegionaleOuverte() === 5 && document.getElementById("ecran-jeu").classList.contains("livre-carte")), 15000);
    await pose(); await p.waitForTimeout(1200);
    if (ok && await p.evaluate(() => window.GRIMOIRE_REGIONS.montee() === 5 && document.getElementById("ecran-jeu").classList.contains("livre-carte"))) return true;
  }
  return false;
};
// Où est une fenêtre, et à quoi elle ressemble.
const fenetre = (id) => p.evaluate((id) => {
  const el = document.getElementById(id); if (!el) return null;
  const page = el.closest(".page-region.gauche"), cs = getComputedStyle(el), r = el.getBoundingClientRect(), rp = page && page.getBoundingClientRect();
  const titre = page && page.querySelector(".region-titre-page"), rt = titre && titre.getBoundingClientRect();
  return { region: page ? page.dataset.region : null, postit: !!el.closest("#voyage-postit"), dansEcran: el.parentNode && el.parentNode.id === "ecran-jeu",
           position: cs.position, fond: cs.backgroundColor, bord: cs.borderTopStyle, animation: cs.animationName, vu: cs.display !== "none" && r.width > 0,
           dedans: rp ? r.left >= rp.left - 1 && r.right <= rp.right + 1 && r.top >= rp.top - 1 && r.bottom <= rp.bottom + 1 : null,
           titreHaut: rt && rp ? (rt.top - rp.top) / rp.height : null, avecVoyage: page ? page.classList.contains("avec-voyage") : null };
}, id);


titre("1. LES ENCARTS DU CAMP : CEUX DE NICO, TELS QUELS");
await section(async () => {
  const NICO = {"1":{"x":-0.1154,"y":0.4122,"cote":0.4118,"couche":2,"type":"perso"},"2":{"x":0.0437,"y":0.5656,"cote":0.2415,"couche":4,"type":"perso"},"3":{"x":0.1974,"y":0.6014,"cote":0.1972,"couche":5,"type":"perso"},"4":{"x":0.5339,"y":0.7215,"cote":0.0909,"couche":3,"type":"perso"},"5":{"x":0.4647,"y":0.7448,"cote":0.0701,"couche":9,"type":"perso"},"6":{"x":0.3518,"y":0.6876,"cote":0.1154,"couche":9,"type":"perso"},"7":{"x":0.7234,"y":0.434,"cote":0.4008,"couche":2,"type":"perso"},"8":{"x":0.7193,"y":0.5583,"cote":0.2206,"couche":7,"type":"perso"},"9":{"x":0.6109,"y":0.6243,"cote":0.1795,"couche":8,"type":"perso"},"10":{"x":0.5786,"y":0.6896,"cote":0.118,"couche":8,"type":"perso"},"11":{"x":0.2526,"y":0.626,"cote":0.1805,"couche":3,"type":"perso"},"12":{"x":0.4053,"y":0.7679,"cote":0.1539,"couche":1,"type":"compagnon_petit"},"13":{"x":0.6102,"y":0.3313,"cote":0.0977,"couche":3,"type":"compagnon_air"},"14":{"x":0.4818,"y":0.7241,"cote":0.08,"couche":9,"type":"compagnon_gros"}};
  const m = lire("camp_scene.js").match(/export const ENCARTS_DEFAUT = (\{[\s\S]*?\n\});/);
  const def = m ? JSON.parse(m[1]) : null;
  verifier("les 14 encarts de Nico, valeur pour valeur (place, taille, couche, type)", def && JSON.stringify(def) === JSON.stringify(NICO), def ? "" : "introuvable");
});

titre("2. LA LOUPE, ALLÉGÉE : PLUS RIEN NE GROSSIT DANS LE VERRE ; DES TRANSFORMATIONS ET DES FONDUS SEULEMENT");
await section(async () => {
  await pose(); await p.waitForTimeout(2500);
  await p.evaluate(() => { window.LOUPE_CARTES.figer(0.5); window.ACTIONS_ZONES_LIVRE[3](); });
  const enRoute = await attendreQue(() => p.evaluate(() => window.LOUPE_CARTES.etat() === "ouverture"), 10000);
  await p.waitForTimeout(500);
  const g = await p.evaluate(() => { const e = document.getElementById("loupe-ecran"), v = e.querySelector(".loupe-verre"), d = e.querySelector(".loupe-dessous"), i = e.querySelector(".loupe-image");
    return { verre: getComputedStyle(v).visibility, clip: v.style.clipPath || "", dessous: d.children.length, image: i.style.transform, couche: getComputedStyle(i).willChange }; });
  verifier("pendant la glisse : le verre ne montre rien de grossi (caché, pas de cercle redécoupé, pas de copie dessous) ; seule la loupe bouge", enRoute && g.verre === "hidden" && !/circle/.test(g.clip) && g.dessous === 0 && /translate/.test(g.image), JSON.stringify(g));
  verifier("…sur sa propre couche (la carte graphique la déplace)", /transform/.test(g.couche), g.couche);
  const src = lire("loupe_cartes.js"), css = lire("loupe_cartes.css");
  verifier("le code : plus de grossissement (GROSSISSEMENT), de copie grossie (copieVivante, imagesDessous), ni de cercle animé (poserVerre)", !/GROSSISSEMENT|copieVivante|imagesDessous|function poserVerre|poserDessous/.test(src));
  verifier("la plongée : la carte grandit depuis sa place dans le livre, en fondu, sans clip-path", /const d = transformeLivre\(S, B, C, 1\);/.test(src) && /el\.verre\.style\.opacity = String\(Math\.min\(1, t \* 1\.6\)/.test(src) && /clipPath = el\.verre\.style\.webkitClipPath = "none"/.test(src));
  verifier("plus de papier flouté ni d'ombre intérieure pendant la plongée", /\.loupe-papier\.flou \{ opacity: 0; \}/.test(css) && /\.loupe-papier\.flou::after \{ display: none; \}/.test(css) && !/blur\(/.test(css.replace(/\/\*[\s\S]*?\*\//g, "")));
  await p.evaluate(() => window.LOUPE_CARTES.figer(null));
  await attendreQue(() => p.evaluate(() => window.LOUPE_CARTES.etat() === "ouverte"), 15000);
  const o = await p.evaluate(() => { const v = document.querySelector("#loupe-ecran .loupe-verre"); return { etat: window.LOUPE_CARTES.etat(), vis: getComputedStyle(v).visibility, op: getComputedStyle(v).opacity }; });
  verifier("ouverte : la carte en grand, bien visible", o.etat === "ouverte" && o.vis === "visible" && Number(o.op) === 1, JSON.stringify(o));
});
verifier("aucune erreur de page", !erreurs.length, erreurs.join(" | ").slice(0, 300));

await b.close(); serveur.close();
console.log(echecs ? `\n❌ ${echecs} échec(s)` : "\n✅ Tous les contrôles passent.");
process.exit(echecs ? 1 : 0);
