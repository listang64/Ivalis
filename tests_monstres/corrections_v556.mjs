// v556 — LE RUBAN SEULEMENT SUR LES PAGES DU RÉCIT, EN FONDU ; LES BORDS DE L'AVATAR ADOUCIS ;
// LES ANCIENS PAPIERS RENTRÉS NE SE VOIENT PLUS ; DEUX PETITES FLÈCHES BLANCHES AU BAS DU LIVRE.
// Nico : « ce bandeau-là doit apparaître que quand on est sur les pages de récits. Fais-le apparaître / disparaître
// en fondu. Et pour l'avatar, sur ses bords droit et gauche, fais un très léger dégradé » ; « le bouton sur les pages
// RP pour tourner la page, enlève-le. À la place, mets au milieu du livre, tout en bas de l'écran et en tout petit,
// deux petites flèches blanches » ; « les anciens post-it […] inutile de les afficher masqués maintenant qu'ils ne
// servent plus ».
// (La mise en place : celle de corrections_v555.)
//
// Lancer : IVALIS_RACINE=$(pwd) node tests_monstres/corrections_v556.mjs   (V556_CAPTURES=dossier : les captures)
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
const CAPTURES = process.env.V556_CAPTURES || "";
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


const fleches = () => p.evaluate(() => {
  const sc = document.getElementById("grimoire-scene").getBoundingClientRect(), s = sc.width / 2000;
  const f = document.getElementById("recit-fleches"); if (!f) return null;
  const r = f.getBoundingClientRect(), bs = [...f.querySelectorAll(".fleche-recit")], path = f.querySelector("path");
  return { n: bs.length, sens: bs.map(b => b.dataset.sens).join(","), visible: f.classList.contains("visible") && Number(getComputedStyle(f).opacity) > 0.99,
    cache: Number(getComputedStyle(f).opacity) < 0.01, transition: getComputedStyle(f).transitionProperty,
    centre: ((r.left + r.right) / 2 - sc.left) / s, basEcran: innerHeight - r.bottom, hautRelatif: r.height / innerHeight, large: r.width / innerWidth,
    blanc: path ? getComputedStyle(path).stroke : "", ancienne: document.querySelectorAll(".fleche-suite").length };
});
const papiers = () => p.evaluate(() => [...document.querySelectorAll(".recit-ecriture")].map(e => {
  const pp = e.querySelector(".papier-ecriture"); return { id: e.id, sortie: e.classList.contains("sortie"), vis: pp ? getComputedStyle(pp).visibility : "?" }; }));

// =========================================================================
titre("1. SUR LES PAGES DU RÉCIT : LE DÉROULEMENT SOUS L’AGRAFE");
// =========================================================================
await section(async () => {
  await relayer(MSG(TEXTE), true);
  await p.waitForTimeout(400);
  await p.evaluate(() => document.querySelector('.onglet-livre[data-onglet="recit"]').click()); await p.waitForTimeout(3200); await pose(); await p.waitForTimeout(900);
  const r = await ruban();
  verifier("en récit : le ruban est là", r.visible && r.charge, JSON.stringify({ visible: r.visible }));
  const mouvement = await p.evaluate(async () => {
    const racine = document.querySelector("#recit-avatars");
    const tissu = racine.querySelector(".tissu-recit");
    const positions = [];
    for (const visible of [false, true]) {
      racine.classList.toggle("visible", visible);
      const trajet = tissu.getAnimations().find(a => a.transitionProperty === "transform");
      if (!trajet) return [];
      trajet.pause();
      const { delay, duration } = trajet.effect.getTiming();
      const y = [];
      for (const f of [.01, .5, .99]) {
        trajet.currentTime = delay + duration * f;
        y.push(new DOMMatrix(getComputedStyle(tissu).transform).m42);
      }
      trajet.finish();
      positions.push({ y, opaque: getComputedStyle(racine).opacity === "1" });
      await new Promise(requestAnimationFrame);
    }
    return positions;
  });
  verifier("Le tissu remonte et redescend sous l’agrafe, sans fondu", mouvement.length === 2 &&
    mouvement.every(({y,opaque},i) => opaque && (i ? y[0] < y[1] && y[1] < y[2] : y[0] > y[1] && y[1] > y[2])), JSON.stringify(mouvement));
  await p.emulateMedia({reducedMotion:"reduce"});
  verifier("Mouvements réduits : le ruban apparaît sans oscillation", await p.evaluate(() =>
    getComputedStyle(document.querySelector(".passant-recit")).animationName === "none"
    && getComputedStyle(document.querySelector(".tissu-recit")).transitionDuration === "0s"));
  await p.emulateMedia({reducedMotion:"no-preference"});
  if (CAPTURES) await p.screenshot({ path: CAPTURES + "/v556_recit.png" });
});

