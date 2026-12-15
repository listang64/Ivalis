// v555 — LE MARQUE-PAGE DE GAUCHE : UN RUBAN BRODÉ SUR LE LIVRE, L'AVATAR ET LE NOM DU PERSONNAGE EN RÉCIT.
// Nico : « le marque-page qui sort du livre côté gauche quand on est en RP, avec l'avatar de son personnage (l'image
// du ruban en lien) ; place-le sur le livre, qu'il s'adapte à toutes les tailles de livre selon l'écran ; dessus, en
// récit, l'avatar du personnage avec un flou gaussien en bas pour qu'on ne voie pas la démarcation du bas ; en dessous
// de l'avatar, son nom à la verticale, lettres serrées et empilées de façon droite et dorées, qui ajustent leur taille
// à la place qu'elles ont (selon la grandeur du nom) ; dans le RP, un clic sur le nom d'un autre personnage remplace en
// fondu l'avatar et le nom par ceux du personnage choisi, un clic ailleurs revient à notre personnage ; cliquer sur
// cette bannière ouvre la fiche perso du personnage (ou les fils invisibles si c'est un PNJ) ».
// (La mise en place du livre : celle de corrections_v548.)
//
// Lancer : IVALIS_RACINE=$(pwd) node tests_monstres/corrections_v555.mjs   (V555_CAPTURES=dossier : les captures)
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
const CAPTURES = process.env.V555_CAPTURES || "";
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
// Le banc n'a pas Internet : le ruban (724 × 2172, son corps de x 180 à 512) et les portraits, dessinés sur place.
const dessin = async (w, h, f) => { const pg = await b.newPage(); const u = await pg.evaluate(([w, h, f]) => { const c = document.createElement("canvas"); c.width = w; c.height = h;
  const x = c.getContext("2d"); new Function("x", "w", "h", f)(x, w, h); return c.toDataURL("image/png"); }, [w, h, f]); await pg.close(); return Buffer.from(u.split(",")[1], "base64"); };
const RUBAN = await dessin(724, 2172, `x.fillStyle = "#1f5a52"; x.fillRect(180, 17, 332, 2146); x.strokeStyle = "#d4a24a"; x.lineWidth = 6; x.setLineDash([14, 8]); x.strokeRect(200, 40, 292, 2080);`);
const PORTRAIT = (teinte) => dessin(600, 900, `x.fillStyle = "${teinte}"; x.fillRect(0, 0, w, h); x.fillStyle = "#f1c9a0"; x.beginPath(); x.arc(300, 200, 110, 0, 7); x.fill(); x.fillStyle = "#6b2a1a"; x.fillRect(120, 330, 360, 570);`);
const P_THORIN = await PORTRAIT("#3b4a6b"), P_DOROS = await PORTRAIT("#6b4a3b");
const demandesRuban = [];
await p.route(/Marque-page_en_ruban_teal/, r => { demandesRuban.push(r.request().url()); r.fulfill({ status: 200, contentType: 'image/png', body: RUBAN }); });
await p.route('**/portrait-thorin.png', r => r.fulfill({ status: 200, contentType: 'image/png', body: P_THORIN }));
await p.route('**/pnj-doros.png', r => r.fulfill({ status: 200, contentType: 'image/png', body: P_DOROS }));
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
await p.evaluate(() => window.appliquerVoyageDeLaPartie && window.appliquerVoyageDeLaPartie({ Position_Groupe: { Region: 5, x: 0.42, y: 0.55 } }));
await p.waitForTimeout(2500);
const cap = async (nom) => { if (CAPTURES) await p.screenshot({ path: CAPTURES + "/" + nom + ".png" }); };
const action = (sel) => p.evaluate((sel) => { const b = document.querySelector(sel); if (!b) return false; b.click(); return true; }, sel);
const PNG1 = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";
await p.route(/res\.cloudinary\.com\/.*IMG_22(49|5[0-5])_/, r => r.fulfill({ status: 200, contentType: 'image/png', body: Buffer.from(PNG1, "base64") }));

