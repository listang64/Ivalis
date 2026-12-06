// v548 — LE BANDEAU : L'ONGLET TOUCHÉ RESTE, LE CADRE EN TRAPÈZE QUI GLISSE, LE SON SANS TRAITS ;
// LE RÉCIT : LA PLUME DES JOUEURS ET L'APPEL DU NARRATEUR DANS LE LIVRE, À LA SUITE DU TEXTE.
// Nico : « quand on clique par exemple de Carte à Récit, le bouton sélectionné sursaute vers Tâches, revient à
// Récit et clignote trois fois : quand on clique sur un onglet, que la sélection reste et ne s'actualise pas en
// fonction de là où se trouvent les pages ; si on tourne la page manuellement, l'affichage va sur le bon onglet » ;
// « l'onglet sélectionné, une forme un peu trapèze qui ressort un peu, de manière fluide quand il bouge sur un
// autre onglet » ; « enlève les deux traits de séparation autour du symbole du son » ; « le gros post-it où les
// joueurs écrivent leur RP, intégré de façon dynamique à la suite du RP : un bouton en noir stylisé à la main ;
// le premier qui écrit bloque les autres ; fini, l'animation des lettres qui partent dans le livre » ; « enlève
// le post-it narrateur ; à la place, un bouton discret comme écrit à la main à la fin du récit, avec le nombre
// de votes des joueurs qui demandent à l'envoyer ».
// (La mise en place du livre : celle de corrections_v387.)
//
// Lancer : IVALIS_RACINE=$(pwd) node tests_monstres/corrections_v548.mjs   (V548_CAPTURES=dossier : les captures)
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
const CAPTURES = process.env.V548_CAPTURES || "";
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

