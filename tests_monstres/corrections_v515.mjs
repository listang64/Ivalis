// v515 — LOT 3 : LE LIVRE. Plus de sommaire (le livre s'ouvre sur la carte du monde, le marque-page au globe y mène) ;
// la première page (fond du sommaire, sans cadre ni séparations ni son, le titre plus gros, les boutons à l'aquarelle ;
// en partie : Paramètres, Compte, Quitter sous le nom de la partie) ; le post-it du son ; « Quitter » en grand texte
// blanc ; le vocal en haut de l'écran ; le marque-page du déplacement plus à gauche ; le bouton du camp en haut à droite ;
// « Les membres du clan » au lieu des bulles ; les morts hors des fils invisibles.
// Lancer : node tests_monstres/corrections_v515.mjs   (CAPTURES=dossier pour des images)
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

titre("1. LA PREMIÈRE PAGE, HORS PARTIE");
await section(async () => {
  const r = await p.evaluate(() => {
    const g = document.getElementById("grimoire-page-1"), d = document.getElementById("grimoire-page-2");
    const e = [...d.querySelectorAll(".entree-accueil")];
    return { fondG: !!g.querySelector(".fond-sommaire.gauche"), fondD: !!d.querySelector(".fond-sommaire.droite"), fleurons: g.querySelectorAll(".fleuron").length + d.querySelectorAll(".fleuron").length,
      son: !!g.querySelector(".place-son, #reglages-son"), cadre: !!d.querySelector(".bordure-plume, .cadre-main"), journal: /Journal d'un aventurier/.test(d.textContent),
      titre: parseFloat(getComputedStyle(g.querySelector(".titre-ivalis")).fontSize), u: parseFloat(getComputedStyle(document.getElementById("grimoire-scene")).getPropertyValue("--u")),
      entrees: e.map(x => x.textContent.trim()), lavis: e.every(x => x.querySelector(".lavis")), souligne: e.some(x => /url\(/.test(getComputedStyle(x.querySelector("span")).backgroundImage) || x.querySelector(".numero-index")),
      police: getComputedStyle(e[0]).fontFamily, policeTitres: (() => { const h = document.createElement("h2"); const c = document.createElement("div"); c.className = "page-chapitre"; c.appendChild(h); document.body.appendChild(c); const f = getComputedStyle(h).fontFamily; c.remove(); return f; })() };
  });
  verifier("le fond de l'ancien sommaire sur la double page", r.fondG && r.fondD);
  verifier("plus de cadre dessiné, de séparations, de bloc du son, ni de « Journal d'un aventurier »", !r.cadre && !r.fleurons && !r.son && !r.journal, JSON.stringify(r).slice(0, 200));
  verifier("« Ivalis » plus gros (21 unités de page)", Math.abs(r.titre - 21 * r.u) < 1, `${r.titre} px`);
  verifier("les cinq boutons : la police du sommaire, une aquarelle, ni soulignage ni numéro",
    r.entrees.join("|") === "Nouvelle partie|Charger partie|Paramètres|Compte|Quitter" && r.lavis && !r.souligne && !/^Almendra/.test(r.police) && r.police === r.policeTitres, JSON.stringify(r.entrees) + " " + r.police);
  await cap("1-accueil");
});

titre("2. LE POST-IT DU SON ; QUITTER");
await section(async () => {
  const avant = await p.evaluate(() => { const s = document.getElementById("son-postit"); return { la: !!s && s.parentNode.id, reglages: !!(s && s.querySelector("#reglages-son")), ouvert: s && s.classList.contains("ouvert") }; });
  verifier("un post-it au haut-parleur sur l'écran du livre, les réglages du son dedans", avant.la === "ecran-grimoire" && avant.reglages && !avant.ouvert, JSON.stringify(avant));
  await p.click(".languette-son"); await p.waitForTimeout(700);
  const ouvert = await p.evaluate(() => { const f = document.querySelector(".feuille-son").getBoundingClientRect(); return { ouvert: document.getElementById("son-postit").classList.contains("ouvert"), haut: f.top, bas: f.bottom }; });
  verifier("touché : le post-it des réglages descend", ouvert.ouvert && ouvert.haut > -80 && ouvert.bas > 80, JSON.stringify(ouvert));   /* (v527) son bord haut au-delà de l'écran */
  await cap("2-son");
  await p.mouse.click(600, 700); await p.waitForTimeout(600);
  verifier("un toucher ailleurs le fait remonter", !(await p.evaluate(() => document.getElementById("son-postit").classList.contains("ouvert"))));
  await p.evaluate(() => document.getElementById("grimoire-btn-quitter").click()); await p.waitForTimeout(600);
  /* (v532) Les deux choix, tous deux proposés, en blanc gras avec un effet magique (corrections_v532). */
  const q = await p.evaluate(() => { const t = document.getElementById("grimoire-papier-quitter"), b = t.querySelector("#grimoire-quitter-jeu"), cs = getComputedStyle(b); return { sorti: t.classList.contains("sorti"), texte: [...t.querySelectorAll(".choix-quitter")].map(x => x.textContent.trim()).join("|"), couleur: cs.color, poids: cs.fontWeight, op: getComputedStyle(t).opacity }; });
  verifier("Quitter : « Quitter le jeu » en grand texte blanc, en gras, au milieu du livre", q.sorti && q.texte === "Quitter la partie|Quitter le jeu" && q.couleur === "rgb(255, 255, 255)" && Number(q.poids) >= 700, JSON.stringify(q));
  await cap("3-quitter");
  await p.mouse.click(300, 760); await p.waitForTimeout(700);
  const q2 = await p.evaluate(() => ({ sorti: document.getElementById("grimoire-papier-quitter").classList.contains("sorti"), quitter: window.__quitter }));
  verifier("…un clic ailleurs l'efface, sans quitter", !q2.sorti && q2.quitter === 0, JSON.stringify(q2));
  await p.evaluate(() => document.getElementById("grimoire-btn-quitter").click()); await p.waitForTimeout(500);
  await p.evaluate(() => document.getElementById("grimoire-quitter-jeu").click()); await p.waitForTimeout(300);
  verifier("…le texte touché quitte le jeu", (await p.evaluate(() => window.__quitter)) === 1);
});

titre("3. EN PARTIE : LA PREMIÈRE PAGE, LA CARTE DU MONDE, LE GLOBE");
await section(async () => {
  await p.evaluate(() => document.querySelector("#grimoire-btn-charger").click()); await p.waitForTimeout(900);
  await p.evaluate(() => document.querySelector('#grimoire-liste-parties [data-id="P1"]').click()); await p.waitForTimeout(150);
  await p.fill("#grimoire-mdp-partie", "sel");
  await p.evaluate(() => document.querySelector("#grimoire-valider-partie").click());
  await p.waitForTimeout(3500);
  const r = await p.evaluate(() => ({ etat: window.grimoireEtat(), carte: window.GRIMOIRE.PAGE_CARTE, sommaire: document.querySelectorAll(".entree-index, .entete-index").length,
    entrees: [...document.querySelectorAll("#grimoire-page-2 .entree-accueil")].map(x => x.textContent.trim()), nom: (document.getElementById("grimoire-nom-partie") || {}).textContent }));
  verifier("le livre chargé s'ouvre sur la carte du monde ; plus de sommaire", r.etat.enPartie && [r.carte, r.carte + 1].includes(r.etat.page) && r.sommaire === 0, JSON.stringify(r));
  verifier("la première page : Paramètres, Compte, Quitter, sous le nom de la partie", r.entrees.join("|") === "Paramètres|Compte|Quitter" && r.nom === "Les Lames d'Héra", JSON.stringify(r));
  await p.evaluate(() => window.grimoireAllerIndex && (window.GRIMOIRE.allerALaPage(1))); await p.waitForTimeout(1800);
  await cap("4-accueil-partie");
  const globe = await p.evaluate(() => { const m = document.getElementById("grimoire-marque-page"); return m ? { dessin: !!m.querySelector(".dessin-globe"), titre: m.title } : null; });   // (v546 : l'onglet « Carte » du bandeau)
  await p.evaluate(() => (document.getElementById("grimoire-marque-page") || document.querySelector('.onglet-livre[data-onglet="carte"]')).click()); await p.waitForTimeout(2200);
  const ici = await p.evaluate(() => window.grimoireEtat().page);
  verifier("le marque-page au globe (v546 : l'onglet « Carte ») mène à la carte du monde", (!globe || (globe.dessin && /carte du monde/.test(globe.titre))) && [5, 6].includes(ici), JSON.stringify(globe) + " page " + ici);
  await p.evaluate(() => document.getElementById("grimoire-btn-quitter").click()); await p.waitForTimeout(400);
  verifier("en partie, Quitter propose « Quitter la partie » (allumé) et « Quitter le jeu »", (await p.evaluate(() => { const b = document.getElementById("grimoire-quitter-partie"); return !b.disabled && document.getElementById("grimoire-papier-quitter").textContent.includes("Quitter le jeu"); })));
  await p.mouse.click(300, 760); await p.waitForTimeout(500);
});

titre("4. LE VOCAL EN HAUT, LE DÉPLACEMENT, LE CAMP, LES MEMBRES DU CLAN");
await section(async () => {
  await p.evaluate(() => {
    window.__docs = window.__docs || {};
    const camp = { Position: { Region: 7, x: 0.5, y: 0.5 }, Caisse: 10, Provisions: 20,
      Membres: { PNJ_THEMES_P1: { Type: "pnj", Nom: "Thémès" }, PNJ_ZOE: { Type: "pnj", Nom: "Zoé" }, PNJ_ARA: { Type: "pnj", Nom: "Ara" }, H1: { Type: "heros", Joueur: "J1" }, H2: { Type: "heros", Joueur: "J2" } } };
    window.__docs["Systeme_Parties/P1"] = { Camp: camp };
    window.PARTIE_DATA = window.__docs["Systeme_Parties/P1"];
    window.appliquerCampDeLaPartie(window.PARTIE_DATA);
    window.PERSOS_JOUEURS_PARTIE = [{ idPersonnage: "H1", idJoueur: "J1", prenom: "Thorin", statut: "Vivant", niveau: 3, classe: "Guerrier", urlCloudinary: "https://img/h1.png" },
                                    { idPersonnage: "H2", idJoueur: "J2", prenom: "Lyra", statut: "Vivant", niveau: 2, classe: "Rôdeur" }];
    ["ZOE", "ARA", "THEMES_P1"].forEach(n => { window.__docs["Monde_PNJ/PNJ_" + n] = { Nom_PNJ: n === "THEMES_P1" ? "Thémès" : n[0] + n.slice(1).toLowerCase(), Statut: "Vivant", Classe: n === "ARA" ? "Druide" : "", Niveau: 1 }; });
    window.__campOuvert = 0; window.CAMP_SCENE = { ...(window.CAMP_SCENE || {}), ouvrir: () => { window.__campOuvert++; } };
  });
  await p.waitForTimeout(1800);
  const r = await p.evaluate(() => {
    const v = document.getElementById("vocal-bord"), bc = document.getElementById("grimoire-bouton-camp"), mm = document.getElementById("grimoire-marque-marche");
    const rv = v && v.getBoundingClientRect(), rb = bc ? bc.getBoundingClientRect() : {};
    return { vocalParent: v && v.parentNode.id, vocalCentre: rv && (rv.left + rv.width / 2), vocalHaut: rv && rv.top, l: innerWidth,
      sansBouton: !bc, camp: !!bc && getComputedStyle(bc).display !== "none" && rb.right > innerWidth - 40 && rb.top < 40, bord: bc && getComputedStyle(bc).borderTopColor, fond: bc && getComputedStyle(bc).backgroundColor,
      marche: mm.style.left || getComputedStyle(mm).left, s: parseFloat(getComputedStyle(document.getElementById("grimoire-scene")).getPropertyValue("--s")) };
  });
  verifier("le vocal en haut de l'écran, au milieu du tiers gauche", r.vocalParent === "ecran-grimoire" && Math.abs(r.vocalCentre - r.l / 6) < 3 && r.vocalHaut <= 1, JSON.stringify(r));
  verifier("le marque-page du déplacement plus à gauche (1490 au lieu de 1636)", Math.abs(parseFloat(r.marche) - 1490 * r.s) < 2, `${r.marche} / s ${r.s}`);
  if (!r.sansBouton) verifier("le bouton du camp en haut à droite : contour doré, intérieur noir très transparent", r.camp && r.bord === "rgb(226, 180, 76)" && /rgba\(0, 0, 0, 0\.1/.test(r.fond), JSON.stringify(r));
  await p.evaluate(() => (document.getElementById("grimoire-bouton-camp") || document.querySelector('.onglet-livre[data-onglet="camp"]')).click()); await p.waitForTimeout(300);   // (v546 : l'onglet « Camp »)
  verifier("…il ouvre le camp", (await p.evaluate(() => window.__campOuvert)) === 1);
  await cap("5-partie-carte");
  await p.evaluate(() => (document.getElementById("grimoire-marque-heros") || document.querySelector('.onglet-livre[data-onglet="personnages"]')).click()); await p.waitForTimeout(2600);
  const m = await p.evaluate(() => {
    const g = document.getElementById("grimoire-membres-g"), d = document.getElementById("grimoire-membres-d"), et = window.grimoireEtat(), i = window.GRIMOIRE.indexDe(g);
    const ids = (el) => [...el.querySelectorAll(".liste-clan .ligne-clan")].map(x => x.textContent.replace(/\s+/g, " ").trim());
    return { ici: [i, i + 1].includes(et.page), titre: g && g.querySelector(".titre-page-fiche").textContent, gauche: ids(g), droite: ids(d), bulles: !!document.getElementById("bulles-mes-personnages"),
             narrateur: !!d.querySelector(".place-narrateur-clan"), rond: getComputedStyle(g.querySelector(".portrait-clan")).borderRadius };
  });
  verifier("le marque-page violet : la double page « Les membres du clan » (plus de bulles)", m.ici && m.titre === "Les membres du clan" && !m.bulles, JSON.stringify(m));
  verifier("…les personnages des joueurs, puis les PNJ jouables (alphabétiques), « nom — classe — niv. »",
    [...m.gauche].sort().join("|") === "Lyra — Rôdeur — niv. 2|Thorin — Guerrier — niv. 3" /* (v522) rangés par joueur */ && m.droite.slice(0, 2).join("|") === "Ara — Druide — niv. 1|Zoe — sans classe — niv. 1", JSON.stringify(m));
  // (v557) Nico : « plutôt que les bulles, l'avatar sans fond sur toute la hauteur de l'encart » (corrections_v557).
  verifier("…le narrateur à sa place à lui ; v557 : des avatars sans rond", m.narrateur && /Thémès/.test(m.droite[2] || "") && m.rond !== "50%", JSON.stringify(m.droite));
  await cap("6-membres");
  const fiche = await p.evaluate(async () => { window.__fiche = null; window.GRIMOIRE_FICHES.ouvrir = (id) => { window.__fiche = id; }; document.querySelector('#grimoire-membres-g [data-id="H1"].ligne-clan').click(); await new Promise(r => setTimeout(r, 300)); return window.__fiche; });
  verifier("…un clic ouvre sa fiche", fiche === "H1", String(fiche));
});

titre("5. LES FILS INVISIBLES SANS LES MORTS ; LES VERSIONS");
await section(async () => {
  const r = await p.evaluate(() => window.GRIMOIRE_LIENS.sansLesMorts({ ames: { A: { statut: "vivant" }, B: { statut: "mort" }, C: {} }, liens: { "A>B": { de: "A", vers: "B" }, "A>C": { de: "A", vers: "C" }, "B>C": { de: "B", vers: "C" } } }));
  verifier("un mort quitte les fils invisibles, avec ses fils", Object.keys(r.ames).join() === "A,C" && Object.keys(r.liens).join() === "A>C", JSON.stringify(r));
  const h = lire("index.html");
  verifier("mes_personnages.js retiré ; grimoire_membres.js et son_postit.js chargés", !/mes_personnages\.js/.test(h) && !fs.existsSync(path.join(RACINE, "mes_personnages.js")) && /grimoire_membres\.js\?v=\d+/.test(h) && /son_postit\.js\?v=1/.test(h) && /son_postit\.css\?v=\d+/.test(h));   // (v519) son_postit.css a monté
  verifier("version 515 au moins", Number((lire("version.json").match(/"version": (\d+)/) || [])[1]) >= 515 && Number((lire("trace_combat.js").match(/VERSION_IVALIS = (\d+)/) || [])[1]) >= 515);
  verifier("aucune erreur de page", !erreurs.length, erreurs.join(" | ").slice(0, 300));
});

await b.close(); serveur.close();
console.log(echecs ? `\n❌ ${echecs} échec(s)` : "\n✅ Tous les contrôles passent.");
process.exit(echecs ? 1 : 0);
