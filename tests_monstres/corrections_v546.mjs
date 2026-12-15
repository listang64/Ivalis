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

titre("1. LE BANDEAU : HUIT ONGLETS ET LE HAUT-PARLEUR, EN HAUT DE L'ÉCRAN");
await section(async () => {
  const r = await etat();
  verifier("le bandeau est là, collé en haut, sur toute la largeur", r.menu && Math.abs(r.haut) < 1 && Math.abs(r.gauche) < 1 && Math.abs(r.droite - r.vw) < 1, JSON.stringify(r).slice(0, 160));
  verifier("les onglets, dans l'ordre : " + ONGLETS, r.noms === ONGLETS, r.noms);
  verifier("chacun ouvre sa double page (sommaire, carte, récit, camp, mission, membres ; le glossaire rien)",
    r.actions === "marque-menu|marque-page|marque-lieux|marque-recit|camp-livre|marque-mission|marque-heros|glossaire", r.actions);
  const hp = await p.evaluate(() => {
    const b = document.getElementById("menu-livre-son");
    return b && { action: b.dataset.action, svg: !!b.querySelector("svg"), dernier: b === b.parentNode.lastElementChild };
  });
  verifier("à droite, le haut-parleur (pas de roue crantée, pas d'enveloppe)", hp && hp.action === "son-livre" && hp.svg && hp.dernier, JSON.stringify(hp));
  const deco = await p.evaluate(() => {
    const m = document.getElementById("menu-livre");
    const coins = [...m.querySelectorAll(".menu-livre-coin")].map(x => {
      const r = x.getBoundingClientRect(), i = x.querySelector("svg").getBoundingClientRect();
      return /medaillon(?:-\d+)?\.webp/.test(getComputedStyle(x, "::before").backgroundImage)
        && Math.abs(r.left + r.right - i.left - i.right) < 3 && i.top > r.top && i.bottom < r.bottom;
    });
    const icones = [...m.querySelectorAll(".insigne-livre")].map(x => getComputedStyle(x));
    return { fond: getComputedStyle(m).backgroundImage, coins, ids: document.querySelectorAll("#or-menu-livre").length,
      distincts: new Set(icones.filter(i => /insignes(?:-\d+)?\.webp/.test(i.backgroundImage)).map(i => i.backgroundPosition)).size };
  });
  verifier("le bandeau en obsidienne", /bandeau_obsidienne(?:-\d+)?\.webp/.test(deco.fond));
  verifier("le globe et le son centrés dans leurs médaillons", deco.coins.length === 2 && deco.coins.every(Boolean) && deco.ids === 1, JSON.stringify(deco.coins));
  verifier("Le globe aux deux tiers et ses deux vagues lentes en sens opposés", await p.evaluate(() => {
    const globe = document.querySelector(".menu-livre-coin:first-child .globe-ambre");
    const hauteur = new DOMMatrix(getComputedStyle(globe.querySelector(".niveau-ambre")).transform).m42;
    const vagues = [...globe.querySelectorAll(".vague-ambre")].map(v => getComputedStyle(v));
    return Math.abs(hauteur / globe.viewBox.baseVal.height - 1/3) < .001 && getComputedStyle(globe).pointerEvents === "none"
      && vagues.length === 2 && vagues[0].animationDirection !== vagues[1].animationDirection
      && vagues.every(v => v.animationName === "vague-ambre" && parseFloat(v.animationDuration) >= 8);
  }));
  verifier("un insigne différent pour chacun des huit onglets", deco.distincts === 8, deco.distincts);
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
  const s = await p.evaluate(() => {
    const b = document.querySelector('.onglet-livre[data-onglet="sommaire"]'), c = document.getElementById("menu-livre-curseur");
    const rb = b.getBoundingClientRect(), rc = c.getBoundingClientRect();
    return { cadre: getComputedStyle(c).backgroundImage, ombre: getComputedStyle(c).filter, visible: c.classList.contains("visible"),
      centre: Math.abs((rc.left + rc.right - rb.left - rb.right) / 2) < 2, courant: b.getAttribute("aria-current") };
  });
  verifier("le cartouche est centré sur l'onglet courant", /cartouche(?:-\d+)?\.webp/.test(s.cadre) && s.ombre !== "none" && s.visible && s.centre && s.courant === "page", JSON.stringify(s));
  await p.click('[data-onglet="glossaire"] .insigne-livre'); await p.waitForTimeout(700);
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
  await p.click('[data-onglet="carte"] .libelle-livre'); await p.waitForTimeout(3500);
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
      verifier(`${nom} : les onglets défilent sous le doigt, le premier visible à gauche`, t.deborde && t.style === "auto" && t.gauche >= t.ow - 1, JSON.stringify(t));
      const mobile = await p.evaluate(async () => {
        const piste = document.querySelector(".menu-livre-onglets"), son = document.getElementById("menu-livre-son");
        const avant = son.getBoundingClientRect().left;
        piste.scrollLeft = piste.scrollWidth;
        await new Promise(r => setTimeout(r, 1650)); // une actualisation périodique
        const auBout = Math.abs(piste.scrollLeft + piste.clientWidth - piste.scrollWidth) < 2;
        return { auBout, fixe: son.getBoundingClientRect().left === avant };
      });
      verifier("le balayage reste en place et le son reste accessible", mobile.auBout && mobile.fixe);
      await p.emulateMedia({ reducedMotion: "reduce" });
      verifier("Le globe et le sous-bandeau respectent les animations réduites", await p.evaluate(() =>
        getComputedStyle(document.querySelector(".vague-ambre")).animationName === "none"
        && getComputedStyle(document.querySelector("#sous-menu-livre")).transitionDuration === "0s"));
      await p.click('[data-onglet="glossaire"] .insigne-livre');
      const retour = await p.evaluate(() => {
        document.querySelector('[data-onglet="carte"]').click();
        const c = document.getElementById("menu-livre-curseur"), a = document.querySelector(".onglet-livre.actif");
        const piste = document.querySelector(".menu-livre-onglets").getBoundingClientRect();
        const rc = c.getBoundingClientRect(), ra = a.getBoundingClientRect();
        return { visible: rc.left >= piste.left && rc.right <= piste.right, centre: Math.abs(rc.left + rc.right - ra.left - ra.right) < 4,
          instant: getComputedStyle(c).transitionDuration === "0s" && getComputedStyle(a.querySelector(".reflet-livre"), "::after").animationName === "none" };
      });
      verifier("réduction des animations : retour immédiat à Carte, même hors champ", retour.visible && retour.centre && retour.instant, JSON.stringify(retour));
      await p.emulateMedia({ reducedMotion: "no-preference" });
    } else {
      verifier(`${nom} : la rangée tient entière`, r.rangee.sw <= r.rangee.cw + 1, JSON.stringify(r.rangee));
    }
    await cap("4-" + l + "x" + h);
  });
}

