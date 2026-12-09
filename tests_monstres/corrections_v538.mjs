// v538 — L'ÉCONOMIE DU CAMP : les provisions deviennent les Ressources ; deux petits encarts pour les Drachmes (du joueur,
// du camp) et pour les Ressources (de l'expédition, du camp) ; l'Entretien (un curseur dessiné à cinq crans) remplace la
// nourriture ; le bilan du jour compte les personnes par tâche et ce qu'elles produisent ; les tâches revues (Cuisinier,
// Chasseur / Cueilleur, plus de forge ni de commerce, Entraîner en Charisme, Éclaireur en Constitution) ; le déplacement
// payé en ressources ; le chariot de l'expédition (vendre, perdre à la défaite).
// Lancer : node tests_monstres/corrections_v538.mjs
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
titre("1. LES RÈGLES : LES TÂCHES REVUES");
await section(async () => {
  const T = CP.TACHES;
  verifier("plus de cueillette, de forge ni de commerce", !T.cueillir && !T.forger && !T.commercer, Object.keys(T).join(","));
  verifier("Chasseur / Cueilleur, en Dextérité et Force", T.chasser.nom === "Chasseur / Cueilleur" && T.chasser.caracs.join() === "dex,force" && CP.caracsDeTache("chasser") === "Dextérité ou Force");
  verifier("Entraîner en Charisme seulement ; Éclaireur en Constitution ; Cuisiner : 2 au plus", T.entrainer.caracs.join() === "cha" && T.eclaireur.caracs.join() === "con" && T.cuisiner.max === 2);
  verifier("le m du chasseur : le meilleur de sa Dextérité et de sa Force", CP.mDeTache("chasser", { dex: 10, force: 16 }) === 3 && CP.mDeTache("chasser", { dex: 14, force: 8 }) === 2);
  const mig = CP.tachesMigrees({ Membres: { A: { Tache: "cueillir" }, B: { Tache: "forger" }, C: { Tache: "commercer" }, D: { Tache: "chasser" }, E: {} } });
  verifier("les anciennes tâches : la cueillette rejoint la chasse, la forge et le commerce passent au repos", JSON.stringify(mig) === '{"A":"chasser","B":null,"C":null}', JSON.stringify(mig));
});

