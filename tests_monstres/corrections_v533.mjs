// v533 — LE LANCEMENT (un toucher de l'accueil avant que le jeu soit chargé) ; LE VOCAL (les noms en haut, « Rejoindre »
// dessous à l'horizontale) ; LE POST-IT DU SON qui glisse en douceur ; LE CAMP (boutons plus grands, bouton DEV rond à
// engrenage) ; LE NARRATEUR AU CAMP (dans le camp, en sécurité ; la région n'est que l'alentour).
// Lancer : node tests_monstres/corrections_v533.mjs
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




titre("1. LE PAPIER DU VOCAL : LES NOMS EN HAUT, « REJOINDRE » DESSOUS À L'HORIZONTALE ; QUITTER ET LES ICÔNES À GAUCHE");
await section(async () => {
  await p.evaluate(() => document.querySelector("#grimoire-btn-charger").click()); await p.waitForTimeout(900);
  await p.evaluate(() => document.querySelector('#grimoire-liste-parties [data-id="P1"]').click()); await p.waitForTimeout(150);
  await p.fill("#grimoire-mdp-partie", "sel");
  await p.evaluate(() => document.querySelector("#grimoire-valider-partie").click());
  await p.waitForTimeout(3500);
  await p.evaluate(() => {
    window.__docs = window.__docs || {};
    window.__docs["Systeme_Parties/P1"] = { Camp: { Position: { Region: 7, x: 0.5, y: 0.5 }, Caisse: 10, Provisions: 20, Membres: { H1: { Type: "heros", Joueur: "J1" }, H2: { Type: "heros", Joueur: "J2" } } } };
    window.PARTIE_DATA = window.__docs["Systeme_Parties/P1"];
    window.PERSOS_JOUEURS_PARTIE = [{ idPersonnage: "H1", idJoueur: "J1", prenom: "Thorin", statut: "Vivant", niveau: 3 }, { idPersonnage: "H2", idJoueur: "J2", prenom: "Lyra", statut: "Vivant", niveau: 2 }];
  });
  await p.waitForTimeout(1500);
  const mesure = () => p.evaluate(() => new Promise(ok => {
    const pv = document.getElementById("papier-vocal"); pv.classList.add("sortie");
    setTimeout(() => {
      const f = pv.querySelector(".feuille-vocal"), a = document.getElementById("vocal-actions"), j = document.getElementById("vocal-joueurs");
      const rf = f.getBoundingClientRect(), ra = a.getBoundingClientRect(), rj = j.getBoundingClientRect(), bt = a.querySelector(".rejoindre"), rb = bt && bt.getBoundingClientRect();
      ok({ ra: [Math.round(ra.top), Math.round(ra.bottom)], rj: [Math.round(rj.top), Math.round(rj.bottom)], ordre: getComputedStyle(a).order, base: getComputedStyle(a).flexBasis, pasRejoint: f.classList.contains("pas-rejoint"), sousLesNoms: ra.top >= rj.bottom - 4 && ra.top > rj.top + 20, nomsHaut: Math.round(rj.top - Math.max(0, rf.top + 40)), mode: bt && getComputedStyle(bt).writingMode,
        l: rb && Math.round(rb.width), h: rb && Math.round(rb.height), quitter: !!a.querySelector(".partir"), gauche: ra.right <= rj.left + 1 });
    }, 900);
  }));
  const r = await mesure();
  verifier("pas encore rejoint : « Rejoindre » sous les noms, à l'horizontale", r.pasRejoint && r.sousLesNoms && r.mode === "horizontal-tb" && r.l > r.h * 2, JSON.stringify(r));
  verifier("…les noms tout en haut du papier (sous son bord caché)", r.nomsHaut <= 20, JSON.stringify(r));
  await cap("v533-vocal");
  // Rejoint : Quitter et les icônes restent à gauche des noms, comme avant.
  const r2 = await p.evaluate(() => new Promise(ok => {
    const a = document.getElementById("vocal-actions"), f = document.querySelector(".feuille-vocal");
    a.innerHTML = `<button type="button" class="icone-vocal" data-vocal="micro">m</button><button type="button" class="bouton-vocal partir" data-vocal="quitter">Quitter</button>`;
    f.classList.remove("pas-rejoint");
    setTimeout(() => { const ra = a.getBoundingClientRect(), rj = document.getElementById("vocal-joueurs").getBoundingClientRect(); ok({ gauche: ra.right <= rj.left + 1, colonne: getComputedStyle(a).flexDirection }); }, 200);
  }));
  verifier("rejoint : Quitter et les icônes à gauche des noms, en colonne (inchangé)", r2.gauche && r2.colonne === "column", JSON.stringify(r2));
  const v = lire("vocal.js");
  verifier("vocal.js met la marque « pas-rejoint » tant qu'on n'a pas rejoint", /classList\.toggle\("pas-rejoint", !v\.rejoint\)/.test(v));
});

