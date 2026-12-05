// v535 — LA REFONTE DU MENU SON : un bouton rond doré en haut à gauche (le style du bouton du camp) ; touché, il part
// vers le haut et le bandeau du son descend (l'image de Nico) : à gauche le vocal (casque, micro, les joueurs en or et
// leur haut-parleur, le filet d'or au laurier), à droite le cadre doré des trois volumes ; le haut-parleur d'un joueur
// ouvre sa réglette.
// Lancer : node tests_monstres/corrections_v535.mjs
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
const b = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] });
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





titre("1. LE BOUTON ROND EN HAUT À GAUCHE (LE STYLE DU BOUTON DU CAMP) ; PLUS DE POST-IT");
await section(async () => {
  if (!(await p.evaluate(() => !!document.getElementById("bouton-son-rond")))) return;   // (v546 : le haut-parleur du bandeau du menu, corrections_v546)
  const r = await p.evaluate(() => { const b = document.getElementById("bouton-son-rond"), rb = b.getBoundingClientRect(), cs = getComputedStyle(b);
    return { l: Math.round(rb.left), t: Math.round(rb.top), w: Math.round(rb.width), h: Math.round(rb.height), rond: cs.borderRadius, bord: cs.borderTopColor, svg: !!b.querySelector("svg"),
      postit: !!document.querySelector(".son-postit, .languette-son, .feuille-son") }; });
  verifier("un bouton rond doré de 58 px, dans le coin en haut à gauche, un haut-parleur dedans", r.l <= 20 && r.t <= 20 && r.w === 58 && r.h === 58 && r.rond === "50%" && r.bord === "rgb(226, 180, 76)" && r.svg, JSON.stringify(r));
  verifier("plus de petit post-it du son", !r.postit, JSON.stringify(r));
});

