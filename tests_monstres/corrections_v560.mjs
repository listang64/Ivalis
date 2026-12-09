// v560 — L'EXPÉDITION : AVANT LE DÉPART, LA PLACE D'UN JOUEUR DÉCONNECTÉ SE LIBÈRE ; PARTIE, ELLE NE BOUGE PLUS.
// Lancer : node tests_monstres/corrections_v560.mjs
import fs from 'fs';
import http from 'http';
import path from 'path';

const RACINE = process.env.IVALIS_RACINE || '/home/user/Ivalis';
let echecs = 0;
const verifier = (l, c, d = "") => { if (!c) echecs++; console.log(`  ${l.padEnd(84)} ${c ? "OK" : "ÉCHEC"} ${d}`); };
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




const CP = await import(path.join(RACINE, 'camp_pur.js'));
const suite = (valeurs) => { let i = 0; return () => valeurs[i++ % valeurs.length]; };

// =========================================================================
const CAPTURES = process.env.CAPTURES || "";
const { chromium } = await import('/opt/node22/lib/node_modules/playwright/index.mjs');
const b = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] });
const p = await b.newPage({ viewport: { width: 1194, height: 834 } });
await p.route('**', r => r.request().url().startsWith(base) || (CAPTURES && /res\.cloudinary\.com/.test(r.request().url())) ? r.continue() : r.abort());
await p.route('**/firebase-app.js', r => r.fulfill({ contentType: 'text/javascript', headers: {'Access-Control-Allow-Origin':'*'}, body: FAUX_APP }));
await p.route('**/firebase-firestore.js', r => r.fulfill({ contentType: 'text/javascript', headers: {'Access-Control-Allow-Origin':'*'}, body: FAUX_FIRESTORE }));
await p.route('https://img/**', r => r.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="300"><rect width="200" height="300" fill="#a33"/></svg>' }));
const erreurs = []; p.on('pageerror', e => erreurs.push(e.message));
const cap = async (nom) => { if (CAPTURES) await p.screenshot({ path: CAPTURES + "/" + nom + ".png" }); };
await p.addInitScript(() => { try { localStorage.setItem("ivalis_DEV_MODE", "on"); } catch (e) {} });
await p.goto(base + '/index.html'); await p.waitForTimeout(1500);
await p.evaluate(() => {
  window.jouerSonClic = () => {}; window.jouerSonEvenement = () => true; window.alert = () => {}; window.confirm = () => true;
  localStorage.setItem("ID_JOUEUR_COURANT", "J1");
  window.COMPTE_JOUEUR = { nom: "Ben", email: "", admin: false };
  window.LISTE_PARTIES_CACHE = [{ id: "P1", nom: "Les Lames d'Héra" }];
  window.fermerToutesLesFenetres = () => {};
  ["ouvrirChatbox", "ouvrirMenuPersonnages", "ouvrirPopupRencontre", "ouvrirParametres"].forEach(n => { window[n] = () => {}; });
  window.declencherTourIA = async () => {}; window.lancerRecitDynamique = () => {}; window.majRecitDynamique = () => {}; window.annoncerJetsDemandes = () => {}; window.afficherEcranAttente = () => {};
  window.PORTES_GRIMOIRE = { verifierCle: async () => true, creerPartie: async () => "P1", verifierMdpPartie: async () => ({ ok: true }),
    entrerDansPartie: (id) => { window.ID_PARTIE_COURANTE = id; document.getElementById("ecran-jeu").style.display = "block"; } };
  window.__quitter = 0; window.confirmerQuitterJeu = () => { window.__quitter++; }; window.confirmerRetourMenu = () => { window.__quitter += 10; };
  document.querySelectorAll('body > div[id^="ecran-"]').forEach(e => { if (e.id !== "ecran-grimoire") e.style.display = "none"; });
  window.afficherGrimoire();
});
await p.waitForTimeout(1300);
await p.evaluate(() => window.ouvrirGrimoire());
await p.waitForTimeout(1500);






await p.evaluate(() => document.querySelector("#grimoire-btn-charger").click()); await p.waitForTimeout(900);
await p.evaluate(() => document.querySelector('#grimoire-liste-parties [data-id="P1"]').click()); await p.waitForTimeout(150);
await p.fill("#grimoire-mdp-partie", "sel");
await p.evaluate(() => document.querySelector("#grimoire-valider-partie").click());
await p.waitForTimeout(3500);
await p.evaluate(() => {
  window.__docs = window.__docs || {};
  window.__docs["Systeme_Parties/P1"] = { Camp: { Position: { Region: 5, x: 0.5, y: 0.5 }, Caisse: 10, Provisions: 20, Membres: { H1: { Type: "heros", Joueur: "J1" }, PNJ_ARA: { Type: "pnj", Nom: "Ara" } } } };
  window.PARTIE_DATA = window.__docs["Systeme_Parties/P1"]; window.appliquerCampDeLaPartie(window.PARTIE_DATA);
  window.__docs["Monde_PNJ/PNJ_ARA"] = { Nom_PNJ: "Ara", Occupation: "chasseuse", Race: "Elfe", Statut: "Vivant", ID_Partie: "P1" };
  window.PERSOS_JOUEURS_PARTIE = [{ idPersonnage: "H1", idJoueur: "J1", prenom: "Lyra", genre: "Femme", race: "Humain", classe: "Rôdeur", statut: "Vivant", actif: true }];
  window.GROUPE = window.GROUPE || {}; window.GROUPE.herosDeLaPartie = () => window.PERSOS_JOUEURS_PARTIE;
  // une IA qui répond toujours la même chose (et note ce qu'on lui demande)
  window.__ia = [];
  window.fetchGemini = async (role, corps) => { window.__ia.push(JSON.parse(corps)); const texte = role === "discussion" && /JSON seul/.test(JSON.stringify(JSON.parse(corps).systemInstruction || {})) ? '{"replique":"*recule* Doucement.","partir":false}' : "Ara t'observe, sans bouger.";
    return { ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: texte }] } }] }) }; };
  // une dictée simulée : le navigateur « entend » des phrases
  window.__reco = [];
  window.SpeechRecognition = class { constructor() { window.__reco.push(this); } start() { this.on = true; } stop() { this.on = false; if (this.onend) setTimeout(() => this.onend(), 0); } abort() { this.stop(); }
    dire(t, fini = true) { const r = [{ 0: { transcript: t }, isFinal: fini, length: 1 }]; this.onresult && this.onresult({ results: r }); } };
});



