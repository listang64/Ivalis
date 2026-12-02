// v517 — LOT 5 : LES IMAGES ET LES MONSTRES. Le style gravure (encre sur parchemin) pour les avatars du camp (les
// personnages de référence gardés) et pour les images des lieux ; l'orientation variée (de face, gauche, droite) ; la
// dague nettoyée au lieu de l'armure ; le bouton DEV du camp qui refait tous les avatars, en file d'attente ; en combat,
// les fiches des monstres (un onglet par monstre : ses attaques chiffrées, PV, fatigue, régénération, résistances).
// Lancer : node tests_monstres/corrections_v517.mjs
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
titre("1. LES POSES ET L'ORIENTATION (camp_pur.js)");
await section(async () => {
  verifier("la dague nettoyée remplace l'armure (44 poses, toutes différentes)", CP.POSES_CAMP.includes("nettoyer une dague avec un chiffon") && !CP.POSES_CAMP.some(p => /armure/.test(p)) && CP.POSES_CAMP.length === 44 && new Set(CP.POSES_CAMP).size === 44);
  const vus = new Set(); let distinctes = true;
  for (let k = 0; k < 300; k++) { const [a, b] = CP.deuxOrientations(); if (a === b) distinctes = false; vus.add(a); vus.add(b); }
  verifier("deux orientations par personnage, jamais la même : de face, vers la gauche, vers la droite", distinctes && vus.size === 3 && CP.ORIENTATIONS_CAMP.length === 3, [...vus].join(" | "));
});

