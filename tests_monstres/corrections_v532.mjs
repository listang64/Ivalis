// v532 — LA GESTION DU CAMP : un dessin entre les tâches, qui apparaît et disparaît ; QUITTER : les deux choix, un
// effet magique sur le blanc ; LES COMPAGNONS DES PLACES ne sont joués par personne (le Narrateur les fait vivre, ils
// répondent aux joueurs) ; une expédition montée mais pas partie laisse ses membres au camp ; un voile de teinte
// commun au camp et à ses avatars.
// Lancer : node tests_monstres/corrections_v532.mjs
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
  window.__docs["Systeme_Parties/P1/Presence/J2"] = { Le: Date.now() + 3600000, Joueur: "J2" };   // (v560) H2 garde sa place : son joueur est connecté (un absent la libère)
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
titre("1. LA GESTION DU CAMP : UN DESSIN ENTRE LES TÂCHES, QUI APPARAÎT ET DISPARAÎT");
await section(async () => {
  await p.click('[data-camp="gestion"]');
  await p.waitForTimeout(1500);
  await p.evaluate(() => window.GESTION_CAMP.lireInfos(true));
  await p.waitForTimeout(600);
  const lire = () => p.evaluate(() => {
    const d = document.querySelector("#feuilles-camp .page-feuille-camp.droite");
    return [...d.querySelectorAll(".liste-membres-gestion > li")].map(li => li.classList.contains("separation-tache")
      ? `[${li.querySelector(".nom-separation-tache").textContent}${li.classList.contains("apparait") ? "+" : ""}${li.classList.contains("disparait") ? "-" : ""}${li.querySelector("svg.trait-separation-tache path.losange") ? "" : "?"}]` : li.dataset.membre);
  });
  const r1 = await lire();
  verifier("un trait d'encre et le nom de la tâche avant chaque groupe (cuisiner, chasser, repos, en expédition — le héros principal s'y est placé seul ; pas pour le narrateur)",
    r1.join("|").replace(/\+/g, "") === "[Cuisiner]|PNJ_ARA|[Chasseur / Cueilleur]|PNJ_BEK|PNJ_ZOE|[Au repos]|PNJ_CAL|[En expédition]|PNJ_LOIN|H2|H1|PNJ_THEMES_P1", JSON.stringify(r1));
  // Ara passe au repos : la tâche « Cuisiner » n'a plus personne ; son dessin s'efface puis s'en va.
  await p.evaluate(() => { const d = window.__docs["Systeme_Parties/P1"]; delete d.Camp.Membres.PNJ_ARA.Tache; window.appliquerCampDeLaPartie(d); window.GESTION_CAMP.maj(); });
  await p.waitForTimeout(150);
  const r2 = await lire();
  const anim = await p.evaluate(() => { const s = document.querySelector(".separation-tache.disparait"); return s ? getComputedStyle(s).animationName : ""; });
  verifier("Cuisiner se vide : son dessin s'efface (il part en fondu, la place se referme)", r2[0] === "[Cuisiner-]" && /separation-tache-part/.test(anim), JSON.stringify(r2) + " " + anim);
  await p.waitForTimeout(1100);
  const r3 = await lire();
  verifier("…puis il n'est plus là", !r3.some(x => /Cuisiner/.test(x)) && r3.includes("PNJ_ARA"), JSON.stringify(r3));
  // Cal se met à cuisiner : le dessin revient, et se trace.
  await p.evaluate(() => { const d = window.__docs["Systeme_Parties/P1"]; d.Camp.Membres.PNJ_CAL.Tache = "cuisiner"; window.appliquerCampDeLaPartie(d); window.GESTION_CAMP.maj(); });
  await p.waitForTimeout(150);
  const r4 = await lire();
  const trace = await p.evaluate(() => { const s = document.querySelector('.separation-tache.apparait[data-groupe="cuisiner"] .trait'); return s ? getComputedStyle(s).animationName : ""; });
  verifier("une tâche reprend quelqu'un : son dessin réapparaît et se trace", r4[0] === "[Cuisiner+]" && r4[1] === "PNJ_CAL" && /trait-tache-trace/.test(trace), JSON.stringify(r4) + " " + trace);
  const r5 = await (async () => { await p.evaluate(() => window.GESTION_CAMP.maj()); return lire(); })();
  verifier("…et ne se redessine pas à chaque mise à jour", !r5.some(x => /\+|-/.test(x)), JSON.stringify(r5));
  await cap("v532-gestion");
});