// =========================================================================
titre("1. LE BANDEAU : L'ONGLET TOUCHÉ RESTE ALLUMÉ PENDANT QUE LES PAGES DÉFILENT");
// =========================================================================
await section(async () => {
  await relayer([{ idDoc: "m1", ID_Partie: "P1", Auteur_ID: "MJ_IA", Auteur_Nom: "Narrateur", Est_Narration_IA: true, Texte: "La taverne est pleine. Le feu crépite dans l'âtre et les marins chantent.", Timestamp: Date.now() - 600000 }], true);
  await p.evaluate(() => document.querySelector('.onglet-livre[data-onglet="carte"]').click()); await p.waitForTimeout(3200); await pose(); await p.waitForTimeout(600);
  verifier("sur la carte : l'onglet Carte allumé", (await actifs()) === "carte", await actifs());
  await p.evaluate(() => { window.__vus = []; window.__guet = setInterval(() => { const a = [...document.querySelectorAll(".onglet-livre.actif")].map(b => b.dataset.onglet).join(","); if (window.__vus[window.__vus.length - 1] !== a) window.__vus.push(a); }, 15); });
  await p.evaluate(() => document.querySelector('.onglet-livre[data-onglet="recit"]').click());
  await p.waitForTimeout(3500); await pose(); await p.waitForTimeout(900);
  const vus = await p.evaluate(() => { clearInterval(window.__guet); return window.__vus; });
  verifier("Carte → Récit : l'onglet passe à Récit et n'en bouge plus (ni Tâches, ni clignotement)", vus.length === 1 && vus[0] === "recit", JSON.stringify(vus));
  verifier("le livre est bien sur le récit", await p.evaluate(() => { const i = window.GRIMOIRE_PAGEFLIP.getCurrentPageIndex(); return i >= window.GRIMOIRE_RECIT.PREMIERE_RECIT - 2; }));
  // Une page tournée à la main : l'onglet suit les pages.
  await p.evaluate(() => { const g = window.GRIMOIRE; g.allerALaPage(g.premiereDeLaSuite ? 5 : 5); }); await p.waitForTimeout(2600); await pose(); await p.waitForTimeout(500);
  const apres = await actifs();
  verifier("une page tournée ensuite (pas par un onglet) : l'onglet de la page (la carte)", apres === "carte", apres);
  await p.evaluate(() => document.querySelector('.onglet-livre[data-onglet="recit"]').click()); await p.waitForTimeout(3200); await pose(); await p.waitForTimeout(800);
  await p.evaluate(() => { window.__vus = []; window.__guet = setInterval(() => { const a = [...document.querySelectorAll(".onglet-livre.actif")].map(b => b.dataset.onglet).join(","); if (window.__vus[window.__vus.length - 1] !== a) window.__vus.push(a); }, 15); });
  await p.evaluate(() => window.GRIMOIRE_PAGEFLIP.flipPrev("top")); await p.waitForTimeout(1600); await pose(); await p.waitForTimeout(400);
  const main = await p.evaluate(() => { clearInterval(window.__guet); return window.__vus; });
  const ici = await p.evaluate(() => window.GRIMOIRE_PAGEFLIP.getCurrentPageIndex());
  verifier("la page tournée à la main vers le sommaire du récit : l'onglet suit (Récit, toujours la suite du livre)", main.every(x => x === "recit" || x === "") && (await actifs()) === "recit", JSON.stringify(main) + " page " + ici);
  // (v548) La cause du saut sur Tâches : Récit demandé pendant qu'une page tourne, et des pages (combats, groupe…) qui
  // entrent avant le récit entre-temps — le numéro gardé en attente tombait quelques pages trop tôt (ou trop loin).
  await p.evaluate(() => window.GRIMOIRE.allerALaPage(5)); await p.waitForTimeout(2600); await pose(); await p.waitForTimeout(400);
  const course = await p.evaluate(async () => {
    const g = window.GRIMOIRE, pf = window.GRIMOIRE_PAGEFLIP, attendre = (ms) => new Promise(r => setTimeout(r, ms));
    pf.flipNext("top"); await attendre(40);
    const neuves = [0, 1].map(() => { const d = document.createElement("div"); d.className = "page-grimoire page-papier page-essai-v548"; return d; });
    const avant = g.premiereDeLaSuite();
    g.definirPrive(neuves);                                         // deux pages entrent avant le récit (posées quand la page se pose)
    while (pf.getState() !== "read") await attendre(0);
    window.GRIMOIRE_RECIT.allerAuRecit();                          // Récit demandé à l'instant où la page se pose, avant ces pages
    for (let k = 0; k < 80 && !(pf.getState() === "read" && !g.defileEnCours()); k++) await attendre(100);
    await attendre(1500);
    for (let k = 0; k < 80 && !(pf.getState() === "read" && !g.defileEnCours()); k++) await attendre(100);
    const ici = pf.getCurrentPageIndex(), pr = window.GRIMOIRE_RECIT.PREMIERE_RECIT;
    const r = { ici, premiere: pr, pages: window.GRIMOIRE_RECIT.etat().pagesRecit, entrees: g.premiereDeLaSuite() - avant };
    g.definirPrive([]);
    return r;
  });
  await p.waitForTimeout(800); await pose();
  verifier("Récit demandé quand une page se pose, deux pages entrées avant le récit entre-temps : le livre arrive bien sur le récit (pas deux pages plus loin)", course.entrees === 2 && course.ici >= course.premiere - 1 && course.ici <= course.premiere + Math.max(course.pages, 2) - 1, JSON.stringify(course));
});

// =========================================================================
titre("2. LE CADRE EN TRAPÈZE, QUI GLISSE ; LE HAUT-PARLEUR SANS TRAITS");
// =========================================================================
await section(async () => {
  const c = await curseur();
  verifier("un cadre visible, centré sous l'onglet allumé, un peu plus large que lui", c && c.visible && c.centre < 2 && c.plusLarge, JSON.stringify(c));
  verifier("il ressort sous le bandeau, un losange doré au bas", c && c.depasse > 3 && c.haut > 0 && c.losange, JSON.stringify(c));
  const pts = (c.trace.match(/-?[\d.]+/g) || []).map(Number);
  // M (pente) 1.5 H (w - pente) … L (w) (h) H (0)… : le haut plus étroit que le bas.
  verifier("un trapèze : le haut plus étroit que le bas", pts.length > 8 && pts[0] > 4 && /H 1\.2 L/.test(c.trace), c.trace.slice(0, 90));
  verifier("il glisse (transition sur sa position et sa largeur)", /transform/.test(c.transition) && /width/.test(c.transition), c.transition);
  // Il glisse vraiment : pris en cours de route, il est entre l'ancien onglet et le nouveau.
  const x0 = await p.evaluate(() => document.getElementById("menu-livre-curseur").getBoundingClientRect().left);
  await p.evaluate(() => document.querySelector('.onglet-livre[data-onglet="carte"]').click()); await p.waitForTimeout(160);
  const enRoute = await p.evaluate(() => document.getElementById("menu-livre-curseur").getBoundingClientRect().left);
  await p.waitForTimeout(3200); await pose(); await p.waitForTimeout(600);
  const x1 = await p.evaluate(() => document.getElementById("menu-livre-curseur").getBoundingClientRect().left);
  verifier("de Récit à Carte : pris en route, le cadre est entre les deux", (enRoute - x0) * (enRoute - x1) < 0, `${x0.toFixed(0)} → ${enRoute.toFixed(0)} → ${x1.toFixed(0)}`);
  const c2 = await curseur();
  verifier("arrivé, centré sous Carte", (await actifs()) === "carte" && c2.centre < 2, JSON.stringify(c2));
  const son = await p.evaluate(() => getComputedStyle(document.getElementById("menu-livre-son")).boxShadow);
  verifier("le haut-parleur : plus de traits de séparation", son === "none", son);
  await cap("v548_bandeau");
});