const actifs = () => p.evaluate(() => [...document.querySelectorAll(".onglet-livre.actif")].map(b => b.dataset.onglet).join(","));
const curseur = () => p.evaluate(() => {
  const c = document.getElementById("menu-livre-curseur"), a = document.querySelector(".onglet-livre.actif"), m = document.getElementById("menu-livre");
  if (!c || !a) return null;
  const rc = c.getBoundingClientRect(), ra = a.getBoundingClientRect(), rm = m.getBoundingClientRect();
  return { visible: c.classList.contains("visible") && getComputedStyle(c).opacity !== "0", centre: Math.abs((rc.left + rc.right) / 2 - (ra.left + ra.right) / 2),
    plusLarge: rc.width > ra.width, depasse: rc.bottom - rm.bottom, haut: rc.top - rm.top, trace: c.querySelector("path.bord").getAttribute("d") || "",
    transition: getComputedStyle(c).transitionProperty, losange: !!c.querySelector(".losange") };
});

// La reliure du livre ouvert (grimoire.js, RELIURE : x 68, y 43, 1931 × 1037 dans l'image de 2000 de large).
const reliure = () => p.evaluate(() => {
  const sc = document.getElementById("grimoire-scene").getBoundingClientRect(), s = sc.width / 2000;
  const m = document.getElementById("menu-livre"), rm = m.getBoundingClientRect(), bandeau = rm.height - (parseFloat(getComputedStyle(m).paddingTop) || 0);
  return { g: sc.left + 68 * s, d: sc.left + (68 + 1931) * s, h: sc.top + 43 * s, b: sc.top + (43 + 1037) * s, vw: innerWidth, vh: innerHeight,
           basMenu: rm.bottom, bandeau, ratio: (1931 * s) / (1037 * s) };
});

// Les fiches et les fils invisibles : ce qu'ils ouvriraient.
await p.evaluate(() => {
  window.__fiches = []; window.__liens = [];
  window.ouvrirFichePerso = (...a) => window.__fiches.push(a);
  window.GRIMOIRE_LIENS = Object.assign(window.GRIMOIRE_LIENS || {}, { ouvrir: (o) => window.__liens.push(o) });
});
const MSG = (texte) => [{ idDoc: "m1", ID_Partie: "P1", Auteur_ID: "MJ_IA", Auteur_Nom: "Narrateur", Est_Narration_IA: true, Texte: texte, Timestamp: Date.now() - 600000 }];
const TEXTE = 'La taverne est pleine. <span class="pnj-chat-hover"><img src="pnj-doros.png"><strong>Doros</strong></span> essuie son comptoir et toise Thorin. '
  + 'Plus loin, <strong style="color:#7a1">Bartholoméus-Grandemoustache</strong> ronfle près du feu, et Lyra compte ses pièces.';
const ruban = () => p.evaluate(() => {
  const sc = document.getElementById("grimoire-scene").getBoundingClientRect(), s = sc.width / 2000;
  const c = document.getElementById("recit-avatars"), r = c.getBoundingClientRect(), img = c.querySelector(".ruban-image");
  const a = document.getElementById("recit-avatar"), ra = a.getBoundingClientRect();
  const op = (el) => Number(getComputedStyle(el).opacity);
  return { s, visible: c.classList.contains("visible") && op(c) > 0.99, src: img ? img.getAttribute("src") : "", charge: !!(img && img.naturalWidth),
    // le corps du ruban, en unités du livre
    g: (ra.left - sc.left) / s, d: (ra.right - sc.left) / s, h: (r.top - sc.top) / s, bas: (r.bottom - sc.top) / s, ratio: r.width / r.height,
    pages: (document.getElementById("grimoire-livre").getBoundingClientRect().left - sc.left) / s };
});
const couche = (id) => p.evaluate((id) => {
  const el = document.getElementById(id), cadre = el.querySelector(".cadre-portrait"), nom = el.querySelector(".nom-portrait");
  const net = cadre.querySelector("img.net"), flou = cadre.querySelector("img.flou");
  const rc = cadre.getBoundingClientRect(), rn = nom.getBoundingClientRect(), re = el.getBoundingClientRect(), cs = getComputedStyle(nom);
  return { sortie: el.classList.contains("sortie"), opacite: Number(getComputedStyle(el).opacity), transition: getComputedStyle(el).transitionProperty,
    net: net ? net.getAttribute("src") : "", flou: flou ? flou.getAttribute("src") : "", filtreFlou: flou ? getComputedStyle(flou).filter : "",
    masqueCadre: getComputedStyle(cadre).maskImage || getComputedStyle(cadre).webkitMaskImage || "", masqueNet: net ? (getComputedStyle(net).maskImage || getComputedStyle(net).webkitMaskImage || "") : "",
    nom: nom.textContent, ecriture: cs.writingMode, orientation: cs.textOrientation, police: cs.fontFamily, taille: parseFloat(cs.fontSize), espacement: parseFloat(cs.letterSpacing),
    or: cs.backgroundClip === "text" || cs.webkitBackgroundClip === "text", fond: cs.backgroundImage,
    tient: nom.scrollHeight <= nom.clientHeight + 1, haut: rn.height, large: rn.width, sousAvatar: rn.top >= rc.top + rc.height * 0.85 - 1,
    dansRuban: rn.left >= re.left - 1 && rn.right <= re.right + 1, cadreDansRuban: rc.left >= re.left - 1 && rc.right <= re.right + 1 };
}, id);
// (un nom coupé en fin de ligne : le toucher sur son premier morceau)
const toucher = async (sel) => { const c = await p.evaluate((sel) => { const el = document.querySelector(sel); if (!el) return null; const r = el.getClientRects()[0]; return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }, sel);
  if (!c) return false; await p.mouse.click(c.x, c.y); return true; };