// =========================================================================
titre("1. AVANT LE DÉPART : LA PLACE D'UN JOUEUR DÉCONNECTÉ SE LIBÈRE");
// Nico : « dans expédition, elle n'a pas quitté le camp, j'ai les trois personnages des joueurs dans leurs slots pourtant je
// suis le seul connecté. N'étant pas partie, les personnages ne devraient pas rester dans leurs slots. Par contre une fois
// quitté le camp avec les joueurs, même s'ils sont déco leurs personnages restent et on ne peut plus modifier la page. »
await section(async () => {
  const r = await p.evaluate(async () => {
    const X = window.EXPEDITION;
    const places = () => [{ Perso: "H1", Joueur: "J1" }, { Perso: "H2", Joueur: "J2" }, { Perso: "PNJ_ARA", Joueur: "J3", Pnj: true }];
    const pur = {
      seul: X.placesSansAbsents({ Montee: true, Emplacements: places() }, new Set(["J1"])),
      tous: X.placesSansAbsents({ Montee: true, Emplacements: places() }, new Set(["J1", "J2", "J3"])),
      partie: X.placesSansAbsents({ Montee: true, En_Cours: true, Emplacements: places() }, new Set(["J1"]))
    };
    // En vrai : J2 et J3 ne sont plus là ; la veille libère leurs places dans la partie.
    window.CAMP.joueursConnectes = async () => new Set(["J1"]);
    const P = window.__docs["Systeme_Parties/P1"];
    P.Expedition = { Numero: 1, Montee: true, Emplacements: places(), Suiveurs: [] };
    window.PARTIE_DATA = P;
    const ecrit = await X.libererLesAbsents();
    const avantDepart = (window.__docs["Systeme_Parties/P1"].Expedition.Emplacements || []).map(x => x && x.Perso);
    // Partie : plus rien ne bouge, même absents.
    const P2 = window.__docs["Systeme_Parties/P1"];
    P2.Expedition = { Numero: 1, Montee: true, En_Cours: true, Emplacements: places(), Suiveurs: [] };
    window.PARTIE_DATA = P2;
    await new Promise(r => setTimeout(r, 10));
    const ecrit2 = await X.libererLesAbsents();
    const apresDepart = (window.__docs["Systeme_Parties/P1"].Expedition.Emplacements || []).map(x => x && x.Perso);
    return { pur, ecrit, avantDepart, ecrit2, apresDepart };
  });
  verifier("seul connecté : les places des deux absents (héros et PNJ qu'ils y avaient mis) se libèrent", JSON.stringify((r.pur.seul || []).map(x => x && x.Perso)) === '["H1",null,null]', JSON.stringify(r.pur.seul));
  verifier("tous connectés : rien ne bouge", r.pur.tous === null);
  verifier("l'expédition partie : rien ne bouge, absents compris", r.pur.partie === null);
  verifier("dans la partie, avant le départ : seule la place du joueur connecté reste", r.ecrit === "" && JSON.stringify(r.avantDepart) === '["H1",null,null]', JSON.stringify(r));
  verifier("une fois partie, leurs personnages restent dans leurs places", JSON.stringify(r.apresDepart) === '["H1","H2","PNJ_ARA"]', JSON.stringify(r));
});

titre("2. PARTIE, LA PAGE NE SE MODIFIE PLUS");
await section(async () => {
  const r = await p.evaluate(async () => {
    const X = window.EXPEDITION;
    return { quitter: await X.quitterPlace(2), prendre: await X.prendrePlace(1, "H1"), laisser: await X.laisser("PNJ_ARA"), charger: await X.charger(3), annuler: await X.annuler() };
  });
  verifier("laisser une place, en prendre une, laisser un suiveur, charger le chariot, défaire : tout est refusé",
           Object.values(r).every(v => typeof v === "string" && v.length > 0), JSON.stringify(r));
});
verifier("expedition.js : la veille libère les absents avant le départ, et toutes les 10 s", /libererLesAbsents\(\)\.catch/.test(lire("expedition.js")) && /setInterval\(\(\) => \{ if \(!document\.hidden && idPartie\(\)\) \{ relireSeul\(\); libererLesAbsents/.test(lire("expedition.js")));
verifier("aucune erreur JavaScript", !erreurs.length, erreurs.slice(0, 3).join(" | "));

await b.close(); serveur.close();
console.log(echecs ? `\n${echecs} CONTRÔLE(S) EN ÉCHEC` : "\nTOUS LES CONTRÔLES PASSENT");
process.exit(echecs ? 1 : 0);
