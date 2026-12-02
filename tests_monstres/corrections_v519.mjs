// v519 — L'IPAD : LE BANDEAU FLOU DU HAUT. Nico : « le bandeau en haut flou gâche tout le truc et gâche les éléments posés en
// dessous ». La barre d'état n'est plus transparente (black-translucent → black : opaque, la page commence en dessous,
// à réinstaller sur l'écran d'accueil) ; d'ici là une bande noire opaque de 2 × la barre d'état couvre le flou ; tous les
// boutons du haut de l'écran se posent sous elle (--marge-haute) ; le PC ne bouge pas.
// Lancer : node tests_monstres/corrections_v519.mjs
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




// Ce que l'iPad applique (@supports (-webkit-touch-callout: none)) et que Chromium ignore : le bloc est recopié de
// style.css et injecté tel quel, la marge de sécurité de la barre d'état remplacée par une valeur choisie.
const blocIPad = (() => {
  const css = lire("style.css"), debut = css.indexOf("@supports (-webkit-touch-callout: none) {");
  if (debut < 0) return "";
  let i = css.indexOf("{", debut) + 1, prof = 1; const d = i;
  while (prof && i < css.length) { if (css[i] === "{") prof++; else if (css[i] === "}") prof--; i++; }
  return css.slice(d, i - 1);
})();

titre("1. LA BARRE D'ÉTAT ET LA BANDE NOIRE (index.html, style.css)");
await section(async () => {
  const html = lire("index.html"), css = lire("style.css");
  const meta = (html.match(/<meta name="apple-mobile-web-app-status-bar-style" content="([^"]+)">/g) || []);
  verifier("la barre d'état n'est plus transparente : « black » (opaque, la page commence en dessous)",
    meta.length === 1 && /content="black"/.test(meta[0]) && !/black-translucent"/.test(html.replace(/<!--[\s\S]*?-->/g, "")), meta.join(" "));
  verifier("l'iPad (et lui seul) : --marge-haute = max(12 px, 2 × la barre d'état)",
    /:root \{ --marge-haute: max\(12px, calc\(env\(safe-area-inset-top, 0px\) \* 2\)\); \}/.test(blocIPad));
  verifier("la bande : noire, opaque (plus de background-clip: text), haute de --marge-haute, sans clic",
    /\.bande-haut-ipad \{[^}]*height: var\(--marge-haute\);[^}]*background-color: #000;[^}]*pointer-events: none;/.test(blocIPad) && !/background-clip/.test(blocIPad));
  const env = ["style.css", "camp_scene.css", "conseil.css", "grimoire_groupe.css", "grimoire_carte.css", "discussion_privee.css", "grimoire.css", "son_postit.css", "vocal.css", "loupe_cartes.css", "grimoire_regions.css"]
    .flatMap(f => (lire(f).match(/env\(safe-area-inset-top[^)]*\)/g) || []).map(x => f + " " + x));
  verifier("plus aucun bouton ne se cale sur la barre d'état seule : tous suivent --marge-haute", env.length === 2 && env.every(x => x.startsWith("style.css")), env.join(" | "));
  const v494 = ["camp_scene.css", "discussion_privee.css"].filter(f => /(inset-top\)\) \+ 40px|2\.5vh \+ 40px)/.test(lire(f)));
  verifier("les rustines v494 (+40 px sur écran tactile) sont retirées", v494.length === 0, v494.join(","));
});

