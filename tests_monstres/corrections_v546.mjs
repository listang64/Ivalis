// v546 — LE BANDEAU DU MENU, EN HAUT DE L'ÉCRAN DU LIVRE.
// Nico : « tu vas me créer un bandeau menu en haut de l'écran qui s'adapte à toutes les tailles d'écran, comme
// l'image que je te donne. Pour les onglets : Sommaire / Carte / Récit / Camp / Tâches / Personnages / Glossaire
// (le glossaire n'est pour l'instant rattaché à rien). Vire les marque-pages en tissu. Dans le bandeau, à la place
// de la roue crantée, un haut-parleur pour ouvrir les réglages du son et du chat. Vire aussi les boutons dorés du
// camp et du son qu'on avait mis aux coins. »
// (Le marque-page de parchemin de la marche reste : c'est le seul geste du voyage, ce n'est pas un tissu.)
//
// Ce banc joue la vraie page (index.html) dans Chromium.
// Lancer : node tests_monstres/corrections_v546.mjs   (CAPTURES=/un/dossier pour garder les images)
import fs from 'fs';
import http from 'http';
import path from 'path';

const RACINE = process.env.IVALIS_RACINE || '/home/user/Ivalis';
let echecs = 0;
const verifier = (l, c, d = "") => { if (!c) echecs++; console.log(`  ${l.padEnd(84)} ${c ? "OK" : "ÉCHEC"} ${d}`); };
const titre = (t) => console.log("\n" + t);
const section = async (corps) => { try { await corps(); } catch (e) { verifier("la section a pu tourner", false, String(e && e.message || e).slice(0, 200)); } };
const lire = (f) => { try { return fs.readFileSync(path.join(RACINE, f), 'utf-8'); } catch (e) { return ""; } };

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json' };
const serveur = http.createServer((req, res) => {
  const chemin = path.join(RACINE, decodeURIComponent(req.url.split('?')[0]));
  if (!chemin.startsWith(RACINE) || !fs.existsSync(chemin) || fs.statSync(chemin).isDirectory()) { res.writeHead(404); res.end('non trouvé'); return; }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(chemin)] || 'text/plain' }); res.end(fs.readFileSync(chemin));
});
await new Promise(r => serveur.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${serveur.address().port}`;
const FAUX_APP = `export const initializeApp = () => ({}); export const getApp = () => ({});`;
// Firestore en mémoire : window.__docs { "Col/id": data } ; les écritures et les effacements y sont notés.
const FAUX_FIRESTORE = `
  export const initializeFirestore = () => ({}); export const getFirestore = () => ({});
  export const doc = (_db, ...s) => ({ chemin: s.join("/"), id: s[s.length - 1] });
  export const collection = (_db, ...c) => ({ col: c.join("/") });
  const docs = () => (window.__docs = window.__docs || {});
  const instantane = (chemin) => { const d = docs()[chemin]; return { id: chemin.split("/").pop(), exists: () => !!d, data: () => d ? JSON.parse(JSON.stringify(d)) : undefined }; };
  export const getDoc = async (ref) => instantane(ref.chemin);
  export const getDocs = async (q) => {
    const col = (q && (q.col || (q.a && q.a[0] && q.a[0].col))) || "";
    if (window.__echecLecture && col === window.__echecLecture) throw new Error("hors ligne");
    const liste = Object.keys(docs()).filter(c => c.startsWith(col + "/") && !c.slice(col.length + 1).includes("/")).map(instantane);
    return { docs: liste, empty: !liste.length, size: liste.length, forEach: (f) => liste.forEach(f) };
  };
  export const setDoc = async (ref, data) => { (window.__ecrits = window.__ecrits || []).push({ chemin: ref.chemin, data: JSON.parse(JSON.stringify(data)) }); docs()[ref.chemin] = JSON.parse(JSON.stringify(data)); };
  export const updateDoc = async (ref, data) => { docs()[ref.chemin] = Object.assign(docs()[ref.chemin] || {}, data); };
  export const deleteDoc = async (ref) => { (window.__effaces = window.__effaces || []).push(ref.chemin); delete docs()[ref.chemin]; };
  export const addDoc = async () => ({ id: "n" });
  export const deleteField = () => "x"; export class FieldPath { constructor(...s){this.s=s;} }
  export const arrayUnion = (...v) => v; export const arrayRemove = (...v) => v;
  export const increment = (n) => n; export const serverTimestamp = () => Date.now();
  export const onSnapshot = () => () => {};
  export const query = (...a) => ({ a, col: a[0] && a[0].col });
  export const where = (...a) => ({a}); export const orderBy = (...a) => ({a});
  export const limit = (...a) => ({a}); export const startAfter = (...a) => ({a}); export const documentId = () => "__id__";
  export const writeBatch = () => ({ update(){}, set(){}, delete(){}, commit: async()=>{} });
  export const runTransaction = async (_d, fn) => fn({ get: async()=>({exists:()=>true,data:()=>({})}), update(){}, set(){} });
  export const Timestamp = { now: () => Date.now() };
`;

const { chromium } = await import('/opt/node22/lib/node_modules/playwright/index.mjs');
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1194, height: 834 } });
const CAPTURES = process.env.CAPTURES || "";
await p.route('**', r => r.request().url().startsWith(base) || (CAPTURES && /res\.cloudinary\.com|fonts\.(googleapis|gstatic)\.com/.test(r.request().url())) ? r.continue() : r.abort());
await p.route('**/firebase-app.js', r => r.fulfill({ contentType: 'text/javascript', headers: {'Access-Control-Allow-Origin':'*'}, body: FAUX_APP }));
await p.route('**/firebase-firestore.js', r => r.fulfill({ contentType: 'text/javascript', headers: {'Access-Control-Allow-Origin':'*'}, body: FAUX_FIRESTORE }));
await p.route('**/firebase-auth.js', r => r.fulfill({ contentType: 'text/javascript', headers: {'Access-Control-Allow-Origin':'*'},
  body: `export const getAuth = () => ({}); export const onAuthStateChanged = () => () => {}; export const signOut = async () => {};
         export const signInWithEmailAndPassword = async () => ({}); export const createUserWithEmailAndPassword = async () => ({});
         export const sendPasswordResetEmail = async () => {}; export const setPersistence = async () => {}; export const browserLocalPersistence = {};
         export const GoogleAuthProvider = class {}; export const signInWithPopup = async () => ({}); export const sendEmailVerification = async () => {};` }));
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

// (v563) Nico : « tu vas rajouter dans le bandeau menu haut un bouton Lieux » (corrections_v563).
const ONGLETS = "Sommaire|Carte|Lieux|Récit|Camp|Tâches|Personnages|Glossaire";
const etat = () => p.evaluate(() => {
  const menu = document.getElementById("menu-livre"), r = menu && menu.getBoundingClientRect();
  const onglets = menu ? [...menu.querySelectorAll(".onglet-livre")] : [];
  const scene = document.getElementById("grimoire-scene"), livre = document.querySelector("#ecran-grimoire .grimoire-livre");
  return { menu: !!menu, haut: r && r.top, bas: r && r.bottom, gauche: r && r.left, droite: r && r.right, vw: innerWidth,
    defile: document.documentElement.scrollWidth > innerWidth,
    noms: onglets.map(b => b.textContent.trim()).join("|"), actions: onglets.map(b => b.dataset.action).join("|"),
    allumes: onglets.filter(b => !b.disabled).map(b => b.dataset.onglet).join("|"),
    actif: onglets.filter(b => b.classList.contains("actif")).map(b => b.dataset.onglet).join("|"),
    hautLivre: livre ? livre.getBoundingClientRect().top : NaN, page: window.GRIMOIRE_PAGEFLIP ? window.GRIMOIRE_PAGEFLIP.getCurrentPageIndex() : -1,
    police: onglets[0] ? parseFloat(getComputedStyle(onglets[0]).fontSize) : 0,
    rangee: (() => { const o = menu && menu.querySelector(".menu-livre-onglets"); return o ? { sw: o.scrollWidth, cw: o.clientWidth } : null; })() };
});

titre("1. LE BANDEAU : SEPT ONGLETS ET LE HAUT-PARLEUR, EN HAUT DE L'ÉCRAN");
await section(async () => {
  const r = await etat();
  verifier("le bandeau est là, collé en haut, sur toute la largeur", r.menu && Math.abs(r.haut) < 1 && Math.abs(r.gauche) < 1 && Math.abs(r.droite - r.vw) < 1, JSON.stringify(r).slice(0, 160));
  verifier("les onglets, dans l'ordre : " + ONGLETS, r.noms === ONGLETS, r.noms);
  verifier("chacun ouvre sa double page (sommaire, carte, récit, camp, mission, membres ; le glossaire rien)",
    r.actions === "marque-menu|marque-page|marque-lieux|marque-recit|camp-livre|marque-mission|marque-heros|glossaire", r.actions);
  const hp = await p.evaluate(() => { const b = document.getElementById("menu-livre-son"), n = b && b.nextElementSibling; return b && { action: b.dataset.action, svg: !!b.querySelector("svg"), dernier: !!n && n.classList.contains("menu-livre-coin") && n === b.parentNode.lastElementChild }; });
  verifier("à droite, le haut-parleur (pas de roue crantée, pas d'enveloppe)", hp && hp.action === "son-livre" && hp.svg && hp.dernier, JSON.stringify(hp));
  const deco = await p.evaluate(() => { const m = document.getElementById("menu-livre"), c = [...m.querySelectorAll(".menu-livre-coin")];
    return { fond: getComputedStyle(m).backgroundImage, coins: c.map(x => [x === m.firstElementChild || x === m.lastElementChild, x.querySelectorAll(".coin-or path").length, Math.round(x.getBoundingClientRect().width)]),
             usure: !!document.querySelector("#usure-menu-livre feTurbulence"), ids: document.querySelectorAll("#or-menu-livre").length };
  });
  verifier("la planche de bois : la texture veinée, dorures usées (bandeau_bois.webp)", /bandeau_bois\.webp/.test(deco.fond), deco.fond.slice(0, 120));
  verifier("aux deux coins, un méandre grec doré, un peu usé (un seul jeu de définitions)", deco.coins.length === 2 && deco.coins.every(c => c[0] && c[1] === 1 && c[2] > 30 && c[2] < 80) && deco.usure && deco.ids === 1, JSON.stringify(deco.coins));
  verifier("le livre est posé sous le bandeau", r.hautLivre >= r.bas - 1, `livre ${Math.round(r.hautLivre)} / bandeau ${Math.round(r.bas)}`);
  await cap("1-hors-partie");
});

titre("2. PLUS DE MARQUE-PAGES EN TISSU, PLUS DE BOUTONS DORÉS AUX COINS");
await section(async () => {
  const r = await p.evaluate(() => ({
    tissus: ["grimoire-marque-page", "grimoire-marque-recit", "grimoire-marque-mission", "grimoire-marque-menu", "grimoire-marque-heros"].filter(id => document.getElementById(id)),
    camp: !!document.getElementById("grimoire-bouton-camp"), son: !!document.getElementById("bouton-son-rond"),
    marche: !!document.getElementById("grimoire-marque-marche"), bandeauSon: !!document.getElementById("bandeau-son") }));
  verifier("aucun des cinq marque-pages en tissu", r.tissus.length === 0, r.tissus.join(","));
  verifier("ni le bouton doré du camp ni le bouton rond du son", !r.camp && !r.son);
  verifier("(v563) plus de marque-page de parchemin de la marche (le voyage se décide dans le récit)", !r.marche);
  verifier("le bandeau du son et du vocal existe toujours", r.bandeauSon);
});

titre("3. HORS PARTIE : SEULS LE SOMMAIRE ET LE GLOSSAIRE SONT ALLUMÉS ; L'ONGLET DE LA PAGE OUVERTE LUIT");
await section(async () => {
  const r = await etat();
  verifier("allumés : sommaire, glossaire", r.allumes === "sommaire|glossaire", r.allumes);
  verifier("sur le journal (pages 1-2), « Sommaire » est l'onglet ouvert", [1, 2].includes(r.page) && r.actif === "sommaire", `page ${r.page}, actif ${r.actif}`);
  // (v548) Nico : « l'onglet sélectionné, une forme un peu trapèze qui ressort et glisse d'un onglet à l'autre » : le cadre doré
  // et son losange sont le curseur #menu-livre-curseur, posé sous l'onglet ouvert (corrections_v548).
  const s = await p.evaluate(() => { const b = document.querySelector('.onglet-livre[data-onglet="sommaire"]'), c = document.getElementById("menu-livre-curseur"), rb = b.getBoundingClientRect(), rc = c.getBoundingClientRect();
    return { bord: getComputedStyle(c.querySelector("path.bord")).stroke, ombre: getComputedStyle(c).filter, losange: !!c.querySelector(".losange") && c.classList.contains("visible") && Math.abs((rc.left + rc.right) / 2 - (rb.left + rb.right) / 2) < 3, courant: b.getAttribute("aria-current") }; });
  verifier("l'onglet ouvert : un cadre doré qui luit, un losange dessous", s.bord !== "none" && s.ombre !== "none" && s.losange && s.courant === "page", JSON.stringify(s));
  await p.evaluate(() => document.querySelector('.onglet-livre[data-onglet="glossaire"]').click()); await p.waitForTimeout(700);
  const g = await etat();
  verifier("le glossaire, pour l'instant, ne mène nulle part (le livre ne bouge pas)", g.page === r.page, `${r.page} → ${g.page}`);
});

titre("4. LE HAUT-PARLEUR OUVRE LE BANDEAU DU SON ET DU VOCAL, SOUS LE MENU");
await section(async () => {
  await p.click("#menu-livre-son"); await p.waitForTimeout(800);
  const o = await p.evaluate(() => { const s = document.getElementById("bandeau-son"), b = document.getElementById("menu-livre-son"), m = document.getElementById("menu-livre");
    return { ouvert: s.classList.contains("ouvert"), actif: b.classList.contains("actif"), aria: b.getAttribute("aria-expanded"), haut: s.getBoundingClientRect().top, basMenu: m.getBoundingClientRect().bottom,
             reglages: !!s.querySelector(".reglages-son") }; });
  verifier("touché : le bandeau du son descend, le haut-parleur luit", o.ouvert && o.actif && o.aria === "true", JSON.stringify(o));
  verifier("…il sort de sous le menu (le menu reste visible)", Math.abs(o.haut - o.basMenu) < 2, `${Math.round(o.haut)} / ${Math.round(o.basMenu)}`);
  verifier("…avec les réglages du son", o.reglages);
  await cap("2-son");
  await p.click("#menu-livre-son"); await p.waitForTimeout(700);
  const f = await p.evaluate(() => ({ ouvert: document.getElementById("bandeau-son").classList.contains("ouvert"), aria: document.getElementById("menu-livre-son").getAttribute("aria-expanded") }));
  verifier("touché encore : il remonte", !f.ouvert && f.aria === "false", JSON.stringify(f));
});

titre("5. EN PARTIE : LES ONGLETS S'ALLUMENT ET MÈNENT À LEUR DOUBLE PAGE");
await section(async () => {
  await p.evaluate(() => document.querySelector("#grimoire-btn-charger").click()); await p.waitForTimeout(900);
  await p.evaluate(() => document.querySelector('#grimoire-liste-parties [data-id="P1"]').click()); await p.waitForTimeout(150);
  await p.fill("#grimoire-mdp-partie", "sel");
  await p.evaluate(() => document.querySelector("#grimoire-valider-partie").click());
  await p.waitForTimeout(3500);
  const r = await etat();
  verifier("allumés : tous sauf le camp (pas de camp dans cette partie)", r.allumes === "sommaire|carte|lieux|recit|taches|personnages|glossaire", r.allumes);
  const camp = await p.evaluate(() => { window.CAMP = Object.assign(window.CAMP || {}, { lire: () => ({ nom: "Le camp" }) }); return true; });
  await p.waitForTimeout(1700);   // (majBoutonCamp passe toutes les 1,5 s)
  const c = await etat();
  verifier("…le camp s'allume dès que la partie a son camp", camp && c.allumes.split("|").includes("camp"), c.allumes);
  await p.evaluate(() => document.querySelector('.onglet-livre[data-onglet="sommaire"]').click()); await p.waitForTimeout(2500);
  const s = await etat();
  verifier("« Sommaire » : les pages 1-2, l'onglet luit", [1, 2].includes(s.page) && s.actif === "sommaire", `page ${s.page}, actif ${s.actif}`);
  await p.evaluate(() => document.querySelector('.onglet-livre[data-onglet="carte"]').click()); await p.waitForTimeout(3500);
  const k = await p.evaluate(() => ({ page: window.GRIMOIRE_PAGEFLIP.getCurrentPageIndex(), carte: window.GRIMOIRE.indexDe(window.GRIMOIRE.pagesCarte()[0]),
    actif: [...document.querySelectorAll(".onglet-livre.actif")].map(b => b.dataset.onglet).join("|") }));
  verifier("« Carte » : la carte du monde, l'onglet luit", Math.abs(k.page - k.carte) <= 1 && k.actif === "carte", JSON.stringify(k));
  await cap("3-carte");
});

titre("6. TOUTES LES TAILLES D'ÉCRAN");
for (const [l, h, nom] of [[390, 844, "téléphone"], [844, 390, "téléphone couché"], [768, 1024, "tablette"], [1920, 1080, "écran 1080p"], [3840, 2160, "écran 4K"]]) {
  await section(async () => {
    await p.setViewportSize({ width: l, height: h }); await p.waitForTimeout(900);
    const r = await etat();
    const hauteur = r.bas - r.haut;
    verifier(`${nom} (${l}×${h}) : sur toute la largeur, ${Math.round(hauteur)} px de haut, pas de défilement de la page`,
      Math.abs(r.gauche) < 1 && Math.abs(r.droite - l) < 1 && hauteur >= 43 && hauteur <= 73 && !r.defile, JSON.stringify({ hauteur, defile: r.defile }));
    verifier(`${nom} : le livre sous le bandeau, des lettres lisibles (${r.police} px)`, r.hautLivre >= r.bas - 1 && r.police >= 14, `livre ${Math.round(r.hautLivre)} / ${Math.round(r.bas)}`);
    if (l < 700) {
      const t = await p.evaluate(() => { const o = document.querySelector(".menu-livre-onglets"); o.scrollLeft = 0; const a = o.querySelector(".onglet-livre").getBoundingClientRect(); return { gauche: a.left, ow: o.getBoundingClientRect().left, deborde: o.scrollWidth > o.clientWidth, style: getComputedStyle(o).overflowX }; });
      verifier(`${nom} : les onglets défilent sous le doigt, le premier visible à gauche`, t.style === "auto" && t.gauche >= t.ow - 1, JSON.stringify(t));
    }
    await cap("4-" + l + "x" + h);
  });
}

titre("7. LIVRAISON");
await section(async () => {
  const html = lire("index.html");
  const v = (f) => Number((new RegExp(f.replace(/\./g, "\\.") + "\\?v=(\\d+)").exec(html) || [])[1]);
  verifier("la texture du bandeau est livrée", fs.existsSync(path.join(RACINE, "images/grimoire/bandeau_bois.webp")));
  verifier("menu_livre.css est chargé ; grimoire.css/js et son_postit.css/js ont changé de version",
    v("menu_livre.css") >= 1 && v("grimoire.css") >= 41 && v("grimoire.js") >= 56 && v("son_postit.css") >= 8 && v("son_postit.js") >= 3);
  const version = JSON.parse(lire("version.json")).version, trace = Number((/VERSION_IVALIS = (\d+);/.exec(lire("trace_combat.js")) || [])[1]);
  verifier("version 546 ou plus (version.json, trace_combat.js)", version >= 546 && trace >= 546, `${version} / ${trace}`);
});

verifier("aucune erreur de page", erreurs.length === 0, erreurs.slice(0, 3).join(" | "));
await b.close(); serveur.close();
console.log(`\n${echecs === 0 ? "TOUT EST VERT" : echecs + " ÉCHEC(S)"}`);
process.exit(echecs ? 1 : 0);
