// v547 — LA TRICHE DES MONSTRES : PV EN %, SOINS EN %, CHANCES D'ÉTAT PAR NIVEAU.
// Nico : « Dans la partie paramètres des monstres je veux : dans triche selon le niveau de groupe, une
// ligne en plus en dessous de points de vie en plus, pourcentage de points de vie en plus ; que soins en
// plus deviennent pourcentage de soins en plus ; pour les chances d'états en pourcentage en plus,
// j'aimerais qu'il y ait de la même manière une case réglable par niveau. »
// (La mise en place du livre : celle de corrections_v406_triche.)
//
// Lancer : IVALIS_RACINE=$(pwd) node tests_monstres/corrections_v547.mjs   (V547_CAPTURES=dossier : les captures)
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
const CAPTURES = process.env.V547_CAPTURES || "";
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
await p.waitForTimeout(1500);
const cap = async (nom) => { if (CAPTURES) await p.screenshot({ path: CAPTURES + "/" + nom + ".png" }); };
await p.evaluate(() => {
  window.verifierMdpParametres = async (m) => m === "rune";
  window.confirmerRetourMenu = () => window.__appels.push("retour-menu");
  window.confirmerQuitterJeu = () => window.__appels.push("quitter-jeu");
});
const visible = (sel) => p.evaluate((sel) => { const el = document.querySelector(sel); if (!el) return false; const s = getComputedStyle(el); const r = el.getBoundingClientRect(); return s.display !== "none" && s.visibility !== "hidden" && Number(s.opacity) > 0 && r.width > 0 && r.height > 0; }, sel);
const vueParam = () => p.evaluate(() => window.GRIMOIRE_PARAMETRES.vue());


const reglages = () => p.evaluate(() => (window.__sets || []).filter(x => x.chemin === "Monstres_Modeles/_REGLAGES").map(x => x.data));
const saisir = async (ligne, niveau, valeur) => {
  const sel = `#corps-triche-niveau input[data-ligne="${ligne}"][data-niveau="${niveau}"]`;
  await p.evaluate(() => { window.__sets = []; });
  await p.fill(sel, String(valeur)); await p.press(sel, "Tab"); await p.waitForTimeout(150);
  return { valeur: await p.evaluate((sel) => document.querySelector(sel).value, sel), ecrit: await reglages() };
};
const lignes = () => p.evaluate(() => Object.fromEntries(["degats", "pv", "pvPct", "soins", "etats"].map(l =>
  [l, [...document.querySelectorAll(`#corps-triche-niveau input[data-ligne="${l}"]`)].map(i => i.value).join("/")])));

