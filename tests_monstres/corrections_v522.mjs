// v522 — LES MEMBRES DU CLAN : les personnages des joueurs séparés par joueur, les PNJ par tâche au camp ; « Créer un
// personnage » en rouge, en DEV seulement ; dessous, « Recruter un PNJ » (DEV) : un peuple au hasard, un PNJ au camp, dont
// la fiche s'ouvre sous une feuille de parchemin pour l'installer (ses caractéristiques, puis sa classe).
// Lancer : node tests_monstres/corrections_v522.mjs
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


titre("1. EN PARTIE, LE CLAN : DEUX JOUEURS, DES PNJ À LEURS TÂCHES");
await section(async () => {
  await p.evaluate(() => document.querySelector("#grimoire-btn-charger").click()); await p.waitForTimeout(900);
  await p.evaluate(() => document.querySelector('#grimoire-liste-parties [data-id="P1"]').click()); await p.waitForTimeout(150);
  await p.fill("#grimoire-mdp-partie", "sel");
  await p.evaluate(() => document.querySelector("#grimoire-valider-partie").click());
  await p.waitForTimeout(3500);
  await p.evaluate(() => {
    window.nomDuJoueurLivre = (j) => ({ J1: "Ben", J2: "Nico" })[j] || "";
    const camp = { Position: { Region: 7, x: 0.5, y: 0.5 }, Caisse: 10, Provisions: 20,
      Membres: { PNJ_THEMES_P1: { Type: "pnj", Nom: "Thémès" }, PNJ_ZOE: { Type: "pnj", Nom: "Zoé", Tache: "chasser" }, PNJ_ARA: { Type: "pnj", Nom: "Ara", Tache: "cuisiner" },
                 PNJ_BOB: { Type: "pnj", Nom: "Bob", Tache: "chasser" }, PNJ_KAI: { Type: "pnj", Nom: "Kai" },
                 H1: { Type: "heros", Joueur: "J1" }, H2: { Type: "heros", Joueur: "J2" }, H3: { Type: "heros", Joueur: "J1" } } };
    window.__docs["Systeme_Parties/P1"] = { Camp: camp };
    window.PARTIE_DATA = window.__docs["Systeme_Parties/P1"];
    window.appliquerCampDeLaPartie(window.PARTIE_DATA);
    window.PERSOS_JOUEURS_PARTIE = [{ idPersonnage: "H1", idJoueur: "J1", prenom: "Thorin", urlCloudinary: "https://img/thorin.svg", statut: "Vivant", niveau: 3, classe: "Guerrier" },
                                    { idPersonnage: "H2", idJoueur: "J2", prenom: "Lyra", statut: "Vivant", niveau: 2, classe: "Rôdeur" },
                                    { idPersonnage: "H3", idJoueur: "J1", prenom: "Aldo", statut: "Vivant", niveau: 1, classe: "Mage" }];
    ["ZOE", "ARA", "BOB", "KAI", "THEMES_P1"].forEach(n => { window.__docs["Monde_PNJ/PNJ_" + n] = { Nom_PNJ: n === "THEMES_P1" ? "Thémès" : n === "ZOE" ? "Zoé" : n[0] + n.slice(1).toLowerCase(), Statut: "Vivant", Classe: "", Niveau: 1 }; });
  });
  const avant = await p.evaluate(async () => {
    const m = window.GRIMOIRE_MEMBRES;
    const lire = window.CAMP.infosRegistre;
    window.__lecturesRegistre = 0;
    window.CAMP.infosRegistre = () => { window.__lecturesRegistre++; return lire(); };
    await Promise.all([m.preparer(), m.preparer()]);
    const [g,d] = m.pages();
    const img = g.querySelector('.visage-clan img');
    await img.decode();
    window.__portraitPrepare = img;
    return img.naturalWidth > 0 && g.querySelectorAll(".ligne-clan").length === 3 && d.querySelectorAll(".ligne-clan").length === 5;
  });
  verifier("Le registre et les portraits sont prêts avant le clic", avant);
  await p.evaluate(() => (document.getElementById("grimoire-marque-heros") || document.querySelector('.onglet-livre[data-onglet="personnages"]')).click()); await p.waitForTimeout(2600);
  verifier("Ouvrir la page réutilise la lecture et le portrait préparés", await p.evaluate(() =>
    window.__lecturesRegistre === 1 && window.__portraitPrepare === document.querySelector(".visage-clan img")));
  const m = await p.evaluate(() => {
    const liste = (el) => [...el.querySelectorAll(".liste-clan > li")].map(x => x.classList.contains("separation-clan") ? "[" + x.textContent.trim() + "]" : x.querySelector(".ligne-clan b").textContent.trim());
    const g = document.getElementById("grimoire-membres-g"), d = document.getElementById("grimoire-membres-d");
    const creer = g.querySelector('[data-mb="creer"]'), recruter = g.querySelector('[data-mb="recruter-dev"]');
    return { gauche: liste(g), droite: liste(d.querySelector(".page-membres-droite > .liste-clan").parentNode).filter(x => x !== "Thémès"),
      creer: creer && { rouge: getComputedStyle(creer).color, texte: creer.textContent.trim() }, recruter: recruter && { rouge: getComputedStyle(recruter).color, apres: !!(creer && creer.compareDocumentPosition(recruter) & Node.DOCUMENT_POSITION_FOLLOWING) } };
  });
  verifier("Le héros du joueur en premier, puis les autres héros", m.gauche.join("|") === "Thorin|Aldo|Lyra", JSON.stringify(m.gauche));
  verifier("les PNJ : une petite séparation par tâche, dans l'ordre des tâches, le repos en dernier", m.droite.join("|") === "[Cuisiner]|Ara|[Chasse et cueillette]|Bob|Zoé|[Au repos]|Kai", JSON.stringify(m.droite));
  verifier("« Créer un personnage » en rouge (DEV) ; dessous, « Recruter un PNJ » (DEV), en rouge", m.creer && m.creer.rouge === "rgb(160, 18, 18)" && /DEV/.test(m.creer.texte) && m.recruter && m.recruter.rouge === "rgb(160, 18, 18)" && m.recruter.apres, JSON.stringify(m));
  const sansDev = await p.evaluate(() => { localStorage.setItem("ivalis_DEV_MODE", "off"); window.GRIMOIRE_MEMBRES.maj(); const g = document.getElementById("grimoire-membres-g"); const r = { creer: !!g.querySelector('[data-mb="creer"]'), recruter: !!g.querySelector('[data-mb="recruter-dev"]') }; localStorage.setItem("ivalis_DEV_MODE", "on"); window.GRIMOIRE_MEMBRES.maj(); return r; });
  verifier("hors mode DEV : ni l'un ni l'autre", !sansDev.creer && !sansDev.recruter, JSON.stringify(sansDev));
  const portraits = await p.evaluate(() => {
    const [g, d] = window.GRIMOIRE_MEMBRES.pages();
    const contenu = [...g.querySelectorAll(".identite-clan i")].map(i => i.textContent.split(" · ")[1]);
    const marges = [g,d].every(page => [...page.querySelectorAll(".portrait-clan")].every(bt => {
      const r = bt.getBoundingClientRect(), l = bt.closest("li").getBoundingClientRect();
      return r.height > 0 && r.top > l.top && r.bottom < l.bottom;
    }));
    const rouge = () => {
      window.GRIMOIRE_MEMBRES.maj();
      return [...g.querySelectorAll(".mon-heros .ligne-clan")].map(b => b.dataset.id).join(",");
    };
    const ids = [rouge()];
    window.PARTIE_DATA.Heros_Principaux = { J1: "H3" };
    ids.push(rouge());
    localStorage.setItem("ID_JOUEUR_COURANT", "J2");
    ids.push(rouge());
    localStorage.setItem("ID_JOUEUR_COURANT", "J1");
    delete window.PARTIE_DATA.Heros_Principaux;
    window.GRIMOIRE_MEMBRES.maj();
    return { contenu, marges, ids };
  });
  verifier("Le rouge suit le héros principal choisi et le joueur connecté", portraits.ids.join("|") === "H1|H3|H2", JSON.stringify(portraits));
  verifier("Seul le fond rouge est translucide, la dorure reste en bordure", await p.evaluate(() => {
    const h = document.querySelector(".mon-heros"), fond = getComputedStyle(h, "::after");
    return !fond.backgroundImage.includes("url(") && fond.backgroundImage.includes("rgba(")
      && getComputedStyle(h, "::before").clipPath.includes("evenodd") && getComputedStyle(h).opacity === "1";
  }));
  verifier("Trois héros identifiés par joueur et portraits contenus dans les encarts", portraits.contenu.join("|") === "Ben|Ben|Nico" && portraits.marges, JSON.stringify(portraits));
  verifier("Le registre des personnages n'a plus de champ de recherche", await p.locator(".page-membres input[type=search]").count() === 0);
  verifier("Sous Thémès, seulement « Le narrateur »", await p.locator(".place-narrateur-clan .identite-clan i").innerText() === "Le narrateur");
  verifier("Le buste montre la tête et les épaules, sans marge excessive ni jambes", await p.evaluate(async () => {
    const rond = document.querySelector(".portrait-clan .visage-clan");
    const img = new Image();
    const dessin = '<svg xmlns="http://www.w3.org/2000/svg" width="160" height="320"><circle fill="red" cx="105" cy="65" r="25"/><rect x="60" y="90" width="70" height="190"/></svg>';
    const origine = [...rond.childNodes];
    rond.replaceChildren(img);
    await new Promise((ok, ko) => {
      img.onload = ok; img.onerror = ko;
      img.src = "data:image/svg+xml," + encodeURIComponent(dessin);
    });
    const r = rond.getBoundingClientRect(), i = img.getBoundingClientRect();
    rond.replaceChildren(...origine);
    return i.width > 0 && Math.abs(i.left + 105 / 160 * i.width - r.left - r.width / 2) < r.width * .04
      && i.top + 40 / 320 * i.height >= r.top && i.top + 40 / 320 * i.height < r.top + r.height * .1
      && i.top + 105 / 320 * i.height < r.bottom && i.top + 165 / 320 * i.height > r.bottom;
  }));
  await cap("v522-membres");
});