const { chromium } = await import('/opt/node22/lib/node_modules/playwright/index.mjs');
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1366, height: 1024 } });
await p.route('**', r => r.request().url().startsWith(base) ? r.continue() : r.abort());
await p.route('**/firebase-app.js', r => r.fulfill({ contentType: 'text/javascript', headers: {'Access-Control-Allow-Origin':'*'}, body: FAUX_APP }));
await p.route('**/firebase-firestore.js', r => r.fulfill({ contentType: 'text/javascript', headers: {'Access-Control-Allow-Origin':'*'}, body: FAUX_FIRESTORE }));
// Le mode DEV, comme sur l'iPad de Nico : le bouton rouge en haut à droite (les régions) n'existe qu'avec lui.
await p.addInitScript(() => { try { localStorage.setItem("ivalis_DEV_MODE", "on"); } catch (e) {} });
const erreurs = []; p.on('pageerror', e => erreurs.push(e.message));
await p.goto(base + '/index.html'); await p.waitForTimeout(1500);
await p.evaluate(() => {
  window.jouerSonClic = () => {}; window.jouerSonEvenement = () => true; window.alert = () => {}; window.confirm = () => true;
  localStorage.setItem("ID_JOUEUR_COURANT", "J1");
  window.COMPTE_JOUEUR = { nom: "Ben", email: "", admin: false };
  window.LISTE_PARTIES_CACHE = [{ id: "P1", nom: "Les Lames d'Héra" }];
  window.fermerToutesLesFenetres = () => {};
  document.querySelectorAll('body > div[id^="ecran-"]').forEach(e => { if (e.id !== "ecran-grimoire") e.style.display = "none"; });
  window.afficherGrimoire();
});
await p.waitForTimeout(1300);
await p.evaluate(() => window.ouvrirGrimoire());
await p.waitForTimeout(1500);

// La place de chaque élément du haut, mesurée : les boutons posés à l'écran, et des témoins pour ceux qui n'y sont pas.
const mesurer = () => p.evaluate(() => {
  const haut = (el) => el ? Math.round(el.getBoundingClientRect().top * 10) / 10 : null;
  const temoin = (classe) => { const el = document.createElement("div"); el.className = classe; el.style.display = "block"; el.style.width = "40px"; el.style.height = "20px"; document.body.appendChild(el); const t = Math.round(parseFloat(getComputedStyle(el).top) * 10) / 10; el.remove(); return t; };
  const calcule = (id) => { const el = document.getElementById(id); return el ? Math.round(parseFloat(getComputedStyle(el).top) * 10) / 10 : null; };
  const bande = document.querySelector(".bande-haut-ipad"), cb = getComputedStyle(bande), rb = bande.getBoundingClientRect();
  const sonde = document.createElement("div"); sonde.style.cssText = "position:absolute; width:1px; height:var(--marge-haute)"; document.body.appendChild(sonde); const marge = sonde.offsetHeight; sonde.remove();
  const vh = window.innerHeight / 100;
  return {
    marge, vh,
    bande: { visible: cb.display !== "none", haut: rb.top, h: rb.height, l: rb.width, fond: cb.backgroundColor, clic: cb.pointerEvents, z: cb.zIndex, clip: cb.backgroundClip },
    nav: (() => { const el = document.querySelector("#menu-navigation-bas.nav-livre"); return el ? Math.round((innerHeight - el.getBoundingClientRect().bottom) * 10) / 10 : null; })(), /* (v520) en bas à droite : sa distance au bas */ son: haut(document.getElementById("bouton-son-rond")),   /* (v535) le bouton rond du son remplace le post-it */
    camp: temoin("bouton-camp-livre"), vocal: temoin("vocal-bord"), barreCamp: temoin("barre-camp"), fermerFeuilles: temoin("fermer-feuilles-camp"),
    quitterDp: temoin("quitter-dp"), inviterDp: temoin("inviter-dp"), loupePostit: temoin("loupe-postit"), rejoindre: temoin("bouton-rejoindre-combat"),
    bandeauVoyage: temoin("bandeau-voyage"), btnVoyage: temoin("btn-voyage"), retourMonde: temoin("btn-retour-monde"),
    conseil: temoin("cadre-conseil"),
    fermerCombat: calcule("btn-fermer-combat"), piste: calcule("piste-initiative-zone"), cerveau: calcule("banniere-cerveau-perdu"), apparition: calcule("placement-apparition"),
    voileTour: calcule("voile-tour-fermer"), jetons: calcule("affichage-tokens"), ongletsRaces: calcule("onglets-races"), retourClasse: calcule("btn-retour-classe")
  };
});
const injecter = (marge) => p.evaluate(([css]) => { let s = document.getElementById("emul-ipad"); if (!s) { s = document.createElement("style"); s.id = "emul-ipad"; document.head.appendChild(s); } s.textContent = css; },
  [marge === null ? "" : blocIPad.replace(/env\(safe-area-inset-top, 0px\)/g, marge + "px")]);