// =========================================================================
titre("1. LE RUBAN SUR LE LIVRE, À LA TAILLE DU LIVRE");
// =========================================================================
await section(async () => {
  await relayer(MSG(TEXTE), true);
  await p.waitForTimeout(400);
  await p.evaluate(() => document.querySelector('.onglet-livre[data-onglet="recit"]').click()); await p.waitForTimeout(3200); await pose(); await p.waitForTimeout(900);
  for (const [w, h] of [[1194, 834], [1920, 1080], [834, 1194], [2560, 1080]]) {
    await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(700); await pose(); await p.waitForTimeout(300);
    const r = await ruban();
    const det = JSON.stringify({ g: Math.round(r.g), d: Math.round(r.d), h: Math.round(r.h), bas: Math.round(r.bas), pages: Math.round(r.pages), ratio: r.ratio.toFixed(3) });
    verifier(`${w} × ${h} : le corps du ruban sur la tranche gauche (x 106 → 221 du livre, avant les pages)`, Math.abs(r.g - 106) < 2 && Math.abs(r.d - 221) < 2 && r.d < r.pages, det);
    verifier(`${w} × ${h} : son agrafe sur le bord du livre, sa pointe au-dessus du bas des pages, ses proportions gardées`, Math.abs(r.h - 65) < 2 && r.bas < 1046 && Math.abs(r.ratio - 724 / 2172) < 0.01, det);
    if (w === 1194) await cap("v555_ipad");
    if (w === 1920) await cap("v555_pc");
  }
  const r = await ruban();
  verifier("le ruban : l'image de Nico, chargée, visible en partie", r.visible && r.charge && /Marque-page_en_ruban_teal_brod/.test(r.src) && demandesRuban.length > 0, r.src.slice(-60));
});

// =========================================================================
titre("2. EN RÉCIT : LE MÉDAILLON ET LE NOM VERTICAL DORÉ");
// =========================================================================
await section(async () => {
  await p.setViewportSize({ width: 1194, height: 834 }); await p.waitForTimeout(700); await pose(); await p.waitForTimeout(600);
  const a = await couche("recit-avatar");
  verifier("mon avatar sur le ruban (Thorin)", a.sortie && a.opacite > 0.99 && /portrait-thorin\.png$/.test(a.net), JSON.stringify({ sortie: a.sortie, op: a.opacite, net: a.net }));
  verifier("Le portrait est découpé par le médaillon circulaire", await p.evaluate(() => {
    const cadre = document.querySelector("#recit-avatar-image"), style = getComputedStyle(cadre);
    return style.borderRadius === "50%" && style.overflow === "hidden" && cadre.clientHeight === cadre.clientWidth
      && cadre.querySelectorAll("img").length === 1;
  }));
  verifier("l'avatar tient dans la largeur du ruban", a.cadreDansRuban);
  verifier("le nom : le prénom, à la verticale, lettres droites empilées", a.nom === "Thorin" && a.ecriture === "vertical-rl" && a.orientation === "upright" && a.espacement >= 0 && a.haut > a.large * 2,
    JSON.stringify({ nom: a.nom, ecriture: a.ecriture, orientation: a.orientation, esp: a.espacement, h: Math.round(a.haut), l: Math.round(a.large) }));
  verifier("le nom : doré (dégradé d'or dans les lettres), sous l'avatar, dans le ruban, et il tient", a.or && /gradient/.test(a.fond) && a.sousAvatar && a.dansRuban && a.tient && /Cinzel/.test(a.police),
    JSON.stringify({ or: a.or, sous: a.sousAvatar, dans: a.dansRuban, tient: a.tient, police: a.police }));
  if (CAPTURES) await p.screenshot({ path: CAPTURES + "/v555_ruban.png", clip: await p.evaluate(() => { const r = document.getElementById("recit-avatars").getBoundingClientRect(); return { x: Math.max(0, r.left - 20), y: Math.max(0, r.top - 10), width: r.width + 140, height: r.height + 20 }; }) });
});