titre("v603. LE SOUS-BANDEAU DU CAMP, DU RÉCIT ET DE LA CRÉATION");
await section(async () => {
  await p.setViewportSize({width: 1194, height: 834});
  const frise = p.locator("#sous-menu-livre");
  await frise.evaluate(nav => {
    window.glissements = [];
    nav.addEventListener("transitionrun", e => {
      if (e.target === nav && e.propertyName === "transform")
        window.glissements.push(nav.dataset.section + (nav.inert ? "↑" : "↓"));
    });
  });
  const boutons = frise.locator(".piste-frise button");
  const sectionActive = section => p.waitForSelector('#sous-menu-livre.sorti[data-section="' + section + '"]', {timeout: 10000});
  await p.click('[data-onglet="camp"]');
  await sectionActive("camp");
  await p.waitForTimeout(600);
  verifier("les cinq actions du camp restent sous le menu", await boutons.count() === 5 && await p.isVisible("#menu-livre"));
  await p.click('[data-onglet="recit"]');
  await p.waitForFunction(() => !window.CAMP_SCENE.ouvert() && !window.CAMP_SCENE.enTransition());
  await p.evaluate(() => {
    window.PERSOS_JOUEURS_PARTIE = [{prenom:"Hector", idPersonnage:"H1", idJoueur:"J1"}, {prenom:"Etha", idPersonnage:"H2", idJoueur:"J2"}];
    window.__jets = [];
    window.lancerJetPourHeros = (...args) => { window.__jets.push(args); return true; };
    window.__combat = 0;
    window.rejoindreCombatRP = () => window.__combat++;
    window.livreRecitMessages([
      {id:"a", Auteur_ID:"Narrateur", Est_Narration_IA:true, Texte:"Le soleil se lève sur la baie d’Arcaï.", Timestamp:1},
      {id:"b", Auteur_ID:"ARBITRE_DES", Timestamp:2, Jets_Demandes:[
        {idPerso:"H1", heros:"Hector", caracteristique:"Force", difficulte:"15"},
        {idPerso:"H2", heros:"Etha", caracteristique:"Agilité", difficulte:"12"}
      ]}
    ], {initial:true});
  });
  await sectionActive("recit");
  const position = frise.locator('[data-cle="position"]');
  await p.evaluate(() => {
    window.CAMP.auCamp = () => false;
    window.PARTIE_DATA = { Lieu_Actuel: "L-VOLCANISSE" };
    window.DECOUVERTES.appliquer([{id:"L-VOLCANISSE",data:{Etat:"visite",Region:2,Nom_Connu:"Volcanisse"}}]);
    window.livreRecitPartie(window.PARTIE_DATA);
  });
  await position.waitFor({timeout:5000});
  verifier("Le nom du lieu seul à l’extérieur", await position.textContent() === "Volcanisse");
  await p.evaluate(() => {
    window.PARTIE_DATA.Lieu_Actuel = "B-1";
    window.livreRecitPartie(window.PARTIE_DATA);
    window.DECOUVERTES.appliquer([{id:"L-VOLCANISSE",data:{Etat:"visite",Region:2,Nom_Connu:"Volcanisse",Batiments_Connus:[{Id:"B-1",Nom:"La forge"}]}}]);
  });
  verifier("Le bâtiment suit son lieu dès sa découverte", await position.textContent() === "Volcanisse : La forge");
  verifier("un dé par demande, le jet de l'autre joueur est désactivé", await boutons.count() === 3 && await boutons.last().isDisabled());
  await boutons.nth(1).click();
  await p.evaluate(() => window.livreRecitPartie({ Combat_RP:{ Etat:"preparation" } }));
  await frise.locator('[data-cle="combat"]').click();
  verifier("un seul jet et une entrée en combat", await p.evaluate(() => JSON.stringify(window.__jets) === '[["H1","Force"]]' && window.__combat === 1));
  await p.evaluate(() => { window.livreRecitPartie({}); window.livreRecitMessages([], {initial:true}); });
  await position.click({timeout:5000});
  await p.waitForFunction(() => window.GRIMOIRE_LIEUX.vue().fiche === "L-VOLCANISSE" && window.GRIMOIRE.etat() === "read" && window.GRIMOIRE.page() === window.GRIMOIRE.indexDe(window.GRIMOIRE_LIEUX.pages()[0]),null,{timeout:8000});
  verifier("Le bâtiment ouvre la fiche du lieu parent", await p.isVisible(".frontispice-lieu"));
  await p.evaluate(() => { window.CAMP.auCamp = () => true; });
  await p.click('[data-onglet="recit"]');
  await sectionActive("recit");
  verifier("Au camp seul le raccourci Camp reste", await boutons.count() === 1 && await position.textContent() === "Camp");
  await position.click();
  await sectionActive("camp");
  verifier("Le raccourci ouvre le camp", await p.evaluate(() => window.CAMP_SCENE.ouvert()));
  await p.evaluate(() => { window.CAMP.auCamp = () => false; window.PARTIE_DATA.Lieu_Actuel = ""; window.livreRecitPartie(window.PARTIE_DATA); });
  await p.click('[data-onglet="recit"]');
  await p.waitForFunction(() => !window.CAMP_SCENE.ouvert() && !window.CAMP_SCENE.enTransition());
  await frise.waitFor({state:"hidden", timeout:8000});
  verifier("En pleine nature sans action, le sous-bandeau se range", await frise.getAttribute("aria-hidden") === "true");
  await p.evaluate(() => { window.CLASSES_CACHE = window.CLASSES_PAR_DEFAUT; window.GRIMOIRE_CREATION.commencer(); });
  await sectionActive("races");
  verifier("un accès par peuple", await boutons.count() === await p.evaluate(() => window.DONNEES_RACES.length));
  await boutons.nth(1).click();
  await frise.locator('[aria-current="page"][data-cle="Ondari"]').waitFor({timeout:5000});
  await p.locator('.page-race [data-ca="race"]:visible').first().click();
  await sectionActive("classes");
  verifier("la liste des classes déborde et propose les flèches", await boutons.count() === await p.evaluate(() => window.CLASSES_CACHE.length)
    && await frise.locator(".fleche-frise").last().isEnabled());
  await frise.locator(".fleche-frise").last().click();
  await boutons.last().click();
  await p.waitForFunction(() => document.querySelector("#sous-menu-livre .piste-frise button:last-child[aria-current]"), null, {timeout:6000});
  verifier("la classe active reste visible", await boutons.last().evaluate(b => {
    const r = b.getBoundingClientRect(), piste = b.parentNode.getBoundingClientRect();
    return r.left >= piste.left - 1 && r.right <= piste.right + 1;
  }));
  await p.evaluate(() => window.SOUS_MENU.afficher("classes"));
  await frise.waitFor({state:"hidden", timeout:3000});
  const mouvements = await p.evaluate(() => window.glissements);
  verifier("Chaque sous-bandeau descend puis remonte, y compris au passage des peuples aux classes",
    ["camp","recit","races","classes"].every(s => mouvements.includes(s + "↓") && mouvements.includes(s + "↑"))
      && mouvements.join(",").includes("races↑,classes↓"), mouvements.join(","));
});

