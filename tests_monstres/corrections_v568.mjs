// v568 — LE NOUVEAU LIVRE OUVERT ET LES NOUVELLES PAGES.
// Nico : « change les images du livre ouvert et des pages utilisées dans le livre, et rajoute dans leurs liens le
// q_auto,f_auto/ […] Fais bien attention à ce que tout soit à la même place qu'avec les anciennes pages et livres,
// quitte à déformer la taille des nouvelles pages. »
//   · les pages : les deux nouvelles textures, étirées sur la place des anciennes (100 % × 100 %), q_auto,f_auto ;
//   · le livre : la nouvelle image, q_auto,f_auto, posée pour que ses pages peintes tombent sur celles de l'ancienne ;
//   · les mesures du livre (LIVRE, ZONE, RELIURE) ne bougent pas : les pages tournantes restent à leur place.
// Lancer : node tests_monstres/corrections_v568.mjs   (CAPTURES=<dossier> pour les images réelles et les captures)
import fs from 'fs';
import http from 'http';
import path from 'path';

const RACINE = process.env.IVALIS_RACINE || '/home/user/Ivalis';
let echecs = 0;
const verifier = (l, c, d = "") => { if (!c) echecs++; console.log(`  ${l.padEnd(84)} ${c ? "OK" : "ÉCHEC"} ${d}`); };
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

// =========================================================================