titre("2. L'ENTRETIEN : CINQ CRANS, LE MORAL SUIT ; NI LE NARRATEUR, NI LES HÉROS, NI CEUX EN EXPÉDITION");
await section(async () => {
  const E = CP.ENTRETIEN;
  verifier("cinq crans : le coût par PNJ monte, le moral va de la grosse baisse à la forte hausse",
    [1, 2, 3, 4, 5].every((c, i, a) => !i || E[c].cout > E[a[i - 1]].cout) && E[1].moral < E[2].moral && E[2].moral < 0 && E[3].moral === 0 && E[4].moral > 0 && E[5].moral > E[4].moral, JSON.stringify(E));
  verifier("le cran par défaut : 3 (pas de baisse de moral)", CP.cranEntretien({}) === 3 && CP.cranEntretien({ Entretien: 5 }) === 5 && CP.cranEntretien({ Entretien: 9 }) === 3);
  const camp = { Caisse: 100, Provisions: 10, Entretien: 4, Ressources: { Jauge: 80 },
    Membres: { PNJ_THEMES_P1: { Type: "pnj", Nom: "Thémès" }, A: { Type: "pnj", Moral: 60 }, B: { Type: "pnj", Moral: 60 }, C: { Type: "pnj", Moral: 60 }, L: { Type: "pnj", Moral: 60 }, H1: { Type: "heros", Joueur: "J1", Moral: 60 } } };
  const ids = CP.pnjEntretenus(camp, { H1: { heros: true } }, ["L"]);
  verifier("entretenus : A, B, C (pas Thémès, pas le héros, pas L parti en expédition)", ids.sort().join() === "A,B,C", ids.join());
  const r = CP.journeeDuCamp({ camp, infos: { H1: { heros: true } }, partis: ["L"], jour: 1 }, () => 0.5);
  verifier("la journée paie l'entretien (3 PNJ × 3 = 9 drachmes) et ne mange plus de ressources", r.camp.Caisse === 91 && r.camp.Provisions === 10, r.journal.join(" | "));
  verifier("…le moral de ceux qu'on entretient monte (cran 4 : +2), pas celui du héros ni de l'absent",
    r.camp.Membres.A.Moral === 62 + 3 && r.camp.Membres.H1.Moral === 63 && r.camp.Membres.L.Moral === 60 + 0, JSON.stringify([r.camp.Membres.A.Moral, r.camp.Membres.H1.Moral, r.camp.Membres.L.Moral]));
  const pauvre = CP.journeeDuCamp({ camp: { ...JSON.parse(JSON.stringify(camp)), Caisse: 4 }, infos: { H1: { heros: true } }, partis: ["L"], jour: 1 }, () => 0.5);
  verifier("une caisse qui ne peut pas payer : personne n'est payé, le moral chute comme au premier cran, un conseil extraordinaire",
    pauvre.camp.Caisse === 4 && pauvre.camp.Membres.A.Moral === 60 + E[1].moral + 3 && /entretien/.test((pauvre.camp.Conseil_Extraordinaire || {}).Raison || ""), pauvre.journal.join(" | "));
  const cuisine = CP.coutEntretien(camp, { H1: { heros: true } }, ["L"], 3, [1]);
  verifier("un cuisinier (m = 1) fait économiser 2 drachmes d'entretien", cuisine.brut === 6 && cuisine.economie === 2 && cuisine.total === 4, JSON.stringify(cuisine));
  const avecCuisinier = JSON.parse(JSON.stringify(camp)); avecCuisinier.Entretien = 3; avecCuisinier.Membres.A.Tache = "cuisiner";
  const rc = CP.journeeDuCamp({ camp: avecCuisinier, infos: { H1: { heros: true }, A: { caracs: { int: 10 } } }, partis: ["L"], jour: 1 }, () => 0.5);
  verifier("…et ses repas donnent un tout petit peu de moral à tous (+1)", rc.camp.Membres.B.Moral === 60 + 3 + 1 && rc.camp.Caisse === 100 - (6 - 1), JSON.stringify([rc.camp.Membres.B.Moral, rc.camp.Caisse]));
});

titre("3. LE BILAN DU JOUR : COMBIEN PAR TÂCHE, ET CE QU'ILS PRODUISENT");
await section(async () => {
  const camp = { Caisse: 50, Provisions: 0, Entretien: 3, Ressources: { Jauge: 80 },
    Membres: { PNJ_THEMES_P1: { Type: "pnj", Nom: "Thémès" }, A: { Tache: "chasser" }, B: { Tache: "chasser" }, C: { Tache: "cuisiner" }, D: { Tache: "eclaireur" }, E: {} } };
  const b = CP.bilanDuJour(camp, { A: { caracs: { dex: 14 } }, B: { caracs: { force: 12 } }, C: { caracs: { int: 12 } }, D: { caracs: { con: 14 } } }, []);
  verifier("deux chasseurs-cueilleurs : (3 + 2) + (3 + 1) = 9 ressources par jour", b.parTache.chasser.n === 2 && b.parTache.chasser.production === 9 && b.ressources === 9, JSON.stringify(b.parTache.chasser));
  verifier("un cuisinier : 2 drachmes d'entretien en moins ; l'éclaireur : sa chance du jour ; un au repos", b.parTache.cuisiner.production === 2 && b.parTache.eclaireur.production > 0 && b.repos === 1, JSON.stringify(b));
  const r = CP.journeeDuCamp({ camp, infos: { A: { caracs: { dex: 14 } }, B: { caracs: { force: 12 } } }, partis: [], jour: 1 }, () => 0.5);
  verifier("la journée : les chasseurs rapportent des ressources", r.camp.Provisions === 9 && r.journal.some(l => /rapportent 9 ressources/.test(l)), r.journal.join(" | "));
});

