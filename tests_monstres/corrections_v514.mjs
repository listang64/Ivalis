// v514 — LOT 2 : LA GESTION DU CAMP. La box des drachmes séparée (le camp au-dessus, le joueur en dessous) ; une
// expédition ne prend ni ne mange plus de provisions ; « Recruter un mercenaire » ; le résumé de chaque rôle ; les
// membres classés par tâche (le repos en bas, puis l'expédition, le narrateur tout en bas), qui glissent à leur place ;
// l'intendant en rouge et choisi dans les pages de l'expédition ; plus de titres « Recruter », « Ta bourse » ; « Rapport
// du camp » ; les cases à choisir d'un crème plus foncé ; mes personnages en rouge ; les avatars de l'expédition cachés.
// Lancer : node tests_monstres/corrections_v514.mjs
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

titre("2. LA GESTION DU CAMP");
await section(async () => {
  await p.click('[data-camp="gestion"]');
  await p.waitForTimeout(1500);
  await p.evaluate(() => window.GESTION_CAMP.lireInfos(true));
  await p.waitForTimeout(500);
  const r = await p.evaluate(() => {
    const f = document.getElementById("feuilles-camp"), g = f.querySelector(".page-feuille-camp.gauche"), d = f.querySelector(".page-feuille-camp.droite");
    const box = g;   // (v538) deux petits encarts : Drachmes du joueur, Drachmes du camp (corrections_v538)
    const ordre = [...d.querySelectorAll(".membre-gestion[data-membre]")].map(li => li.dataset.membre);
    const li = (id) => d.querySelector(`.membre-gestion[data-membre="${id}"]`);
    const badge = li("PNJ_BEK") && li("PNJ_BEK").querySelector(".badge-intendant");
    return { caisse: box && box.querySelector('[data-gestion="caisse"]').textContent, bourse: box && box.querySelector('[data-gestion="bourse"]').textContent, textes: g.textContent,
      titres: [...g.querySelectorAll(".sous-titre-groupe")].map(x => x.textContent.trim()), intendantChoix: !!g.querySelector('[data-quoi="intendant"]'),
      bouton: (g.querySelector(".acheter-gestion") || {}).textContent, ordre,
      badge: badge && [getComputedStyle(badge).color, getComputedStyle(badge).fontWeight], mien: li("H1") && getComputedStyle(li("H1").querySelector(".nom-gestion")).color,
      autre: li("H2") && getComputedStyle(li("H2").querySelector(".nom-gestion")).color, loinPortrait: li("PNJ_LOIN") && li("PNJ_LOIN").querySelector(".portrait-gestion img, .portrait-gestion span"),
      rapport: (g.querySelector(".rapport-camp-gestion") || {}).textContent || "",
      choix: li("PNJ_CAL") && getComputedStyle(li("PNJ_CAL").querySelector(".bouton-choix-gestion")).backgroundColor };
  });
  verifier("les drachmes : celles du camp (120), celles du joueur (sa bourse : 340) — v538 : deux petits encarts", r.caisse === "120" && r.bourse === "340", `${r.caisse} / ${r.bourse}`);
  verifier("plus de titres « Recruter », « Ta bourse », ni « L'intendant » dans la gestion", !r.titres.includes("Recruter") && !/Ta bourse/.test(r.textes) && !r.titres.includes("L'intendant") && !r.intendantChoix, r.titres.join(" | "));
  verifier("(v524) plus de « Recruter un mercenaire » (on n'a plus qu'un personnage créé à soi)", !r.bouton, r.bouton);
  verifier("« Rapport du camp » : la date en haut, les provisions et drachmes, les faits", r.titres.includes("Rapport du camp") && /^12 Thargélion/.test(r.rapport.trim()) && /Ressources du camp : 34 → 28 \(−6\)/.test(r.rapport) && /Bek a été blessé/.test(r.rapport), r.rapport.slice(0, 120));
  verifier("les membres par tâche (ordre de la liste), alphabétiques ; le repos, l'expédition, puis le narrateur tout en bas",
    // (v524) L'expédition montée : le héros principal de Ben (connecté) y prend sa place tout seul (avec l'expédition).
    r.ordre.join() === "PNJ_ARA,PNJ_BEK,PNJ_ZOE,PNJ_CAL,PNJ_LOIN,H2,H1,PNJ_THEMES_P1", r.ordre.join());
  verifier("l'intendant en rouge, en gras", r.badge && r.badge[0] === "rgb(138, 26, 16)" && Number(r.badge[1]) >= 700, JSON.stringify(r.badge));
  verifier("le nom de mes personnages en rouge (pas celui des autres)", r.mien === "rgb(138, 26, 16)" && r.autre !== r.mien, `${r.mien} / ${r.autre}`);
  verifier("l'avatar d'un membre parti en expédition est caché", !r.loinPortrait);
  verifier("les cases à choisir d'un crème plus foncé", r.choix === "rgb(230, 210, 168)", r.choix);
  await p.evaluate(() => document.querySelector('#feuilles-camp .membre-gestion[data-membre="PNJ_CAL"] .bouton-choix-gestion').click());
  await p.waitForTimeout(300);
  const detail = await p.evaluate(() => [...document.querySelectorAll("#feuilles-camp .option-choix-gestion small")].map(x => x.textContent));
  verifier("la liste des rôles : la carac courte, puis ce que fait le rôle", detail.some(t => /— rapporte des ressources et parfois une peau/.test(t)), detail.slice(0, 3).join(" | "));
  await p.evaluate(() => document.querySelector('#feuilles-camp .option-choix-gestion[data-valeur="cuisiner"]').click());
  await p.waitForTimeout(250);
  const glisse = await p.evaluate(() => { const li = document.querySelector('#feuilles-camp .membre-gestion[data-membre="PNJ_CAL"]'); return { anim: li ? li.getAnimations().length : -1, ordre: [...document.querySelectorAll("#feuilles-camp .membre-gestion[data-membre]")].map(x => x.dataset.membre).slice(0, 3).join() }; });
  verifier("changer de tâche : il rejoint son groupe (cuisiner) en glissant", glisse.ordre === "PNJ_ARA,PNJ_CAL,PNJ_BEK" && glisse.anim > 0, JSON.stringify(glisse));
  await p.click(".fermer-feuilles-camp"); await p.waitForTimeout(900);
});

