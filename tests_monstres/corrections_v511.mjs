// v511 — LE TOTEM DU CHAMAN, LA SUPPRESSION D'UN PERSONNAGE, LE MARQUE-PAGE VIOLET, LE VOCAL À TROIS.
// Nico : « quand en mode dev on supprime un personnage, il faut une fois fait retourner sur la page gestion du clan, et
// le retirer de la liste des membres du clan » ; « tout au bout droit du livre, un marque-page tissu violet, penché sur
// le côté droit, avec une icône de silhouette ; au clic, du côté droit de l'écran, en mode fluide et en alternance, des
// bulles avec les avatars de mes personnages, et en dessous une bulle avec un + doré pour créer un personnage » ;
// « pour le chat vocal, à trois, des fois un des joueurs n'entend plus les autres et est obligé de déco-reco » ;
// « les totems du Chaman, ce n'est pas une fois par combat : il peut envoyer son totem, et le renvoyer quand il est
// détruit ».
// TROIS POSTES, POUR DE VRAI (le harnais de corrections_v396 : WebRTC, faux micros, une base partagée par Node).
// Lancer : node tests_monstres/corrections_v511.mjs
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
// La base : en mémoire dans chaque page ; sous « Vocal/ », partagée par Node (__fsPartage).
const FAUX_FIRESTORE = `
  const docs = () => (window.__docs = window.__docs || {});
  const partage = (c) => /^Vocal\\//.test(c);
  const ecouteurs = [];
  const parent = (chemin) => chemin.split("/").slice(0, -1).join("/");
  const accepte = (q, chemin, data) => parent(chemin) === q.col && (q.conds || []).every(c => data && data[c.f] === c.v);
  const instantane = (vue, ch) => ({ docChanges: () => ch, forEach: (f) => Object.keys(vue).forEach(id => f({ id, data: () => vue[id] })),
      get docs() { return Object.keys(vue).map(id => ({ id, data: () => vue[id] })); }, size: Object.keys(vue).length, empty: !Object.keys(vue).length });
  window.__fsNotifier = (changes) => {
    ecouteurs.forEach(e => {
      const ch = [];
      changes.forEach(c => {
        const id = c.chemin.split("/").pop(), avant = e.vue[id];
        if (c.data && accepte(e.q, c.chemin, c.data)) { e.vue[id] = c.data; ch.push({ type: avant ? "modified" : "added", doc: { id, data: () => c.data } }); }
        else if (!c.data && avant && parent(c.chemin) === e.q.col) { delete e.vue[id]; ch.push({ type: "removed", doc: { id, data: () => avant } }); }
      });
      if (ch.length && !e.fini) e.cb(instantane(e.vue, ch));
    });
  };
  export const initializeFirestore = () => ({}); export const getFirestore = () => ({});
  export const doc = (_db, ...c) => ({ chemin: c.join("/") }); export const collection = (_db, ...c) => ({ col: c.join("/") });
  export const getDoc = async (r) => { const d = docs()[r.chemin]; return { exists: () => !!d, data: () => d || {}, id: r.chemin.split("/").pop() }; };
  export const query = (c, ...conds) => ({ col: c.col, conds: conds.filter(x => x && x.f) });
  export const where = (f, op, v) => ({ f, op, v }); export const orderBy = () => ({}); export const limit = () => ({});
  export const getDocs = async () => ({ forEach() {}, docs: [], empty: true, size: 0 });
  export const setDoc = async (r, d) => { if (partage(r.chemin)) return window.__fsPartage({ op: "set", chemin: r.chemin, data: d });
      docs()[r.chemin] = d; (window.__sets = window.__sets || []).push({ chemin: r.chemin, data: d }); };
  export const updateDoc = async (r, d) => { (window.__majs = window.__majs || []).push({ chemin: r.chemin, data: d }); docs()[r.chemin] = Object.assign({}, docs()[r.chemin] || {}, d); };
  export const deleteDoc = async (r) => { if (partage(r.chemin)) return window.__fsPartage({ op: "delete", chemin: r.chemin }); };
  export const addDoc = async (c, d) => { if (partage(c.col)) { const id = await window.__fsPartage({ op: "add", col: c.col, data: d }); return { id }; }
      (window.__ajouts = window.__ajouts || []).push({ col: c.col, data: d }); const id = "A" + window.__ajouts.length; docs()[c.col + "/" + id] = d; return { id }; };
  export const onSnapshot = (ref, cb) => {
    const q = ref.chemin ? null : { col: ref.col, conds: ref.conds || [] };
    if (!q || !partage(q.col)) return () => {};
    const e = { q, cb, vue: {}, fini: false };
    ecouteurs.push(e);
    window.__fsLire(q.col).then(tous => { const ch = []; tous.forEach(t => { if (accepte(q, t.chemin, t.data)) { const id = t.chemin.split("/").pop(); e.vue[id] = t.data; ch.push({ type: "added", doc: { id, data: () => t.data } }); } });
      if (!e.fini) cb(instantane(e.vue, ch)); });
    return () => { e.fini = true; };
  };
  export const writeBatch = () => ({ set() {}, update() {}, delete() {}, commit: async () => {} });
  export const runTransaction = async (_db, f) => f({ get: async (r) => { const d = docs()[r.chemin]; return { exists: () => !!d, data: () => d || {} }; },
      update: (r, d) => { (window.__majs = window.__majs || []).push({ chemin: r.chemin, data: d, tx: true }); docs()[r.chemin] = Object.assign({}, docs()[r.chemin] || {}, d); } });
  export const increment = (k) => k; export const deleteField = () => null;
  export const arrayUnion = (...v) => v; export const arrayRemove = (...v) => v; export const serverTimestamp = () => Date.now();
  export class FieldPath {} export const Timestamp = { now: () => Date.now() };
`;
const CAPTURES = process.env.V511_CAPTURES || "";
const { chromium } = await import('/opt/node22/lib/node_modules/playwright/index.mjs');
const b = await chromium.launch({ args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", "--autoplay-policy=no-user-gesture-required"] });
const TABLE = await (async () => { const pg = await b.newPage(); const u = await pg.evaluate(() => { const c = document.createElement("canvas"); c.width = 1672; c.height = 941;
  const x = c.getContext("2d"); x.fillStyle = "#130c06"; x.fillRect(0, 0, 1672, 941); x.fillStyle = "#7a4a26"; x.fillRect(170, 55, 1470, 835); return c.toDataURL("image/png"); });
  await pg.close(); return Buffer.from(u.split(",")[1], "base64"); })();

// LA BASE PARTAGÉE (Node) : chemin -> données ; chaque écriture est redite aux deux pages.
const base_ = new Map();
const pages = [];
let numero = 0;
const diffuser = (changes) => pages.forEach(pg => pg.evaluate((c) => window.__fsNotifier && window.__fsNotifier(c), changes).catch(() => {}));
const ecrire = (op) => {
  if (op.op === "add") { const id = "S" + (++numero); base_.set(op.col + "/" + id, op.data); diffuser([{ chemin: op.col + "/" + id, data: op.data }]); return id; }
  if (op.op === "set") { base_.set(op.chemin, op.data); diffuser([{ chemin: op.chemin, data: op.data }]); return null; }
  if (op.op === "delete") { if (base_.has(op.chemin)) { base_.delete(op.chemin); diffuser([{ chemin: op.chemin, data: null }]); } return null; }
  return null;
};

const erreurs = [];
async function poste(joueur, nomCompte) {
  const ctx = await b.newContext({ viewport: { width: 1194, height: 834 }, deviceScaleFactor: CAPTURES ? 2 : 1 });
  await ctx.grantPermissions(["microphone"], { origin: base });
  const p = await ctx.newPage();
  await p.exposeFunction("__fsPartage", (op) => ecrire(op));
  await p.exposeFunction("__fsLire", (col) => [...base_.entries()].filter(([c]) => c.split("/").slice(0, -1).join("/") === col).map(([chemin, data]) => ({ chemin, data })));
  await p.route('**', r => { const u = r.request().url();
    if (u.startsWith(base)) return r.continue();
    if (/BG_tjiigl/.test(u)) return r.fulfill({ status: 200, contentType: 'image/png', body: TABLE });
    return r.abort(); });
  await p.route('**/firebase-app.js', r => r.fulfill({ contentType: 'text/javascript', headers: {'Access-Control-Allow-Origin':'*'}, body: FAUX_APP }));
  await p.route('**/firebase-firestore.js', r => r.fulfill({ contentType: 'text/javascript', headers: {'Access-Control-Allow-Origin':'*'}, body: FAUX_FIRESTORE }));
  p.on('pageerror', e => erreurs.push(joueur + ": " + e.message));
  p.on('console', m => { if (m.type() === 'error' && /Vocal|Grimoire/.test(m.text())) console.log('CONSOLE', joueur, m.text()); });
  await p.goto(base + '/index.html'); await p.waitForTimeout(1200);
  await p.evaluate(([joueur, nomCompte]) => {
    localStorage.setItem("ID_JOUEUR_COURANT", joueur);
    // (v401) les sons du vocal sont retenus : le cor quand une voix arrive, la retraite quand elle part
    window.__sonsVocal = []; window.jouerSonEvenement = (id) => { if (/^cor-/.test(id)) window.__sonsVocal.push(id); return true; }; window.jouerSonClic = () => {};
    window.fermerToutesLesFenetres = () => {};
    window.COMPTE_JOUEUR = { nom: nomCompte, email: "", admin: false };
    window.LISTE_PARTIES_CACHE = [{ id: "P1", nom: "Les Lames d'Héra" }];
    const heros = [{ idPersonnage: "H1", idJoueur: "J1", prenom: "Thorin", nom: "Ironfoot", actif: true, urlCloudinary: "" },
                   { idPersonnage: "H2", idJoueur: "J2", prenom: "Lyra", nom: "Sombreval", actif: true, urlCloudinary: "" },
                   { idPersonnage: "H3", idJoueur: "J3", prenom: "Kael", nom: "", actif: true, urlCloudinary: "" }];
    window.PERSOS_JOUEURS_PARTIE = heros; window.PERSOS_PARTIE = heros.slice();
    window.nomDuJoueurLivre = (id) => ({ J1: "Ben", J2: "Nico", J3: "Adrien" })[id] || id;
    window.PORTES_GRIMOIRE = {
      verifierCle: async () => true, creerPartie: async () => "P_NEUVE",
      verifierMdpPartie: async (id, m) => ({ ok: m === "sel" }),
      entrerDansPartie: (id) => { window.ID_PARTIE_COURANTE = id; document.getElementById("ecran-jeu").style.display = "block"; }
    };
    ["ouvrirChatbox", "ouvrirMenuPersonnages", "ouvrirPopupRencontre", "ouvrirParametres"].forEach(n => { window[n] = () => {}; });
    window.declencherTourIA = async () => {};
    window.lancerRecitDynamique = () => {}; window.majRecitDynamique = () => {}; window.annoncerJetsDemandes = () => {};
    window.afficherEcranAttente = () => {};
    // La dictée : une reconnaissance vocale de banc (elle n'écoute rien).
    window.SpeechRecognition = class { start() { window.__dicteeLancee = (window.__dicteeLancee || 0) + 1; } stop() { setTimeout(() => this.onend && this.onend(), 10); } abort() { this.stop(); } };
    document.querySelectorAll('body > div[id^="ecran-"]').forEach(e => { if (e.id !== "ecran-grimoire") e.style.display = "none"; });
    window.afficherGrimoire();
  }, [joueur, nomCompte]);
  await p.waitForTimeout(1300);
  await p.evaluate(() => window.ouvrirGrimoire());
  await p.waitForTimeout(1200);
  await p.evaluate(() => document.querySelector("#grimoire-btn-charger").click());
  await p.waitForTimeout(700);
  await p.evaluate(() => document.querySelector('#grimoire-liste-parties [data-id="P1"]').click());
  await p.waitForTimeout(150);
  await p.fill("#grimoire-mdp-partie", "sel");
  await p.evaluate(() => document.querySelector("#grimoire-valider-partie").click());
  await p.waitForTimeout(2500);
  pages.push(p);
  return p;
}

const titre = (t) => console.log("\n" + t);
const section = async (f) => { try { await f(); } catch (e) { verifier("la section a pu tourner", false, String(e && e.message || e).slice(0, 180)); } };
const attendreQue = async (p, f, ms = 8000) => { for (let i = 0; i < ms / 100; i++) { if (await f()) return true; await p.waitForTimeout(100); } return false; };
const vocal = (p) => p.evaluate(() => window.GRIMOIRE_VOCAL.etat());
const couleur = async (p, id) => ((await vocal(p)).joueurs.find(j => j.id === id) || {}).couleur;
const pointDOM = (p, id) => p.evaluate((id) => { const li = document.querySelector(`.vocal-joueur[data-joueur="${id}"] .point-magique`); return li ? li.className : ""; }, id);
const toucher = (p, sel) => p.evaluate((sel) => document.querySelector(sel).click(), sel);
const cap = async (p, nom) => { if (CAPTURES) await p.screenshot({ path: CAPTURES + "/" + nom + ".png" }); };

const p1 = await poste("J1", "Ben");
const p2 = await poste("J2", "Nico");
const p3 = await poste("J3", "Adrien");

titre("1. LE TOTEM DU CHAMAN : À RELANCER QUAND IL EST DÉTRUIT");
await section(async () => {
  const r = await p1.evaluate(() => {
    const avant = window.regimeDemande;
    const etat = { combattants: { C: { id: "C", atouts: { totemsMax: 1, techniques: ["CLASSE_TOTEM"] }, techniquesUtilisees: ["CLASSE_TOTEM"] } } };
    window.regimeDemande = { etat: () => etat };
    const chaman = { idPersonnage: "C" };
    const lu = () => window.techniqueClasseUtilisee(chaman, "CLASSE_TOTEM");
    const sansTotem = lu();
    etat.combattants.TOTEM_1 = { id: "TOTEM_1", totem: { idMaitre: "C" }, aTerre: false };
    const avecTotem = lu();
    etat.combattants.TOTEM_1.aTerre = true;
    const detruit = lu();
    delete etat.combattants.TOTEM_1;
    etat.combattants.C.atouts.totemsMax = 2;
    etat.combattants.T1 = { id: "T1", totem: { idMaitre: "C" } };
    const unSurDeux = lu();
    etat.combattants.T2 = { id: "T2", totem: { idMaitre: "C" } };
    const deuxSurDeux = lu();
    // Une technique de classe ordinaire reste une fois par combat.
    etat.combattants.C.techniquesUtilisees.push("CLASSE_RENFORCEMENT_CHAMANIQUE");
    const renfort = window.techniqueClasseUtilisee(chaman, "CLASSE_RENFORCEMENT_CHAMANIQUE");
    window.regimeDemande = avant;
    return { sansTotem, avecTotem, detruit, unSurDeux, deuxSurDeux, renfort, reutilisable: !!window.TECHNIQUES_CLASSE.CLASSE_TOTEM.reutilisable };
  });
  verifier("déjà lancé une fois, mais plus de totem sur le terrain : la bannière reste allumée", r.sansTotem === false, JSON.stringify(r));
  verifier("son totem debout (1 au plus) : grisée…", r.avecTotem === true);
  verifier("…son totem détruit : il peut le renvoyer", r.detruit === false);
  verifier("deux totems au plus : un debout, il peut en poser un autre ; deux, non", r.unSurDeux === false && r.deuxSurDeux === true);
  verifier("le Renforcement chamanique, lui, reste une fois par combat", r.renfort === true);
  const c = lire("combat.js"), comp = lire("competences.js");
  verifier("les mots : « Tous ses totems sont déjà sur le terrain », plus « déjà servi dans ce combat »",
    /Tous ses totems sont déjà sur le terrain/.test(c) && /à relancer quand un totem tombe/.test(c) && /Totems déjà sur le terrain/.test(comp));
});

titre("2. UN PERSONNAGE SUPPRIMÉ (DEV) : RETIRÉ DU CLAN, ET RETOUR À LA GESTION DU CAMP");
await section(async () => {
  const r = await p1.evaluate(async () => {
    window.__docs = window.__docs || {};
    window.__docs["Systeme_Parties/P1"] = { Camp: { Membres: { H1: { Nom: "Thorin", Tache: "chasser" }, H2: { Nom: "Lyra", Recrue: "H1" }, PNJ_A: { Nom: "Myrto" } }, Intendant: "H1" },
      Expedition: { En_Cours: true, Membres: ["H1", "H2"], Suiveurs: ["H1"] } };
    window.__docs["Personnages/H1"] = { ID_Partie: "P1", Prenom_Personnage: "Thorin" };
    window.__majs = [];
    let gestion = 0;
    const avant = window.GESTION_CAMP;
    window.GESTION_CAMP = Object.assign({}, avant || {}, { ouvrir: () => { gestion++; return true; } });
    document.getElementById("champ-id-personnage").value = "H1";
    await window.validerSuppressionPerso();
    window.GESTION_CAMP = avant;
    const m = window.__majs.find(x => x.chemin === "Systeme_Parties/P1" && Object.keys(x.data).some(k => /^Camp\.Membres\.H1$/.test(k)));
    return { gestion, cles: m ? Object.keys(m.data) : null, data: m ? m.data : null };
  });
  verifier("retiré des membres du clan (Camp.Membres.H1)", r.cles && r.cles.includes("Camp.Membres.H1"), JSON.stringify(r.cles));
  verifier("…l'intendance libérée, la recrue qu'il amenait oubliée", r.cles && r.cles.includes("Camp.Intendant") && r.data["Camp.Intendant"] === null && r.cles.includes("Camp.Membres.H2.Recrue"));
  verifier("…et retiré de l'expédition en cours (membres, suiveurs)", r.data && JSON.stringify(r.data["Expedition.Membres"]) === '["H2"]' && JSON.stringify(r.data["Expedition.Suiveurs"]) === "[]");
  verifier("une fois fait : la page de la Gestion du camp", r.gestion === 1);
});

titre("3. LE MARQUE-PAGE VIOLET : TOUT AU BOUT DROIT DU LIVRE, PENCHÉ À DROITE, UNE SILHOUETTE");
await section(async () => {
  const r = await p1.evaluate(() => {
    const m = document.getElementById("grimoire-marque-heros"), marche = document.getElementById("grimoire-marque-marche");
    if (!m) return null;
    const cs = getComputedStyle(m), mat = new DOMMatrix(cs.transform);
    const s = parseFloat(getComputedStyle(document.getElementById("grimoire-scene")).getPropertyValue("--s")) || 1;
    return { actif: !m.classList.contains("inactif"), angle: Math.atan2(mat.b, mat.a) * 180 / Math.PI, gauche: parseFloat(cs.left) / s,
      autres: [...document.querySelectorAll(".marque-page")].filter(x => x !== m).map(x => parseFloat(getComputedStyle(x).left) / s),
      tissu: getComputedStyle(m).getPropertyValue("--tissu").trim(), silhouette: !!m.querySelector("svg.dessin-silhouette"), fond: getComputedStyle(m.querySelector(".marque-papier")).backgroundImage };
  });
  verifier("il est là, en partie (pas éteint)", r && r.actif, JSON.stringify(r));
  verifier("le plus à droite de tous les marque-pages", r && r.autres.every(x => r.gauche > x), JSON.stringify(r && { g: r.gauche, autres: r.autres }));
  verifier("penché sur le côté droit", r && r.angle > 2 && r.angle < 15, r && r.angle.toFixed(1));
  verifier("en tissu violet (le gros-grain des autres), une silhouette brodée", r && /#4a2266/i.test(r.tissu) && /repeating-linear-gradient/.test(r.fond) && r.silhouette);
});

titre("4. SES BULLES : MES PERSONNAGES, EN QUINCONCE, ET LE + DORÉ");
await section(async () => {
  await p1.evaluate(() => {
    const heros = [{ idPersonnage: "H1", idJoueur: "J1", prenom: "Thorin", nom: "Ironfoot", actif: true, urlToken: "", urlCloudinary: "", creeLe: 1 },
                   { idPersonnage: "H4", idJoueur: "J1", prenom: "Ilya", nom: "", actif: true, urlCloudinary: "", creeLe: 2 },
                   { idPersonnage: "H5", idJoueur: "J1", prenom: "Sorn", nom: "", actif: true, urlCloudinary: "", creeLe: 3 },
                   { idPersonnage: "H2", idJoueur: "J2", prenom: "Lyra", nom: "Sombreval", actif: true, urlCloudinary: "" },
                   { idPersonnage: "L1", idJoueur: "J1", prenom: "Libre", librePourTous: true, actif: true }];
    window.PERSOS_JOUEURS_PARTIE = heros; window.PERSOS_PARTIE = heros.slice();
    window.__ouvertes = []; window.__creations = 0;
    window.GRIMOIRE_FICHES = Object.assign({}, window.GRIMOIRE_FICHES || {}, { ouvrir: (id) => { window.__ouvertes.push(id); return true; } });
    window.GRIMOIRE_CREATION = Object.assign({}, window.GRIMOIRE_CREATION || {}, { commencer: () => { window.__creations++; return true; } });
    document.getElementById("grimoire-marque-heros").click();
  });
  await p1.waitForTimeout(150);
  const milieu = await p1.evaluate(() => [...document.querySelectorAll(".bulle-mes-personnages")].map(b => Math.round(b.getBoundingClientRect().left)));
  await p1.waitForTimeout(900);
  const r = await p1.evaluate(() => {
    const bulles = [...document.querySelectorAll("#bulles-mes-personnages .bulle-mes-personnages")];
    return { noms: bulles.map(b => b.querySelector(".nom-mes-personnages").textContent.trim()), ids: bulles.map(b => b.dataset.id || b.dataset.mp),
      gauches: bulles.map(b => Math.round(b.querySelector(".visage-mes-personnages").getBoundingClientRect().left)),
      droites: bulles.map(b => Math.round(b.getBoundingClientRect().right)), hauts: bulles.map(b => Math.round(b.getBoundingClientRect().top)),
      largeur: window.innerWidth, plus: (bulles[bulles.length - 1].querySelector(".plus-dore") || {}).textContent, couleurPlus: bulles.length ? getComputedStyle(bulles[bulles.length - 1].querySelector(".plus-dore")).color : "",
      choix: document.getElementById("grimoire-marque-heros").classList.contains("choix") };
  });
  await cap(p1, "v511_bulles");
  verifier("mes personnages seulement (pas ceux des autres, ni ceux du camp libres pour tous)", r.ids.join(",") === "H1,H4,H5,creer", r.ids.join(","));
  verifier("à droite de l'écran, l'une sous l'autre", r.droites.every(d => d <= r.largeur && d > r.largeur - 120) && r.hauts.every((h, i) => !i || h > r.hauts[i - 1]), JSON.stringify(r));
  verifier("en alternance (une sur deux décalée)", r.gauches[1] < r.gauches[0] - 20 && r.gauches[2] > r.gauches[1] + 20 && r.gauches[3] < r.gauches[2] - 20, r.gauches.join(","));
  verifier("elles glissent depuis le bord de l'écran (fluide)", milieu.some((x, i) => x > r.gauches[i] + 10), milieu.join(",") + " → " + r.gauches.join(","));
  verifier("en dessous, la bulle au + doré", r.plus === "+" && /rgb\(242, 207, 106\)/.test(r.couleurPlus), r.couleurPlus);
  await p1.evaluate(() => document.querySelector('#bulles-mes-personnages [data-id="H4"]').click());
  await p1.waitForTimeout(600);
  const s = await p1.evaluate(() => ({ ouvertes: window.__ouvertes.slice(), sorties: document.getElementById("bulles-mes-personnages").classList.contains("sorties") }));
  verifier("une bulle : la fiche de ce personnage dans le livre, et les bulles rentrent", s.ouvertes.join() === "H4" && !s.sorties, JSON.stringify(s));
  await p1.evaluate(() => document.getElementById("grimoire-marque-heros").click());
  await p1.waitForTimeout(700);
  await p1.evaluate(() => document.querySelector('#bulles-mes-personnages [data-mp="creer"]').click());
  verifier("le + doré : la création d'un personnage", (await p1.evaluate(() => window.__creations)) === 1);
  await p1.evaluate(() => document.getElementById("grimoire-marque-heros").click());
  await p1.waitForTimeout(700);
  await p1.mouse.click(300, 400);
  await p1.waitForTimeout(200);
  verifier("un toucher ailleurs : elles rentrent", !(await p1.evaluate(() => document.getElementById("bulles-mes-personnages").classList.contains("sorties"))));
});

titre("5. LE VOCAL À TROIS : UNE LIAISON QUI TOMBE SE REFAIT TOUTE SEULE");
const relies = async (p, n) => { const e = await vocal(p); return e.pairs.length === n && e.pairs.every(x => x.etat === "connected"); };
await section(async () => {
  for (const p of [p1, p2, p3]) { await p.evaluate(() => document.querySelector('[data-vocal="rejoindre"]').click()); await p.waitForTimeout(400); }
  const ok = await attendreQue(p1, async () => (await relies(p1, 2)) && (await relies(p2, 2)) && (await relies(p3, 2)), 20000);
  verifier("trois voix : chacun relié aux deux autres", ok, JSON.stringify([(await vocal(p1)).pairs, (await vocal(p3)).pairs]));
  const avant = ((await vocal(p1)).pairs.find(x => x.id === "J3") || {}).appel;
  // La liaison d'Adrien vers Ben tombe, de son côté seulement, sans rien dire : avant, il n'entendait plus Ben.
  await p3.evaluate(() => window.GRIMOIRE_VOCAL.__couper("J1"));
  const refaite = await attendreQue(p3, async () => {
    const e3 = await vocal(p3), e1 = await vocal(p1);
    const a = e3.pairs.find(x => x.id === "J1"), b = e1.pairs.find(x => x.id === "J3");
    return a && b && a.etat === "connected" && b.etat === "connected" && b.appel !== avant && a.appel === b.appel;
  }, 25000);
  verifier("Adrien a perdu Ben : la liaison se refait toute seule (Ben rappelle, un nouvel appel)", refaite, JSON.stringify([(await vocal(p3)).pairs, (await vocal(p1)).pairs]));
  verifier("…sans toucher à la liaison Adrien–Nico", ((await vocal(p3)).pairs.find(x => x.id === "J2") || {}).etat === "connected");
  const son = await attendreQue(p3, () => p3.evaluate(() => [...document.querySelectorAll("audio.vocal-son")].filter(x => x.srcObject && x.srcObject.getAudioTracks().length).length >= 2), 5000);
  verifier("…et Adrien entend de nouveau les deux autres", son);
  // Le son de la page suspendu par le navigateur (une dictée, l'iPad en veille) : il revient.
  await p2.evaluate(() => { const c = window.GRIMOIRE_VOCAL.ctx(); window.__etatsSon = []; c.addEventListener("statechange", () => window.__etatsSon.push(c.state)); return c.suspend(); });
  const repris = await attendreQue(p2, () => p2.evaluate(() => window.GRIMOIRE_VOCAL.ctx().state === "running" && window.__etatsSon.includes("suspended")), 6000);
  const suspendu = (await p2.evaluate(() => window.__etatsSon)).join(">");
  verifier("le son de la page suspendu : relancé tout seul", repris && /suspended.*running/.test(suspendu), suspendu);
  const v = lire("vocal.js");
  verifier("la garde des liaisons : toutes les 5 s (déconnectée 8 s, jamais établie, plus de son 20 s)", /verifierPairs\(\); maj\(\); \}, 5000\)/.test(v) && /COUPURE_MS = 8000/.test(v) && /SILENCE_MS = 20000/.test(v));
});

titre("6. LES VERSIONS");
{
  const html = lire("index.html");
  const n = (f) => Number((html.match(new RegExp('"' + f.replace(/\./g, "\\.") + "\\?v=(\\d+)\"")) || [])[1]);
  verifier("version 511 ou plus", Number((/VERSION_IVALIS = (\d+);/.exec(lire("trace_combat.js")) || [])[1]) >= 511 && JSON.parse(lire("version.json")).version >= 511);
  verifier("index.html : combat 193, competences 89, app 198, grimoire 51 (css 31), vocal 4, mes_personnages 1",
    n("combat.js") >= 193 && n("competences.js") >= 89 && n("app.js") >= 198 && n("grimoire.js") >= 51 && n("grimoire.css") >= 31 && n("vocal.js") >= 4 && n("mes_personnages.js") >= 1,
    ["combat.js", "competences.js", "app.js", "grimoire.js", "grimoire.css", "vocal.js", "mes_personnages.js"].map(n).join(","));
}
verifier("aucune erreur dans les pages", erreurs.length === 0, erreurs.slice(0, 3).join(" | "));
await b.close(); serveur.close();
console.log(echecs === 0 ? "\nTOUT EST BON" : `\n${echecs} CONTRÔLE(S) EN ÉCHEC`);
process.exit(echecs === 0 ? 0 : 1);