titre("2. TOUCHÉ : IL PART VERS LE HAUT, LE BANDEAU DESCEND ; LE CADRE DORÉ DES VOLUMES");
await section(async () => {
  const rond = await p.evaluate(() => !!document.getElementById("bouton-son-rond"));   // (v546 : sinon le haut-parleur du bandeau du menu)
  await p.click("#bouton-son-rond, #menu-livre-son"); await p.waitForTimeout(900);
  const r = await p.evaluate(() => {
    const b = document.getElementById("bouton-son-rond") || document.getElementById("menu-livre-son"), d = document.getElementById("bandeau-son"), rd = d.getBoundingClientRect(), rb = b.getBoundingClientRect();
    const lignes = [...d.querySelectorAll(".bandeau-son-reglages .ligne-volume")].map(l => [l.querySelector("label").textContent.trim(), !!l.querySelector(".icone-volume svg"), l.querySelector(".pct-volume").textContent.trim(), l.querySelector("input").style.getPropertyValue("--pct")]);
    const cadre = d.querySelector(".reglages-son").getBoundingClientRect();
    return { parti: b.classList.contains("parti"), boutonBas: Math.round(rb.bottom), op: getComputedStyle(b).opacity, ouvert: d.classList.contains("ouvert"), haut: Math.round(rd.top), large: Math.round(rd.width), vw: innerWidth,
      fond: getComputedStyle(d).backgroundImage.slice(0, 40), lignes, cadreDroite: Math.round(innerWidth - cadre.right), cadreBord: getComputedStyle(d.querySelector(".reglages-son")).borderTopColor };
  });
  if (rond) verifier("le bouton rond est parti vers le haut (hors de l'écran, effacé)", r.parti && r.boutonBas <= 0 && Number(r.op) === 0, JSON.stringify(r));
  verifier("le bandeau couvre le haut de l'écran, d'un bord à l'autre, en dégradé sombre", r.ouvert && (r.haut === 0 || !rond) && r.large === r.vw && /linear-gradient/.test(r.fond), JSON.stringify(r));
  verifier("à droite, le cadre doré : Volume général, Interface, Musique (dans cet ordre), chacun son icône et son %",
    JSON.stringify(r.lignes.map(x => x[0])) === '["Volume général","Interface","Musique"]' && r.lignes.every(x => x[1] && /^\d+ %$/.test(x[2])) && r.cadreDroite < 40 && /rgba\(214, 160, 62/.test(r.cadreBord), JSON.stringify(r.lignes));
  verifier("…la barre dorée remplie jusqu'au curseur (--pct = sa valeur)", r.lignes.every(x => x[3] === x[2].replace(" ", "")), JSON.stringify(r.lignes.map(x => [x[2], x[3]])));
  const m = await p.evaluate(() => { const i = document.getElementById("vol-musique"); i.value = "0.42"; i.dispatchEvent(new Event("input", { bubbles: true })); return [document.getElementById("pct-vol-musique").textContent, i.style.getPropertyValue("--pct")]; });
  verifier("la musique réglée à 42 % : le chiffre et la barre suivent", m[0] === "42 %" && m[1] === "42%", JSON.stringify(m));
  await cap("v535-bandeau-accueil");
  await p.mouse.click(600, 600); await p.waitForTimeout(900);
  const f = await p.evaluate(() => { const b = document.getElementById("bouton-son-rond") || document.getElementById("menu-livre-son"); return { ouvert: document.getElementById("bandeau-son").classList.contains("ouvert"), parti: b.classList.contains("parti"), haut: Math.round(b.getBoundingClientRect().top) }; });
  verifier("un toucher ailleurs : le bandeau remonte, le bouton rond redescend", !f.ouvert && !f.parti && f.haut >= 0, JSON.stringify(f));
});

titre("3. EN PARTIE : LE VOCAL À GAUCHE DU BANDEAU (LES JOUEURS, LEURS HAUT-PARLEURS, LE FILET AU LAURIER)");
await section(async () => {
  await p.evaluate(() => document.querySelector("#grimoire-btn-charger").click()); await p.waitForTimeout(900);
  await p.evaluate(() => document.querySelector('#grimoire-liste-parties [data-id="P1"]').click()); await p.waitForTimeout(150);
  await p.fill("#grimoire-mdp-partie", "sel");
  await p.evaluate(() => document.querySelector("#grimoire-valider-partie").click());
  await p.waitForTimeout(3500);
  await p.evaluate(() => {
    window.nomDuJoueurLivre = (j) => ({ J1: "Nico", J2: "Ben", J3: "Adrien" })[j] || "";
    window.COMPTE_JOUEUR = { nom: "Nico" };
    window.PERSOS_JOUEURS_PARTIE = [{ idPersonnage: "H1", idJoueur: "J1", prenom: "Thorin", statut: "Vivant" }, { idPersonnage: "H2", idJoueur: "J2", prenom: "Lyra", statut: "Vivant" }, { idPersonnage: "H3", idJoueur: "J3", prenom: "Gorm", statut: "Vivant" }];
  });
  await p.waitForTimeout(5500);
  await p.click("#bouton-son-rond, #menu-livre-son"); await p.waitForTimeout(900);
  const r = await p.evaluate(() => {
    const z = document.getElementById("bandeau-vocal"), vb = document.getElementById("vocal-bandeau");
    return { dans: !!(vb && z.contains(vb)), ancien: !!document.querySelector(".papier-vocal, .vocal-bord"),
      noms: [...vb.querySelectorAll(".vocal-joueur .nom-vocal")].map(x => x.textContent.trim()), hp: [...vb.querySelectorAll(".vocal-joueur")].map(li => !!li.querySelector(".reglage-voix-bouton svg")),
      rejoindre: !!vb.querySelector("#vocal-actions .rejoindre"), laurier: !!vb.querySelector("svg.vocal-ornement .laurier"), pointes: !!vb.querySelector("svg.vocal-ornement .pointe"),
      couleur: getComputedStyle(vb.querySelector(".nom-vocal")).color, sep: getComputedStyle(vb.querySelectorAll(".vocal-joueur")[1], "::before").width };
  });
  verifier("le vocal est posé dans le bandeau (plus de papier)", r.dans && !r.ancien, JSON.stringify(r));
  verifier("les joueurs en or (Nico, Ben, Adrien), séparés par un trait d'or ; un haut-parleur à côté des autres joueurs", JSON.stringify(r.noms) === '["Nico","Ben","Adrien"]' && JSON.stringify(r.hp) === "[false,true,true]" && r.couleur === "rgb(227, 176, 76)" && r.sep === "1.5px", JSON.stringify(r));
  verifier("dessous, le filet d'or qui pointe vers un laurier ; pas encore rejoint : « Rejoindre »", r.laurier && r.pointes && r.rejoindre, JSON.stringify(r));
});

titre("4. LE HAUT-PARLEUR D'UN JOUEUR : SA RÉGLETTE");
await section(async () => {
  await p.evaluate(() => document.querySelector('.vocal-joueur[data-joueur="J2"] .reglage-voix-bouton').click()); await p.waitForTimeout(600);
  const r = await p.evaluate(() => { const li = document.querySelector('.vocal-joueur[data-joueur="J2"]'), rg = li.querySelector(".reglage-voix"), rr = rg.getBoundingClientRect(), rn = li.querySelector(".nom-vocal").getBoundingClientRect();
    return { ouvert: rg.classList.contains("ouvert"), op: getComputedStyle(rg).opacity, dessous: rr.top >= rn.bottom - 2, cadre: getComputedStyle(rg).borderTopColor, valeur: rg.querySelector(".valeur-voix").textContent }; });
  verifier("touché : une réglette dans un petit cadre doré, sous son nom", r.ouvert && Number(r.op) === 1 && r.dessous && /rgba\(214, 160, 62/.test(r.cadre) && r.valeur === "100 %", JSON.stringify(r));
  const v = await p.evaluate(() => { const t = document.querySelector('.vocal-joueur[data-joueur="J2"] .tirette-voix'); t.value = "60"; t.dispatchEvent(new Event("input", { bubbles: true }));
    return { vol: window.GRIMOIRE_VOCAL.etat().volumesVoix.J2, txt: t.parentNode.querySelector(".valeur-voix").textContent, pct: t.style.getPropertyValue("--pct") }; });
  verifier("…réglée à 60 % : son volume, le chiffre et la barre dorée suivent", v.vol === 0.6 && v.txt === "60 %" && v.pct === "40.0%", JSON.stringify(v));
  await cap("v535-reglette");
  await p.evaluate(() => document.querySelector('.vocal-joueur[data-joueur="J3"] .reglage-voix-bouton').click()); await p.waitForTimeout(500);
  const u = await p.evaluate(() => [...document.querySelectorAll(".reglage-voix.ouvert")].map(x => x.closest(".vocal-joueur").dataset.joueur));
  verifier("une seule réglette à la fois", JSON.stringify(u) === '["J3"]', JSON.stringify(u));
});

titre("5. REJOINT : LE CASQUE, UN TRAIT D'OR, LE MICRO ; « QUITTER LE VOCAL » DISCRET SOUS LE FILET");
await section(async () => {
  await p.evaluate(async () => { await window.GRIMOIRE_VOCAL.rejoindre(); }); await p.waitForTimeout(1500);
  const r = await p.evaluate(() => { const a = document.getElementById("vocal-actions");
    return { ordre: [...a.children].map(x => x.dataset.vocal || (x.classList.contains("separateur-vocal") ? "|" : "?")), quitter: (document.querySelector("#vocal-fin .partir") || {}).textContent || "",
      sousFilet: (() => { const q = document.querySelector("#vocal-fin .partir"), o = document.querySelector(".vocal-ornement"); return !!(q && o && q.getBoundingClientRect().top >= o.getBoundingClientRect().bottom - 2); })(),
      or: getComputedStyle(a.querySelector(".icone-vocal path")).stroke, rejoint: window.GRIMOIRE_VOCAL.etat().rejoint }; });
  verifier("comme l'image : le casque, un trait d'or, le micro, avant les joueurs", r.rejoint && JSON.stringify(r.ordre) === '["casque","|","micro"]' && r.or === "rgb(227, 176, 76)", JSON.stringify(r));
  verifier("« Quitter le vocal » sous le filet d'or", r.quitter === "Quitter le vocal" && r.sousFilet, JSON.stringify(r));
  await cap("v535-rejoint");
});
verifier("aucune erreur de page", !erreurs.length, erreurs.join(" | ").slice(0, 300));
await b.close(); serveur.close();
console.log(echecs ? `\n❌ ${echecs} échec(s)` : "\n✅ Tous les contrôles passent.");
process.exit(echecs ? 1 : 0);