titre("3. L'EXPÉDITION : L'INTENDANT, PLUS DE PROVISIONS");
await section(async () => {
  await p.click('[data-camp="expedition"]');
  await p.waitForTimeout(1500);
  const r = await p.evaluate(() => {
    const d = document.querySelector("#feuilles-camp .page-feuille-camp.droite");
    const s = d.querySelector('select[data-gp-change="intendant"]');
    return { s: s && { valeur: s.value, options: [...s.options].map(o => o.value) }, provisions: !!d.querySelector(".provisions-expedition"), texte: d.textContent };
  });
  verifier("le choix de l'intendant est dans l'expédition, l'ancien par défaut ; ni Thémès ni ceux qui partent",
    r.s && r.s.valeur === "PNJ_BEK" && !r.s.options.includes("PNJ_THEMES_P1") && !r.s.options.includes("H2") && !r.s.options.includes("PNJ_LOIN") && r.s.options.includes("PNJ_CAL"), JSON.stringify(r.s));
  verifier("plus de provisions à emporter", !r.provisions && !/Les provisions/.test(r.texte) && !/provision.* par jour/.test(r.texte));
  await p.selectOption('#feuilles-camp select[data-gp-change="intendant"]', "PNJ_CAL");
  await p.waitForTimeout(400);
  const camp = await p.evaluate(() => window.__docs["Systeme_Parties/P1"].Camp.Intendant);
  verifier("le changer l'écrit dans le camp", camp === "PNJ_CAL", camp);
  verifier("aucune erreur de page", !erreurs.length, erreurs.join(" | ").slice(0, 200));
});

titre("4. LES NUMÉROS DE VERSION");
await section(async () => {
  const h = lire("index.html");
  const n = (f) => Number((h.match(new RegExp(f.replace(/\./g, "\\.") + "\\?v=(\\d+)")) || [])[1] || 0);
  verifier("index.html : expedition 23, grimoire_gestion, grimoire_groupe", n("expedition.js") >= 23 && n("grimoire_gestion.js") > 0 && n("grimoire_groupe.js") > 0);
  // (v517) camp_pur.js a avancé depuis : au moins 27, la même partout.
  const vCp = (f) => Number((lire(f).match(/camp_pur\.js\?v=(\d+)"/) || [])[1] || 0);
  verifier("camp_pur.js : la même version (27 au moins) chez tous ses importeurs", vCp("camp.js") >= 27 && ["camp_avatars.js", "camp_scene.js", "conseil.js", "deplacement_camp.js", "expedition.js", "recrutement.js", "retour_camp.js", "tache_en_cours.js"].every(f => vCp(f) === vCp("camp.js")));
  verifier("version 514 au moins", Number((lire("version.json").match(/"version": (\d+)/) || [])[1]) >= 514 && Number((lire("trace_combat.js").match(/VERSION_IVALIS = (\d+)/) || [])[1]) >= 514);
});

await b.close(); serveur.close();
console.log(echecs ? `\n❌ ${echecs} échec(s)` : "\n✅ Tous les contrôles passent.");
process.exit(echecs ? 1 : 0);