titre("2. RECRUTER UN PNJ (DEV) : UN PEUPLE AU HASARD, AU CAMP, À INSTALLER");
await section(async () => {
  await p.evaluate(() => { window.persoDocVersFront = window.persoDocVersFront || ((id, d) => ({ idPersonnage: id, prenom: d.Prenom_Personnage, race: d.Race, classe: d.Classe, librePourTous: d.Libre_Pour_Tous, statut: d.Statut })); });
  await p.evaluate(() => document.querySelector('#grimoire-membres-g [data-mb="recruter-dev"]').click());
  await p.waitForTimeout(2500);
  const r = await p.evaluate(() => {
    const camp = window.__docs["Systeme_Parties/P1"].Camp, ids = Object.keys(camp.Membres).filter(id => !/^(PNJ_(ZOE|ARA|BOB|KAI|THEMES_P1)|H\d)$/.test(id));
    const id = ids[0], f = window.__docs["Monde_PNJ/" + id] || {}, perso = window.__docs["Personnages/" + id] || {};
    return { ids, id, race: f.Race, races: (window.DONNEES_RACES || []).map(x => x.nom), classe: f.Classe, niveau: f.Niveau, membre: camp.Membres[id], libre: perso.Libre_Pour_Tous, classeFiche: perso.Classe,
      caracs: !!window.__docs["Caracteristiques/" + id], liste: (window.PERSOS_JOUEURS_PARTIE || []).some(h => h.idPersonnage === id), note: (document.getElementById("note-membres") || {}).textContent || "",
      sur: [...document.querySelectorAll("#grimoire-membres-d .ligne-clan b")].map(b => b.textContent).includes(f.Nom_PNJ) };
  });
  verifier("un PNJ créé, d'un peuple existant tiré au hasard, niveau 1, sans classe", r.ids.length === 1 && r.races.includes(r.race) && r.classe === "" && r.niveau === 1, JSON.stringify(r));
  verifier("…membre du camp (une recrue invitée), sur la page des membres", r.membre && r.membre.Type === "invite" && r.sur, JSON.stringify(r.membre));
  verifier("…sa fiche d'aventurier, libre pour tous, SANS caractéristiques ni classe", r.libre === true && r.classeFiche === "" && !r.caracs && r.liste, JSON.stringify(r));
  verifier("…la note le dit", /rejoint le camp/.test(r.note), r.note);
  // Sa fiche : la feuille de parchemin par-dessus.
  const f1 = await p.evaluate(async (id) => {
    window.GRIMOIRE_FICHES.ouvrir(id); await new Promise(ok => setTimeout(ok, 2500));
    const pr = document.getElementById("parchemin-recrue"), b = pr ? [...pr.querySelectorAll(".etape-recrue")] : [];
    /* (v529) la feuille vit sur la scène du livre, à cheval sur les deux pages (corrections_v529) */
    return { la: !!pr, dans: !!(pr && pr.parentNode === document.getElementById("grimoire-scene")), etapes: b.map(x => [x.dataset.fa, x.disabled]) };
  }, r.id);
  verifier("son nom ouvre sa fiche, une feuille de parchemin par-dessus : 1. répartir (ouvert), 2. la classe (pas encore)", f1.la && f1.dans && JSON.stringify(f1.etapes) === '[["repartir",false],["classe-recrue",true]]', JSON.stringify(f1));
  await cap("v522-recrue");
  const f2 = await p.evaluate(async (id) => {
    window.CARACS_PARTIE = window.CARACS_PARTIE || {}; window.CARACS_PARTIE[id] = { force: 12, dex: 11, con: 10, int: 10, sag: 9, cha: 8 };
    window.GRIMOIRE_FICHES.majPlus(true); await new Promise(ok => setTimeout(ok, 400));
    const pr = document.getElementById("parchemin-recrue"), b = pr ? [...pr.querySelectorAll(".etape-recrue")] : [];
    window.__creation = null; const avant = window.GRIMOIRE_CREATION.commencer; window.GRIMOIRE_CREATION.commencer = (o) => { window.__creation = o; return true; };
    const c = pr && pr.querySelector('[data-fa="classe-recrue"]'); if (c) c.click();
    window.GRIMOIRE_CREATION.commencer = avant;
    return { etapes: b.map(x => [x.dataset.fa, x.disabled]), creation: window.__creation };
  }, r.id);
  verifier("ses caractéristiques réparties : l'étape 1 cochée, la 2 ouverte ; elle ouvre le choix de classe de la création (retour à sa fiche)",
    JSON.stringify(f2.etapes) === '[["repartir",true],["classe-recrue",false]]' && f2.creation && f2.creation.pourPnj && f2.creation.pourPnj.id === r.id && f2.creation.pourPnj.retour === "fiche", JSON.stringify(f2));
  const f3 = await p.evaluate(async (id) => {
    const h = window.PERSOS_JOUEURS_PARTIE.find(x => x.idPersonnage === id); h.classe = "Guerrier";
    window.GRIMOIRE_FICHES.majPlus(true); await new Promise(ok => setTimeout(ok, 400));
    return !!document.getElementById("parchemin-recrue");
  }, r.id);
  verifier("…sa classe choisie : la feuille s'en va", !f3);
});
verifier("aucune erreur de page", !erreurs.length, erreurs.join(" | ").slice(0, 300));

await b.close(); serveur.close();
console.log(echecs ? `\n❌ ${echecs} échec(s)` : "\n✅ Tous les contrôles passent.");
process.exit(echecs ? 1 : 0);