const { chromium } = await import('/opt/node22/lib/node_modules/playwright/index.mjs');
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1194, height: 834 } });
await p.route('**', r => r.request().url().startsWith(base) ? r.continue() : r.abort());
await p.route('**/firebase-app.js', r => r.fulfill({ contentType: 'text/javascript', headers: {'Access-Control-Allow-Origin':'*'}, body: FAUX_APP }));
await p.route('**/firebase-firestore.js', r => r.fulfill({ contentType: 'text/javascript', headers: {'Access-Control-Allow-Origin':'*'}, body: FAUX_FIRESTORE }));
await p.route('https://img/**', r => r.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="300"><rect x="60" y="20" width="80" height="279" fill="#a33"/></svg>' }));   /* (v530) une image détourée : son bord est transparent */
const erreurs = []; p.on('pageerror', e => erreurs.push(e.message));
await p.goto(base + '/index.html'); await p.waitForTimeout(1500);

titre("2. LE STYLE GRAVURE : LES AVATARS DU CAMP, LES LIEUX");
await section(async () => {
  const r = await p.evaluate(() => {
    const lieu = window.styleGravure({ personnages: false }), avatar = window.styleGravure({ personnages: true, support: false });
    const pr = window.CAMP_AVATARS.promptImageCamp("Thorin", "nettoyer une dague avec un chiffon", true, "", "", "tourné vers la gauche de l'image (de trois quarts)");
    return { lieu, avatar, pr };
  });
  verifier("le style : encre monochrome (#1B1712, #342A20, #65513A) sur parchemin chaud (#E8C994…), hachures, sans couleur vive ni 3D",
    ["#1B1712", "#342A20", "#65513A", "#E8C994", "#C79B65", "hachures", "Gravures anciennes"].every(x => r.lieu.includes(x)) && /"rendu_3d":false/.test(r.lieu) && /"personnages":false/.test(r.lieu));
  verifier("pour un avatar : un personnage permis, pas de fond de parchemin (le fond reste magenta pour le détourage)", !/"personnages":false/.test(r.avatar) && !/"support":/.test(r.avatar));
  verifier("le prompt de l'avatar : la référence redessinée dans ce style, son orientation, la pose, le fond magenta",
    /À L'IDENTIQUE/.test(r.pr) && /dans le style demandé/.test(r.pr) && /tourné vers la gauche de l'image/.test(r.pr) && /nettoyer une dague/.test(r.pr) && /#1B1712/.test(r.pr) && /MAGENTA/.test(r.pr), r.pr.slice(0, 160));
  const ia = lire("ia_master.js");
  verifier("les images des lieux et des bâtiments : le même style gravure", (ia.match(/window\.styleGravure\(\{ personnages: false \}\)/g) || []).length === 2);
});

titre("3. LES DEUX IMAGES : DEUX POSES, DEUX ORIENTATIONS ; LE BOUTON DEV ET SA FILE D'ATTENTE");
await section(async () => {
  await p.evaluate(() => {
    window.jouerSonClic = () => {}; window.alert = () => {}; window.confirm = () => true;
    localStorage.setItem("ID_JOUEUR_COURANT", "J1"); localStorage.setItem("ivalis_DEV_MODE", "on");
    window.__docs = window.__docs || {}; window.ID_PARTIE_COURANTE = "P1";
    const camp = { Position: { Region: 7, x: 0.5, y: 0.5 }, Membres: { PNJ_THEMES_P1: { Type: "pnj", Nom: "Thémès" }, PNJ_BEK: { Type: "pnj", Nom: "Bek" }, PNJ_ZOE: { Type: "pnj", Nom: "Zoe" } } };   // (v521) le bouton DEV ne refait plus que Thémès
    window.__docs["Systeme_Parties/P1"] = { Camp: camp };
    window.PARTIE_DATA = window.__docs["Systeme_Parties/P1"]; window.appliquerCampDeLaPartie(window.PARTIE_DATA);
    window.PERSOS_JOUEURS_PARTIE = [];
    ["THEMES_P1", "BEK", "ZOE"].forEach(n => { window.__docs["Monde_PNJ/PNJ_" + n] = { Nom_PNJ: n === "THEMES_P1" ? "Thémès" : n, Statut: "Vivant", URL_Cloudinary: `https://img/${n}.png`, Images_Camp: [{ url: `https://img/vieux_${n}.png`, pose: "x" }, { url: `https://img/vieux2_${n}.png`, pose: "y" }] }; });
    window.__prompts = []; window.__oubliees = [];
    window.peutIllustrerLesObjets = () => true;
    window.imageVersBlobPng = async () => new Blob(["x"], { type: "image/png" });
    window.dessinerAvecReferences = async (a, bb, prompt) => { window.__prompts.push(prompt); return new Blob(["y"], { type: "image/png" }); };
    window.hebergerDetoure = async () => `https://img/neuf_${window.__prompts.length}.png`;
    window.oublierImages = async (urls) => { window.__oubliees.push(...urls); };
  });
  const r = await p.evaluate(async () => {
    window.__suivi = [];
    await window.CAMP_AVATARS.refaireAvatarsCamp({ sansConfirmer: true, suivre: (f) => window.__suivi.push(f) });
    for (let k = 0; k < 200 && !(window.__suivi.slice(-1)[0] || {}).fini; k++) await new Promise(r => setTimeout(r, 100));
    return { suivi: window.__suivi, docs: ["THEMES_P1", "BEK", "ZOE"].map(n => window.__docs["Monde_PNJ/PNJ_" + n].Images_Camp), prompts: window.__prompts, oubliees: window.__oubliees.length };
  });
  const fin = r.suivi.slice(-1)[0] || {};
  // (v521) Le bouton ne refait plus que les deux avatars de Thémès (corrections_v521) ; les autres membres gardent les leurs.
  /* (v530) Le bouton refait de nouveau les avatars de TOUS les membres du camp (corrections_v530). */
  verifier("le bouton DEV : (v530) les anciennes images de tous les membres effacées, puis la file jusqu'au bout",
    r.oubliees === 6 && fin.fini && fin.total === 3 && fin.faits === 3 && r.suivi.length >= 2, JSON.stringify(r.suivi));
  const d = r.docs[0];
  verifier("…deux nouvelles images, deux poses et deux orientations différentes ; les autres inchangées", d.length === 2 && d[0].pose !== d[1].pose && d[0].orientation && d[0].orientation !== d[1].orientation && /neuf_/.test(d[0].url)
    && r.docs.slice(1).every(x => x.length === 2 && x.every(i => /neuf_/.test(i.url))), JSON.stringify(r.docs));
  verifier("…dans le nouveau style (6 dessins : deux par membre)", r.prompts.length === 6 && r.prompts.every(x => /#1B1712/.test(x)));
  await p.evaluate(() => { document.querySelectorAll('body > div[id^="ecran-"]').forEach(e => { if (e.id !== "ecran-grimoire") e.style.display = "none"; }); window.afficherGrimoire(); });
  await p.waitForTimeout(1200); await p.evaluate(() => window.ouvrirGrimoire()); await p.waitForTimeout(1200);
  await p.evaluate(() => window.CAMP_SCENE.ouvrir()); await p.waitForTimeout(2600);
  await p.evaluate(() => window.CAMP_SCENE.entrerEdition()); await p.waitForTimeout(200);
  verifier("le bouton « Refaire les avatars » est dans l'encart DEV du camp", !!(await p.$('#outils-encarts-camp [data-outil="avatars"]')));
});

titre("4. EN COMBAT : LES FICHES DES MONSTRES");
await section(async () => {
  const r = await p.evaluate(async () => {
    const m = (id, nom, pv) => ({ idPersonnage: id, prenom: nom, estMonstre: true, PV_Max: pv, PV_Actuels: pv - 5, Fatigue_Max: 80, fatigueActuelle: 60, Regeneration: 30,
      Def_Physique: 4, Def_Magique: 2, Esquive: 10, Parade: 5, Critique: 8, Nombre_Actions: 1, resistancesEtats: ["Saignement", "Peur"], Deck_Equipe: ["C1"] });
    window.PERSOS_PARTIE = [m("M1", "Gobelin", 30), m("M2", "Ogre", 90), { idPersonnage: "H1", prenom: "Thorin" }];
    window.CACHE_COMPETENCES_GLOBAL = { M1: { C1: { Nom: "Coup de massue", Initiative: 12, Fatigue: 20, Effets_Compiles: [{ nom: "Dégâts physiques", desc: "Inflige 6 dégâts physiques" }, { nom: "Étourdi", desc: "15% de chance d'étourdir", isMod: true }] } } };
    const btn = document.getElementById("btn-fiches-monstres");
    window.FICHES_MONSTRES.ouvrir();
    await new Promise(r => setTimeout(r, 200));
    const el = document.getElementById("fiches-monstres");
    const lire = () => ({ onglets: [...el.querySelectorAll(".onglet-monstre")].map(x => x.textContent), texte: el.querySelector(".corps-fiches-monstres").textContent.replace(/\s+/g, " ") });
    const a = lire();
    el.querySelector('[data-monstre="M2"]').click(); await new Promise(r => setTimeout(r, 100));
    const bb = lire();
    el.querySelector('[data-fm="fermer"]').click();
    return { btn: !!btn, ouverte: !!el, a, b: bb, fermee: !el.classList.contains("ouverte") };
  });
  verifier("le bouton des fiches est dans le menu de l'engrenage du combat", r.btn);
  verifier("un onglet par monstre (pas les héros)", r.a.onglets.join("|") === "Gobelin|Ogre", JSON.stringify(r.a.onglets));
  verifier("la fiche : PV, fatigue, régénération, défenses, esquive, parade, critique",
    /Points de vie ?25 \/ 30/.test(r.a.texte) && /Fatigue ?60 \/ 80/.test(r.a.texte) && /Régénération ?30/.test(r.a.texte) && /Défense physique ?4/.test(r.a.texte) && /Esquive ?\d+ %/.test(r.a.texte), r.a.texte.slice(0, 260));
  verifier("…ses résistances (−25 % de chance d'attraper l'état)", /Saignement \(−25 % de chance de l'attraper\)/.test(r.a.texte) && /Peur/.test(r.a.texte));
  verifier("…ses attaques, chiffres et pourcentages compris", /Coup de massue/.test(r.a.texte) && /Initiative 12/.test(r.a.texte) && /Inflige 6 dégâts physiques/.test(r.a.texte) && /15% de chance d'étourdir/.test(r.a.texte), r.a.texte.slice(-200));
  verifier("un autre onglet : l'autre monstre ; la croix ferme", /Points de vie ?85 \/ 90/.test(r.b.texte) && /pas encore forgées/.test(r.b.texte) && r.fermee);
  verifier("aucune erreur de page", !erreurs.length, erreurs.join(" | ").slice(0, 300));
});

titre("5. LES VERSIONS");
await section(async () => {
  const h = lire("index.html");
  verifier("index.html : style_gravure.js, fiches_monstres (js, css) chargés", /style_gravure\.js\?v=1/.test(h) && /fiches_monstres\.js\?v=1/.test(h) && /fiches_monstres\.css\?v=1/.test(h));
  verifier("camp_pur.js : la même version chez tous ses importeurs", new Set(["camp.js", "camp_avatars.js", "camp_scene.js", "conseil.js", "deplacement_camp.js", "expedition.js", "recrutement.js", "retour_camp.js", "tache_en_cours.js"].map(f => (lire(f).match(/camp_pur\.js\?v=(\d+)"/) || [])[1])).size === 1);
  verifier("version 517 au moins", Number((lire("version.json").match(/"version": (\d+)/) || [])[1]) >= 517 && Number((lire("trace_combat.js").match(/VERSION_IVALIS = (\d+)/) || [])[1]) >= 517);
});

await b.close(); serveur.close();
console.log(echecs ? `\n❌ ${echecs} échec(s)` : "\n✅ Tous les contrôles passent.");
process.exit(echecs ? 1 : 0);