const attendus = (r, m) => [
  ["le bouton rouge du livre (v520 : en bas à droite, à 15 px du bas)", r.nav, 15], ["le bouton rond du son", r.son, 14 + m], ["le bouton du camp dans le livre", r.camp, 14 + m],
  ["le papier du vocal", r.vocal, m], ["les boutons du camp", r.barreCamp, Math.max(14, m)], ["la croix des feuilles du camp", r.fermerFeuilles, 14 + m],
  ["« Quitter la discussion »", r.quitterDp, 2.5 * r.vh + m], ["« L'inviter en privé »", r.inviterDp, 2.5 * r.vh + m], ["le marque-page de la loupe", r.loupePostit, m],
  ["« Rejoindre le combat »", r.rejoindre, 14 + m], ["le bandeau du voyage", r.bandeauVoyage, 2 * r.vh + m], ["le bouton voyage", r.btnVoyage, 2 * r.vh + m],
  ["le retour à la carte du monde", r.retourMonde, 2 * r.vh + m], ["le cadre du conseil", r.conseil, Math.max(12, m)],
  ["le menu du combat (en haut à droite)", r.fermerCombat, 3 * r.vh + m], ["la piste d'initiative", r.piste, 16 + m], ["la bannière « le poste ne répond plus »", r.cerveau, m],
  ["le bandeau des points d'apparition", r.apparition, m], ["la croix de la fenêtre sombre (DEV)", r.voileTour, 14 + m], ["les jetons", r.jetons, 15 + m],
  ["les onglets des races", r.ongletsRaces, 25 + m], ["le retour du choix de classe", r.retourClasse, 20 + m]
];
const tous = (r, m) => { const faux = attendus(r, m).filter(([, v, a]) => v === null || Math.abs(v - a) > 0.6); return { ok: !faux.length, detail: faux.map(([n, v, a]) => `${n} : ${v} au lieu de ${Math.round(a * 10) / 10}`).join(" ; ") }; };

titre("2. PC : RIEN NE BOUGE");
await section(async () => {
  await injecter(null); await p.waitForTimeout(200);
  const r = await mesurer();
  verifier("pas de bande, pas de marge", !r.bande.visible && r.marge === 0, JSON.stringify(r.bande));
  const t = tous(r, 0);
  verifier("les boutons du haut restent où ils étaient (bouton du son à 14…)", t.ok && r.son === 14, t.detail);
});

titre("3. IPAD, ANCIENNE ICÔNE (barre d'état transparente de 32 px) : la bande couvre le flou, les boutons dessous");
await section(async () => {
  await injecter(32); await p.waitForTimeout(250);
  const r = await mesurer();
  verifier("la bande : 64 px (2 × 32), toute la largeur, noire opaque, sans clic, au-dessus de tout",
    r.bande.visible && r.bande.haut === 0 && r.bande.h === 64 && r.bande.l === 1366 && r.bande.fond === "rgb(0, 0, 0)" && r.bande.clic === "none" && r.bande.z === "2147483647" && !/text/.test(r.bande.clip), JSON.stringify(r.bande));
  verifier("le flou mesuré sur la capture de Nico (59 points) est sous la bande", r.bande.h >= 59);
  const t = tous(r, 64);
  verifier("chaque bouton du haut descend sous la bande (bouton du son à 78 px…)", t.ok, t.detail);
  const coin = await p.evaluate(() => { const e = document.elementFromPoint(1331, 35); return e ? (e.closest(".bande-haut-ipad") ? "bande" : e.closest("#menu-navigation-bas") ? "menu" : e.tagName) : null; });
  const clic = await p.evaluate(() => { const r = document.querySelector("#menu-navigation-bas.nav-livre").getBoundingClientRect(); let e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); const ok = !!(e && e.closest("#menu-navigation-bas")); const ch = []; while (e && ch.length < 5) { ch.push(e.tagName + "#" + e.id + "." + (typeof e.className === "string" ? e.className : "")); e = e.parentElement; } return { ok, ch: ch.join(" < "), r: [r.left, r.top] }; });
  verifier("le menu du livre se touche ; la bande ne vole aucun toucher", clic.ok && coin !== "bande", coin + " | " + JSON.stringify(clic));
  if (process.env.CAPTURES) await p.screenshot({ path: process.env.CAPTURES + "/v519-ipad-ancienne-icone.png" });
});

