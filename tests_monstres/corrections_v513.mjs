// v513 — LOT 1 : pas de zone sur un bouclier ; « Tour en plus » (Durée +) à 1,5 pt ; une tâche toujours hors du camp
// (sauf au camp même) ; à la création, « bouclier lourd » ou « bouclier léger » ; le camp : nouvelles couches (moins
// nombreuses), boutons en images, Flâner retiré, « RP » au lieu du livre, Entraînement sur les feuilles, un clic hors
// des feuilles les baisse, « ‹ Le camp » retiré des feuilles ; le bug des feuilles invisibles (classes du tourne-page).
// Lancer : node tests_monstres/corrections_v513.mjs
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
titre("1. LES RÈGLES (lecture du code et camp_pur.js)");
await section(async () => {
  const comp = lire("competences.js"), mc = lire("monstres_competences.js"), app = lire("app.js");
  verifier("la Forge : pas de Zone sur un bouclier (ni de bouclier sur une Zone)", /x === "contre" \|\| x\.includes\("absorption"\) \|\| x\.includes\("bouclier"\)/.test(comp));
  verifier("les monstres : la même règle (effetAutorise)", /estCA = \(n\) => \{[^}]*x\.includes\("bouclier"\)/.test(mc));
  verifier("« Durée + » (Tour en plus) coûte 1,5 pt : règle imposée par son nom", /REGLES_EFFETS_PAR_NOM = \{ "Durée \+": \{ Cout_PT: "1,5" \} \}/.test(app));
  verifier("…appliquée au chargement du cache des effets", /REGLES_EFFETS_PAR_NOM \|\| \{\}\)\[String\(\(cache\[id\] \|\| \{\}\)\.Nom/.test(app));
  const c = { Position: { Region: 7, x: 0.5, y: 0.5 } };
  let toujoursHors = true;
  for (let k = 0; k < 300; k++) { const p = CP.placePresDuCamp(c); if (!CP.horsDuCamp(c, p.Region, p.x, p.y)) toujoursHors = false; }
  const sansPlace = CP.placePresDuCamp(c, Math.random, () => false);
  verifier("un lieu repéré près du camp : toujours hors du camp (à 0,08 au moins), même sans place valable",
    toujoursHors && CP.horsDuCamp(c, sansPlace.Region, sansPlace.x, sansPlace.y), JSON.stringify(sansPlace));
  verifier("horsDuCamp : une autre région est hors du camp ; le camp lui-même ne l'est pas",
    CP.horsDuCamp(c, 3, 0.5, 0.5) && !CP.horsDuCamp(c, 7, 0.52, 0.51) && CP.horsDuCamp(c, 7, 0.6, 0.5));
  verifier("au camp : la fête et le partage des vivres seulement", CP.TACHES_AU_CAMP.join() === "fete,partager");
  verifier("une tâche simple de mission ou de vivres : hors du camp ; une fête : au camp",
    CP.tacheDuSujet({ Titre: "x", Type: "mission" }).Lieu.Type !== "camp" && CP.tacheDuSujet({ Titre: "x", Type: "vivres" }).Lieu.Type !== "camp"
    && CP.tacheDuSujet({ Titre: "x", Type: "fete" }).Lieu.Type === "camp" && CP.tacheDuSujet({ Titre: "x", Type: "partager" }).Lieu.Type === "camp");
  const tc = lire("tache_en_cours.js"), mg = lire("missions_guilde.js");
  verifier("le conseil : une autre décision passe par le créateur (plus forcée au camp)", /CP\.TACHES_AU_CAMP\.includes\(sujet\.Type\)/.test(tc) && !/\["fete", "partager", "autre"\]/.test(tc));
  verifier("le créateur de missions : le lieu toujours hors du camp, « au_camp » seulement au camp même",
    /Le lieu est TOUJOURS hors du camp du clan, même s'il est dans ses environs/.test(mg) && /"au_camp": true seulement si/.test(mg) && /Au_Camp: !!\(contexte\.sujet && m && m\.au_camp === true\)/.test(mg));
  verifier("…une place nouvelle jamais sur le camp (placeDuLieu, loinDuCamp)", /if \(loinDuCamp\(n, x, y\) && /.test(mg) && /Math\.hypot\(x - Number\(c\.x\), y - Number\(c\.y\)\) >= 0\.08/.test(mg));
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

titre("2. LA CRÉATION : BOUCLIER LOURD OU LÉGER (objets.js)");
await section(async () => {
  const r = await p.evaluate(() => {
    const out = [];
    for (let k = 0; k < 40; k++) {
      const l = window.equipementDeDepart("Bouclier lourd", ""), g = window.equipementDeDepart("Bouclier léger", "");
      out.push({ lb: l.bouclier && [l.bouclier.modele, l.bouclier.carac, l.bouclier.bonus.parade, l.bouclier.rarete], la: l.arme && [l.arme.type, l.arme.carac, Object.keys(l.arme.bonus).length, l.arme.etats.length, l.arme.deuxMains],
                 gb: g.bouclier && [g.bouclier.modele, g.bouclier.carac, g.bouclier.bonus.esquive], ga: g.arme && [g.arme.type, g.arme.carac, Object.keys(g.arme.bonus).length, g.arme.etats.length] });
    }
    const opts = [...document.querySelectorAll("#champ-type-arme option")].map(o => o.value);
    return { out, opts };
  });
  verifier("bouclier lourd : le bouclier lourd gris en Force, sa parade au max (25)", r.out.every(x => x.lb && x.lb[0] === "Bouclier lourd" && x.lb[1] === "FORCE" && x.lb[2] === 25 && x.lb[3] === "Commun"), JSON.stringify(r.out[0]));
  verifier("…avec une arme lourde en Force, à une main, sans bonus ni état", r.out.every(x => x.la && x.la[0] === "Arme lourde CAC" && x.la[1] === "FORCE" && x.la[2] === 0 && x.la[3] === 0 && !x.la[4]));
  verifier("bouclier léger : le bouclier léger gris en Dextérité, son esquive au max (5)", r.out.every(x => x.gb && x.gb[0] === "Bouclier léger" && x.gb[1] === "DEXTÉRITÉ" && x.gb[2] === 5));
  verifier("…avec une arme légère en Dextérité, sans bonus ni état", r.out.every(x => x.ga && x.ga[0] === "Arme légère CAC" && x.ga[1] === "DEXTÉRITÉ" && x.ga[2] === 0 && x.ga[3] === 0));
  verifier("le formulaire propose les deux choix", r.opts.includes("Bouclier lourd") && r.opts.includes("Bouclier léger"));
  const autre = await p.evaluate(() => { const d = window.equipementDeDepart("Dague", ""); return [d.arme && d.arme.modele, d.bouclier, d.arme && Object.keys(d.arme.bonus).length]; });
  verifier("les autres choix ne changent pas (une dague garde son bonus, sans bouclier)", autre[0] === "Dague" && autre[1] === null && autre[2] > 0, JSON.stringify(autre));
});

await p.evaluate(() => {
  window.jouerSonClic = () => {}; window.alert = () => {}; window.confirm = () => true;
  localStorage.setItem("ID_JOUEUR_COURANT", "J1");
  window.__docs = window.__docs || {};
  window.ID_PARTIE_COURANTE = "P1";
  const camp = { Position: { Region: 7, x: 0.5, y: 0.5 }, Caisse: 100, Provisions: 28,
    Membres: { PNJ_THEMES_P1: { Type: "pnj", Nom: "Thémès" }, H1: { Type: "heros", Joueur: "J1" } } };
  window.__docs["Systeme_Parties/P1"] = { Camp: camp, Heros_Principaux: { J1: "H1" } };
  window.PARTIE_DATA = window.__docs["Systeme_Parties/P1"];
  window.appliquerCampDeLaPartie(window.PARTIE_DATA);
  const img = (id) => [{ url: `https://img/${id}_1.png`, pose: "a" }, { url: `https://img/${id}_2.png`, pose: "b" }];
  window.PERSOS_JOUEURS_PARTIE = [{ idPersonnage: "H1", idJoueur: "J1", prenom: "Thorin", statut: "Vivant", creeLe: 1, imagesCamp: img("H1") }];
  window.__docs["Monde_PNJ/PNJ_THEMES_P1"] = { Nom_PNJ: "Thémès", Statut: "Vivant", Images_Camp: img("THEMES") };
  window.__recit = 0; window.GRIMOIRE_RECIT = { ...(window.GRIMOIRE_RECIT || {}), allerAuRecit: () => { window.__recit++; } };
  document.querySelectorAll('body > div[id^="ecran-"]').forEach(e => { if (e.id !== "ecran-grimoire") e.style.display = "none"; });
  window.afficherGrimoire();
});
await p.waitForTimeout(1300);
await p.evaluate(() => window.ouvrirGrimoire());
await p.waitForTimeout(1200);

titre("3. LE CAMP : COUCHES, BOUTONS, RP");
await section(async () => {
  await p.evaluate(() => window.CAMP_SCENE.ouvrir());
  await p.waitForTimeout(2600);
  const r = await p.evaluate(() => {
    const e = document.getElementById("ecran-camp");
    const couches = [...e.querySelectorAll(".couche-camp")].map(i => ({ src: i.getAttribute("src"), z: Number(i.style.zIndex) }));
    const boutons = [...e.querySelectorAll(".barre-camp [data-camp]")].map(b => ({ id: b.dataset.camp, img: (b.querySelector("img") || {}).getAttribute ? b.querySelector("img").getAttribute("src") : "", label: b.getAttribute("aria-label"), texte: b.textContent.trim() }));
    const rp = e.querySelector(".retour-livre-camp");
    return { ouvert: window.CAMP_SCENE.ouvert(), couches, boutons, rp: rp && [rp.dataset.camp, rp.textContent.trim()] };
  });
  const attendues = ["IMG_2324_ejucad", "IMG_2325_rq1nho", "IMG_2326_aqdbjf", "IMG_2327_kbyh8f", "IMG_2328_fi2lts", "IMG_2329_mtrtvl"];
  verifier("six couches, du premier plan au fond, dans l'ordre donné, compressées", r.couches.length === 6 && r.couches.every((c, i) => c.src.includes(attendues[i]) && c.src.includes("/upload/q_auto,f_auto/")), JSON.stringify(r.couches.map(c => c.src.slice(-22))));
  verifier("…le premier plan devant, le fond derrière", r.couches.every((c, i) => i === 0 || c.z < r.couches[i - 1].z));
  verifier("cinq boutons Laurier dans l’ordre prévu, chargés depuis le jeu",
    r.boutons.map(b => b.id).join() === "conseil,gestion,entrainement,expedition,deplacer" &&
    r.boutons.every(b => b.img.includes("/image/upload/q_auto,f_auto/") && b.img.includes("/Ivalis/Camp/laurier-" + (b.id === "deplacer" ? "deplacement" : b.id) + "-")), JSON.stringify(r.boutons.map(b => b.img)));
  const taille = p.viewportSize();
  for (const [width, height] of [[1448, 960], [1194, 834], [834, 1194], [390, 844]]) {
    await p.setViewportSize({ width, height });
    const vue = await p.evaluate(async () => {
      const boutons = [...document.querySelectorAll(".barre-camp button")];
      await Promise.all(boutons.map(b => b.querySelector("img").decode()));
      const rects = boutons.map(b => b.getBoundingClientRect());
      return {
        lignes: new Set(rects.map(r => r.top)).size,
        secours: boutons.every(b => b.querySelector("img").currentSrc.endsWith("/images/camp-laurier-" + b.dataset.camp + ".webp")),
        visibles: rects.every((r, i) => r.left >= 0 && r.right <= innerWidth && r.height >= 44 &&
          Math.abs(r.width * 248 / 540 - r.height) < 1 &&
          document.elementFromPoint(r.left + r.width / 2, r.top + r.height * .72)?.closest("button") === boutons[i])
      };
    });
    verifier("titres et emblèmes accessibles à " + width + " px", vue.secours && vue.visibles && vue.lignes === (width <= 680 ? 2 : 1), JSON.stringify(vue));
  }
  await p.setViewportSize(taille);
  verifier("plus de « Flâner dans le camp » ; les noms restent lus (aria-label)", !r.boutons.some(b => b.id === "flaner") && r.boutons.every(b => b.label));
  /* (v536) le bouton du livre : rond et doré, un livre ouvert dessiné (plus de texte « RP ») */
  verifier("le bouton du livre (v536 : un livre ouvert dessiné)", r.rp && r.rp[0] === "rp", JSON.stringify(r.rp));
  const enc = await p.evaluate(() => { window.CAMP_SCENE.lireEncarts({ Encarts: { 1: { x: 0.4, y: 0.5, cote: 0.1, couche: 9, type: "perso" } } }); return window.CAMP_SCENE.encarts()[1].couche; });
  verifier("un encart posé sur une couche disparue (9) reste lisible", enc === 9 && !erreurs.length, erreurs.join(" | ").slice(0, 160));
  await p.click('[data-camp="rp"]');
  await p.waitForTimeout(2600);
  const apres = await p.evaluate(() => ({ ouvert: window.CAMP_SCENE.ouvert(), recit: window.__recit }));
  verifier("« RP » referme le camp et ouvre le récit en cours", !apres.ouvert && apres.recit === 1, JSON.stringify(apres));
});

titre("4. LES FEUILLES : LE BUG, ENTRAÎNEMENT, LE CLIC AU-DEHORS");
await section(async () => {
  await p.evaluate(() => window.CAMP_SCENE.ouvrir());
  await p.waitForTimeout(2600);
  // Les pages déjà posées dans le livre portent les classes du tourne-page (display: none) : c'était le bug.
  await p.evaluate(() => { window.GESTION_CAMP.classesPages(); window.GESTION_CAMP.pages().forEach(x => x.classList.add("stf__item", "--left", "--simple")); });
  await p.click('[data-camp="gestion"]');
  await p.waitForTimeout(1000);
  const r = await p.evaluate(() => {
    const f = [...document.querySelectorAll(".page-feuille-camp")];
    return { n: f.length, classes: f.map(x => x.className), affiche: f.map(x => getComputedStyle(x).display), h: f.map(x => Math.round(x.getBoundingClientRect().height)),
             retour: [...document.querySelectorAll("#feuilles-camp .retour-gestion")].map(x => getComputedStyle(x).display) };
  });
  verifier("les feuilles de la gestion se voient, même quand les pages du livre portent les classes du tourne-page",
    r.n === 2 && r.affiche.every(d => d === "block") && r.h.every(h => h > 300) && r.classes.every(c => !/stf__|--left|--simple/.test(c)), JSON.stringify(r));
  verifier("« ‹ Le camp » n'est plus sur les feuilles", r.retour.length > 0 && r.retour.every(d => d === "none"), JSON.stringify(r.retour));
  // Un clic hors des feuilles (sur la barre des boutons du camp, sous le voile) : elles redescendent, rien d'autre ne s'ouvre.
  const avantConseil = await p.evaluate(() => { window.__conseil = 0; window.CONSEIL = { ouvrir: () => { window.__conseil++; }, peutOuvrir: () => "" }; return true; });
  await p.mouse.click(120, 30);
  await p.waitForTimeout(900);
  const ferme = await p.evaluate(() => ({ feuilles: !!document.getElementById("feuilles-camp"), conseil: window.__conseil, camp: window.CAMP_SCENE.ouvert() }));
  /* (v536) Nico : « quand deux pages sont ouvertes, cliquer sur un autre bouton : les pages partent, les nouvelles arrivent ».
     Un bouton du camp touché, feuilles ouvertes : elles redescendent et le bouton s'ouvre (ici, le conseil). */
  verifier("(v536) un bouton du camp touché, feuilles ouvertes : elles redescendent, le bouton s'ouvre", avantConseil && !ferme.feuilles && ferme.conseil >= 1 && ferme.camp !== undefined, JSON.stringify(ferme));
  await p.click('[data-camp="entrainement"]');
  await p.waitForTimeout(1000);
  const e = await p.evaluate(() => {
    const el = document.getElementById("feuilles-camp");
    const pg = el ? [...el.querySelectorAll(".page-feuille-camp")] : [];
    return { quoi: el && el.dataset.quoi, titres: pg.map(x => (x.querySelector(".titre-page-fiche") || {}).textContent || ""), surFeuilles: window.GRIMOIRE_COMBATS.pages().every(x => x.closest("#feuilles-camp")),
             visibles: pg.map(x => getComputedStyle(x).display) };
  });
  verifier("Entraînement : deux feuilles avec les pages des combats du livre", e.quoi === "entrainement" && e.titres[0] === "Les combats" && e.surFeuilles && e.visibles.every(d => d === "block"), JSON.stringify(e));
  await p.click('.fermer-feuilles-camp');
  await p.waitForTimeout(900);
  const livre = await p.evaluate(() => ({ feuilles: !!document.getElementById("feuilles-camp"), auLivre: window.GRIMOIRE_COMBATS.pages().every(x => !x.closest("#feuilles-camp")) }));
  verifier("…la croix les range, les pages reviennent au livre", !livre.feuilles && livre.auLivre, JSON.stringify(livre));
  verifier("aucune erreur de page", !erreurs.length, erreurs.join(" | ").slice(0, 200));
});

titre("5. LES NUMÉROS DE VERSION");
await section(async () => {
  const h = lire("index.html");
  const n = (f) => Number((h.match(new RegExp(f.replace(/\./g, "\\.") + "\\?v=(\\d+)")) || [])[1] || 0);
  verifier("index.html : camp_scene 25, camp_feuilles 2, camp_scene.css 6, grimoire_combats 4, objets 29, missions_guilde 15, tache_en_cours 18",
    n("camp_scene.js") >= 25 && n("camp_feuilles.js") >= 2 && n("camp_scene.css") >= 6 && n("grimoire_combats.js") >= 4 && n("objets.js") >= 29 && n("missions_guilde.js") >= 15 && n("tache_en_cours.js") >= 18);
  // (v514) camp_pur.js et la version ont avancé depuis (corrections_v514) : au moins ceux-ci, la même partout.
  const vCp = (f) => Number((lire(f).match(/camp_pur\.js\?v=(\d+)"/) || [])[1] || 0);
  const fichiersCp = ["camp.js", "camp_avatars.js", "camp_scene.js", "conseil.js", "deplacement_camp.js", "expedition.js", "recrutement.js", "retour_camp.js", "tache_en_cours.js"];
  verifier("camp_pur.js : la même version (26 au moins) chez tous ses importeurs", vCp("camp.js") >= 26 && fichiersCp.every(f => vCp(f) === vCp("camp.js")));
  verifier("version 513 au moins", Number((lire("version.json").match(/"version": (\d+)/) || [])[1]) >= 513 && Number((lire("trace_combat.js").match(/VERSION_IVALIS = (\d+)/) || [])[1]) >= 513);
});

await b.close(); serveur.close();
console.log(echecs ? `\n❌ ${echecs} échec(s)` : "\n✅ Tous les contrôles passent.");
process.exit(echecs ? 1 : 0);
