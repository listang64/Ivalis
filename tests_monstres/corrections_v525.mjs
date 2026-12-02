// v525 — LE COMBAT EN EXPÉDITION : le joueur qui a mis des PNJ aux places principales les joue tous (les flèches du pilote
// pour passer de l'un à l'autre) ; au début d'un combat, chaque joueur peut jouer son héros ou un des suiveurs.
// Lancer : node tests_monstres/corrections_v525.mjs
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




const { chromium } = await import('/opt/node22/lib/node_modules/playwright/index.mjs');
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1194, height: 834 } });
await p.route('**', r => r.request().url().startsWith(base) ? r.continue() : r.abort());
await p.route('**/firebase-app.js', r => r.fulfill({ contentType: 'text/javascript', headers: {'Access-Control-Allow-Origin':'*'}, body: FAUX_APP }));
await p.route('**/firebase-firestore.js', r => r.fulfill({ contentType: 'text/javascript', headers: {'Access-Control-Allow-Origin':'*'}, body: FAUX_FIRESTORE }));
const erreurs = []; p.on('pageerror', e => erreurs.push(e.message));
await p.goto(base + '/index.html'); await p.waitForTimeout(1500);

titre("1. LES COMBATTANTS DU RÉCIT EN EXPÉDITION (expedition.js, combattantsDuRecit)");
await section(async () => {
  const r = await p.evaluate(() => {
    const tous = [{ idPersonnage: "H1", idJoueur: "J1", actif: true, statut: "Vivant" }, { idPersonnage: "H2", idJoueur: "J2", actif: true, statut: "Vivant" },
                  { idPersonnage: "PNJ_A", idJoueur: "J1", librePourTous: true, actif: false, statut: "Vivant" }, { idPersonnage: "PNJ_S", idJoueur: "J9", librePourTous: true, actif: false, statut: "Vivant" }];
    const joueurs = tous.filter(x => x.actif !== false);
    const exp = { En_Cours: true, Emplacements: [{ Perso: "H1", Joueur: "J1" }, { Perso: "PNJ_A", Joueur: "J1", Pnj: true }, null], Suiveurs: ["PNJ_S"] };
    const en = (crp) => window.combattantsDuRecit(joueurs, tous, { Expedition: exp, Combat_RP: crp }).map(x => `${x.idPersonnage}:${x.idJoueur}:${x.actif}`).sort();
    return { combat: en({ Etat: "en_cours" }), choix: en({ Etat: "preparation", Choix_Suiveurs: { J2: "PNJ_S" } }), horsCombat: en(null), autre: en({ Etat: "en_cours", Choix_Suiveurs: { J2: "PNJ_X" } }) };
  });
  verifier("le PNJ d'une place combat, commandé par le joueur qui l'y a mis (même au repos)", r.combat.join() === "H1:J1:true,H2:J2:true,PNJ_A:J1:true", JSON.stringify(r.combat));
  verifier("un joueur qui a choisi un suiveur le joue, à la place de son héros", r.choix.join() === "H1:J1:true,PNJ_A:J1:true,PNJ_S:J2:true", JSON.stringify(r.choix));
  verifier("hors d'un combat du récit, rien ne change ; un suiveur inconnu n'entre pas", r.horsCombat.join() === "H1:J1:true,H2:J2:true" && r.autre.join() === "H1:J1:true,H2:J2:true,PNJ_A:J1:true", JSON.stringify([r.horsCombat, r.autre]));
});