// =========================================================================
titre("3. LE RÉCIT : LA PLUME DES JOUEURS DANS LE LIVRE, À LA SUITE DU TEXTE");
// =========================================================================
await section(async () => {
  await p.evaluate(() => document.querySelector('.onglet-livre[data-onglet="recit"]').click()); await p.waitForTimeout(3500); await pose(); await p.waitForTimeout(900);
  const z = await p.evaluate(() => {
    const zone = document.getElementById("recit-ecriture"), place = zone && zone.closest(".place-ecriture"), page = zone && zone.closest(".page-suite");
    const mots = [...document.querySelectorAll(".page-suite .mot")], dernier = mots[mots.length - 1];
    const rz = zone.getBoundingClientRect(), rp = page ? page.getBoundingClientRect() : null, rd = dernier.getBoundingClientRect();
    const ecrire = document.getElementById("recit-ecrire"), saisie = document.getElementById("recit-saisie");
    return { dansLeLivre: !!place && !!page && document.getElementById("grimoire-livre").contains(zone), sousLeTexte: rz.top >= rd.bottom - 2,
      dansLaPage: rp && rz.left >= rp.left - 1 && rz.right <= rp.right + 1 && rz.bottom <= rp.bottom + 1,
      bouton: ecrire.offsetParent !== null ? ecrire.textContent.trim() : "", saisieCachee: saisie.offsetParent === null,
      police: getComputedStyle(ecrire).fontFamily, couleur: getComputedStyle(ecrire).color, cadre: !!ecrire.querySelector(".cadre-main path"),
      vieuxPostit: !!document.querySelector(".recit-postit, .papier-postit"), dehors: [...document.querySelectorAll("#grimoire-scene > .recit-ecriture:not(.recit-lecture):not(.voyage-postit)")].length };
  });
  verifier("la zone d'écriture est dans le livre, dans la page, juste sous le dernier mot du récit", z.dansLeLivre && z.sousLeTexte && z.dansLaPage, JSON.stringify(z));
  verifier("plus de papier qui sort du livre, plus de post-it du Narrateur", !z.vieuxPostit && z.dehors === 0, JSON.stringify(z));
  verifier("un bouton noir, tracé à la main : « Écrire pour Thorin » ; la page d'écriture fermée", z.bouton === "Écrire pour Thorin" && z.saisieCachee && /Caveat/.test(z.police) && z.couleur === "rgb(18, 11, 6)" && z.cadre, JSON.stringify(z));
  await cap("v548_recit_bouton");
  await p.evaluate(() => { window.__plumes = []; window.__partie = {}; window.modifierPartie = async (f) => { const r = f(window.__partie); window.__plumes.push(r); if (r && r.maj) Object.assign(window.__partie, r.maj); return r ? (r.resultat !== undefined ? r.resultat : true) : null; }; });
  const r = await centre("#recit-ecrire");
  await p.mouse.click(r.x, r.y); await p.waitForTimeout(500);
  const o = await p.evaluate(() => ({ ouverte: document.getElementById("recit-ecriture").classList.contains("ouverte"), visible: document.getElementById("recit-saisie").offsetParent !== null,
    focus: document.activeElement && document.activeElement.id, bouton: document.getElementById("recit-ecrire").offsetParent !== null, page: window.GRIMOIRE_PAGEFLIP.getState() }));
  verifier("un toucher sur le bouton : la page d'écriture s'ouvre, le curseur dedans (le livre ne tourne pas)", o.ouverte && o.visible && o.focus === "recit-saisie" && !o.bouton && o.page === "read", JSON.stringify(o));
  await p.keyboard.type("Je pose ma chope sur le comptoir."); await p.waitForTimeout(400);
  const pris = await p.evaluate(() => JSON.parse(JSON.stringify(window.__partie)));
  verifier("ma première lettre : la plume est à moi (les autres sont bloqués)", pris.Plume_Recit && pris.Plume_Recit.Joueur === "J1", JSON.stringify(pris));
  await cap("v548_recit_ecriture");
  // Le poste de Lyra, vu d'ici : quand elle tient la plume, mon bouton laisse place à son nom.
  await p.keyboard.press("Control+a"); await p.keyboard.press("Backspace"); await p.evaluate(() => document.activeElement.blur()); await p.waitForTimeout(500);
  await p.evaluate(() => { window.__partie = {}; window.livreRecitPartie({ Plume_Recit: { Joueur: "J2", Nom: "Lyra", Depuis: Date.now() } }); }); await p.waitForTimeout(500);
  const g = await p.evaluate(() => ({ grise: document.getElementById("recit-ecriture").classList.contains("grise"), bouton: document.getElementById("recit-ecrire").offsetParent !== null,
    mot: document.getElementById("recit-plume-occupee").offsetParent !== null ? document.getElementById("recit-plume-occupee").textContent : "" }));
  verifier("Lyra tient la plume : plus de bouton chez moi, « Lyra écrit… » à la place", g.grise && !g.bouton && /Lyra écrit/.test(g.mot), JSON.stringify(g));
  await p.evaluate(() => window.livreRecitPartie({ Plume_Recit: null })); await p.waitForTimeout(400);
  verifier("elle a fini : le bouton revient", await p.evaluate(() => document.getElementById("recit-ecrire").offsetParent !== null));
  // J'écris, j'envoie : les lettres partent en poussière vers le livre, le texte s'y récrit.
  const r2 = await centre("#recit-ecrire"); await p.mouse.click(r2.x, r2.y); await p.waitForTimeout(400);
  await p.keyboard.type("Je trinque à la santé de Varos !"); await p.waitForTimeout(300);
  await p.keyboard.press("Enter"); await p.waitForTimeout(350);
  const vol = await p.evaluate(() => ({ lettres: document.querySelectorAll(".poussiere-texte span").length, grains: document.querySelectorAll(".grain-poussiere").length }));
  verifier("envoyé : chaque lettre s'envole vers le livre (la poussière)", vol.lettres >= 20 && vol.grains > 0, JSON.stringify(vol));
  await p.waitForTimeout(4500);
  const fin = await p.evaluate(() => ({ ajout: (window.__ajouts || []).some(a => a.col === "Messages_Chat" && a.data.Texte === "Je trinque à la santé de Varos !" && a.data.Texte_Livre),
    plume: window.__partie.Plume_Recit, ouverte: document.getElementById("recit-ecriture").classList.contains("ouverte") }));
  verifier("…le texte part au livre (récrit par la plume du Narrateur), la plume est rendue, la page d'écriture se referme", fin.ajout && fin.plume === null && !fin.ouverte, JSON.stringify(fin));
  // Le texte arrive dans le livre : la zone reste au bout, sous lui.
  const ajout = await p.evaluate(() => window.__ajouts.find(a => a.data.Texte === "Je trinque à la santé de Varos !").data);
  await relayer([{ idDoc: "m1", ID_Partie: "P1", Auteur_ID: "MJ_IA", Auteur_Nom: "Narrateur", Est_Narration_IA: true, Texte: "La taverne est pleine. Le feu crépite dans l'âtre et les marins chantent.", Timestamp: Date.now() - 600000 },
                 { idDoc: "m2", ...ajout }], false);
  await p.waitForFunction(() => !document.querySelector('.mot.a-ecrire[data-e="m2"]'), null, { timeout: 20000 }).catch(() => {});
  await p.waitForTimeout(500);
  const suite = await p.evaluate(() => { const mots = [...document.querySelectorAll('.page-suite .mot[data-e="m2"]')], d = mots[mots.length - 1], z = document.getElementById("recit-ecriture");
    return { mots: mots.length, sous: d && z.getBoundingClientRect().top >= d.getBoundingClientRect().bottom - 2, bouton: document.getElementById("recit-ecrire").offsetParent !== null }; });
  verifier("le texte écrit dans le livre : la zone reste au bout, juste dessous, prête", suite.mots > 3 && suite.sous && suite.bouton, JSON.stringify(suite));
});

