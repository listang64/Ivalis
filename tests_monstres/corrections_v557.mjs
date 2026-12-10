// v557 — LE CAMP : le bandeau du haut monte en glissant avec le livre ; les boutons un peu plus bas ; un léger halo blanc
// autour des avatars ; LA GESTION : plus de ressources naturelles alentour ; LES MEMBRES DU CLAN : les titres des tâches
// plus gros, gras, vert foncé, et l'avatar sans fond sur toute la hauteur de chaque encart, fondu en bas.
// Nico : « quand on va sur le camp, fais que le bandeau du haut monte en glissant vers le haut pour disparaître en même
// temps que le livre glisse » ; « sous les avatars des personnages dans le camp, mets un léger effet halo blanc sur leurs
// contours (fonction pixel visible) » ; « descends un peu les boutons du camp, histoire de laisser une petite marge » ;
// « dans gestion du camp, enlève les ressources naturelles alentour, vire cette mécanique » ; « dans la page membres du
// camp, mets les titres de tâches en plus gros, gras et vert foncé » ; « dans les pages les membres du clan, plutôt que
// les bulles de personnages, mets dans toute la hauteur de chaque encart l'avatar sans fond, avec un léger dégradé
// d'opacité sur le bas de leurs images ».
// (La mise en place : celle de corrections_v536.)
// Lancer : node tests_monstres/corrections_v557.mjs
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

