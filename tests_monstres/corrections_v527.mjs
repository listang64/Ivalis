// v527 — LE POST-IT DU SON s'ouvre à droite de son petit bouton, son bord haut au-delà de l'écran ; un petit % à côté de
// chaque barre ; « REJOINDRE » du vocal écrit à la verticale ; les musiques d'ambiance (et de combat, tant qu'il dure)
// tournent en boucle même quand l'événement de fin ne vient pas.
// Lancer : node tests_monstres/corrections_v527.mjs
import fs from 'fs';
import http from 'http';
import path from 'path';

const RACINE = process.env.IVALIS_RACINE || '/home/user/Ivalis';
let echecs = 0;
const verifier = (l, c, d = "") => { if (!c) echecs++; console.log(`  ${l.padEnd(76)} ${c ? "OK" : "ÉCHEC"} ${d}`); };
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
const b = await chromium.launch();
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



titre("1. LE POST-IT DU SON : À DROITE DU BOUTON, LE BORD HAUT HORS DE L'ÉCRAN ; LES % DES BARRES");
await section(async () => {
  await p.click(".languette-son"); await p.waitForTimeout(800);
  const r = await p.evaluate(() => {
    const l = document.querySelector(".languette-son").getBoundingClientRect(), f = document.querySelector(".feuille-son").getBoundingClientRect();
    return { ouvert: document.getElementById("son-postit").classList.contains("ouvert"), lDroite: Math.round(l.right), fGauche: Math.round(f.left), fHaut: Math.round(f.top), fBas: Math.round(f.bottom),
      pct: ["general", "musique", "interface"].map(c => { const e = document.getElementById("pct-vol-" + c); return e ? [e.textContent, getComputedStyle(e).fontSize] : null; }) };
  });
  verifier("ouvert : la feuille à droite du petit bouton", r.ouvert && r.fGauche >= r.lDroite - 2, JSON.stringify(r));
  verifier("…son bord haut au-delà du bord de l'écran", r.fHaut < -5 && r.fBas > 120, JSON.stringify(r));
  verifier("un % en petit à côté de chaque barre", r.pct.every(x => x && /^\d+ %$/.test(x[0]) && parseFloat(x[1]) <= 13), JSON.stringify(r.pct));
  const apres = await p.evaluate(() => { const i = document.getElementById("vol-musique"); i.value = "0.37"; i.dispatchEvent(new Event("input", { bubbles: true })); return document.getElementById("pct-vol-musique").textContent; });
  verifier("la barre bougée : son % suit exactement", apres === "37 %", apres);
  await cap("v527-son");
  await p.mouse.click(600, 700); await p.waitForTimeout(700);
  const ferme = await p.evaluate(() => document.querySelector(".feuille-son").getBoundingClientRect().bottom);
  verifier("refermé : la feuille remonte hors de l'écran", ferme <= 0, String(ferme));
});

titre("2. LE BOUTON « REJOINDRE » DU VOCAL, ÉCRIT À LA VERTICALE");
await section(async () => {
  await p.evaluate(() => document.querySelector("#grimoire-btn-charger").click()); await p.waitForTimeout(900);
  await p.evaluate(() => document.querySelector('#grimoire-liste-parties [data-id="P1"]').click()); await p.waitForTimeout(150);
  await p.fill("#grimoire-mdp-partie", "sel");
  await p.evaluate(() => document.querySelector("#grimoire-valider-partie").click());
  await p.waitForTimeout(3500);
  await p.evaluate(() => {
    window.__docs = window.__docs || {};
    window.__docs["Systeme_Parties/P1"] = { Camp: { Position: { Region: 7, x: 0.5, y: 0.5 }, Caisse: 10, Provisions: 20, Membres: { H1: { Type: "heros", Joueur: "J1" } } } };
    window.PARTIE_DATA = window.__docs["Systeme_Parties/P1"];
    window.PERSOS_JOUEURS_PARTIE = [{ idPersonnage: "H1", idJoueur: "J1", prenom: "Thorin", statut: "Vivant", niveau: 3 }];
  });
  await p.waitForTimeout(1500);
  const r = await p.evaluate(() => new Promise(ok => {
    const pv = document.getElementById("papier-vocal"); pv.classList.add("sortie");
    setTimeout(() => { const bt = document.querySelector("#vocal-actions .rejoindre"), rb = bt.getBoundingClientRect(), cs = getComputedStyle(bt);
      ok({ mode: cs.writingMode, orient: cs.textOrientation, maj: cs.textTransform, l: Math.round(rb.width), h: Math.round(rb.height) }); }, 900);
  }));
  verifier("R E J O I N D R E : une lettre par ligne (écriture verticale, lettres debout)", /vertical/.test(r.mode) && r.orient === "upright" && r.maj === "uppercase" && r.h > r.l * 3, JSON.stringify(r));
  await cap("v527-vocal");
});

titre("3. LES MUSIQUES TOURNENT EN BOUCLE (AMBIANCE, ET COMBAT TANT QU'ON EST EN COMBAT)");
await section(async () => {
  const r = await p.evaluate(async () => {
    const m = document.getElementById("musique-ambiance");
    HTMLMediaElement.prototype.play = function () { return Promise.resolve(); };
    let fini = false; Object.defineProperty(m, "ended", { configurable: true, get: () => fini });
    window.PARTIE_DATA = {};
    window.entrerDansLeJeu();
    const suite = [];
    // morceaux finis SANS l'événement « ended » (onglet en arrière-plan, iPad) : la veille enchaîne quand même
    for (let i = 0; i < 4; i++) { const avant = m.src; fini = true; window.veillerMusique(); fini = false; suite.push([window.modeMusique(), m.src !== avant, /ambiant_|main_theme/.test(m.src)]); }
    window.PARTIE_DATA = { Combat_RP: { Etat: "en_cours" } }; window.veillerMusique();
    const combat = [];
    for (let i = 0; i < 4; i++) { fini = true; window.veillerMusique(); fini = false; combat.push([window.modeMusique(), /combat_/.test(m.src)]); }
    for (let i = 0; i < 3; i++) { m.dispatchEvent(new Event("ended")); combat.push([window.modeMusique(), /combat_/.test(m.src)]); }
    window.PARTIE_DATA = {}; window.veillerMusique();
    return { suite, combat, fin: [window.modeMusique(), /ambiant_/.test(m.src)] };
  });
  verifier("l'ambiance : chaque morceau fini en relance un autre, sans fin", r.suite.every(x => x[1] && x[2]) && r.suite.slice(1).every(x => x[0] === "ambiance"), JSON.stringify(r.suite));
  verifier("le combat : les musiques de combat en boucle tant qu'il dure", r.combat.every(x => x[0] === "combat" && x[1]), JSON.stringify(r.combat));
  verifier("le combat fini : l'ambiance revient", r.fin[0] === "ambiance" && r.fin[1], JSON.stringify(r.fin));
  const src = lire("app.js");
  verifier("un autoplay refusé : la musique repart au prochain toucher de l'écran", /NotAllowedError[\s\S]{0,200}addEventListener\("pointerdown"/.test(src));
});
verifier("aucune erreur de page", !erreurs.length, erreurs.join(" | ").slice(0, 300));

await b.close(); serveur.close();
console.log(echecs ? `\n❌ ${echecs} échec(s)` : "\n✅ Tous les contrôles passent.");
process.exit(echecs ? 1 : 0);