titre("1. PARAMÈTRES > MONSTRES : CINQ LIGNES PAR NIVEAU, PLUS DE CASE UNIQUE DES SORTS");
await section(async () => {
  await pose();
  // (Le chemin du joueur : l'entrée « Paramètres » du journal, puis le mot de passe.)
  // (Le livre est en partie, sur la carte : pendant qu'il tourne vers la double page 3-4, il se remet
  // au sommaire ; on rouvre les Paramètres une fois posé, comme le ferait un second clic.)
  await p.evaluate(() => window.GRIMOIRE_PARAMETRES.ouvrir()); await p.waitForTimeout(1500); await pose();
  await p.evaluate(() => window.GRIMOIRE_PARAMETRES.ouvrir()); await p.waitForTimeout(400);
  await p.fill("#grimoire-mdp-param", "rune"); await cliquer("#grimoire-param-deverrouiller"); await p.waitForTimeout(400);
  await cliquer("#grimoire-param-monstres"); await p.waitForTimeout(700);
  await p.evaluate(() => { window.NIVEAU_GROUPE = 3; window.appliquerReglagesMonstres(null); window.dessinerReglagesMonstres(); });
  await p.waitForTimeout(200);
  const r = await p.evaluate(() => {
    const bloc = document.getElementById("corps-triche-niveau"), table = bloc.querySelector("table");
    const calque = document.getElementById("grimoire-param-large").getBoundingClientRect();
    const rects = [...bloc.querySelectorAll("input[data-niveau]")].map(i => i.getBoundingClientRect()), tr = table.getBoundingClientRect();
    return { titres: [...table.querySelectorAll("tbody tr")].map(t => t.dataset.ligne + "=" + t.querySelector("td").textContent.trim()).join(" | "),
      n: rects.length, visibles: rects.every(x => x.width > 18 && x.height > 10),
      dedans: tr.left >= calque.left - 1 && tr.right <= calque.right + 1, deborde: table.parentElement.scrollWidth > table.parentElement.clientWidth + 1,
      surligne: [...table.querySelectorAll(".niveau-actuel")].length,
      caseUnique: !!document.getElementById("reglage-bonus-sorts"), etat: !!document.getElementById("reglages-monstres-etat"),
      aide: (document.querySelector("#reglages-triche-niveau .reglages-monstres-aide") || {}).textContent || "",
      texte: (document.querySelector(".niveau-groupe-reglages") || {}).textContent || "" };
  });
  verifier("cinq lignes, dans l'ordre : dégâts (%), PV, PV (%) juste dessous, soins (%), chances d'état (%)",
    r.titres === "degats=Dégâts en plus (%) | pv=Points de vie en plus | pvPct=Points de vie en plus (%) | soins=Soins en plus (%) | etats=Chances d'état en plus (%)", r.titres);
  verifier("dix niveaux chacune : 50 cases, le niveau du groupe surligné (en-tête + cinq cases)", r.n === 50 && r.surligne === 6, `${r.n} / ${r.surligne}`);
  verifier("valeurs de départ : PV % et soins % à 0, chances d'état à 20 (le chiffre d'avant)", JSON.stringify(await lignes()) === JSON.stringify({
    degats: "8/9/10/11/15/17/19/21/23/25", pv: "8/9/10/11/15/17/19/21/23/25", pvPct: "0/0/0/0/0/0/0/0/0/0", soins: "0/0/0/0/0/0/0/0/0/0", etats: "20/20/20/20/20/20/20/20/20/20" }), JSON.stringify(await lignes()));
  verifier("plus de case unique « chances d'état de leurs sorts » (le mot « enregistré » reste)", !r.caseUnique && r.etat);
  verifier("toutes les cases lisibles, le tableau tient dans la double page", r.visibles && r.dedans && !r.deborde, JSON.stringify(r).slice(0, 200));
  verifier("l'aide et le niveau du groupe disent les cinq", /% de PV, % de soins et % de chances d'état/.test(r.aide)
    && /\+10 % de dégâts, \+0 % et \+10 PV, \+0 % de soins, \+20 % de chances d'état/.test(r.texte), `${r.aide} — ${r.texte}`);
  await p.evaluate(() => document.getElementById("reglages-triche-niveau").scrollIntoView({ block: "center" })); await p.waitForTimeout(200);
  await cap("v547_triche");
});

// Une petite table de combat pour le noyau (le même module que la page).
await p.evaluate(async () => {
  const CE = await import("./combat_etat.js");
  const fiche = (id, camp, extra = {}) => ({ idPersonnage: id, camp, prenom: id, PV_Max: 100, PV_Actuels: 40, Fatigue_Max: 100, Fatigue_Actuelle: 100,
    Esquive: 0, Parade: 0, Critique: 0, Def_Physique: 0, Def_Magique: 0, Bouclier_Actuel: 0, Bouclier_Max: 0, Etats_Alteres: [], statut: "Vivant", ...extra });
  window.__jouer = (lanceur, cible, valeur, soin, leader) => {
    const etat = CE.construireEtatCombat({ idPartie: "P1", cerveau: "P1", graine: 5,
      combattants: [fiche("H1", "Allié", { idJoueur: "P1" }), fiche("H2", "Allié", { idJoueur: "P1" }),
                    fiche("M1", "Ennemi", { estMonstre: true, Palier: "Normal", ...(leader ? { leader: true } : {}) }), fiche("M2", "Ennemi", { estMonstre: true, Palier: "Normal" })],
      positions: { H1: { q: 0, r: 0 }, H2: { q: 0, r: 1 }, M1: { q: 1, r: 0 }, M2: { q: 1, r: 1 } },
      partie: { Phase_Combat: "Resolution", Tour_Combat: 1, Ordre_Initiative: ["M1", "H1"], File_Attente_Combat: [{ idPersonnage: lanceur, idCarte: "C" }] } });
    const r = window.moteurPur.resoudreCarte(etat, { type: "carte", idLanceur: lanceur, idCarte: "C", critique: false,
      attaques: [{ valeurBrute: valeur, typeRes: "Physique", isHeal: !!soin, cibles: [cible] }], alterations: [],
      jets: { attaqueRatee: false, parCible: { [cible]: { esquive: false, etats: {} } } } });
    return r.etat.combattants[cible].pv - 40;
  };
  window.__gab = { Cle: "dps_cac__normal", Archetype: "DPS CAC", Palier: "Normal", PV: 60, Res_Physique: 20, Res_Magique: 10, Fatigue_Max: 100 };
});
const moteur = () => p.evaluate(async () => ({
  coup: window.__jouer("M1", "H1", 20), soin: window.__jouer("M1", "M2", 10, true), soinHeros: window.__jouer("H1", "H2", 10, true),
  coupChef: window.__jouer("M1", "H1", 20, false, true), soinChef: window.__jouer("M1", "M2", 10, true, true),
  pct: window.moteurPur.bonusMonstreDe({ estMonstre: true, palier: "Boss" }), soinPct: window.moteurPur.soinsMonstresActuels(),
  etats: window.multiplicateurSortsMonstre({ estMonstre: true }), etatsHeros: window.multiplicateurSortsMonstre({ estMonstre: false }),
  pv: await (async () => { const d = await window.creerMonstreDepuisGabarit("MONSTRE_T" + Math.random(), window.__gab, {}); return d ? d.PV_Max : null; })(),
  pvChef: window.champsLeader(window.__gab).PV_Max }));

titre("2. LES PV EN % : SUR LES PV DE BASE, AVANT LES PV FIXES ; LE LEADER PAR-DESSUS");
await section(async () => {
  const m0 = await moteur();
  verifier("au départ (niveau 3, 60 PV de base) : 60 + 10 = 70 ; leader 70 + 15 = 85", m0.pv === 70 && m0.pvChef === 85, JSON.stringify(m0));
  const s = await saisir("pvPct", 3, 50);
  verifier("PV % du niveau 3 à 50 : seul Triche_PV_Pct_Par_Niveau s'écrit", s.ecrit.length === 1 && JSON.stringify(Object.keys(s.ecrit[0])) === '["Triche_PV_Pct_Par_Niveau"]'
    && JSON.stringify(s.ecrit[0].Triche_PV_Pct_Par_Niveau) === '{"1":0,"2":0,"3":50,"4":0,"5":0,"6":0,"7":0,"8":0,"9":0,"10":0}', JSON.stringify(s.ecrit));
  const m1 = await moteur();
  verifier("une créature créée : 60 × 1,5 = 90, + 10 = 100 PV ; un leader : 100 + 15 = 115", m1.pv === 100 && m1.pvChef === 115, JSON.stringify(m1));
  const t = await saisir("pvPct", 3, 7);
  const m2 = await moteur();
  verifier("7 % : 60 × 1,07 = 64,2 → 64, + 10 = 74 (arrondi à l'unité)", t.valeur === "7" && m2.pv === 74, JSON.stringify(m2));
  verifier("les dégâts et les soins n'ont pas bougé", m2.coup === -22 && m2.soin === 10, JSON.stringify(m2));
  const neg = await saisir("pvPct", 3, -20); const m3 = await moteur();
  verifier("négatif permis : −20 % → 48 + 10 = 58", neg.valeur === "-20" && m3.pv === 58, JSON.stringify(m3));
  const b1 = await saisir("pvPct", 4, 9999), b2 = await saisir("pvPct", 5, -999);
  verifier("bornes du % de PV : −50 à 300", b1.valeur === "300" && b2.valeur === "-50", `${b1.valeur} / ${b2.valeur}`);
  await saisir("pvPct", 3, 0);
});

titre("3. LES SOINS EN % : SUR LE BRUT DE CHAQUE SOIN DE CRÉATURE, AVEC LE % DU LEADER");
await section(async () => {
  const s = await saisir("soins", 3, 40);
  verifier("soins % du niveau 3 à 40 : seul Triche_Soins_Pct_Par_Niveau s'écrit (plus l'ancien champ des valeurs fixes)", s.ecrit.length === 1
    && JSON.stringify(Object.keys(s.ecrit[0])) === '["Triche_Soins_Pct_Par_Niveau"]' && s.ecrit[0].Triche_Soins_Pct_Par_Niveau["3"] === 40, JSON.stringify(s.ecrit));
  const m = await moteur();
  verifier("un soin de créature : 10 × 1,4 = 14 ; un soin de héros : 10", m.soinPct === 40 && m.soin === 14 && m.soinHeros === 10, JSON.stringify(m));
  verifier("le leader ajoute son % : 10 × (1 + 0,40 + 0,15) = 15,5 → 16 (arrondi à la fin)", m.soinChef === 16, JSON.stringify(m));
  verifier("…et les dégâts gardent leur seul % (20 × 1,1 = 22)", m.coup === -22, JSON.stringify(m));
  const n = await saisir("soins", 3, -30); const m2 = await moteur();
  verifier("négatif permis : −30 % → 7", n.valeur === "-30" && m2.soin === 7, JSON.stringify(m2));
  const anciens = await p.evaluate(() => { window.appliquerReglagesMonstres({ Triche_Soins_Par_Niveau: { "3": 5 } }); return window.moteurPur.soinsMonstresActuels(); });
  verifier("les anciennes valeurs fixes en base (Triche_Soins_Par_Niveau) ne se lisent pas comme des %", anciens === 0, String(anciens));
  await saisir("soins", 3, 0);
});

titre("4. LES CHANCES D'ÉTAT : UNE CASE PAR NIVEAU, CELLE DU NIVEAU DU GROUPE VAUT");
await section(async () => {
  const m0 = await moteur();
  verifier("au départ : ×1,2 sur les chances d'état d'une créature, ×1 pour un héros", m0.etats === 1.2 && m0.etatsHeros === 1, JSON.stringify([m0.etats, m0.etatsHeros]));
  const s = await saisir("etats", 3, 50);
  verifier("chances d'état du niveau 3 à 50 : seul Triche_Etats_Par_Niveau s'écrit", s.ecrit.length === 1 && JSON.stringify(Object.keys(s.ecrit[0])) === '["Triche_Etats_Par_Niveau"]'
    && JSON.stringify(s.ecrit[0].Triche_Etats_Par_Niveau) === '{"1":20,"2":20,"3":50,"4":20,"5":20,"6":20,"7":20,"8":20,"9":20,"10":20}', JSON.stringify(s.ecrit));
  const m1 = await moteur();
  verifier("au niveau 3 : ×1,5", m1.etats === 1.5, String(m1.etats));
  const n4 = await p.evaluate(() => { window.NIVEAU_GROUPE = 4; window.appliquerReglagesMonstres(window.REGLAGES_MONSTRES_BRUTS); return { m: window.multiplicateurSortsMonstre({ estMonstre: true }), t: window.tricheActuelle() }; });
  verifier("le groupe passe niveau 4 : la case du niveau 4 (20) → ×1,2", n4.m === 1.2 && n4.t.etats === 20, JSON.stringify(n4));
  await p.evaluate(() => { window.NIVEAU_GROUPE = 3; window.appliquerReglagesMonstres(window.REGLAGES_MONSTRES_BRUTS); });
  // Le vrai chemin : une carte de créature lue pour le combat (demarrerCiblage, moteur_effets.js) multiplie la chance.
  const chance = await p.evaluate(() => { const alt = { chance: 30 }; const m = window.multiplicateurSortsMonstre({ estMonstre: true }); return Math.min(100, Math.round(alt.chance * m)); });
  verifier("une chance de Glacé de 30 % devient 45 % au niveau 3", chance === 45, String(chance));
  const ancien = await p.evaluate(() => { const r = window.normaliserReglagesMonstres({ Bonus_Sorts_Pct: 35 }); return r.tricheEtats.join("/"); });
  verifier("l'ancien chiffre unique en base (35) vaut pour chaque niveau tant que rien n'est saisi", ancien === "35/35/35/35/35/35/35/35/35/35", ancien);
  const b1 = await saisir("etats", 5, 9999), b2 = await saisir("etats", 6, -999);
  verifier("bornes des chances d'état : −50 à 200", b1.valeur === "200" && b2.valeur === "-50", `${b1.valeur} / ${b2.valeur}`);
});

titre("5. LIVRAISON");
await section(async () => {
  const html = lire("index.html");
  const v = (f) => Number((new RegExp('"' + f.replace(/\./g, "\\.") + "\\?v=(\\d+)").exec(html) || [])[1]);
  verifier("monstres.js, moteur_pur.js, combat.js ont changé de version", v("monstres.js") >= 60 && v("moteur_pur.js") >= 94 && v("combat.js") >= 197);
  const version = JSON.parse(lire("version.json")).version, trace = Number((/VERSION_IVALIS = (\d+);/.exec(lire("trace_combat.js")) || [])[1]);
  verifier("version 547 ou plus", version >= 547 && trace >= 547, `${version} / ${trace}`);
  verifier("pas d'erreur dans la page", !erreurs.length, erreurs.slice(0, 3).join(" | "));
});

await b.close(); serveur.close();
console.log("\n" + (echecs ? `${echecs} CONTRÔLE(S) EN ÉCHEC` : "TOUS LES CONTRÔLES PASSENT"));
process.exit(echecs ? 1 : 0);
