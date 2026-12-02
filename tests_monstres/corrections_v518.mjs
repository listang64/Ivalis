// v518 — LES TECHNIQUES DES MONSTRES SUIVENT LES RÈGLES DE LA FORGE ACTUELLE (monstres_competences.js, effetAutorise) :
// une deuxième Attaque Magique d'un autre élément ; un seul soin ; la Distance selon l'arme (ou sur un soin) ; Lumière et
// Magie du sang sur des dégâts magiques ; Poussée et Illusion jugées sur leur action ; Ténèbres pas « sans arme » ;
// Magie du sang à un cran.
// Lancer : node tests_monstres/corrections_v518.mjs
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
const { chromium } = await import('/opt/node22/lib/node_modules/playwright/index.mjs');
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1194, height: 834 } });
await p.route('**', r => r.request().url().startsWith(base) ? r.continue() : r.abort());
await p.route('**/firebase-app.js', r => r.fulfill({ contentType: 'text/javascript', headers: {'Access-Control-Allow-Origin':'*'}, body: FAUX_APP }));
await p.route('**/firebase-firestore.js', r => r.fulfill({ contentType: 'text/javascript', headers: {'Access-Control-Allow-Origin':'*'}, body: FAUX_FIRESTORE }));
const erreurs = []; p.on('pageerror', e => erreurs.push(e.message));
await p.goto(base + '/index.html'); await p.waitForTimeout(1500);

titre("1. LES RÈGLES DE LA FORGE, POUR LES MONSTRES");
await section(async () => {
  const r = await p.evaluate(() => {
    const R = window.REGLES_TECHNIQUES_MONSTRES;
    const e = (Nom, Modificateur = "AUCUN", racine = true, extra) => Object.assign({ id: "E_" + Nom, Nom, Modificateur, Type_Mecanique: racine ? "Action/Global" : "Spatial", Type_Mecanique_2: "", Cout_PT: "1", Valeur: 5 }, extra || {});
    const AM = e("Attaque Magique", "INTELLIGENCE"), AL = e("Attaque légère", "DEXTÉRITÉ"), SOIN = e("Soin", "SAGESSE"), SOIN2 = e("Soin de groupe", "SAGESSE");
    const DIST = e("Distance", "AUCUN", false), ZONE = e("Zone", "AUCUN", false), LUM = e("Lumière", "AUCUN", false), SANG = e("Magie du sang", "AUCUN", false);
    const POUSSEE = e("Poussée", "FORCE"), ILLU = e("Illusion", "CHARISME"), TEN = e("Ténèbres", "INTELLIGENCE");
    const ok = (ch, eff, mod) => R.effetAutorise(ch, eff, !!mod);
    const out = {};
    // Deux Attaques Magiques, d'éléments différents ; pas de troisième ; pas d'Attaque légère avec elles.
    let c = R.nouveauChantier("Magie", 3); const a1 = R.poserAction(c, AM, 1);
    out.deuxiemeAM = ok(c, AM); const a2 = R.poserAction(c, AM, 1);
    out.elementsDiff = !!a1.element && !!a2.element && a1.element !== a2.element;
    out.troisiemeAM = ok(c, AM); out.legereApres = ok(c, AL);
    // Un seul soin.
    c = R.nouveauChantier("Magie", 3); R.poserAction(c, SOIN, 1);
    out.soin2 = ok(c, SOIN2); out.soinMod = ok(c, SOIN2, true);
    // La Distance : selon l'arme, ou sur un soin.
    c = R.nouveauChantier("Arme lourde CAC", 3); R.poserAction(c, e("Attaque lourde", "FORCE"), 1);
    out.distCAC = ok(c, DIST, true);
    c = R.nouveauChantier("Arme lourde CAC", 3); R.poserAction(c, SOIN, 1); out.distSoin = ok(c, DIST, true);
    c = R.nouveauChantier("Arme polyvalente", 3); R.poserAction(c, e("Attaque lourde", "FORCE"), 1); out.distPoly = ok(c, DIST, true);
    // Lumière et Magie du sang : des dégâts magiques.
    c = R.nouveauChantier("Arme polyvalente", 3); R.poserAction(c, e("Attaque lourde", "FORCE"), 1); out.lumPhys = ok(c, LUM, true);
    c = R.nouveauChantier("Magie", 3); R.poserAction(c, AM, 1); out.lumMag = ok(c, LUM, true); out.sangMag = ok(c, SANG, true);
    out.sangMax = R.maxEmpilements(SANG);
    // Poussée et Illusion : jugées sur leur action.
    c = R.nouveauChantier("Magie", 3); R.poserAction(c, POUSSEE, 1);
    out.zoneSurPoussee = ok(c, ZONE, true); R.poserAction(c, AM, 1); out.zoneAutreAction = ok(c, ZONE, true);
    c = R.nouveauChantier("Magie", 3); R.poserAction(c, ILLU, 1);
    out.zoneSurIllusion = ok(c, ZONE, true); R.poserAction(c, AM, 1); out.zoneApresIllusion = ok(c, ZONE, true);
    // Ténèbres : pas sans arme.
    c = R.nouveauChantier("Sans arme / Arme rp", 3); out.tenebresSansArme = window.estSortDeClasse ? ok(c, TEN) : false;
    return out;
  });
  verifier("une deuxième Attaque Magique, dans un autre élément", r.deuxiemeAM && r.elementsDiff, JSON.stringify(r));
  verifier("…pas de troisième, ni d'Attaque légère avec elles", !r.troisiemeAM && !r.legereApres);
  verifier("un seul soin par technique (socle ou sous-effet)", !r.soin2 && !r.soinMod);
  verifier("la Distance : pas avec une arme de contact, oui avec une arme polyvalente ou sur un soin", !r.distCAC && r.distSoin && r.distPoly);
  verifier("Lumière : seulement sur des dégâts magiques ; Magie du sang aussi, à un cran", !r.lumPhys && r.lumMag && r.sangMag && r.sangMax === 1);
  verifier("Poussée et Illusion : la Zone refusée sur LEUR action, permise sur une autre", !r.zoneSurPoussee && r.zoneAutreAction && !r.zoneSurIllusion && r.zoneApresIllusion);
  verifier("Ténèbres ne se lance pas sans arme", r.tenebresSansArme === false);
  verifier("aucune erreur de page", !erreurs.length, erreurs.join(" | ").slice(0, 200));
});

titre("2. LES VERSIONS");
await section(async () => {
  const h = lire("index.html");
  verifier("index.html : monstres_competences 38", Number((h.match(/monstres_competences\.js\?v=(\d+)/) || [])[1]) >= 38);
  verifier("version 518 au moins", Number((lire("version.json").match(/"version": (\d+)/) || [])[1]) >= 518 && Number((lire("trace_combat.js").match(/VERSION_IVALIS = (\d+)/) || [])[1]) >= 518);
});

await b.close(); serveur.close();
console.log(echecs ? `\n❌ ${echecs} échec(s)` : "\n✅ Tous les contrôles passent.");
process.exit(echecs ? 1 : 0);