titre("2. LE POST-IT DU SON GLISSE EN DOUCEUR, À L'ALLER COMME AU RETOUR");
await section(async () => {
  const r = await p.evaluate(async () => {
    const f = document.querySelector(".feuille-son"), cs = getComputedStyle(f);
    const y = () => Math.round(f.getBoundingClientRect().top);
    const depart = y(); document.querySelector(".languette-son").click();
    const pas = []; for (let i = 0; i < 9; i++) { await new Promise(r => setTimeout(r, 90)); pas.push(y()); }
    const ouvert = y(); document.querySelector(".languette-son").click();
    const retour = []; for (let i = 0; i < 9; i++) { await new Promise(r => setTimeout(r, 90)); retour.push(y()); }
    return { duree: cs.transitionDuration, courbe: cs.transitionTimingFunction, couche: cs.willChange, depart, pas, ouvert, retour };
  });
  const croissant = r.pas.every((v, i) => i === 0 || v >= r.pas[i - 1]) && new Set(r.pas).size >= 5;
  const decroissant = r.retour.every((v, i) => i === 0 || v <= r.retour[i - 1]) && new Set(r.retour).size >= 5;
  verifier("0,7 s, une courbe douce, sur sa propre couche", /0\.7s/.test(r.duree) && /cubic-bezier\(0\.45, 0\.05, 0\.25, 1\)/.test(r.courbe) && /transform/.test(r.couche), JSON.stringify(r));
  verifier("…il descend par étapes régulières (pas d'un coup), et remonte de même", croissant && decroissant && r.ouvert > r.depart, JSON.stringify([r.pas, r.retour]));
  verifier("…même avec « Réduire les animations », il glisse (au lieu de sauter)", /prefers-reduced-motion: reduce\) \{ \.feuille-son \{ transition: transform 0\.45s/.test(lire("son_postit.css")));
});

titre("3. LE CAMP : DES BOUTONS UN PEU PLUS GRANDS ; LE BOUTON DEV EN PETIT ROND À ENGRENAGE ROUGE");
await section(async () => {
  const r = await p.evaluate(() => {
    const b = document.createElement("button"); b.className = "bouton-camp image-bouton-camp"; const i = document.createElement("img"); i.width = 540; i.height = 248; b.appendChild(i);
    const d = document.createElement("div"); d.innerHTML = `<button type="button" class="dev-encarts-camp" style="display:block">x</button>`;
    const camp = document.createElement("div"); camp.className = "ecran-camp affiche"; camp.appendChild(b); document.body.append(camp, d);
    const h = parseFloat(getComputedStyle(i).height), dv = d.firstChild, cs = getComputedStyle(dv);
    const o = { h, vw: innerWidth, rond: cs.borderRadius, l: dv.getBoundingClientRect().width, ht: dv.getBoundingClientRect().height };
    camp.remove(); d.remove(); return o;
  });
  verifier("les boutons Laurier gardent leurs proportions sur tablette", Math.abs(r.h - r.vw * 0.1865 * 248 / 540) < 1.5, JSON.stringify(r));
  verifier("le bouton DEV des encarts : un petit rond", r.rond === "50%" && r.l === 40 && r.ht === 40, JSON.stringify(r));
  const cs = lire("camp_scene.js");
  verifier("…avec un engrenage rouge dedans (plus de texte « Encarts (DEV) » affiché)", /class="dev-encarts-camp" data-camp="dev" aria-label="Encarts \(DEV\)" title="Encarts \(DEV\)"><svg viewBox="0 0 24 24"/.test(cs) && /\.dev-encarts-camp svg \{[^}]*fill: #b3261e/.test(lire("camp_scene.css")));
});

titre("4. AU CAMP, LE NARRATEUR SAIT QUE LES HÉROS SONT DANS LE CAMP, EN SÉCURITÉ");
await section(async () => {
  const r = (lire("camp.js").match(/--- LE CAMP DU CLAN ---[^`]*/) || [""])[0];
  verifier("le camp : « DANS le camp du clan nomade, EN SÉCURITÉ » ; la région n'est que le paysage autour ; ses dangers restent dehors",
    /DANS le camp du clan nomade, EN SÉCURITÉ/.test(r) && /n'est que le paysage autour du camp/.test(r) && /restent au-dehors/.test(r), r.slice(0, 400));
  const ia = lire("ia_master.js");
  verifier("le contexte du narrateur : « OÙ SONT LES HÉROS : DANS LE CAMP DU CLAN, EN SÉCURITÉ » ; le lieu et la région présentés comme les ALENTOURS",
    /OÙ SONT LES HÉROS : DANS LE CAMP DU CLAN, EN SÉCURITÉ/.test(ia) && /LES ALENTOURS DU CAMP/.test(ia) && /Le lieu voisin du camp \(les héros n'y sont pas\)/.test(ia));
});
verifier("aucune erreur de page", !erreurs.length, erreurs.join(" | ").slice(0, 300));
await b.close();

titre("5. LE LANCEMENT : UN TOUCHER AVANT QUE LE JEU SOIT CHARGÉ NE FAIT PLUS D'ERREUR");
await section(async () => {
  const b2 = await chromium.launch();
  const p2 = await b2.newPage({ viewport: { width: 1194, height: 834 } });
  let lacher = null; const retenu = new Promise(r => { lacher = r; });
  await p2.route('**', async r => {
    const u = r.request().url();
    if (!u.startsWith(base)) return r.abort();
    if (/\/app\.js/.test(u)) await retenu;   // le module du jeu arrive tard (un iPad, une liaison lente)
    return r.continue();
  });
  await p2.route('**/firebase-app.js', r => r.fulfill({ contentType: 'text/javascript', headers: {'Access-Control-Allow-Origin':'*'}, body: FAUX_APP }));
  await p2.route('**/firebase-firestore.js', r => r.fulfill({ contentType: 'text/javascript', headers: {'Access-Control-Allow-Origin':'*'}, body: FAUX_FIRESTORE }));
  const err2 = []; p2.on('pageerror', e => err2.push(e.message));
  await p2.goto(base + '/index.html', { waitUntil: "commit" }); await p2.waitForSelector("#ecran-accueil", { state: "attached" });   /* (le module retenu bloque DOMContentLoaded) */
  const avant = await p2.evaluate(() => typeof window.entrerDansLeJeu);
  await p2.evaluate(() => document.getElementById("ecran-accueil").click());
  const attente = await p2.evaluate(() => window.__entreeEnAttente === true);
  lacher(); await p2.waitForTimeout(3000);
  const apres = await p2.evaluate(() => ({ attente: window.__entreeEnAttente, opacite: document.getElementById("ecran-accueil").style.opacity }));
  verifier("touché avant le chargement du jeu : pas d'erreur « entrerDansLeJeu is not defined », le toucher est retenu", avant !== "function" && attente && !err2.some(e => /entrerDansLeJeu/.test(e)), JSON.stringify({ avant, attente, err2 }));
  verifier("…le jeu chargé, on entre tout seul (l'écran d'accueil s'efface)", apres.attente === false && apres.opacite === "0", JSON.stringify(apres));
  await b2.close();
});

serveur.close();
console.log(echecs ? `\n❌ ${echecs} échec(s)` : "\n✅ Tous les contrôles passent.");
process.exit(echecs ? 1 : 0);
