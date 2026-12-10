// v397 — LE MÉNAGE DE CLOUDINARY (l'arme du stockage d'un héros effacé ; les pions des
// ennemis d'un combat clos, même par un poste sans les clés) ; LE NOUVEAU FOND DU
// SOMMAIRE (plus présent) ; LES NOUVEAUX FONDS DE L'INQUISITEUR ET DU BERSERKER.
// (La mise en place du livre : celle de corrections_v314.)
//
// Lancer : node tests_monstres/corrections_v397.mjs   (V397_CAPTURES=dossier : les captures)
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
  export const getDocs = async (c) => { const l = (c && c.col === "Joueurs" && window.JOUEURS_BANC) ? Object.entries(window.JOUEURS_BANC).map(([id, nom]) => ({ id, data: () => ({ ID_Joueur: id, Nom: nom }) })) : [];
    return { forEach(f) { l.forEach(f); }, docs: l, empty: !l.length, size: l.length }; };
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
const CAPTURES = process.env.V397_CAPTURES || "";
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
const PORTRAIT = await (async () => { const pg = await b.newPage(); const u = await pg.evaluate(() => { const c = document.createElement("canvas"); c.width = 600; c.height = 1100;
  const x = c.getContext("2d"); x.fillStyle = "#3a6a6a"; x.fillRect(220, 260, 160, 420); x.fillStyle = "#e0c09a"; x.beginPath(); x.arc(300, 180, 80, 0, 7); x.fill();
  x.fillStyle = "#2a3a5a"; x.fillRect(220, 680, 70, 420); x.fillRect(310, 680, 70, 420); return c.toDataURL("image/png"); }); await pg.close(); return Buffer.from(u.split(",")[1], "base64"); })();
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
await p.route('**/portrait-kaya.png', r => r.fulfill({ status: 200, contentType: 'image/png', body: PORTRAIT }));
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
  const arme = (nom, extra) => Object.assign({ nom, rarete: "Commun", type: "Arme légère", emplacement: "main", effetTexte: "+2 dégâts", image: "" }, extra || {});
  const heros = [{ idPersonnage: "H1", idJoueur: "J1", prenom: "Kaya", nom: "", genre: "Femme", race: "Humain", classe: "Pisteur", actif: true, urlCloudinary: "portrait-kaya.png",
                   xp: 1060, PV_Max: 62, Fatigue_Max: 100, fatigueMax: 100, Regeneration: 35, Esquive: 15, Parade: 0, Critique: 10, Def_Physique: 5, Def_Magique: 0,
                   talents: { TAL_PREPARER: 1 }, talentsChoix: {}, blessures: [{ uid: "b1", id: "BLE_LEVRE_FENDUE", jours: 2 }], deckEquipe: ["C1", "C3"], creeLe: 2000,
                   equipArmure: { nom: "Cuirasse de lin lamellé", rarete: "Rare", type: "Armure légère", emplacement: "armure", effetTexte: "+6 % de défense physique", image: "" },
                   equipMainDroite: arme("Glaive de bronze"), equipMainGauche: null, equipStock: arme("Fronde de berger", { type: "Arme légère Distance" }), piecesLaiton: 12, piecesBronze: 17 },
                 { idPersonnage: "H3", idJoueur: "J1", prenom: "Thorin", nom: "Ironfoot", race: "Nain", classe: "Protecteur", actif: true, urlCloudinary: "", creeLe: 1000 },
                 { idPersonnage: "H2", idJoueur: "J2", prenom: "Lyra", nom: "Sombreval", genre: "Femme", race: "Elfe", classe: "Oracle", actif: true, urlCloudinary: "", creeLe: 1500 }];
  window.CARACS_PARTIE = { H1: { force: 10, dex: 15, con: 12, int: 13, sag: 10, cha: 8 } };
  window.CACHE_COMPETENCES_GLOBAL = { H1: {
    C1: { Nom: "Sharingan", Initiative: 53, Fatigue: 20, Arme: "Magie", Effets_Compiles: [{ nom: "Attaque magique", desc: "Inflige 12 dégâts de feu à la cible." }, { nom: "Brûlé", desc: "10 % de chance d'enflammer la cible.", isMod: true }] },
    C2: { Nom: "Soin du mécréant", Initiative: 47, Fatigue: 25, Arme: "Magie", Effets_Compiles: [{ nom: "Soin", desc: "Rend 14 PV à un allié." }] },
    C3: { Nom: "Terrain miné", Initiative: 0, Fatigue: 30, Arme: "Sans arme / Arme rp", Effets_Compiles: [{ nom: "Piège", desc: "Pose un piège qui étourdit." }] } } };
  window.PERSOS_JOUEURS_PARTIE = heros; window.PERSOS_PARTIE = heros.slice();
  window.JOUEURS_BANC = { J1: "Benjamin", J2: "Nico" };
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