titre("4. DÉPLACER LE CAMP COÛTE DES RESSOURCES (SANS FORGERON)");
await section(async () => {
  const camp = { Provisions: 30, Caisse: 10, Membres: { T: { Type: "pnj", Nom: "Thémès" }, A: { Tache: "chasser" }, B: {} }, Deplacement: { En_Cours: true, Jours: 0 } };
  verifier("2 ressources par membre et par jour", CP.coutDuDeplacement(camp) === 6);
  const j = CP.journeeDuDeplacement({ camp, infos: {}, jour: 1 }, () => 0.99);
  verifier("la marche dépense des ressources", j.camp.Provisions === 24 && j.journal.some(l => /6 ressources dépensées/.test(l)), j.journal.join(" | "));
});

titre("5. LE CHARIOT : AU DÉPART, LA VENTE, LA DÉFAITE, LE RETOUR");
await section(async () => {
  const camp = { Membres: { T: { Type: "pnj", Nom: "Thémès" }, B: { Type: "pnj", Nom: "Bek" }, H1: { Type: "heros", Joueur: "J1" } }, Provisions: 30, Caisse: 100, Intendant: "B", Journal: [] };
  const exp = { ...CP.expeditionVide(3), Emplacements: [{ Perso: "H1", Joueur: "J1" }, null, null], Chariot: 50 };
  const d = CP.departExpedition({ Expedition: exp, Camp: camp }, { maintenant: 5 });
  verifier("au départ, le chariot prend ses ressources au camp (jamais plus qu'il n'en a)", d.Camp.Provisions === 0 && d.Expedition.Chariot === 30 && d.Expedition.Chariot_Depart === 30, JSON.stringify([d.Camp.Provisions, d.Expedition.Chariot]));
  verifier("une ressource vaut de 2 à 4 drachmes, et le Narrateur le sait", CP.VALEUR_RESSOURCE.min === 2 && CP.VALEUR_RESSOURCE.max === 4 && /ENTRE 2 ET 4 DRACHMES/.test(CP.contexteChariotMJ(d.Expedition)));
  verifier("la vente lue par l'IA reste dans le chariot et dans la fourchette de prix",
    JSON.stringify(CP.lireVente({ vente: true, quantite: 50, drachmes: 1000 }, 30)) === '{"quantite":30,"drachmes":120}' && CP.lireVente({ vente: false, quantite: 3 }, 30) === null && JSON.stringify(CP.lireVente({ vente: true, quantite: 5, drachmes: 15 }, 30)) === '{"quantite":5,"drachmes":15}');
  verifier("la défaite : plus d'ennemis debout, plus de pertes ; la gravité de la scène les module",
    CP.perteDuChariot(20, 0, 1) < CP.perteDuChariot(20, 2, 1) && CP.perteDuChariot(20, 2, 1) < CP.perteDuChariot(20, 4, 1) && CP.perteDuChariot(20, 2, 0.5) < CP.perteDuChariot(20, 2, 1.5) && CP.perteDuChariot(20, 9, 1.5) === 20 && CP.perteDuChariot(0, 3) === 0,
    [CP.perteDuChariot(20, 0, 1), CP.perteDuChariot(20, 2, 1), CP.perteDuChariot(20, 4, 1), CP.perteDuChariot(20, 2, 0.5), CP.perteDuChariot(20, 2, 1.5)].join(","));
  verifier("la gravité lue par l'IA est bornée (0,5 à 1,5)", CP.lireGravite({ gravite: 9 }).gravite === 1.5 && CP.lireGravite({}).gravite === 1 && CP.lireGravite({ gravite: 0.1 }).gravite === 0.5);
  const enRoute = { ...d.Expedition, Chariot: 12, Chariot_Vendu: 10, Chariot_Gain: 30, Chariot_Perdu: 8, Jours: 2 };
  const ret = CP.retourExpedition({ Expedition: enRoute, Camp: d.Camp }, { maintenant: 9, dateJeu: "3 Hécatombéon" });
  const rap = CP.rapportDuCamp(ret.Camp.Dernier_Retour);
  verifier("au retour, ce qui reste du chariot rentre au camp ; le rapport le dit", ret.Camp.Provisions === 12 && rap.lignes.includes("Le chariot : 30 ressources chargées, 10 vendues pour 30 drachmes, 8 perdues au combat, 12 rentrées au camp."), JSON.stringify(rap.lignes));
  verifier("la défaite est branchée : l'IA juge la scène, l'algorithme compte, le Narrateur le raconte (combat_rp.js)",
    /perteDuChariotALaDefaite\(c, fin, resume\)/.test(lire("combat_rp.js")) && /promptGraviteDefaite/.test(lire("combat_rp.js")) && /perteDuChariot\(chariot, vivants, g\.gravite\)/.test(lire("combat_rp.js")));
  verifier("la vente est branchée après chaque réponse du Narrateur (ia_master.js)", /EXPEDITION\.detecterVente\(reponseTexte, rpDesJoueurs, idMessage\)/.test(lire("ia_master.js")));
});