titre("7. LIVRAISON");
await section(async () => {
  const html = lire("index.html");
  const v = (f) => Number((new RegExp(f.replace(/\./g, "\\.") + "\\?v=(\\d+)").exec(html) || [])[1]);
  for (const nom of ["bandeau_obsidienne", "medaillon", "cartouche", "insignes"])
    verifier("texture livrée : " + nom, fs.existsSync(path.join(RACINE, "images/grimoire", nom + ".webp")));
  verifier("menu_livre.css est chargé ; grimoire.css/js et son_postit.css/js ont changé de version",
    v("menu_livre.css") >= 3 && v("grimoire.css") >= 41 && v("grimoire.js") >= 66 && v("son_postit.css") >= 8 && v("son_postit.js") >= 3);
  const version = JSON.parse(lire("version.json")).version, trace = Number((/VERSION_IVALIS = (\d+);/.exec(lire("trace_combat.js")) || [])[1]);
  verifier("version 571 ou plus (version.json, trace_combat.js)", version >= 571 && trace >= 571, `${version} / ${trace}`);
});

verifier("aucune erreur de page", erreurs.length === 0, erreurs.slice(0, 3).join(" | "));
await b.close(); serveur.close();
console.log(`\n${echecs === 0 ? "TOUT EST VERT" : echecs + " ÉCHEC(S)"}`);
process.exit(echecs ? 1 : 0);