const pose = () => attendreQue(() => p.evaluate(() => window.GRIMOIRE_PAGEFLIP.getState() === "read" && !window.GRIMOIRE.defileEnCours()), 8000);

// =========================================================================


// La partie (le groupe dans le désert d'Etheria, zone 3).
const boite = (n, x, y) => ({ numero: n, points: [{ x, y }, { x: x + 140, y }, { x: x + 140, y: y + 110 }, { x, y: y + 110 }] });
await p.evaluate((zones) => { window.ZONES_LIVRE = zones; }, { 8: boite(8, 1000, 520), 1: boite(1, 180, 200), 3: boite(3, 380, 560), 7: boite(7, 1150, 220) });
await cliquer("#grimoire-btn-charger"); await p.waitForTimeout(700);
await cliquer('#grimoire-liste-parties [data-id="P1"]'); await p.waitForTimeout(150);
await p.fill("#grimoire-mdp-partie", "sel");
await p.evaluate(() => window.appliquerVoyageDeLaPartie && window.appliquerVoyageDeLaPartie({ Position_Groupe: { Region: 5, x: 0.42, y: 0.55 } }));
await cliquer("#grimoire-valider-partie");
await p.evaluate(() => window.appliquerVoyageDeLaPartie && window.appliquerVoyageDeLaPartie({ Position_Groupe: { Region: 5, x: 0.42, y: 0.55 } }));
const cap = async (nom) => { if (CAPTURES) await p.screenshot({ path: CAPTURES + "/" + nom + ".png" }); };
await p.waitForTimeout(1500);

titre("1. UN HÉROS EFFACÉ : L'ARME DE SON STOCKAGE PART AUSSI DE CLOUDINARY");
await section(async () => {
  const s = lire("app.js");
  const d = s.indexOf("async function supprimerPersonnageBDD"), corps = s.slice(d, s.indexOf("\n}\n", d));
  verifier("supprimerPersonnageBDD relève l'objet du stockage (Equip_Stock) avec l'armure et les deux mains",
    /\[data\.Equip_Armure, data\.Equip_Main_Droite, data\.Equip_Main_Gauche, data\.Equip_Stock\]/.test(corps));
  // Le vrai ménage (loot.js) : l'arme rangée d'un AUTRE héros reste protégée.
  const r = await p.evaluate(async () => {
    const detruites = [];
    // (v566) La suppression passe par le service des images, prêt quand les trois clés du navigateur sont là.
    const vrai = window.IMAGES.supprimer;
    window.IMAGES.supprimer = async (u) => { detruites.push(u); return true; };
    ["ivalis_CLOUDINARY_CLOUD_NAME", "ivalis_CLOUDINARY_API_KEY", "ivalis_CLOUDINARY_API_SECRET"].forEach(k => localStorage.setItem(k, "x"));
    const avant = window.PERSOS_PARTIE;
    window.PERSOS_PARTIE = [{ idPersonnage: "H9", camp: "Allié", equipStock: { image: "https://res.cloudinary.com/x/image/upload/v1/Objets/arc_range.png" } }];
    const garde = await window.oublierImages(["https://res.cloudinary.com/x/image/upload/v1/Objets/arc_range.png"], "essai");
    const part = await window.oublierImages(["https://res.cloudinary.com/x/image/upload/v1/Objets/arc_range.png"], "essai", { saufPersonnage: "H9" });
    window.PERSOS_PARTIE = avant; window.IMAGES.supprimer = vrai; ["ivalis_CLOUDINARY_CLOUD_NAME", "ivalis_CLOUDINARY_API_KEY", "ivalis_CLOUDINARY_API_SECRET"].forEach(k => localStorage.removeItem(k));
    return { garde, part, detruites };
  });
  verifier("l'arme rangée dans le stockage d'un héros vivant est épargnée", r.garde === 0, JSON.stringify(r));
  verifier("…et part avec lui quand on l'efface", r.part === 1 && r.detruites.length === 1, JSON.stringify(r));
  verifier("(le banc suppression_perso.mjs l'éprouve de bout en bout : sept images)", /dague_stock\.png/.test(lire("tests_monstres/suppression_perso.mjs")));
});

