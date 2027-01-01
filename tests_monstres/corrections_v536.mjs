// v536 — LE CAMP : le bouton du livre rond et doré en bas à droite, l'ombre hachurée, les feuilles sous les boutons et
// qui se remplacent ; L'EXPÉDITION : un PNJ du camp à la place libre dès qu'il manque des joueurs ; les sons par défaut ;
// le bandeau du son plus petit ; l'avatar d'un membre ouvre ses fils invisibles ; le moment à part centré.
// Lancer : node tests_monstres/corrections_v536.mjs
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
titre("1. LES RÈGLES (camp_pur.js)");
await section(async () => {
  const membres = { T: { Type: "pnj", Nom: "Thémès" }, A: { Type: "pnj", Nom: "Ara", Tache: "chasser" }, B: { Type: "pnj", Nom: "Bek" }, H1: { Type: "heros", Joueur: "J1" } };
  const camp = { Membres: membres, Provisions: 30, Caisse: 100, Intendant: "B", Journal: [] };
  const exp = { ...CP.expeditionVide(3), Emplacements: [{ Perso: "H1", Joueur: "J1" }, null, null] };
  verifier("une expédition montée n'a plus de provisions prévues", !("Provisions_Prevues" in exp));
  const d = CP.departExpedition({ Expedition: exp, Camp: camp }, { maintenant: 5, dateJeu: "1 Hécatombéon" });
  verifier("le départ ne prend rien au camp, et note son état (provisions, drachmes)", d && d.Camp.Provisions === 30 && !("Provisions" in d.Expedition)
    && d.Expedition.Camp_Au_Depart.Provisions === 30 && d.Expedition.Camp_Au_Depart.Caisse === 100, JSON.stringify(d && d.Expedition.Camp_Au_Depart));
  const r = CP.journeeDuCamp({ camp: d.Camp, infos: {}, partis: d.Expedition.Membres, expedition: d.Expedition, principaux: ["H1"], jour: 1, dateJeu: "2 Hécatombéon" }, () => 0.5);
  verifier("la journée : l'expédition ne mange pas (seuls ceux du camp), personne n'a faim là-bas", r.expedition.Jours === 1 && !r.journal.some(l => /expédition n'a plus/.test(l)) && !("Provisions" in r.expedition), r.journal.join(" | "));
  const avecJournal = { ...d.Camp, Provisions: 26, Caisse: 103, Journal: [{ Jour: 1, Lignes: ["Ara a ramené du gibier."] }, { Jour: 2, Lignes: ["Une journée calme au camp."] }] };
  const ret = CP.retourExpedition({ Expedition: { ...d.Expedition, Jours: 2 }, Camp: avecJournal }, { maintenant: 9, dateJeu: "3 Hécatombéon" });
  const rap = CP.rapportDuCamp(ret.Camp.Dernier_Retour);
  verifier("au retour : l'état du camp avant et après, ce qui s'est passé au camp (sans les journées calmes)",
    ret.resume.Avant.Provisions === 30 && ret.resume.Apres.Provisions === 26 && ret.resume.Faits.join() === "Ara a ramené du gibier.", JSON.stringify(ret.resume));
  verifier("le rapport du camp : la date en haut, les provisions et les drachmes gagnées ou perdues, les faits",
    rap.date === "3 Hécatombéon" && rap.lignes.includes("Ressources du camp : 30 → 26 (−4)" /* (v538) */) && rap.lignes.includes("Drachmes du camp : 100 → 103 (+3)") && rap.lignes.includes("Ara a ramené du gibier."), JSON.stringify(rap));
  verifier("le résumé de chaque rôle, après sa carac", Object.keys(CP.TACHES).every(t => CP.TACHES[t].resume && CP.detailDeTache(t) === `${CP.caracsDeTache(t)} — ${CP.TACHES[t].resume}`), CP.detailDeTache("chasser"));
  verifier("le suiveur de Dextérité n'économise plus de provisions (+1 aux tests de Dextérité)", CP.bonusSuiveur({ dex: 18 }).texte === "+1 aux tests de Dextérité du groupe" && !("economie" in CP.bonusExpedition(["X"], () => ({ dex: 18 }))));
  verifier("partir : il faut un intendant, choisi dans la page Expédition", /intendant au camp avant de partir \(page Expédition\)/.test(lire("camp_pur.js")));
});

const { chromium } = await import('/opt/node22/lib/node_modules/playwright/index.mjs');
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1194, height: 834 } });
await p.route('**', r => r.request().url().startsWith(base) ? r.continue() : r.abort());
await p.route('**/firebase-app.js', r => r.fulfill({ contentType: 'text/javascript', headers: {'Access-Control-Allow-Origin':'*'}, body: FAUX_APP }));
await p.route('**/firebase-firestore.js', r => r.fulfill({ contentType: 'text/javascript', headers: {'Access-Control-Allow-Origin':'*'}, body: FAUX_FIRESTORE }));
await p.route('https://img/**', r => r.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="300"><rect width="200" height="300" fill="#a33"/></svg>' }));
const erreurs = []; p.on('pageerror', e => erreurs.push(e.message));
await p.goto(base + '/index.html'); await p.waitForTimeout(1500);
await p.evaluate(() => {
  window.jouerSonClic = () => {}; window.alert = () => {}; window.confirm = () => true;
  localStorage.setItem("ID_JOUEUR_COURANT", "J1");
  window.__docs = window.__docs || {};
  window.ID_PARTIE_COURANTE = "P1";
  const camp = { Position: { Region: 7, x: 0.5, y: 0.5 }, Caisse: 120, Provisions: 28, Intendant: "PNJ_BEK", Prochaine_Expedition: 3,
    Membres: { PNJ_THEMES_P1: { Type: "pnj", Nom: "Thémès" }, PNJ_ARA: { Type: "pnj", Nom: "Ara", Tache: "cuisiner" }, PNJ_BEK: { Type: "pnj", Nom: "Bek", Tache: "chasser" },
               PNJ_ZOE: { Type: "pnj", Nom: "Zoé", Tache: "chasser" }, PNJ_CAL: { Type: "pnj", Nom: "Cal" }, PNJ_LOIN: { Type: "pnj", Nom: "Loin" },
               H1: { Type: "heros", Joueur: "J1" }, H2: { Type: "heros", Joueur: "J2" } },
    Dernier_Retour: { Numero: 2, Jours: 3, Membres: ["H2", "PNJ_LOIN"], Avant: { Provisions: 34, Caisse: 100 }, Apres: { Provisions: 28, Caisse: 120 }, Faits: ["Bek a été blessé à la chasse."], Retour: { Le: 1, Date_Jeu: "12 Thargélion" } } };
  window.__docs["Systeme_Parties/P1"] = { Camp: camp, Heros_Principaux: { J1: "H1" }, Bourses_Joueurs: { J1: 340, J2: 5 },
    Expedition: { Numero: 3, Montee: true, En_Cours: false, Emplacements: [{ Perso: "H2", Joueur: "J2" }, null, null], Suiveurs: ["PNJ_LOIN"] } };
  window.PARTIE_DATA = window.__docs["Systeme_Parties/P1"];
  window.appliquerCampDeLaPartie(window.PARTIE_DATA);
  window.PERSOS_JOUEURS_PARTIE = [{ idPersonnage: "H1", idJoueur: "J1", prenom: "Thorin", statut: "Vivant", creeLe: 1, urlCloudinary: "https://img/h1.png" },
                                  { idPersonnage: "H2", idJoueur: "J2", prenom: "Lyra", statut: "Vivant", creeLe: 1, urlCloudinary: "https://img/h2.png" }];
  ["THEMES_P1", "ARA", "BEK", "ZOE", "CAL", "LOIN"].forEach(n => { window.__docs["Monde_PNJ/PNJ_" + n] = { Nom_PNJ: n === "THEMES_P1" ? "Thémès" : n[0] + n.slice(1).toLowerCase(), Statut: "Vivant", URL_Cloudinary: `https://img/${n}.png` }; });
  document.querySelectorAll('body > div[id^="ecran-"]').forEach(e => { if (e.id !== "ecran-grimoire") e.style.display = "none"; });
  window.afficherGrimoire();
});
await p.waitForTimeout(1300);
await p.evaluate(() => window.ouvrirGrimoire());
await p.waitForTimeout(1200);
await p.evaluate(() => window.CAMP_SCENE.ouvrir());
await p.waitForTimeout(2600);


const cap = async (nom) => { if (process.env.CAPTURES) await p.screenshot({ path: process.env.CAPTURES + "/" + nom + ".png" }); };

titre("1. LE CAMP : RETOUR PAR LE MENU ET OMBRE HACHURÉE");
await section(async () => {
  const r = await p.evaluate(() => {
    const s = document.querySelector(".silhouette-camp") || (() => { const x = document.createElement("span"); x.className = "silhouette-camp"; document.getElementById("decor-camp").appendChild(x); return x; })();
    const o = getComputedStyle(s, "::after");
    return { ancien: !!document.querySelector(".retour-livre-camp"),
      ombre: o.backgroundImage, masque: o.webkitMaskImage || o.maskImage }; });
  verifier("le livre en bas du camp a disparu", !r.ancien);
  verifier("l'ombre sous les pieds : des hachures d'encre, fondues en ellipse", /repeating-linear-gradient/.test(r.ombre) && /radial-gradient/.test(r.masque), r.ombre.slice(0, 80));
});

titre("2. LES FEUILLES DU CAMP : SOUS LES BOUTONS ; UN AUTRE BOUTON LES REMPLACE");
await section(async () => {
  await p.click('[data-camp="gestion"]'); await p.waitForTimeout(1500);
  const r = await p.evaluate(() => { const f = [...document.querySelectorAll("#feuilles-camp .feuille-camp")].map(x => x.getBoundingClientRect()), barre = document.querySelector("#sous-menu-livre").getBoundingClientRect();
    return { haut: Math.round(Math.min(...f.map(x => x.top))), barreBas: Math.round(barre.bottom), bas: Math.round(innerHeight - Math.max(...f.map(x => x.bottom))), accessible: document.elementFromPoint(innerWidth / 2, barre.top + barre.height / 2)?.closest("#sous-menu-livre") !== null }; });
  verifier("les feuilles ne montent plus au-dessus des boutons du camp", r.haut >= r.barreBas, JSON.stringify(r));
  verifier("…calées en bas de l'écran ; la barre des boutons reste au-dessus du voile", r.bas >= 0 && r.bas < 40 && r.accessible, JSON.stringify(r));
  await cap("v536-feuilles");
  await p.click('[data-camp="expedition"]'); await p.waitForTimeout(300);
  const pendant = await p.evaluate(() => { const f = document.getElementById("feuilles-camp"); return f ? [f.dataset.quoi, f.classList.contains("sorties")] : null; });
  await p.waitForTimeout(1800);
  const apres = await p.evaluate(() => { const f = document.getElementById("feuilles-camp"); return f ? [f.dataset.quoi, f.classList.contains("sorties")] : null; });
  verifier("un autre bouton : les feuilles de la gestion redescendent…", pendant && pendant[0] === "gestion" && pendant[1] === false, JSON.stringify(pendant));
  verifier("…puis celles de l'expédition montent à leur place", apres && apres[0] === "expedition" && apres[1] === true, JSON.stringify(apres));
  await p.click('[data-camp="expedition"]'); await p.waitForTimeout(1500);
  verifier("le même bouton : elles redescendent (sans revenir)", !(await p.evaluate(() => !!document.getElementById("feuilles-camp"))));
});

titre("3. L'EXPÉDITION : À DEUX JOUEURS CONNECTÉS, UN PNJ DU CAMP PEUT PRENDRE LA TROISIÈME PLACE");
await section(async () => {
  const r = await p.evaluate(async () => {
    const X = window.EXPEDITION, vrai = window.CAMP.joueursConnectes;
    const e = { Montee: true, Emplacements: [{ Perso: "H1", Joueur: "J1" }, { Perso: "H2", Joueur: "J2" }, null], Suiveurs: [] };
    window.CAMP.joueursConnectes = async () => new Set(["J1", "J2"]); await X.relireSeul();
    const deux = X.placePourUnPnj(e), deuxPlein = X.placePourUnPnj({ ...e, Emplacements: [e.Emplacements[0], e.Emplacements[1], { Perso: "PNJ_ARA", Joueur: "J1", Pnj: true }] });
    window.CAMP.joueursConnectes = async () => new Set(["J1", "J2", "J3"]); await X.relireSeul();
    const trois = X.placePourUnPnj(e);
    window.CAMP.joueursConnectes = async () => new Set(["J1"]); await X.relireSeul();
    const un = X.placePourUnPnj({ Montee: true, Emplacements: [{ Perso: "H1", Joueur: "J1" }, { Perso: "PNJ_A", Pnj: true }, null] });
    window.CAMP.joueursConnectes = vrai;
    return { deux, deuxPlein, trois, un };
  });
  verifier("deux joueurs connectés, leurs deux héros placés : le + de la troisième place accepte un PNJ du camp", r.deux === true, JSON.stringify(r));
  verifier("…une seule place pour un PNJ (les deux autres sont aux héros des joueurs) ; trois joueurs : aucune ; seul : deux", r.deuxPlein === false && r.trois === false && r.un === true, JSON.stringify(r));
});

titre("4. LES SONS PAR DÉFAUT ; LE BANDEAU DU SON PLUS PETIT ; L'AVATAR D'UN MEMBRE OUVRE SES FILS ; LE MOMENT À PART CENTRÉ");
await section(async () => {
  const a = lire("app.js");
  verifier("par défaut : général 100 %, musique 5 %, interface 40 %", /ivalis_vol_general"\) : "1\.0"/.test(a) && /ivalis_vol_musique"\) : "0\.05"/.test(a) && /ivalis_vol_interface"\) : "0\.40"/.test(a));
  const d = await p.evaluate(() => { const n = document.createElement("span"); n.className = "nom-vocal"; document.body.appendChild(n); const f = parseFloat(getComputedStyle(n).fontSize); n.remove();
    const b = document.getElementById("bandeau-reglages"); return { nom: f, vw: innerWidth, cadre: b ? Math.round(b.getBoundingClientRect().width) : null }; });
  verifier("le bandeau du son un peu plus petit (noms à 2,1 % de la largeur au lieu de 2,6 ; cadre à 27 % au lieu de 33)", Math.abs(d.nom - d.vw * 0.021) < 1 && (d.cadre === null || d.cadre <= d.vw * 0.275), JSON.stringify(d));
  const m = lire("grimoire_membres.js");
  verifier("dans la liste des membres, « Relations » ouvre ses fils invisibles (son identifiant exact)", /"liens"/.test(m) /* (v672) dans la fenêtre de l'encart */ && /mb === "liens" && id[\s\S]{0,200}GRIMOIRE_LIENS\.ouvrir\(\{ id, nom: cible\.dataset\.nom \|\| "", exact: true \}\)/.test(m));
  const l = await p.evaluate(async () => { const vrai = window.GRIMOIRE_LIENS.ouvrir; let appel = null; window.GRIMOIRE_LIENS.ouvrir = (o) => { appel = o; return true; };
    const b = document.createElement("button"); b.dataset.mb = "liens"; b.dataset.id = "PNJ_ARA"; b.dataset.nom = "Ara"; await window.GRIMOIRE_MEMBRES.agir(b); window.GRIMOIRE_LIENS.ouvrir = vrai; return appel; });
  verifier("…touché : les fils invisibles d'Ara s'ouvrent", l && l.id === "PNJ_ARA" && l.exact === true, JSON.stringify(l));
  const c = lire("rp_prive.css");
  verifier("le moment à part : l'avatar centré sur la page (colonne centrée, marges automatiques)", /\.page-prive-gauche \{ display: flex; flex-direction: column; align-items: center; \}/.test(c) && /\.portrait-prive \{ flex: none; margin-left: auto; margin-right: auto;/.test(c));
});
titre("5. LES FILS INVISIBLES PAR-DESSUS LE LIVRE (v615)");
await section(async () => {
  const etat = await p.evaluate(async () => {
    const lire = SOCIAL.lireReseau, partie = GRIMOIRE.enPartie;
    const ames = { H1: { id: "H1", nom: "Thorin", type: "pnj",   // (v700) un héros n'a plus qu'un regard : voir corrections_v688
      humeur: { emotion: "joie", jusquA: 3 } } };
    const liens = {};
    for (let i = 0; i < 7; i++) {
      const id = "P" + i;
      ames[id] = { id, type: "pnj", nom: "Compagnon " + i, statut: i === 6 ? "mort" : "vivant" };
      liens[id] = { de: "H1", vers: id, axes: { confiance: 70-i },
        derniers: [{ resume: "La traversée" }, { resume: "Annulé", annule: true }, { resume: "Autre", acteur: "H1", cible: "Tiers" }] };
    }
    liens.retour = { de: "P0", vers: "H1", axes: { confiance: -60 } };
    SOCIAL.lireReseau = async () => ({ ames, liens, fiches: {}, etat: { tour: 2 } });
    GRIMOIRE.enPartie = () => true;
    localStorage.removeItem("ivalis_DEV_MODE");
    try {
      await GRIMOIRE_LIENS.ouvrir({ id: "H1", exact: true });
      const vue = document.querySelector(".fi-voile"), el = s => vue.querySelector(s);
      const resultat = { pages: GRIMOIRE_LIENS.pages().length, humeur: el(".fi-humeur").textContent,
        nombre: vue.querySelectorAll(".fi-reseau button").length, dev: !!el("[data-dev]") };
      el(".fi-suite button:last-child").click();
      resultat.suite = vue.querySelectorAll(".fi-reseau button").length;
      el(".fi-suite button:first-child").click();
      el(".fi-reseau button").click();
      resultat.souvenir = el(".fi-texte").textContent;
      el(".fi-regard button:last-child").click();
      resultat.inverse = el(".fi-type").textContent;
      el(".fi-reseau button").click();
      el(".fi-voir").click();
      resultat.centre = el("h3").textContent;
      localStorage.setItem("ivalis_DEV_MODE", "on");
      window.dispatchEvent(new Event("ivalis-mode-dev"));
      resultat.ancien = !!el("[data-dev]");
      document.querySelector("#menu-livre").click();
      resultat.ferme = !vue.isConnected;
      return resultat;
    } finally {
      SOCIAL.lireReseau = lire;
      GRIMOIRE.enPartie = partie;
      localStorage.removeItem("ivalis_DEV_MODE");
    }
  });
  verifier("sur le livre, sans nouvelle page, humeur active", !etat.pages && etat.humeur.includes("Joie"));
  verifier("les six liens vivants sont accessibles par groupes de cinq", etat.nombre === 5 && etat.suite === 1);
  verifier("seul un souvenir entre les deux personnages apparaît", etat.souvenir === "La traversée");
  verifier("changer de regard puis de centre", etat.inverse === "Méfiance" && etat.centre === "Compagnon 0");
  verifier("ancienne page uniquement en DEV et fermeture par le menu", !etat.dev && etat.ancien && etat.ferme);
});
verifier("aucune erreur de page", !erreurs.length, erreurs.join(" | ").slice(0, 300));

await b.close(); serveur.close();
console.log(echecs ? `\n❌ ${echecs} échec(s)` : "\n✅ Tous les contrôles passent.");
process.exit(echecs ? 1 : 0);