// =========================================================================
titre("3. UN NOM TOUCHÉ : SON AVATAR EN FONDU ; AILLEURS : LE MIEN REVIENT");
// =========================================================================
await section(async () => {
  verifier("les noms du récit se touchent (Doros, Bartholoméus-Grandemoustache)", await p.evaluate(() => !!document.querySelector('.nom-livre[data-nom="Doros"]') && !!document.querySelector('.nom-livre[data-nom="Bartholoméus-Grandemoustache"]')));
  await toucher('.nom-livre[data-nom="Doros"]'); await p.waitForTimeout(150);
  const t0 = await couche("recit-portrait");
  await p.waitForTimeout(700);
  const d = await couche("recit-portrait"), moi = await couche("recit-avatar");
  verifier("Doros : son avatar et son nom remplacent les miens", d.sortie && d.opacite > 0.99 && /pnj-doros\.png$/.test(d.net) && d.nom === "Doros" && moi.opacite < 0.01,
    JSON.stringify({ sortie: d.sortie, op: d.opacite, net: d.net, nom: d.nom, moi: moi.opacite }));
  verifier("en fondu (l'opacité glisse, pas un saut)", /opacity|all/.test(d.transition) && t0.opacite > 0.01 && t0.opacite < 0.99, JSON.stringify({ transition: d.transition, apres150ms: t0.opacite }));
  await toucher('.nom-livre[data-nom="Bartholoméus-Grandemoustache"]'); await p.waitForTimeout(700);
  const l = await couche("recit-portrait");
  verifier("un nom plus long : les lettres rapetissent pour tenir", l.nom === "Bartholoméus-Grandemoustache" && l.tient && l.taille < d.taille * 0.7, JSON.stringify({ nom: l.nom, tient: l.tient, taille: l.taille, doros: d.taille }));
  // un toucher ailleurs (sur le texte du récit, pas sur un nom)
  const ailleurs = await p.evaluate(() => { const m = [...document.querySelectorAll(".page-suite .mot")].find(x => !x.closest(".nom-livre")); const r = m.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  await p.mouse.click(ailleurs.x, ailleurs.y); await p.waitForTimeout(700);
  const apres = await couche("recit-portrait"), moi2 = await couche("recit-avatar");
  verifier("un toucher ailleurs : mon personnage revient", !apres.sortie && apres.opacite < 0.01 && moi2.opacite > 0.99 && moi2.nom === "Thorin", JSON.stringify({ portrait: apres.opacite, moi: moi2.opacite }));
});

// =========================================================================
titre("4. LA BANNIÈRE TOUCHÉE : LA FICHE DU HÉROS, LES FILS INVISIBLES D'UN PNJ");
// =========================================================================
await section(async () => {
  await p.waitForTimeout(1300);   // (v428) juste après qu'un nom est rentré, le sien n'ouvre rien un instant
  await toucher("#recit-avatar"); await p.waitForTimeout(300);
  const f = await p.evaluate(() => window.__fiches.slice());
  verifier("mon ruban : ma fiche de personnage (Thorin)", f.length === 1 && f[0][0] === "H1", JSON.stringify(f));
  await toucher('.nom-livre[data-nom="Doros"]'); await p.waitForTimeout(700);
  await toucher("#recit-portrait"); await p.waitForTimeout(300);
  const l = await p.evaluate(() => window.__liens.slice());
  verifier("le ruban d'un PNJ (Doros) : ses fils invisibles", l.length === 1 && l[0].nom === "Doros", JSON.stringify(l));
  verifier("le héros d'un autre joueur, touché dans le texte : sa fiche", await (async () => {
    await p.waitForTimeout(1300); await toucher('.nom-livre[data-nom="Lyra"]'); await p.waitForTimeout(700); await toucher("#recit-portrait"); await p.waitForTimeout(300);
    const f2 = await p.evaluate(() => window.__fiches.slice()); return f2.length === 2 && f2[1][0] === "H2"; })());
});

// =========================================================================
titre("v613. TÊTES DÉCALÉES DANS LE MÉDAILLON");
await section(async () => {
  const essais = await p.evaluate(async () => {
    const { chargerMedaillon } = await import("./portrait_livre.js?v=2");
    const cadre = document.createElement("div");
    cadre.className = "cadre-portrait";
    cadre.style.cssText = "width:120px;top:0;left:0";
    document.body.append(cadre);
    const mesures = [];
    for (const [x, y, largeur] of [[90, 92, 520], [434, 213, 520], [260, 100, 520], [715, 145, 900], [168, 160, 900], [706, 110, 900]]) {
      const c = document.createElement("canvas");
      c.width = largeur; c.height = 900;
      const ctx = c.getContext("2d");
      ctx.fillRect(x-57, y-60, 114, 123);
      ctx.fillRect(x-86, y+63, 205, 780-y);
      // Large cape, accessoire fin et poussière aux bords d'une toile carrée.
      if (largeur === 900) {
        ctx.fillRect(23, y + 145, 850, 360);
        ctx.fillRect(39, 12, 21, 390);
        ctx.globalAlpha = .15;
        ctx.fillRect(0, 0, 900, 900);
      }
      ctx.fillRect(18, 5, 6, 8);
      chargerMedaillon(cadre, c.toDataURL(), "Avatar", "");
      for (let i=0; i<60 && !cadre.querySelector("img"); i++) await new Promise(requestAnimationFrame);
      const a = cadre.querySelector("img").getBoundingClientRect(), r = cadre.getBoundingClientRect();
      const dx = (a.left + x * a.width / largeur - r.left) / r.width - .5;
      const dy = (a.top + y * a.height / 900 - r.top) / r.height - .5;
      mesures.push({dx, dy, rayon: 60 * a.height / 900 / r.height});
    }
    const carre = document.createElement("canvas");
    carre.width = carre.height = 240;
    carre.getContext("2d").fillRect(0,0,240,240);
    chargerMedaillon(cadre, carre.toDataURL(), "Portrait carré", "");
    for (let i=0; i<60 && !cadre.querySelector("img"); i++) await new Promise(requestAnimationFrame);
    const photo = cadre.querySelector("img").getBoundingClientRect(), r = cadre.getBoundingClientRect();
    const diametre = photo.width / r.width;
    cadre.remove();
    return { mesures, diametre };
  });
  verifier("Le portrait carré déjà centré ne passe pas sous la monture", essais.diametre >= .84 && essais.diametre <= .88);
  verifier("Têtes à gauche, à droite, en hauteur et sur toile carrée, à l'intérieur du cercle utile", essais.mesures.every(m =>
    Math.abs(m.dx) < .035 && Math.abs(m.dy) < .1 && m.rayon > .16 && Math.hypot(m.dx,m.dy)+m.rayon < .405), JSON.stringify(essais));
});

titre("5. HORS DU RÉCIT ET LIVRAISON");
// =========================================================================
await section(async () => {
  await p.mouse.click(5, 5); await p.waitForTimeout(300);
  await p.evaluate(() => document.querySelector('.onglet-livre[data-onglet="carte"]').click()); await p.waitForTimeout(3200); await pose(); await p.waitForTimeout(900);
  const r = await ruban(), a = await couche("recit-avatar");
  // (v556) le ruban n'est plus là hors des pages du récit.
  verifier("sur la carte : le ruban s'en va (v556), sans avatar ni nom", !r.visible && !a.sortie && a.opacite < 0.01, JSON.stringify({ visible: r.visible, sortie: a.sortie, op: a.opacite }));
  const html = lire("index.html");
  const v = (f) => Number((new RegExp('"' + f.replace(/\./g, "\\.") + "\\?v=(\\d+)").exec(html) || [])[1]);
  verifier("grimoire_recit.js et grimoire_recit.css ont changé de version", v("grimoire_recit.js") >= 47 && v("grimoire_recit.css") >= 34, `${v("grimoire_recit.js")} / ${v("grimoire_recit.css")}`);
  const version = JSON.parse(lire("version.json")).version, trace = Number((/VERSION_IVALIS = (\d+);/.exec(lire("trace_combat.js")) || [])[1]);
  verifier("version 555 ou plus", version >= 555 && trace >= 555, `${version} / ${trace}`);
  verifier("pas d'erreur dans la page", !erreurs.length, erreurs.slice(0, 3).join(" | "));
});

await b.close(); serveur.close();
console.log("\n" + (echecs ? `${echecs} CONTRÔLE(S) EN ÉCHEC` : "TOUS LES CONTRÔLES PASSENT"));
process.exit(echecs ? 1 : 0);