titre("2. UN COMBAT CLOS : LES PIONS DES ENNEMIS PARTENT, QUEL QUE SOIT LE POSTE QUI L'A CLOS");
await section(async () => {
  const combat = (id) => ({ Id: id, Etat: "en_cours", ID_Rencontre: "R_" + id, Carte: "https://res.cloudinary.com/x/image/upload/v1/Combats/Cartes/carte_" + id + ".png",
    Tokens: { v1: "https://res.cloudinary.com/x/image/upload/v1/Tokens/Ennemis/" + id + "_a.png", v2: "https://res.cloudinary.com/x/image/upload/v1/Tokens/Ennemis/" + id + "_b.png", v3: "" },
    Ennemis: { Visuels: { v1: {}, v2: {}, v3: {} } } });
  const essai = (etapes, cles) => p.evaluate(async ([etapes, cles]) => {
    window.__oublies = [];
    window.oublierImages = async (urls, raison, o) => { window.__oublies.push({ urls, raison, o }); return urls.length; };
    window.REGLAGES_COMBAT_RP.effacerImagesApresMs = 10;
    // (v566) « Les clés » : celles que le service des images lit (images_cloudinary.js), les trois.
    if (cles) ["ivalis_CLOUDINARY_CLOUD_NAME", "ivalis_CLOUDINARY_API_KEY", "ivalis_CLOUDINARY_API_SECRET"].forEach(k => localStorage.setItem(k, "x")); else ["ivalis_CLOUDINARY_CLOUD_NAME", "ivalis_CLOUDINARY_API_KEY", "ivalis_CLOUDINARY_API_SECRET"].forEach(k => localStorage.removeItem(k));
    // (entre deux essais : une autre partie, qui fait oublier le combat retenu sans rien effacer)
    window.ID_PARTIE_COURANTE = "__ailleurs"; window.appliquerCombatRPDeLaPartie({});
    await new Promise(r => setTimeout(r, 60));
    window.__oublies = [];
    for (const e of etapes) {
      if (e.partie) window.ID_PARTIE_COURANTE = e.partie;
      // (le plateau ne doit pas s'en mêler : le combat est « en cours », sa fin pas encore connue)
      window.appliquerCombatRPDeLaPartie(e.c ? { Combat_RP: e.c, ID_Rencontre: e.c.ID_Rencontre } : {});
      await new Promise(r => setTimeout(r, 30));
    }
    await new Promise(r => setTimeout(r, 150));
    window.ID_PARTIE_COURANTE = "P1";
    return window.__oublies;
  }, [etapes, cles]);
  // Un autre poste (sans les clés) a clos le combat : ce poste-ci, avec les clés, voit le combat disparaître.
  let r = await essai([{ partie: "P1", c: combat("c1") }, { c: null }], true);
  verifier("le combat disparaît de la partie : la carte et les deux pions dessinés partent", r.length === 1 && r[0].urls.length === 3 && r[0].o.seulementHeros === true
    && r[0].urls.every(u => /Combats\/Cartes|Tokens\/Ennemis/.test(u)), JSON.stringify(r));
  r = await essai([{ partie: "P1", c: combat("c2") }, { c: combat("c3") }], true);
  verifier("un nouveau combat remplace l'ancien : les images de l'ancien partent", r.length === 1 && r[0].urls.some(u => /c2_a/.test(u)) && !r[0].urls.some(u => /c3_/.test(u)), JSON.stringify(r));
  r = await essai([{ partie: "P1", c: combat("c4") }, { c: combat("c4") }, { c: combat("c4") }], true);
  verifier("tant que le combat dure, rien ne part", r.length === 0, JSON.stringify(r));
  r = await essai([{ partie: "P1", c: combat("c5") }, { partie: "P2", c: null }], true);
  verifier("on change de partie : le combat de l'autre partie n'est pas touché", r.length === 0, JSON.stringify(r));
  r = await essai([{ partie: "P1", c: combat("c6") }, { c: null }], false);
  verifier("un poste sans les clés Cloudinary ne tente rien", r.length === 0, JSON.stringify(r));
  r = await essai([{ partie: "P1", c: combat("c7") }, { c: null }, { c: null }], true);
  verifier("le ménage ne se fait qu'une fois", r.length === 1, JSON.stringify(r));
  const s = lire("combat_rp.js");
  verifier("…et toujours à chaque fin jouée ici (rendreLArene : gagné, perdu, abandonné)", /finally \{ if \(c\) effacerImagesDuCombat\(c\); \}/.test(s));
});