titre("4. IPAD, ICÔNE REMISE (barre d'état noire, la page en dessous) : une bande de 12 px, les boutons juste dessous");
await section(async () => {
  await injecter(0); await p.waitForTimeout(250);
  const r = await mesurer();
  verifier("la bande : 12 px (plus de 10 px : iPadOS ne floute plus le haut de la page)", r.bande.visible && r.bande.h === 12 && r.marge === 12, JSON.stringify(r.bande));
  const t = tous(r, 12);
  verifier("les boutons du haut ne descendent que de 12 px (bouton du son à 26 px)", t.ok && r.son === 26, t.detail);
});

titre("5. LE MENU DEV DU COMBAT, LE BANDEAU DU QUOTA, LES POST-ITS AU-DESSUS DU LIVRE");
await section(async () => {
  await injecter(32); await p.waitForTimeout(200);
  const menu = await p.evaluate(async () => {
    window.toggleMenuCombat(); await new Promise(r => setTimeout(r, 700));
    const m = document.getElementById("menu-dev-combat"), ouvert = { style: m.style.top, haut: parseFloat(getComputedStyle(m).top) };
    window.fermerMenusCoulissantsCombat(); await new Promise(r => setTimeout(r, 700));
    return { ouvert, ferme: parseFloat(getComputedStyle(m).top) };
  });
  verifier("le menu DEV du combat descend jusque sous la bande, et repart caché en haut", menu.ouvert.style === "var(--marge-haute)" && menu.ouvert.haut === 64 && menu.ferme === -150, JSON.stringify(menu));
  const quota = await p.evaluate(() => { window.signalerQuotaFirestore({ code: "resource-exhausted" }); const e = document.getElementById("bandeau-quota-firestore"); const t = e ? e.getBoundingClientRect().top : null; if (e) e.remove(); window.QUOTA_FIRESTORE_SIGNALE = false; return t; });
  verifier("le bandeau « quota Firebase épuisé » sous la bande (76 px)", quota === 76, String(quota));
  const postit = await p.evaluate(() => {
    const scene = document.getElementById("grimoire-scene"); const garde = scene.style.getPropertyValue("--place-haut");
    scene.style.setProperty("--place-haut", "100px");
    const el = document.createElement("div"); el.className = "recit-ecriture voyage-postit a-gauche"; scene.appendChild(el);
    const t = el.getBoundingClientRect().top - scene.getBoundingClientRect().top; el.remove(); scene.style.setProperty("--place-haut", garde);
    return Math.round(t);
  });
  verifier("le post-it du voyage ne monte pas plus haut que 12 px sous la bande (place de 100 px au-dessus du livre)", postit === 12 + 64 - 100, String(postit));
  await injecter(null);
});
verifier("aucune erreur JavaScript", !erreurs.length, erreurs.slice(0, 3).join(" | "));

await b.close(); serveur.close();
console.log(`\n${echecs ? "❌ " + echecs + " échec(s)" : "✅ tout passe"}`);
process.exit(echecs ? 1 : 0);