titre("2. UNE EXPÉDITION MONTÉE MAIS PAS PARTIE : SES MEMBRES RESTENT DANS LE CAMP");
await section(async () => {
  const r = await p.evaluate(async () => {
    const d = window.__docs["Systeme_Parties/P1"];
    d.Expedition.Membres = ["H2", "PNJ_LOIN"]; window.PARTIE_DATA = d; window.appliquerCampDeLaPartie(d);
    await window.CAMP_SCENE.preparerPersonnages();
    const monte = Object.keys(window.CAMP_SCENE.personnages());
    const pdb = window.CAMP.partisPourDeBon();
    d.Expedition.En_Cours = true; window.appliquerCampDeLaPartie(d);
    await window.CAMP_SCENE.preparerPersonnages();
    const parti = Object.keys(window.CAMP_SCENE.personnages());
    const pdb2 = window.CAMP.partisPourDeBon();
    d.Expedition.En_Cours = false; window.appliquerCampDeLaPartie(d);
    return { monte, parti, pdb, pdb2 };
  });
  verifier("montée, pas partie : Loin (suiveur choisi) est encore dans le camp", r.monte.includes("PNJ_LOIN") && r.pdb.length === 0, JSON.stringify(r));
  verifier("partie : il n'y est plus", !r.parti.includes("PNJ_LOIN") && r.pdb2.includes("PNJ_LOIN"), JSON.stringify(r));
});

titre("3. LE CAMP ET SES AVATARS : UNE MÊME TEINTE");
await section(async () => {
  const r = await p.evaluate(() => {
    const d = document.getElementById("decor-camp"), apres = d && getComputedStyle(d, "::after");
    const img = document.createElement("img"); img.className = "x"; const s = document.createElement("span"); s.className = "silhouette-camp"; s.appendChild(img); d.appendChild(s);
    const f = getComputedStyle(img).filter; s.remove();
    return { mode: apres && apres.mixBlendMode, fond: apres && apres.backgroundColor, opacite: apres && apres.opacity, z: apres && apres.zIndex, h: d && d.getBoundingClientRect().height, f };
  });
  verifier("un voile de teinte par-dessus tout le décor (couches et avatars), en mode « color »", r.mode === "color" && Number(r.opacite) > 0.3 && Number(r.z) >= 900 && r.h > 100, JSON.stringify(r));
  verifier("les avatars réchauffés et un peu assombris pour rejoindre le décor", /sepia/.test(r.f) && /saturate/.test(r.f), r.f);
});