const { chromium } = await import('/opt/node22/lib/node_modules/playwright/index.mjs');
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1194, height: 834 } });
await p.route('**', r => r.request().url().startsWith(base) ? r.continue() : r.abort());
await p.route('**/firebase-app.js', r => r.fulfill({ contentType: 'text/javascript', headers: {'Access-Control-Allow-Origin':'*'}, body: FAUX_APP }));
await p.route('**/firebase-firestore.js', r => r.fulfill({ contentType: 'text/javascript', headers: {'Access-Control-Allow-Origin':'*'}, body: FAUX_FIRESTORE }));
await p.route('https://img/**', r => r.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="300"><rect width="200" height="300" fill="#a33"/></svg>' }));
const erreurs = []; p.on('pageerror', e => erreurs.push(e.message));
const cap = async (nom) => { if (process.env.CAPTURES) await p.screenshot({ path: process.env.CAPTURES + "/" + nom + ".png" }); };
await p.goto(base + '/index.html'); await p.waitForTimeout(1500);
await p.evaluate(() => {
  window.jouerSonClic = () => {}; window.alert = () => {}; window.confirm = () => true;
  localStorage.setItem("ID_JOUEUR_COURANT", "J1");
  window.__docs = window.__docs || {};
  window.ID_PARTIE_COURANTE = "P1";
  const camp = { Position: { Region: 7, x: 0.5, y: 0.5 }, Caisse: 120, Provisions: 28, Intendant: "PNJ_BEK", Prochaine_Expedition: 3, Entretien: 3, Ressources: { Jauge: 80 },
    Membres: { PNJ_THEMES_P1: { Type: "pnj", Nom: "Thémès" }, PNJ_ARA: { Type: "pnj", Nom: "Ara", Tache: "cuisiner" }, PNJ_BEK: { Type: "pnj", Nom: "Bek", Tache: "chasser" },
               PNJ_ZOE: { Type: "pnj", Nom: "Zoé", Tache: "cueillir" }, PNJ_CAL: { Type: "pnj", Nom: "Cal", Tache: "commercer" }, H1: { Type: "heros", Joueur: "J1" } } };
  window.__docs["Systeme_Parties/P1"] = { Camp: camp, Heros_Principaux: { J1: "H1" }, Bourses_Joueurs: { J1: 340 },
    Expedition: { Numero: 3, Montee: true, En_Cours: false, Emplacements: [{ Perso: "H1", Joueur: "J1" }, null, null], Suiveurs: [] } };
  window.PARTIE_DATA = window.__docs["Systeme_Parties/P1"];
  window.appliquerCampDeLaPartie(window.PARTIE_DATA);
  window.PERSOS_JOUEURS_PARTIE = [{ idPersonnage: "H1", idJoueur: "J1", prenom: "Thorin", statut: "Vivant", creeLe: 1, urlCloudinary: "https://img/h1.png" }];
  ["THEMES_P1", "ARA", "BEK", "ZOE", "CAL"].forEach(n => { window.__docs["Monde_PNJ/PNJ_" + n] = { Nom_PNJ: n === "THEMES_P1" ? "Thémès" : n[0] + n.slice(1).toLowerCase(), Statut: "Vivant", URL_Cloudinary: `https://img/${n}.png` }; });
  document.querySelectorAll('body > div[id^="ecran-"]').forEach(e => { if (e.id !== "ecran-grimoire") e.style.display = "none"; });
  window.afficherGrimoire();
});
await p.waitForTimeout(1300);
await p.evaluate(() => window.ouvrirGrimoire());
await p.waitForTimeout(1200);
await p.evaluate(() => window.CAMP_SCENE.ouvrir());
await p.waitForTimeout(2600);

titre("6. LA GESTION DU CAMP : DRACHMES, RESSOURCES, ENTRETIEN, RESSOURCES NATURELLES, BILAN");
await section(async () => {
  await p.click('[data-camp="gestion"]');
  await p.waitForTimeout(1500);
  await p.evaluate(() => window.GESTION_CAMP.lireInfos(true));
  await p.waitForTimeout(600);
  const lireG = () => p.evaluate(() => {
    const g = document.querySelector("#feuilles-camp .page-feuille-camp.gauche");
    const cases = [...g.querySelectorAll(".tresor-gestion")].map(t => [...t.querySelectorAll(".case-gestion")].map(c => `${c.querySelector("span").textContent}=${c.querySelector("b").textContent}`).join(" | "));
    const titres = [...g.querySelectorAll(".encart-gestion .sous-titre-groupe")].map(x => x.textContent);
    const crans = [...g.querySelectorAll(".bouton-cran-entretien")].map(x => x.classList.contains("choisi") ? "X" : "o").join("");
    const bilan = [...g.querySelectorAll(".bilan-gestion li")].map(li => `${li.querySelector("span").textContent}:${li.querySelector("b").textContent}`);
    return { cases, titres, crans, bilan, svg: !!g.querySelector(".curseur-entretien svg .trait-entretien"), texte: g.textContent.replace(/\s+/g, " ") };
  });
  const r = await lireG();
  verifier("deux petits encarts : Drachmes du joueur | Drachmes du camp", r.cases[0] === "Drachmes du joueur=340 | Drachmes du camp=120", JSON.stringify(r.cases));
  verifier("…et dans le même ordre : Ressources de l'expédition | Ressources du camp", r.cases[1] === "Ressources de l'expédition=0 | Ressources du camp=28", JSON.stringify(r.cases));
  // (v557) plus de ressources naturelles alentour (corrections_v557)
  verifier("l'encart Entretien, puis le bilan du jour (v557 : plus de ressources alentour)", r.titres.join(" / ") === "Entretien / Le bilan du jour", JSON.stringify(r.titres));
  verifier("le curseur dessiné à la main : un trait d'encre, cinq crans, le troisième choisi", r.svg && r.crans === "ooXoo", r.crans);
  verifier("plus de « provisions » ni de consommation sur la page", !/provision|Consommation/i.test(r.texte), r.texte.slice(0, 200));
  await p.waitForTimeout(16000);   // la migration des anciennes tâches (toutes les 15 s)
  await p.evaluate(() => { window.appliquerCampDeLaPartie(window.__docs["Systeme_Parties/P1"]); window.GESTION_CAMP.maj(); });
  await p.waitForTimeout(300);
  const m = await p.evaluate(() => { const M = window.__docs["Systeme_Parties/P1"].Camp.Membres; return [M.PNJ_ZOE.Tache, M.PNJ_CAL.Tache]; });
  verifier("les anciennes tâches migrées : la cueilleuse chasse, le marchand se repose", m[0] === "chasser" && m[1] === null, JSON.stringify(m));
  const r2 = await lireG();
  verifier("le bilan : le nombre par tâche (Cuisiner 1, Chasseur / Cueilleur 2, au repos 2 : Cal et le héros)", r2.bilan.join(" / ") === "Cuisiner:1 / Chasseur / Cueilleur:2 / Au repos:2", JSON.stringify(r2.bilan));
  await p.evaluate(() => document.querySelector('#feuilles-camp .bouton-cran-entretien[data-cran="5"]').click());
  await p.waitForTimeout(500);
  await p.evaluate(() => { window.appliquerCampDeLaPartie(window.__docs["Systeme_Parties/P1"]); window.GESTION_CAMP.maj(); });
  await p.waitForTimeout(300);
  const r3 = await lireG();
  verifier("toucher le cinquième cran : l'entretien passe à 5 (forte hausse du moral)", (await p.evaluate(() => window.__docs["Systeme_Parties/P1"].Camp.Entretien)) === 5 && r3.crans === "ooooX" && /augmentation élevée/.test(r3.texte), r3.crans);
  await cap("v538-gestion");
});

titre("7. LA PAGE EXPÉDITION : LE CHARIOT, À DROITE");
await section(async () => {
  await p.click('[data-camp="expedition"]'); await p.waitForTimeout(1500);
  const lireD = () => p.evaluate(() => { const d = document.querySelector("#feuilles-camp .page-feuille-camp.droite");
    return { titres: [...d.querySelectorAll(".sous-titre-groupe")].map(x => x.textContent), charge: (d.querySelector('[data-chariot="charge"]') || {}).textContent, texte: d.textContent.replace(/\s+/g, " ") }; });
  const r = await lireD();
  verifier("« Le chariot » dans la page de droite de l'expédition, vide au départ", r.titres.includes("Le chariot") && r.charge === "0" && /de 2 à 4 drachmes/.test(r.texte), JSON.stringify(r.titres));
  await p.evaluate(() => document.querySelector('#feuilles-camp .bouton-chariot[data-n="5"]').click()); await p.waitForTimeout(400);
  await p.evaluate(() => document.querySelector('#feuilles-camp .bouton-chariot:last-of-type').click()); await p.waitForTimeout(400);
  const ch = await p.evaluate(() => window.__docs["Systeme_Parties/P1"].Expedition.Chariot);
  verifier("+5 puis « Tout » : le chariot emportera toutes les ressources du camp (28)", ch === 28, String(ch));
  const refus = await p.evaluate(() => window.EXPEDITION.charger(99).then(() => window.__docs["Systeme_Parties/P1"].Expedition.Chariot));
  verifier("…jamais plus que le camp n'en a", refus === 28, String(refus));
  await cap("v538-expedition");
});

titre("8. LA VENTE RACONTÉE REMPLIT LA CAISSE DU CAMP (UNE FOIS PAR MESSAGE)");
await section(async () => {
  const r = await p.evaluate(async () => {
    const d = window.__docs["Systeme_Parties/P1"];
    d.Expedition.En_Cours = true; d.Expedition.Chariot = 20; d.Camp.Caisse = 100;
    window.PARTIE_DATA = d;
    window.cleGemini = () => "cle";
    window.fetchGemini = async () => ({ ok: true, json: async () => ({ candidates: [{ content: { parts: [{ text: '{"vente":true,"quantite":6,"drachmes":18}' }] } }] }) });
    const v = await window.EXPEDITION.detecterVente("Le marchand compte les pièces : vous lui vendez six ballots de peaux pour dix-huit drachmes.", "Je vends nos peaux.", "msg1");
    window.PARTIE_DATA = window.__docs["Systeme_Parties/P1"];
    const deux = await window.EXPEDITION.detecterVente("Le marchand compte les pièces : vous lui vendez six ballots de peaux pour dix-huit drachmes.", "Je vends nos peaux.", "msg1");
    const sans = await window.EXPEDITION.detecterVente("La forêt est calme.", "Je marche.", "msg2");
    const D = window.__docs["Systeme_Parties/P1"];
    return { v, deux, sans, chariot: D.Expedition.Chariot, caisse: D.Camp.Caisse, vendu: D.Expedition.Chariot_Vendu, gain: D.Expedition.Chariot_Gain,
             mj: window.EXPEDITION.contexteExpeditionMJ() };
  });
  verifier("une vente conclue : le chariot s'allège (20 → 14), la caisse du camp s'emplit (+18)", r.v && r.chariot === 14 && r.caisse === 118 && r.vendu === 6 && r.gain === 18, JSON.stringify(r).slice(0, 300));
  verifier("…une seule fois pour le même message ; rien sans un mot de vente", r.deux === null && r.sans === null);
  verifier("le Narrateur sait ce que porte le chariot et ce que vaut une ressource", /LE CHARIOT DE L'EXPÉDITION : il emporte 14 ressources/.test(r.mj), r.mj.slice(0, 200));
});

verifier("aucune erreur de page", erreurs.length === 0, erreurs.slice(0, 3).join(" | "));
await b.close(); serveur.close();
console.log(`\n${echecs ? `❌ ${echecs} échec(s)` : "✅ Tout passe"}`);
process.exit(echecs ? 1 : 0);