titre("3. LE NOUVEAU FOND DU SOMMAIRE, PLUS PRÉSENT");
await section(async () => {
  await pose();
  const r = await p.evaluate(() => [...document.querySelectorAll(".fond-sommaire")].map(f => { const st = getComputedStyle(f); return { img: st.backgroundImage, op: st.opacity }; }));
  verifier("les deux moitiés montrent la nouvelle image (bxp3xw)", r.length === 2 && r.every(f => /\/(v\d+\/)?27006076-F2BA-4D58-A6B1-4CE047FD11C0_bxp3xw\.png/.test(f.img)) /* (v566) sans numéro de version */, JSON.stringify(r));
  verifier("…l'adresse sans l'espace glissé dans le lien (v566 : son identifiant, d'un seul tenant)", /"img:27006076-F2BA-4D58-A6B1-4CE047FD11C0_bxp3xw\.png"/.test(lire("grimoire.js")));
  verifier("…un peu plus opaque : 0,3 (0,2 avant)", r.every(f => f.op === "0.3"), r.map(f => f.op).join(", "));
  await cap("v397_sommaire");
});

titre("4. LES NOUVEAUX FONDS DE L'INQUISITEUR ET DU BERSERKER");
await section(async () => {
  const r = await p.evaluate(() => {
    const par = (id) => window.CLASSES_PAR_DEFAUT.find(c => c.id === id) || {};
    const ancienInq = "https://res.cloudinary.com/dlkjq4kvg/image/upload/q_auto,f_auto/v1794360161/inquisiteur_mtcrjp.png";
    const ancienBer = "https://res.cloudinary.com/dlkjq4kvg/image/upload/q_auto,f_auto/v1794360161/beserker_h9l0fy.png";
    const inq = window.classeDepuisDocument("CLASSE_INQUISITEUR", { Nom: "Inquisiteur", Image_Tarot: ancienInq, Image_Fond: ancienInq, Ordre: 14 });
    // (l'ancien document du Berzerker, renommé en v360)
    const ber = window.classeDepuisDocument("CLASSE_BERZERKER", { Nom: "Berzerker", Image_Tarot: ancienBer, Image_Fond: ancienBer, Ordre: 16 });
    const autre = window.classeDepuisDocument("CLASSE_CHAMAN", { Nom: "Chaman", Image_Fond: "https://res.cloudinary.com/dlkjq4kvg/image/upload/v1/autre_fond.png" });
    return { defInq: par("CLASSE_INQUISITEUR").imageFond, defBer: par("CLASSE_BERSERKER").imageFond, inq, ber, autre };
  });
  verifier("l'Inquisiteur : la nouvelle image de fond (bv3d28)", /\/(v\d+\/)?8743B6D2-58F5-4E31-A322-5A8C7E6BBD80_bv3d28\.png/.test(r.defInq), r.defInq);
  verifier("le Berserker : la nouvelle image de fond (gh6wwh)", /\/(v\d+\/)?139F7204-B75C-42AF-B084-20A541983F30_gh6wwh\.png/.test(r.defBer), r.defBer);
  verifier("une base qui garde l'ancien fond de l'Inquisiteur prend le nouveau", /bv3d28/.test(r.inq.imageFond), r.inq.imageFond);
  verifier("…de même pour le Berserker (ancien document « Berzerker »)", /gh6wwh/.test(r.ber.imageFond) && r.ber.nom === "Berserker", JSON.stringify(r.ber));
  verifier("leur carte de tarot ne change pas", /inquisiteur_mtcrjp/.test(r.inq.imageTarot) && /beserker_h9l0fy/.test(r.ber.imageTarot));
  verifier("un fond changé à la main (une autre image en base) reste le sien", /autre_fond/.test(r.autre.imageFond), r.autre.imageFond);
});

titre("5. LA VERSION");
await section(async () => {
  const v = JSON.parse(lire("version.json")).version;
  verifier("version.json et VERSION_IVALIS d'accord (397 ou plus)", v >= 397 && new RegExp("VERSION_IVALIS = " + v + ";").test(lire("trace_combat.js")), String(v));
  const html = lire("index.html");
  verifier("index.html charge les nouvelles versions (app 177, combat_rp 19, loot 36, classes 48, grimoire 31, grimoire.css 21)",
    /app\.js\?v=177/.test(html) && /combat_rp\.js\?v=19/.test(html) && /loot\.js\?v=36/.test(html) && /classes\.js\?v=48/.test(html) && /grimoire\.js\?v=(3[1-9]|[4-9]\d)"/.test(html) && /grimoire\.css\?v=(2[1-9]|[3-9]\d)"/.test(html));
  verifier("pas d'erreur dans la page", !erreurs.length, erreurs.slice(0, 3).join(" | "));
});

await b.close(); serveur.close();
console.log("\n" + (echecs ? `${echecs} CONTRÔLE(S) EN ÉCHEC` : "TOUS LES CONTRÔLES PASSENT"));
process.exit(echecs ? 1 : 0);