titre("2. PLUSIEURS COMBATTANTS : LES FLÈCHES DU PILOTE SANS ÊTRE PILOTE");
await section(async () => {
  const r = await p.evaluate(() => {
    localStorage.setItem("ivalis_PILOTE_COMBAT", "off");
    window.COMBAT_PERSOS_JOUEUR = [{ idPersonnage: "H1" }];
    const un = window.commandePlusieurs();
    window.COMBAT_PERSOS_JOUEUR = [{ idPersonnage: "H1" }, { idPersonnage: "PNJ_A" }, { idPersonnage: "PNJ_B" }];
    const trois = window.commandePlusieurs();
    return { un, trois };
  });
  verifier("un seul combattant : pas de flèches ; trois (son héros et deux PNJ) : les flèches et le passage au suivant", r.un === false && r.trois === true, JSON.stringify(r));
  const c = lire("combat.js");
  verifier("les flèches, le héros suivant et le tour suivi passent par commandePlusieurs", (c.match(/window\.commandePlusieurs\(\)/g) || []).length >= 7 && /`\$\{window\.piloteCombat\(\) \? "Pilote" : "Personnage"\}/.test(c));
});

titre("3. « QUI JOUES-TU ? » AU DÉBUT DU COMBAT");
await section(async () => {
  const r = await p.evaluate(async () => {
    window.jouerSonClic = () => {}; localStorage.setItem("ID_JOUEUR_COURANT", "J1"); window.ID_PARTIE_COURANTE = "P1";
    window.__docs = window.__docs || {};
    const camp = { Position: { Region: 7, x: 0.5, y: 0.5 }, Membres: { PNJ_THEMES_P1: { Type: "pnj", Nom: "Thémès" }, PNJ_S: { Type: "pnj", Nom: "Sel" }, PNJ_T: { Type: "pnj", Nom: "Tor" }, H1: { Type: "heros", Joueur: "J1" } } };
    window.__docs["Systeme_Parties/P1"] = { Camp: camp, Heros_Principaux: { J1: "H1" },
      Expedition: { Numero: 1, Montee: true, En_Cours: true, Membres: ["H1", "PNJ_THEMES_P1", "PNJ_S", "PNJ_T"], Emplacements: [{ Perso: "H1", Joueur: "J1" }, null, null], Suiveurs: ["PNJ_S", "PNJ_T"] },
      Combat_RP: { Id: "C1", Etat: "preparation", Ennemis: { Tirage: { depart: [{ nom: "Loup", archetype: "brute" }], renforts: [] } }, Choix_Suiveurs: { J2: "PNJ_T" } } };
    window.PARTIE_DATA = JSON.parse(JSON.stringify(window.__docs["Systeme_Parties/P1"]));
    window.appliquerCampDeLaPartie(window.PARTIE_DATA);
    window.PERSOS_JOUEURS_PARTIE = [{ idPersonnage: "H1", idJoueur: "J1", prenom: "Thorin", statut: "Vivant", creeLe: 1 }];
    ["S", "T"].forEach(n => { window.__docs["Monde_PNJ/PNJ_" + n] = { Nom_PNJ: n === "S" ? "Sel" : "Tor", Statut: "Vivant", Classe: "Guerrier", Caracs: { force: 12 } }; });
    document.getElementById("fenetre-combat").style.display = "block";
    window.actualiserCombatRPAffichage();
    await new Promise(ok => setTimeout(ok, 300));
    const lire = () => [...document.querySelectorAll("#choix-suiveurs-rp [data-combattant]")].map(b => `${b.dataset.combattant || "héros"}${b.classList.contains("choisi") ? "*" : ""}${b.disabled ? "!" : ""}`);
    const avant = lire();
    const refus = await window.choisirCombattantRP("PNJ_S");
    window.PARTIE_DATA = JSON.parse(JSON.stringify(window.__docs["Systeme_Parties/P1"])); window.actualiserCombatRPAffichage();
    await new Promise(ok => setTimeout(ok, 200));
    const apres = lire(), choix = JSON.parse(JSON.stringify(window.__docs["Systeme_Parties/P1"].Combat_RP.Choix_Suiveurs)), fiche = (window.__docs["Personnages/PNJ_S"] || {}).ID_Joueur;
    const pris = await window.choisirCombattantRP("PNJ_T");
    const retour = await window.choisirCombattantRP("");
    return { avant, refus, apres, choix, fiche, pris, apresRetour: JSON.parse(JSON.stringify(window.__docs["Systeme_Parties/P1"].Combat_RP.Choix_Suiveurs)) };
  });
  verifier("pendant la préparation : son héros (choisi d'office), puis les suiveurs ; celui d'un autre joueur est pris", r.avant.join() === "héros*,PNJ_S,PNJ_T!", JSON.stringify(r.avant));
  verifier("choisir un suiveur : il le joue (sa fiche d'aventurier lui passe), le choix est écrit", r.refus === "" && r.choix.J1 === "PNJ_S" && r.choix.J2 === "PNJ_T" && r.fiche === "J1" && r.apres.join() === "héros,PNJ_S*,PNJ_T!", JSON.stringify(r));
  verifier("pas celui qu'un autre joueur a déjà ; revenir à son héros efface son choix", /autre joueur/.test(r.pris) && !("J1" in r.apresRetour) && r.apresRetour.J2 === "PNJ_T", JSON.stringify(r));
});
verifier("aucune erreur de page", !erreurs.length, erreurs.join(" | ").slice(0, 300));

await b.close(); serveur.close();
console.log(echecs ? `\n❌ ${echecs} échec(s)` : "\n✅ Tous les contrôles passent.");
process.exit(echecs ? 1 : 0);