titre("1. LES RÈGLES : PLUS DE RESSOURCES NATURELLES ALENTOUR");
await section(async () => {
  verifier("camp_pur.js : plus de jauge, de barème des terrains, de rendement ni de mots des alentours",
    !("rendementJauge" in CP) && !("jaugeDuTerrain" in CP) && !("categorieTerrain" in CP) && !("BAREME_TERRAINS" in CP) && !("motAlentours" in CP));
  const c = CP.campInitial({ partie: "P1", position: { Region: 7, x: 0.4, y: 0.5 }, membres: [{ id: "H1", nom: "Thorin", joueur: "J1" }], maintenant: 3 });
  verifier("un nouveau camp n'a plus de jauge des ressources", !("Ressources" in c) && c.Caisse > 0 && c.Membres.H1, JSON.stringify(Object.keys(c)));
  const membres = { T: { Type: "pnj", Nom: "Thémès", Narrateur: true }, A: { Type: "pnj", Nom: "Ara", Tache: "chasser", Moral: 60 }, B: { Type: "pnj", Nom: "Bek", Tache: "chasser", Moral: 60 } };
  // un vieux camp, aux alentours « épuisés » : ça ne change plus rien
  const camp = { Membres: membres, Provisions: 10, Caisse: 100, Entretien: 3, Ressources: { Jauge: 0 }, Journal: [] };
  const infos = { A: { caracs: { dex: 10, force: 10 } }, B: { caracs: { dex: 10, force: 10 } } };
  const m = CP.mAvecMoral(CP.mDeTache("chasser", infos.A.caracs), 60), attendu = 2 * Math.max(1, 3 + m);
  const bl = CP.bilanDuJour(camp, infos, []);
  verifier("le bilan du jour : la chasse rapporte tout, sans rendement", bl.ressources === attendu && !("rendement" in bl), JSON.stringify({ ressources: bl.ressources, attendu }));
  const r = CP.journeeDuCamp({ camp, infos, partis: [], expedition: null, principaux: [], jour: 1, dateJeu: "1 Hécatombéon" }, () => 0.99);
  verifier("la journée : la production entière, la vieille jauge n'est plus touchée, pas d'« alentours épuisés »",
    r.evenements.production === attendu && r.camp.Ressources.Jauge === 0 && !r.journal.some(l => /alentours/i.test(l)), JSON.stringify({ prod: r.evenements.production, jauge: r.camp.Ressources.Jauge }));
  const prompt = CP.promptRapportIntendant({ numero: 2, jours: 2, intendant: "Bek", journal: [], caisse: 100, provisions: 10, jauge: 5, presents: ["Bek"], partis: [] });
  verifier("le rapport de l'intendant ne parle plus des alentours", !/alentours|gibier et en baies|à chasser ni à cueillir/.test(prompt));
  verifier("plus d'IA MIA_RESSOURCES, plus d'estimation au départ ni au déplacement du camp",
    !/estimerRessourcesA|MIA_RESSOURCES = |promptRessources/.test(lire("environnement_mj.js")) && !/estimerJauge/.test(lire("camp.js") + lire("deplacement_camp.js")) && !/Jauge/.test(lire("conseil.js") + lire("retour_camp.js")));
  verifier("le conseil ne parle plus des alentours sur 100", !/alentours à/.test(lire("conseil.js")));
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
await p.evaluate(() => { window.__marges = getComputedStyle(document.documentElement).getPropertyValue("--marge-haute"); });
const menuAvant = await p.evaluate(() => { const m = document.getElementById("menu-livre"); const r = m && m.getBoundingClientRect(); return m ? { top: r.top, h: r.height } : null; });
// la transition : le bandeau monte pendant que le livre descend
const pendant = p.evaluate(() => window.CAMP_SCENE.ouvrir());
await p.waitForFunction(() => document.getElementById("ecran-grimoire").classList.contains("camp-dessous"), null, { timeout: 12000 });
await p.waitForTimeout(600 + 450);
const mesure = () => p.evaluate(() => { const m = document.getElementById("menu-livre"), r = m.getBoundingClientRect(), l = document.getElementById("grimoire-livre").getBoundingClientRect();
  const a = m.getAnimations ? m.getAnimations() : []; return { top: Math.round(r.top), bas: Math.round(r.bottom), n: a.length, livreHaut: Math.round(l.top) }; });
const milieu = await mesure();
await p.waitForFunction(() => document.getElementById("ecran-grimoire").classList.contains("camp-ouvert"), null, { timeout: 5000 });
const fin = await mesure();
await pendant; await p.waitForTimeout(800);

const cap = async (nom) => { if (process.env.CAPTURES) await p.screenshot({ path: process.env.CAPTURES + "/" + nom + ".png" }); };

titre("2. LE CAMP : LE BANDEAU MONTE AVEC LE LIVRE ; LES BOUTONS PLUS BAS ; LE HALO DES AVATARS");
await section(async () => {
  verifier("avant : le bandeau en haut de l'écran", menuAvant && Math.abs(menuAvant.top) < 1 && menuAvant.h > 20, JSON.stringify(menuAvant));
  verifier("pendant que le livre glisse, le bandeau monte en glissant", milieu.n >= 1 && milieu.top < -5 && milieu.livreHaut > 60, JSON.stringify(milieu));
  verifier("le livre parti, le bandeau a disparu en haut (son ombre comprise)", fin.n >= 1 && fin.bas <= -10, JSON.stringify(fin));
  const r = await p.evaluate(() => { const b = document.querySelector(".barre-camp"), m = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--marge-haute")) || 0;
    return { top: b.getBoundingClientRect().top, attendu: Math.max(14, m) + 12, croix: getComputedStyle(document.querySelector(".fermer-feuilles-camp") || b).top }; });
  verifier("les boutons du camp : 12 px plus bas (max(14 px, la marge du haut) + 12)", Math.abs(r.top - r.attendu) < 1.5, JSON.stringify(r));
  const h = await p.evaluate(() => { const s = document.createElement("span"); s.className = "silhouette-camp"; const i = document.createElement("img"); s.appendChild(i); document.getElementById("decor-camp").appendChild(s);
    const f = getComputedStyle(i).filter; s.remove(); return f; });
  verifier("les avatars : un léger halo blanc qui suit les pixels visibles (drop-shadow blanc), la teinte gardée",
    /sepia\(0\.35\)/.test(h) && (h.match(/drop-shadow\(rgba\(255, 255, 255, [0-9.]+\)/g) || []).length === 2, h);
  await cap("v557-camp");
  await p.evaluate(() => window.CAMP_SCENE.fermer()); await p.waitForTimeout(3200);
  const apres = await p.evaluate(() => { const m = document.getElementById("menu-livre"), r = m.getBoundingClientRect(); return { top: r.top, n: m.getAnimations().length }; });
  verifier("au retour, le bandeau redescend avec le livre", Math.abs(apres.top) < 1 && apres.n === 0, JSON.stringify(apres));
});

titre("3. LA GESTION : PLUS DE RESSOURCES NATURELLES ALENTOUR");
await section(async () => {
  const g = lire("grimoire_gestion.js");
  verifier("la page de gestion n'a plus la jauge des ressources naturelles", !/sous-titre-groupe">Les ressources naturelles|jauge-gestion|data-gestion="jauge"|data-gestion="rendement"/.test(g));
  verifier("…ni ses styles", !/jauge-gestion/.test(lire("grimoire_gestion.css")));
});

titre("4. LES MEMBRES DU CLAN : LES TITRES DES TÂCHES ; L'AVATAR SUR TOUTE LA HAUTEUR DE L'ENCART");
await section(async () => {
  // en partie (comme corrections_v522) : la double page des membres vit dans le livre
  await p.evaluate(() => {
    window.COMPTE_JOUEUR = { nom: "Ben", email: "", admin: false }; window.LISTE_PARTIES_CACHE = [{ id: "P1", nom: "Les Lames d'Héra" }];
    window.fermerToutesLesFenetres = () => {}; ["ouvrirChatbox", "ouvrirMenuPersonnages", "ouvrirPopupRencontre", "ouvrirParametres"].forEach(n => { window[n] = () => {}; });
    window.declencherTourIA = async () => {}; window.lancerRecitDynamique = () => {}; window.majRecitDynamique = () => {}; window.annoncerJetsDemandes = () => {}; window.afficherEcranAttente = () => {};
    window.PORTES_GRIMOIRE = { verifierCle: async () => true, creerPartie: async () => "P1", verifierMdpPartie: async () => ({ ok: true }),
      entrerDansPartie: (id) => { window.ID_PARTIE_COURANTE = id; document.getElementById("ecran-jeu").style.display = "block"; } };
    window.nomDuJoueurLivre = (j) => ({ J1: "Ben", J2: "Nico" })[j] || "";
  });
  await p.evaluate(() => document.querySelector("#grimoire-btn-charger").click()); await p.waitForTimeout(900);
  await p.evaluate(() => document.querySelector('#grimoire-liste-parties [data-id="P1"]').click()); await p.waitForTimeout(150);
  await p.fill("#grimoire-mdp-partie", "sel");
  await p.evaluate(() => document.querySelector("#grimoire-valider-partie").click()); await p.waitForTimeout(3500);
  await p.evaluate(() => { window.appliquerCampDeLaPartie(window.__docs["Systeme_Parties/P1"]); }); await p.waitForTimeout(1500);
  await p.evaluate(() => (document.getElementById("grimoire-marque-heros") || document.querySelector('.onglet-livre[data-onglet="personnages"]')).click()); await p.waitForTimeout(2600);
  const r = await p.evaluate(() => {
    const d = document.getElementById("grimoire-membres-d"), g = document.getElementById("grimoire-membres-g");
    const sep = d.querySelector(".separation-clan.tache-clan span"), sj = g.querySelector(".separation-clan:not(.tache-clan) span");
    const li = d.querySelector(".membre-clan"), bt = li.querySelector(".portrait-clan"), img = bt.querySelector("img");
    const cs = getComputedStyle(sep), cl = getComputedStyle(li), cb = getComputedStyle(bt), ci = getComputedStyle(img), rl = li.getBoundingClientRect(), rb = bt.getBoundingClientRect(), ri = img.getBoundingClientRect();
    const u = parseFloat(getComputedStyle(d).getPropertyValue("--u")) || 0;
    return { taches: [...d.querySelectorAll(".separation-clan.tache-clan span")].map(s => s.textContent), taille: parseFloat(cs.fontSize), u, gras: cs.fontWeight, couleur: cs.color,
      tailleJoueur: sj ? parseFloat(getComputedStyle(sj).fontSize) : null,
      encart: { bord: cl.borderTopStyle, h: rl.height }, rond: cb.borderRadius, fond: cb.backgroundColor, haut: Math.abs(ri.top - rl.top) <= 2 && Math.abs(ri.bottom - rl.bottom) <= 2,
      masque: ci.maskImage || ci.webkitMaskImage || "", portraitGestion: bt.classList.contains("portrait-gestion"), src: img.getAttribute("src") };
  });
  verifier("les titres des tâches : plus gros, gras, vert foncé", r.taches.length >= 2 && r.taille >= r.u * 2.9 && Number(r.gras) >= 700 && r.couleur === "rgb(31, 74, 34)", JSON.stringify(r));
  verifier("(les noms des joueurs gardent leur petite séparation)", r.tailleJoueur !== null && r.tailleJoueur < r.taille, String(r.tailleJoueur));
  verifier("chaque membre dans un encart ; l'avatar sans rond ni fond, sur toute la hauteur de l'encart", r.encart.bord === "solid" && r.encart.h > 20 && !r.portraitGestion && (r.rond === "0px" || r.rond === "") && r.fond === "rgba(0, 0, 0, 0)" && r.haut, JSON.stringify(r));
  // (v567) Nico : « enlève l'opacité progressive en bas des avatars des persos » : plus de masque.
  verifier("(v567) plus de dégradé d'opacité sur le bas de l'image", r.masque === "none", r.masque);
  await cap("v557-membres");
});

titre("5. LIVRAISON");
await section(async () => {
  const html = lire("index.html");
  const v = (f) => Number((new RegExp('"' + f.replace(/\./g, "\\.") + "\\?v=(\\d+)").exec(html) || [])[1]);
  verifier("les fichiers touchés ont changé de version", v("camp_scene.js") >= 38 && v("camp_scene.css") >= 15 && v("grimoire_gestion.js") >= 21 && v("grimoire_gestion.css") >= 11 && v("grimoire_membres.js") >= 5 && v("grimoire.css") >= 42 && v("camp.js") >= 37 && v("environnement_mj.js") >= 7);
  const importeurs = ["conseil.js", "recrutement.js", "retour_camp.js", "camp_avatars.js", "camp.js", "camp_scene.js", "tache_en_cours.js", "deplacement_camp.js", "expedition.js"]
    .map(f => (/camp_pur\.js\?v=(\d+)/.exec(lire(f)) || [])[1]);
  verifier("tous les importeurs de camp_pur.js à la même version (31 ou plus)", new Set(importeurs).size === 1 && Number(importeurs[0]) >= 31, importeurs.join(","));
  const version = JSON.parse(lire("version.json")).version, trace = Number((/VERSION_IVALIS = (\d+);/.exec(lire("trace_combat.js")) || [])[1]);
  verifier("version 557 ou plus", version >= 557 && trace >= 557, `${version} / ${trace}`);
  verifier("pas d'erreur dans la page", !erreurs.length, erreurs.slice(0, 3).join(" | "));
});

await b.close(); serveur.close();
console.log("\n" + (echecs ? `${echecs} CONTRÔLE(S) EN ÉCHEC` : "TOUS LES CONTRÔLES PASSENT"));
process.exit(echecs ? 1 : 0);