// =========================================================================
titre("4. L'APPEL DU NARRATEUR : UN MOT À LA MAIN AU BOUT DU RÉCIT, AVEC LES VOTES");
// =========================================================================
await section(async () => {
  // Les deux joueurs sont là (camp.js, joueursConnectes).
  await p.evaluate(async () => { window.CAMP = Object.assign(window.CAMP || {}, { joueursConnectes: async () => new Set(["J1", "J2"]) }); await window.GRIMOIRE_RECIT.rafraichirConnectes(true); });
  await p.waitForTimeout(300);
  const n0 = await p.evaluate(() => { const b = document.getElementById("recit-postit"); return { visible: b.offsetParent !== null, texte: b.textContent.trim(), dans: !!b.closest(".place-ecriture"),
    police: getComputedStyle(b).fontFamily, discret: Number(getComputedStyle(b).opacity) < 0.95, taille: parseFloat(getComputedStyle(b).fontSize), ecrire: parseFloat(getComputedStyle(document.getElementById("recit-ecrire")).fontSize) }; });
  verifier("sous la plume, dans le livre : « Appeler le Narrateur (0/2) », discret, à la main", n0.visible && n0.dans && n0.texte === "Appeler le Narrateur (0/2)" && /Caveat/.test(n0.police) && n0.discret && n0.taille < n0.ecrire, JSON.stringify(n0));
  const r = await centre("#recit-postit"); await p.mouse.click(r.x, r.y); await p.waitForTimeout(600);
  const n1 = await p.evaluate(() => ({ texte: document.getElementById("recit-postit").textContent.trim(), maj: (window.__majs || []).some(m => m.chemin === "Systeme_Parties/P1" && m.data["Appel_Narrateur.J1"]), tours: window.__tours }));
  verifier("mon appel : « Narrateur appelé, on attend les autres (1/2) », le vote écrit sur la partie, rien d'envoyé", n1.texte === "Narrateur appelé, on attend les autres (1/2)" && n1.maj && n1.tours === 0, JSON.stringify(n1));
  await cap("v548_recit_narrateur");
  await p.evaluate(() => window.livreRecitPartie({ Appel_Narrateur: { J1: Date.now() - 1000, J2: Date.now() } })); await p.waitForTimeout(400);
  const n2 = await p.evaluate(() => ({ texte: document.getElementById("recit-postit").textContent.trim() }));
  verifier("Lyra appelle aussi : « (2/2) »", /\(2\/2\)/.test(n2.texte), JSON.stringify(n2));
  // Le Narrateur écrit : ni plume ni appel.
  await p.evaluate(() => window.livreRecitPartie({ IA_En_Cours: true, Appel_Narrateur: {} })); await p.waitForTimeout(400);
  const n3 = await p.evaluate(() => ({ appel: document.getElementById("recit-postit").offsetParent !== null, ecrire: document.getElementById("recit-ecrire").offsetParent !== null }));
  verifier("le Narrateur écrit : la plume et l'appel s'effacent du livre", !n3.appel && !n3.ecrire, JSON.stringify(n3));
  await p.evaluate(() => window.livreRecitPartie({ IA_En_Cours: false, Appel_Narrateur: {} })); await p.waitForTimeout(400);
  verifier("il a fini : ils reviennent", await p.evaluate(() => document.getElementById("recit-postit").offsetParent !== null && document.getElementById("recit-ecrire").offsetParent !== null));
});

// =========================================================================
titre("5. UN CHAPITRE RELU : PAS DE PLUME ; LIVRAISON");
// =========================================================================
await section(async () => {
  const html = lire("index.html");
  const v = (f) => Number((new RegExp('"' + f.replace(/\./g, "\\.") + "\\?v=(\\d+)").exec(html) || [])[1]);
  verifier("grimoire.js, grimoire_recit.js, grimoire_recit.css, menu_livre.css ont changé de version", v("grimoire.js") >= 57 && v("grimoire_recit.js") >= 46 && v("grimoire_recit.css") >= 33 && v("menu_livre.css") >= 2);
  const version = JSON.parse(lire("version.json")).version, trace = Number((/VERSION_IVALIS = (\d+);/.exec(lire("trace_combat.js")) || [])[1]);
  verifier("version 548 ou plus", version >= 548 && trace >= 548, `${version} / ${trace}`);
  verifier("pas d'erreur dans la page", !erreurs.length, erreurs.slice(0, 3).join(" | "));
});

await b.close(); serveur.close();
console.log("\n" + (echecs ? `${echecs} CONTRÔLE(S) EN ÉCHEC` : "TOUS LES CONTRÔLES PASSENT"));
process.exit(echecs ? 1 : 0);