titre("1. LES LIENS : LES NOUVELLES IMAGES, AVEC q_auto,f_auto");
await section(async () => {
  const r = await p.evaluate(() => {
    const img = document.querySelector(".grimoire-fond-livre");
    const fond = (sel) => { const e = document.querySelector(sel); return e ? getComputedStyle(e, "::before").backgroundImage : ""; };
    return { livre: img ? img.src : "", g: fond(".page-papier.gauche:not(.page-carte)"), d: fond(".page-papier.droite:not(.page-carte)"),
             vg: getComputedStyle(document.documentElement).getPropertyValue("--image-page-gauche"), vd: getComputedStyle(document.documentElement).getPropertyValue("--image-page-droite") };
  });
  verifier("le livre ouvert : Livre_ancien_v4 en q_auto,f_auto", /\/image\/upload\/q_auto,f_auto\/Livre_ancien_v4_nwd5ag\.png$/.test(r.livre), r.livre.replace(/cloudinary\.com\/[^/]+/, "…"));
  verifier("la page de gauche : la nouvelle texture en q_auto,f_auto", /q_auto,f_auto\/8BECB4B0-AFDF-40B7-BCAD-C0A5BD055870_z4xi0m\.png/.test(r.vg) && /8BECB4B0/.test(r.g), r.g.replace(/cloudinary\.com\/[^/]+/, "…"));
  verifier("la page de droite : la nouvelle texture en q_auto,f_auto", /q_auto,f_auto\/31ECBF7F-6D3B-43EF-90F7-94E9DB4F1D8F_t92sst\.png/.test(r.vd) && /31ECBF7F/.test(r.d), r.d.replace(/cloudinary\.com\/[^/]+/, "…"));
  const g = lire("grimoire.js");
  verifier("préchargées avec le livre (grimoire.js), plus l'ancien livre local", /livre: globalThis\.IMAGES\.url\("img:Livre_ancien_v4_nwd5ag\.png"\)/.test(g) && /pageGauche: globalThis\.IMAGES\.url\("img:8BECB4B0/.test(g) && /pageDroite: globalThis\.IMAGES\.url\("img:31ECBF7F/.test(g) && !/livre_ouvert\.webp/.test(g));
  verifier("plus les anciennes textures dans le jeu", !/page_gauche_hl12vn|page_droite_kbgrbp/.test(g + lire("index.html")));
});

titre("2. TOUT À LA MÊME PLACE");
// Les bords des pages peintes : ancienne image (2000 × 1117) x 251 → 1764,5, y 57 → 1050 ;
// nouvelle (1678 × 937) x 197 → 1485,5, y 44 → 889 (mesurés sur les images).
await section(async () => {
  for (const [w, h] of [[1194, 834], [1920, 1080], [1366, 1024], [2732, 2048]]) {
    await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(500);
    const r = await p.evaluate(() => {
      const sc = document.querySelector(".grimoire-scene"), img = document.querySelector(".grimoire-fond-livre"), lv = document.querySelector("#ecran-grimoire .grimoire-livre");
      const S = sc.getBoundingClientRect(), I = img.getBoundingClientRect(), L = lv.getBoundingClientRect();
      return { S: { x: S.left, y: S.top, w: S.width, h: S.height }, I: { x: I.left, y: I.top, w: I.width, h: I.height }, L: { x: L.left, y: L.top, w: L.width, h: L.height } };
    });
    const s = r.S.w / 2000;   // pixels d'écran par pixel de l'ancienne image
    const vers = (xn, yn) => ({ x: r.I.x + xn * r.I.w / 1678, y: r.I.y + yn * r.I.h / 937 });   // un point de la nouvelle image, à l'écran
    const hg = vers(197, 44), bd = vers(1485.5, 889);
    const attendu = { hg: { x: r.S.x + 251 * s, y: r.S.y + 57 * s }, bd: { x: r.S.x + 1764.5 * s, y: r.S.y + 1050 * s } };
    const ecart = Math.max(Math.abs(hg.x - attendu.hg.x), Math.abs(hg.y - attendu.hg.y), Math.abs(bd.x - attendu.bd.x), Math.abs(bd.y - attendu.bd.y));
    verifier(`${w} × ${h} : les pages peintes du nouveau livre sur celles de l'ancien (écart < 1 px)`, ecart < 1, ecart.toFixed(2) + " px");
    // les pages tournantes (ZONE 251, 62 → 1765, 1046) gardent leur place dans la scène
    const zone = Math.max(Math.abs(r.L.x - (r.S.x + 251 * s)), Math.abs(r.L.y - (r.S.y + 62 * s)), Math.abs(r.L.w - 1514 * s), Math.abs(r.L.h - 984 * s));
    verifier(`${w} × ${h} : …les pages du livre restent à leur place (ZONE)`, zone < 1, zone.toFixed(2) + " px");
    await cap(`v568_livre_${w}x${h}`);
  }
  await p.setViewportSize({ width: 1194, height: 834 }); await p.waitForTimeout(400);
  const css = lire("grimoire.css");
  verifier("les pages s'étirent toujours sur toute leur place (100 % × 100 %)", /\.page-papier::before \{[^}]*center \/ 100% 100% no-repeat/.test(css));
  verifier("la carte du monde garde son ancienne texture (v544)", /\.page-papier\.page-carte\.gauche::before, \.page-papier\.page-carte\.droite::before \{ background-image: url\('images\/grimoire\/page\.webp\?v=1'\); \}/.test(css));
});

titre("3. LE CODE");
await section(async () => {
  verifier("version 568", Number(JSON.parse(lire("version.json")).version) >= 568 && /VERSION_IVALIS = (\d+)/.test(lire("trace_combat.js")) && Number(lire("trace_combat.js").match(/VERSION_IVALIS = (\d+)/)[1]) >= 568);
  const ix = lire("index.html"), v = (f) => Number((ix.match(new RegExp(f.replace(".", "\\.") + "\\?v=(\\d+)")) || [0, 0])[1]);
  verifier("grimoire.js et grimoire.css ont monté de version", v("grimoire.js") >= 63 && v("grimoire.css") >= 46, `${v("grimoire.js")} / ${v("grimoire.css")}`);
  verifier("aucune erreur JavaScript", erreurs.length === 0, erreurs.slice(0, 3).join(" | "));
});

await b.close(); serveur.close();
console.log(`\n${echecs ? echecs + " CONTRÔLE(S) EN ÉCHEC" : "TOUS LES CONTRÔLES PASSENT"}`);
process.exit(echecs ? 1 : 0);