titre("4. QUITTER : LES DEUX CHOIX, UN EFFET MAGIQUE SUR LE BLANC");
await section(async () => {
  await p.evaluate(() => window.CAMP_SCENE.fermer && window.CAMP_SCENE.fermer()); await p.waitForTimeout(2500);
  await p.evaluate(() => { window.__q = []; window.confirmerQuitterJeu = () => window.__q.push("jeu"); window.confirmerRetourMenu = () => window.__q.push("menu"); });
  await p.evaluate(() => document.getElementById("grimoire-btn-quitter") && document.getElementById("grimoire-btn-quitter").click()); await p.waitForTimeout(1100);
  const r = await p.evaluate(() => {
    const el = document.getElementById("grimoire-papier-quitter"), b = [...el.querySelectorAll(".choix-quitter")];
    const sp = b[1].querySelector("span"), cs = getComputedStyle(sp);
    return { sorti: el.classList.contains("sorti"), choix: b.map(x => [x.textContent.trim(), x.disabled]), anim: cs.animationName, clip: cs.webkitBackgroundClip || cs.backgroundClip,
      etincelles: el.querySelectorAll(".etincelles-quitter i").length, etAnim: getComputedStyle(el.querySelector(".etincelles-quitter i")).animationName };
  });
  verifier("les deux choix proposés : « Quitter la partie » et « Quitter le jeu » (hors partie, le premier est éteint)", r.sorti && JSON.stringify(r.choix) === '[["Quitter la partie",true],["Quitter le jeu",false]]', JSON.stringify(r));
  verifier("l'effet magique : les lettres naissent d'un flou, un reflet de lumière passe sur le blanc, un halo respire ; des étincelles montent",
    /quitter-nait/.test(r.anim) && /quitter-reflet/.test(r.anim) && /quitter-halo/.test(r.anim) && /text/.test(r.clip) && r.etincelles >= 10 && /quitter-etincelle/.test(r.etAnim), JSON.stringify(r));
  await cap("v532-quitter");
  await p.evaluate(() => document.getElementById("grimoire-quitter-jeu").click()); await p.waitForTimeout(300);
  verifier("« Quitter le jeu » touché : on quitte le jeu", JSON.stringify(await p.evaluate(() => window.__q)) === '["jeu"]');
  const src = lire("grimoire.js");
  verifier("« Quitter la partie » ramène au menu (en partie)", /action === "quitter-partie"[\s\S]{0,300}confirmerRetourMenu/.test(src));
});

titre("5. LES COMPAGNONS DES PLACES : PERSONNE NE LES JOUE, ILS VIVENT DANS LE RÉCIT");
await section(async () => {
  const r = await p.evaluate(async () => {
    const d = window.__docs["Systeme_Parties/P1"];
    window.__docs["Monde_PNJ/PNJ_ZOE"] = { ...window.__docs["Monde_PNJ/PNJ_ZOE"], Style_De_Parole: "vive", ID_Partie: "P1" };
    d.Expedition = { Numero: 3, En_Cours: true, Membres: ["H1", "PNJ_ZOE"], Suiveurs: [], Emplacements: [{ Perso: "H1", Joueur: "J1" }, { Perso: "PNJ_ZOE", Joueur: "J1", Pnj: true, Nom_Joueur: "Ben" }, null] };
    window.PARTIE_DATA = d; window.appliquerCampDeLaPartie(d);
    window.PERSOS_JOUEURS_PARTIE.push({ idPersonnage: "PNJ_ZOE", idJoueur: "J1", prenom: "Zoe", statut: "Vivant", actif: false, librePourTous: true });
    const env = await window.preparerEnvironnementIvalis(null);
    const presents = Object.values(env.pnjsPresents || {}).map(f => [f.Nom_PNJ, !!f.Place_Expedition]);
    const mes = window.GRIMOIRE_RECIT.mesHeros().map(h => h.idPersonnage);
    const ctx = window.EXPEDITION.contexteExpeditionMJ();
    return { presents, mes, ctx };
  });
  verifier("le joueur qui l'a placé ne le joue pas dans le récit (seulement son héros)", JSON.stringify(r.mes) === '["H1"]', JSON.stringify(r.mes));
  verifier("il est toujours parmi les PNJ présents : quand les joueurs écrivent et lui parlent, il peut répondre", r.presents.some(x => x[0] === "Zoe" && x[1]), JSON.stringify(r.presents));
  verifier("le Narrateur le fait vivre lui-même : « placé par Ben (personne ne le joue) » ; « AUCUN JOUEUR NE LES JOUE : c'est toi qui les fais vivre »",
    /placé par Ben \(personne ne le joue : c'est toi qui le fais vivre\)/.test(r.ctx) && /AUCUN JOUEUR NE LES JOUE : c'est toi qui les fais vivre/.test(r.ctx) && !/est LEUR action/.test(r.ctx), r.ctx.slice(0, 500));
});
verifier("aucune erreur de page", !erreurs.length, erreurs.join(" | ").slice(0, 300));

await b.close(); serveur.close();
console.log(echecs ? `\n❌ ${echecs} échec(s)` : "\n✅ Tous les contrôles passent.");
process.exit(echecs ? 1 : 0);