// =========================================================================
titre("2. LES DEUX PETITES FLÈCHES BLANCHES AU BAS DU LIVRE");
// =========================================================================
await section(async () => {
  for (const [w, h] of [[1194, 834], [1920, 1080], [834, 1194]]) {
    await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(700); await pose(); await p.waitForTimeout(600);
    const f = await fleches();
    verifier(`${w} × ${h} : deux flèches (précédente, suivante), au milieu du livre, tout en bas de l'écran, toutes petites`,
      f && f.n === 2 && f.sens === "prec,suiv" && f.visible && Math.abs(f.centre - 1008) < 3 && f.basEcran >= 0 && f.basEcran < h * 0.05 && f.hautRelatif < 0.06 && f.large < 0.08, JSON.stringify(f));
    verifier(`${w} × ${h} : blanches ; plus de petite flèche noire dans la page`, f && /rgb\(255, 255, 255\)/.test(f.blanc) && f.ancienne === 0, JSON.stringify({ blanc: f && f.blanc, ancienne: f && f.ancienne }));
  }
  await p.setViewportSize({ width: 1194, height: 834 }); await p.waitForTimeout(700); await pose(); await p.waitForTimeout(500);
  // ce que les flèches demandent au livre
  await p.evaluate(() => { const pf = window.GRIMOIRE.pageFlip(); window.__tours = []; pf.__n = pf.flipNext; pf.__p = pf.flipPrev;
    pf.flipNext = (c) => window.__tours.push("suiv:" + c); pf.flipPrev = (c) => window.__tours.push("prec:" + c); });
  await toucher('#recit-fleches .fleche-recit[data-sens="suiv"]'); await p.waitForTimeout(300);
  await toucher('#recit-fleches .fleche-recit[data-sens="prec"]'); await p.waitForTimeout(300);
  const tours = await p.evaluate(() => { const pf = window.GRIMOIRE.pageFlip(); pf.flipNext = pf.__n; pf.flipPrev = pf.__p; return window.__tours.slice(); });
  verifier("la flèche de droite tourne la page en avant, celle de gauche en arrière", tours.join(",") === "suiv:bottom,prec:bottom", tours.join(","));
  if (CAPTURES) await p.screenshot({ path: CAPTURES + "/v556_fleches.png", clip: { x: 0, y: 834 - 120, width: 1194, height: 120 } });
});

// =========================================================================
titre("3. HORS DU RÉCIT : PLUS DE RUBAN NI DE FLÈCHES ; LES PAPIERS RENTRÉS INVISIBLES");
// =========================================================================
await section(async () => {
  await p.mouse.click(5, 5); await p.waitForTimeout(300);
  await p.evaluate(() => document.querySelector('.onglet-livre[data-onglet="carte"]').click()); await p.waitForTimeout(3200); await pose(); await p.waitForTimeout(900);
  const r = await ruban(), op = await p.evaluate(() => getComputedStyle(document.getElementById("recit-avatars")).visibility), f = await fleches();
  verifier("sur la carte : le ruban s'est effacé", !r.visible && op === "hidden", JSON.stringify({ visible: r.visible, op }));
  verifier("sur la carte : les flèches aussi", f && f.cache && !f.visible, JSON.stringify(f));
  const pp = await papiers();
  verifier("les papiers rentrés (écriture, Lecture terminée, voyage) ne sont plus là, même cachés sous le livre", pp.length >= 2 && pp.filter(x => !x.sortie).every(x => x.vis === "hidden"), JSON.stringify(pp));
  // un papier qui ressort se revoit
  const sorti = await p.evaluate(() => { const e = document.getElementById("recit-lecture"); e.classList.add("sortie"); const v = getComputedStyle(e.querySelector(".papier-ecriture")).visibility; e.classList.remove("sortie"); return v; });
  verifier("un papier qui sort se voit de nouveau", sorti === "visible", sorti);
  if (CAPTURES) await p.screenshot({ path: CAPTURES + "/v556_carte.png" });
  await p.evaluate(() => document.querySelector('.onglet-livre[data-onglet="recit"]').click()); await p.waitForTimeout(3200); await pose(); await p.waitForTimeout(900);
  const r2 = await ruban(), f2 = await fleches();
  verifier("retour au récit : le ruban et les flèches reviennent", r2.visible && f2.visible, JSON.stringify({ ruban: r2.visible, fleches: f2.visible }));
});

// =========================================================================
titre("4. LIVRAISON");
// =========================================================================
await section(async () => {
  const html = lire("index.html");
  const v = (f) => Number((new RegExp('"' + f.replace(/\./g, "\\.") + "\\?v=(\\d+)").exec(html) || [])[1]);
  verifier("grimoire_recit.js et grimoire_recit.css ont changé de version", v("grimoire_recit.js") >= 48 && v("grimoire_recit.css") >= 35, `${v("grimoire_recit.js")} / ${v("grimoire_recit.css")}`);
  verifier("plus de FLECHE_SUITE dans le code du récit", !/FLECHE_SUITE|fleche-suite/.test(lire("grimoire_recit.js") + lire("grimoire_recit.css")));
  const version = JSON.parse(lire("version.json")).version, trace = Number((/VERSION_IVALIS = (\d+);/.exec(lire("trace_combat.js")) || [])[1]);
  verifier("version 556 ou plus", version >= 556 && trace >= 556, `${version} / ${trace}`);
  verifier("pas d'erreur dans la page", !erreurs.length, erreurs.slice(0, 3).join(" | "));
});

await b.close(); serveur.close();
console.log("\n" + (echecs ? `${echecs} CONTRÔLE(S) EN ÉCHEC` : "TOUS LES CONTRÔLES PASSENT"));
process.exit(echecs ? 1 : 0);
