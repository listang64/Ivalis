// v520 — L'INTERFACE : le bouton DEV rouge en bas à droite ; la première page d'une partie (le nom du groupe en haut,
// souligné, un fleuron dessous) ; le post-it du son plus petit ; le papier du vocal qui dépasse du haut, moins haut, ses
// boutons à la verticale à gauche des noms ; plus de « Missions réussies » sur la fiche ; les feuilles du camp plus
// grandes sur un écran 4K.
// Lancer : node tests_monstres/corrections_v520.mjs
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


titre("1. LE BOUTON DEV ROUGE EN BAS À DROITE ; LE POST-IT DU SON PLUS PETIT");
await section(async () => {
  const r = await p.evaluate(() => {
    const m = document.querySelector("#menu-navigation-bas.nav-livre"), b = document.getElementById("btn-regions-dev"), rb = b.getBoundingClientRect();
    b.click();
    const pop = document.getElementById("popup-regions-dev"), rp = pop.getBoundingClientRect(), vu = getComputedStyle(pop).display !== "none";
    b.click();
    const l = document.querySelector(".languette-son").getBoundingClientRect();
    return { bas: innerHeight - rb.bottom, droite: innerWidth - rb.right, haut: rb.top, vu, popBas: rp.bottom, popHaut: rp.top, boutonHaut: rb.top, son: [Math.round(l.width), Math.round(l.height)] };
  });
  verifier("le bouton DEV rouge (régions) en bas à droite de l'écran", Math.abs(r.bas - 15) < 2 && Math.abs(r.droite - 15) < 2, JSON.stringify(r));
  verifier("…sa fenêtre s'ouvre vers le haut, dans l'écran", r.vu && r.popBas <= r.boutonHaut && r.popHaut >= 0, JSON.stringify(r));
  verifier("le bout de papier du haut-parleur plus petit (44 × 48 au lieu de 52 × 58)", r.son[0] <= 46 && r.son[1] <= 50, JSON.stringify(r.son));
});

titre("2. EN PARTIE : LE NOM DU GROUPE EN HAUT DE LA PREMIÈRE PAGE");
await section(async () => {
  await p.evaluate(() => document.querySelector("#grimoire-btn-charger").click()); await p.waitForTimeout(900);
  await p.evaluate(() => document.querySelector('#grimoire-liste-parties [data-id="P1"]').click()); await p.waitForTimeout(150);
  await p.fill("#grimoire-mdp-partie", "sel");
  await p.evaluate(() => document.querySelector("#grimoire-valider-partie").click());
  await p.waitForTimeout(3500);
  await p.evaluate(() => window.GRIMOIRE.allerALaPage(1)); await p.waitForTimeout(1800);
  const r = await p.evaluate(() => {
    const n = document.getElementById("grimoire-nom-partie"), e = n && n.closest(".entete-partie-accueil"), f = e && e.querySelector(".fleuron-accueil");
    const premiere = document.querySelector("#grimoire-page-2 .entree-accueil"), page = document.getElementById("grimoire-page-2").getBoundingClientRect();
    const rn = n.getBoundingClientRect(), rf = f ? f.getBoundingClientRect() : null, re = premiere.getBoundingClientRect();
    return { nom: n.textContent, souligne: getComputedStyle(n).textDecorationLine, fleuron: !!f, sousLeNom: rf && rf.top >= rn.bottom - 1,
      haut: Math.round(rn.top - page.top), hPage: Math.round(page.height), ecart: rf && Math.round(re.top - rf.bottom) };
  });
  verifier("le nom du groupe, souligné, un fleuron dessous", r.nom === "Les Lames d'Héra" && /underline/.test(r.souligne) && r.fleuron && r.sousLeNom, JSON.stringify(r));
  verifier("…en haut de la page, détaché des boutons", r.haut < r.hPage * 0.2 && r.ecart > 40, JSON.stringify(r));
  await cap("v520-premiere-page");
});

titre("3. LE PAPIER DU VOCAL");
await section(async () => {
  await p.evaluate(() => {
    window.__docs = window.__docs || {};
    window.__docs["Systeme_Parties/P1"] = { Camp: { Position: { Region: 7, x: 0.5, y: 0.5 }, Caisse: 10, Provisions: 20, Membres: { H1: { Type: "heros", Joueur: "J1" }, H2: { Type: "heros", Joueur: "J2" } } } };
    window.PARTIE_DATA = window.__docs["Systeme_Parties/P1"];
    window.PERSOS_JOUEURS_PARTIE = [{ idPersonnage: "H1", idJoueur: "J1", prenom: "Thorin", statut: "Vivant", niveau: 3 }, { idPersonnage: "H2", idJoueur: "J2", prenom: "Lyra", statut: "Vivant", niveau: 2 }];
  });
  await p.waitForTimeout(1500);
  const r = await p.evaluate(() => {
    const pv = document.getElementById("papier-vocal"), f = pv && pv.querySelector(".feuille-vocal"), a = document.getElementById("vocal-actions"), j = document.getElementById("vocal-joueurs");
    pv.classList.add("sortie");
    return new Promise(ok => setTimeout(() => {
      const rp = pv.getBoundingClientRect(), ra = a.getBoundingClientRect(), rj = j.getBoundingClientRect();
      ok({ haut: Math.round(rp.top), h: Math.round(rp.height), ligne: getComputedStyle(f).flexDirection, colonne: getComputedStyle(a).flexDirection, aGauche: ra.right <= rj.left + 1,
           rejoindre: !!a.querySelector(".rejoindre") });
    }, 900));
  });
  verifier("le papier sorti dépasse du haut de l'écran (son bord haut caché)", r.haut <= -30, JSON.stringify(r));
  verifier("Rejoindre à la verticale, à gauche des noms ; le papier moins haut", r.ligne === "row" && r.colonne === "column" && r.aGauche && r.rejoindre, JSON.stringify(r));
  await cap("v520-vocal");
});

titre("4. LA FICHE SANS « MISSIONS RÉUSSIES » ; LES FEUILLES DU CAMP SUR UN 4K");
await section(async () => {
  const f = lire("grimoire_fiches.js");
  verifier("plus de « Missions réussies » sur la fiche", !/Missions réussies :|htmlMissionsReussies/.test(f) && !/missions-reussies/.test(lire("grimoire_mission.css")));
  const src = lire("camp_feuilles.js").match(/function largeurFeuille\(\) \{[\s\S]*?\n\}/)[0];
  const largeur = (w, h) => new Function("window", src + "; return largeurFeuille();")({ innerWidth: w, innerHeight: h });
  const avant = (w, h) => Math.max(280, Math.round(Math.min(w * 0.46, h * 0.86 * 0.76, 640)));
  const r = { ipad: largeur(1366, 1024), pc: largeur(1920, 950), k4: largeur(3840, 2160), k4z: largeur(2560, 1440) };
  verifier("feuilles du camp : iPad et PC 1080p inchangés, plus grandes sur un 4K (1080 px à 100 %, 720 px à 150 %, au lieu de 640)",
    r.ipad === avant(1366, 1024) && r.pc === avant(1920, 950) && r.k4 === 1080 && r.k4z === 720 && avant(3840, 2160) === 640, JSON.stringify(r));
});
verifier("aucune erreur de page", !erreurs.length, erreurs.join(" | ").slice(0, 300));

await b.close(); serveur.close();
console.log(echecs ? `\n❌ ${echecs} échec(s)` : "\n✅ Tous les contrôles passent.");
process.exit(echecs ? 1 : 0);
