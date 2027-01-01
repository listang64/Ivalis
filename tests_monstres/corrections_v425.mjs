// v425 — LA ROUE CRANTÉE ROUGE DES FILS INVISIBLES (mode DEV).
// Nico : « quand le mode dev est activé (et uniquement là), à côté de chaque barre
// dans les fils invisibles (relations entre PNJ / PJ), une toute petite roue crantée
// rouge qui ouvre une réglette pour changer manuellement les jauges ; pour les tests ».
// Sur la vraie page (le décor du banc v414). Captures : V425_CAPTURES=dossier.
// Lancer : node tests_monstres/corrections_v425.mjs
import fs from 'fs';
import http from 'http';
import path from 'path';

const RACINE = process.env.IVALIS_RACINE || '/home/user/Ivalis';
let echecs = 0;
const verifier = (l, c, d = "") => { if (!c) echecs++; console.log(`  ${l.padEnd(78)} ${c ? "OK" : "ÉCHEC"} ${d}`); };
const lire = (f) => { try { return fs.readFileSync(path.join(RACINE, f), 'utf-8'); } catch (e) { return ""; } };
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json' };
const serveur = http.createServer((req, res) => {
  const chemin = path.join(RACINE, decodeURIComponent(req.url.split('?')[0]));
  if (!chemin.startsWith(RACINE) || !fs.existsSync(chemin) || fs.statSync(chemin).isDirectory()) { res.writeHead(404); res.end('non trouvé'); return; }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(chemin)] || 'text/plain' }); res.end(fs.readFileSync(chemin));
});
await new Promise(r => serveur.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${serveur.address().port}`;
const FAUX_APP = `export const initializeApp = () => ({}); export const getApp = () => ({}); export const BANC_IVALIS = true;`;
// Une petite base en mémoire : ce qui s'écrit (setDoc, addDoc, updateDoc) se relit (getDoc, transactions).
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
    (window.__journal = window.__journal || []).push({ chemin, mode, t: Date.now(), data: JSON.parse(JSON.stringify(data, (k, v) => v && v.__supprimer ? "<supprimé>" : v)) });
    if (chemin === "Systeme_Parties/P1" && typeof window.__surPartie === "function") {
      const copie = cloner(d[chemin]);
      setTimeout(() => window.__surPartie(copie), 0);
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
  export const setDoc = async (ref, data, options) => { ecrire(ref.chemin, data, options && options.merge ? "merge" : "set"); };
  export const updateDoc = async (ref, data) => { ecrire(ref.chemin, data, "update"); };
  export const deleteDoc = async (ref) => { delete docs()[ref.chemin]; (window.__suppressions = window.__suppressions || []).push(ref.chemin); };
  let n = 0;
  export const addDoc = async (c, data) => { const id = "m" + (++n) + "_" + Date.now(); docs()[c.col + "/" + id] = cloner(data); (window.__ajouts = window.__ajouts || []).push({ col: c.col, id, t: Date.now(), data: cloner(data) }); return { id }; };
  export const deleteField = () => SUPPR; export class FieldPath { constructor(...s){this.s=s;} }
  export const arrayUnion = (...v) => v; export const arrayRemove = (...v) => v;
  export const increment = (k) => k; export const serverTimestamp = () => Date.now();
  export const onSnapshot = () => () => {};
  export const writeBatch = () => { const ops = []; return { set(r, d, o){ ops.push(() => ecrire(r.chemin, d, o && o.merge ? "merge" : "set")); }, update(r, d){ ops.push(() => ecrire(r.chemin, d, "update")); },
    delete(r){ ops.push(() => { delete docs()[r.chemin]; }); }, commit: async () => { ops.forEach(f => f()); } }; };
  export const runTransaction = async (_d, fn) => {
    const ops = [];
    const tx = { get: async (r) => { const d = docs()[r.chemin]; return { exists: () => !!d, data: () => cloner(d || {}) }; },
                 update(r, d) { ops.push(() => ecrire(r.chemin, d, "update")); return tx; },
                 set(r, d, o) { ops.push(() => ecrire(r.chemin, d, o && o.merge ? "merge" : "set")); return tx; },
                 delete(r) { ops.push(() => { delete docs()[r.chemin]; }); return tx; } };
    const res = await fn(tx);
    ops.forEach(f => f());
    return res;
  };
  export const Timestamp = { now: () => Date.now() };
`;
const CAPTURES = process.env.V425_CAPTURES || "";
const { chromium } = await import('/opt/node22/lib/node_modules/playwright/index.mjs');
const b = await chromium.launch();
// La table (le banc n'a pas Internet) : du bois dessiné sur place, 1672 × 941.
const TABLE = await (async () => { const pg = await b.newPage(); const u = await pg.evaluate(() => { const c = document.createElement("canvas"); c.width = 1672; c.height = 941;
  const x = c.getContext("2d"); x.fillStyle = "#130c06"; x.fillRect(0, 0, 1672, 941); x.fillStyle = "#7a4a26"; x.fillRect(170, 55, 1470, 835); return c.toDataURL("image/png"); });
  await pg.close(); return Buffer.from(u.split(",")[1], "base64"); })();
// Les cartes régionales (le banc n'a pas Internet) : dessinées sur place ; le
// désert d'Etheria (5) et l'île aux marchés (7) en paysage, les autres en portrait.
const dessinerCarte = async (w, h, teinte, texte) => { const pg = await b.newPage(); const u = await pg.evaluate(([w, h, teinte, texte]) => { const c = document.createElement("canvas"); c.width = w; c.height = h;
  const x = c.getContext("2d"); x.fillStyle = teinte; x.fillRect(0, 0, w, h); x.strokeStyle = "#3a2210"; x.lineWidth = 12; x.strokeRect(20, 20, w - 40, h - 40);
  x.fillStyle = "#3a2210"; x.font = "bold 90px serif"; x.fillText(texte, 80, h / 2); return c.toDataURL("image/png"); }, [w, h, teinte, texte]);
  await pg.close(); return Buffer.from(u.split(",")[1], "base64"); };
const CARTE_PORTRAIT = await dessinerCarte(1000, 1400, "#c9b48a", "PORTRAIT");
const CARTE_PAYSAGE = await dessinerCarte(1800, 1100, "#b9c48a", "PAYSAGE");
const imagesDemandees = [];
const p = await b.newPage({ viewport: { width: 1194, height: 834 }, deviceScaleFactor: CAPTURES ? 2 : 1 });
// Les IA (Gemini), simulées : le Narrateur lite, les annonces, le titre d'un chapitre.
const appelsIA = [];
let iaEnPanne = false, refusPlume = false, panneCle1 = false;
await p.route('**', r => { const u = r.request().url();
  if (u.startsWith(base)) return r.continue();
  if (/BG_tjiigl/.test(u)) return r.fulfill({ status: 200, contentType: 'image/png', body: TABLE });
  if (/res\.cloudinary\.com\/.*IMG_(1894|1892|1900|1893|1897|1903|1979|2189|1984|1977|1981|2229|2230|2231|2238|2239|2240|2241|2242|2243|2244|2248)_/.test(u)) { imagesDemandees.push(u); return r.fulfill({ status: 200, contentType: 'image/png', headers: { 'Access-Control-Allow-Origin': '*' }, body: /IMG_1893|IMG_1903|IMG_2231/.test(u) ? CARTE_PAYSAGE : CARTE_PORTRAIT }); }
  return r.abort(); });
// Le village (le banc n'a pas Internet) : un dessin à fond transparent, 1672 × 941, avec un repère à chaque bord.
const VILLAGE = await (async () => { const pg = await b.newPage(); const u = await pg.evaluate(() => { const c = document.createElement("canvas"); c.width = 1672; c.height = 941;
  const x = c.getContext("2d"); x.fillStyle = "rgba(90,60,30,0.85)"; x.beginPath(); x.ellipse(836, 470, 760, 420, 0, 0, 7); x.fill();
  x.fillStyle = "#e9d8b0"; x.font = "bold 120px serif"; x.fillText("VILLAGE", 560, 500); x.fillStyle = "#c00"; x.fillRect(0, 0, 40, 941); x.fillStyle = "#00c"; x.fillRect(1632, 0, 40, 941);
  return c.toDataURL("image/png"); }); await pg.close(); return Buffer.from(u.split(",")[1], "base64"); })();
const villageDemande = [];
await p.route(/res\.cloudinary\.com\/.*IMG_2275_ncxeo8/, r => { villageDemande.push(r.request().url()); r.fulfill({ status: 200, contentType: 'image/png', headers: { 'Access-Control-Allow-Origin': '*' }, body: VILLAGE }); });
await p.route('**/firebase-app.js', r => r.fulfill({ contentType: 'text/javascript', headers: {'Access-Control-Allow-Origin':'*'}, body: FAUX_APP }));
await p.route('**/firebase-firestore.js', r => r.fulfill({ contentType: 'text/javascript', headers: {'Access-Control-Allow-Origin':'*'}, body: FAUX_FIRESTORE }));
await p.route('**/generativelanguage.googleapis.com/**', r => {
  const corps = JSON.parse(r.request().postData() || "{}");
  const sys = ((corps.systemInstruction || {}).parts || [{}])[0].text || "", txt = (((corps.contents || [])[0] || {}).parts || [{}])[0].text || "";
  const cle = new URL(r.request().url()).searchParams.get("key");
  appelsIA.push({ url: r.request().url(), sys, txt, cle, config: corps.generationConfig || {} });
  if (panneCle1 && cle === "cle-banc") return r.fulfill({ status: 402, contentType: 'application/json', headers: {'Access-Control-Allow-Origin':'*'}, body: '{"error":{"message":"Your prepayment credits are depleted"}}' });
  if (refusPlume && /gemini-3\.8-flash/.test(r.request().url())) return r.fulfill({ status: 404, contentType: 'application/json', headers: {'Access-Control-Allow-Origin':'*'}, body: '{"error":{"message":"inconnu"}}' });
  if (iaEnPanne) return r.fulfill({ status: 500, contentType: 'application/json', headers: {'Access-Control-Allow-Origin':'*'}, body: '{"error":{"message":"panne"}}' });
  let rep = "Je vois Thorin lever sa chope bien haut ; il trinque, avec un sourire qui ne présage rien de bon, « à la santé de ce vieux grincheux de Varos ! »";
  if (/donnes leur titre aux chapitres/.test(sys)) rep = "La tournée du nain";
  else if (/annonce du jeu/.test(sys)) rep = "Le jour se lève sur la route, et je compte nos pas.";
  r.fulfill({ status: 200, contentType: 'application/json', headers: {'Access-Control-Allow-Origin':'*'},
    body: JSON.stringify({ candidates: [{ content: { parts: [{ text: rep }] } }], usageMetadata: { totalTokenCount: 120 } }) });
});
const erreurs = []; p.on('pageerror', e => erreurs.push(e.message)); p.on('console', m => { if (m.type() === 'error' && /Grimoire/.test(m.text())) console.log('CONSOLE', m.text()); });
await p.goto(base + '/index.html'); await p.waitForTimeout(1200);
const titre = (t) => console.log("\n" + t);
const section = async (f) => { try { await f(); } catch (e) { verifier("la section a pu tourner", false, String(e && e.message || e).slice(0, 180)); } };
const etat = () => p.evaluate(() => window.grimoireEtat());
const page = () => p.evaluate(() => window.GRIMOIRE_PAGEFLIP.getCurrentPageIndex());
const attendreQue = async (f, ms = 6000) => { for (let i = 0; i < ms / 100; i++) { if (await f()) return true; await p.waitForTimeout(100); } return false; };
const cliquer = (sel) => p.evaluate((sel) => document.querySelector(sel).click(), sel);
const centre = (sel) => p.evaluate((sel) => { const el = document.querySelector(sel); if (!el) return null; const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height }; }, sel);
const dans = (x, y, sel) => p.evaluate(([x, y, sel]) => { const el = document.elementFromPoint(x, y); return !!(el && el.closest(sel)); }, [x, y, sel]);
const dessus = (x, y) => p.evaluate(([x, y]) => { const el = document.elementFromPoint(x, y); return el ? (el.id || "") + "|" + (el.className && el.className.baseVal !== undefined ? el.className.baseVal : el.className) : "rien"; }, [x, y]);
const angleDe = (t) => { const m = /matrix\(([-\d.e]+), ([-\d.e]+)/.exec(t || ""); return m ? Math.atan2(Number(m[2]), Number(m[1])) * 180 / Math.PI : 0; };
const relayer = (msgs, initial) => p.evaluate(([m, i]) => window.livreRecitMessages(m, { initial: i }), [msgs, !!initial]);

// Le joueur J1 joue Thorin ; J2 joue Lyra.
await p.evaluate(() => {
  localStorage.setItem("ID_JOUEUR_COURANT", "J1"); localStorage.setItem("ivalis_GEMINI_API_KEY", "cle-banc"); localStorage.setItem("ivalis_GEMINI_API_KEY_2", "cle-seconde");
  window.__sons = []; window.__clics = 0; window.__appels = []; window.__entrees = []; window.__tours = 0; window.__jets = []; window.__vieux = [];
  window.jouerSonEvenement = (id) => { window.__sons.push([id, Date.now()]); return true; };
  window.jouerSonClic = () => { window.__clics++; };
  window.fermerToutesLesFenetres = () => {};
  window.COMPTE_JOUEUR = { nom: "Ben", email: "ben@ivalis.fr", admin: false };
  window.LISTE_PARTIES_CACHE = [{ id: "P1", nom: "Les Lames d'Héra" }];
  const heros = [{ idPersonnage: "H1", idJoueur: "J1", prenom: "Thorin", nom: "Ironfoot", race: "Nain", classe: "Guerrier", actif: true, urlCloudinary: "portrait-thorin.png" },
                 { idPersonnage: "H2", idJoueur: "J2", prenom: "Lyra", nom: "Sombreval", actif: true, urlCloudinary: "" }];
  window.PERSOS_JOUEURS_PARTIE = heros; window.PERSOS_PARTIE = heros.slice();
  window.PORTES_GRIMOIRE = {
    verifierCle: async () => true, creerPartie: async () => "P_NEUVE",
    verifierMdpPartie: async (id, m) => ({ ok: m === "sel" }),
    entrerDansPartie: (id) => { window.__entrees.push(id); window.ID_PARTIE_COURANTE = id; document.getElementById("ecran-jeu").style.display = "block"; }
  };
  ["ouvrirChatbox", "ouvrirMenuPersonnages", "ouvrirPopupRencontre", "ouvrirParametres"].forEach(n => { window[n] = () => window.__appels.push(n); });
  window.declencherTourIA = async () => { window.__tours++; };
  window.__vraiJet = window.lancerJetPourHeros;
  window.lancerJetPourHeros = async (id, c) => { window.__jets.push([id, c]); return true; };
  // L'ancien chat : ce qu'il ferait par-dessus le livre.
  window.lancerRecitDynamique = () => window.__vieux.push("parchemin");
  window.majRecitDynamique = () => window.__vieux.push("parchemin+");
  window.annoncerJetsDemandes = () => window.__vieux.push("bandeau");
  const attente = window.afficherEcranAttente;
  window.afficherEcranAttente = (t) => { window.__vieux.push("attente:" + (t || "")); };
  document.querySelectorAll('body > div[id^="ecran-"]').forEach(e => { if (e.id !== "ecran-grimoire") e.style.display = "none"; });
  window.afficherGrimoire();
});
await p.waitForTimeout(1300);
await p.evaluate(() => window.ouvrirGrimoire());
await p.waitForTimeout(1200);


// Les boîtes de la carte du livre (dans le désordre) : 1 la forêt, 3 le désert (paysage),
// 7 le mont Pletia, 8 l'île aux marchés (paysage). Le groupe est dans le désert (5).
const boite = (n, x, y) => ({ numero: n, points: [{ x, y }, { x: x + 140, y }, { x: x + 140, y: y + 110 }, { x, y: y + 110 }] });
await p.evaluate((zones) => {
  window.ZONES_LIVRE = zones;
  window.__nuages = 0;
  const vraies = window.jouerTraverseeNuages;
  window.jouerTraverseeNuages = async (o) => { window.__nuages++; return vraies ? vraies(o) : null; };
}, { 8: boite(8, 1000, 520), 1: boite(1, 180, 200), 3: boite(3, 380, 560), 7: boite(7, 1150, 220) });
await cliquer("#grimoire-btn-charger");
await p.waitForTimeout(700);
await cliquer('#grimoire-liste-parties [data-id="P1"]');
await p.waitForTimeout(150);
await p.fill("#grimoire-mdp-partie", "sel");
await p.evaluate(() => window.appliquerVoyageDeLaPartie && window.appliquerVoyageDeLaPartie({ Position_Groupe: { Region: 5, x: 0.42, y: 0.55 } }));
await cliquer("#grimoire-valider-partie");
await p.evaluate(() => window.appliquerVoyageDeLaPartie && window.appliquerVoyageDeLaPartie({ Position_Groupe: { Region: 5, x: 0.42, y: 0.55 } }));
const pose = () => attendreQue(() => p.evaluate(() => window.GRIMOIRE_PAGEFLIP.getState() === "read" && !window.GRIMOIRE.defileEnCours()), 8000);
await p.waitForTimeout(1500);
const cap = async (nom) => { if (CAPTURES) await p.screenshot({ path: CAPTURES + "/" + nom + ".png" }); };
await p.evaluate(() => {
  window.verifierMdpParametres = async (m) => m === "rune";
  window.confirmerRetourMenu = () => window.__appels.push("retour-menu");
  window.confirmerQuitterJeu = () => window.__appels.push("quitter-jeu");
});
const visible = (sel) => p.evaluate((sel) => { const el = document.querySelector(sel); if (!el) return false; const s = getComputedStyle(el); const r = el.getBoundingClientRect(); return s.display !== "none" && s.visibility !== "hidden" && Number(s.opacity) > 0 && r.width > 0 && r.height > 0; }, sel);
const vueParam = () => p.evaluate(() => window.GRIMOIRE_PARAMETRES.vue());

// Le portrait de Doros (le banc n'a pas Internet) : un petit carré servi sur place.
const PNG_DOROS = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");
await p.route(/PNJ\/doros\.png/, r => r.fulfill({ status: 200, contentType: 'image/png', headers: { 'Access-Control-Allow-Origin': '*' }, body: PNG_DOROS }));
// LE RÉSEAU DE LA PARTIE : Doros (le centre), Koré, Myrto (morte), Thorin et Lyra, et seize autres que Doros connaît.
const graine = (i) => ((i * 37) % 100) - 50;
await p.evaluate(() => {
  const d = window.__docs, P = "Systeme_Parties/P1/";
  const ame = (id, type, nom, extra) => { d[P + "Ames/" + id] = { id, type, nom, ref: id, statut: "vivant", humeur: null,
    psyche: { traits: { prudence: 20, impulsivite: 80, loyaute: 60, empathie: 40, orgueil: 90, sociabilite: 50 }, valeurs: ["honneur"], objectifs: ["Venger son honneur contre Thorin"], faille: "Il ne pardonne pas", masque: "Bourru", style: "Rauque" }, ...(extra || {}) }; };
  const fiche = (id, nom, metier, url) => { d["Monde_PNJ/" + id] = { Nom_PNJ: nom, Occupation: metier, Race: "Humain", ID_Partie: "P1", ID_Lieu: "L_1", Statut: "Vivant", URL_Cloudinary: url || "", Secret_Mental: "Il vole la recette", Version_Creation: 414 }; };
  ame("PNJ_DOROS", "pnj", "Doros", { humeur: { emotion: "colere", intensite: 2, cause: "Thorin l'a humilié", jusquA: 9 } }); fiche("PNJ_DOROS", "Doros", "Docker", "https://res.cloudinary.com/x/image/upload/v1/PNJ/doros.png");
  ame("PNJ_KORE", "pnj", "Dame Koré"); fiche("PNJ_KORE", "Dame Koré", "Grande prêtresse");
  ame("PNJ_MYRTO", "pnj", "Myrto", { statut: "mort" }); fiche("PNJ_MYRTO", "Myrto", "Tavernière");
  ame("H1", "heros", "Thorin"); ame("H2", "heros", "Lyra");
  const L = (de, vers, axes, extra) => { d[`${P}Liens/${de}~${vers}`] = { de, vers, axes: { confiance: 0, respect: 0, attachement: 0, dette: 0, crainte: 0, familiarite: 60, ...axes }, origine: "rencontre", etiquette: "", histoire: "", derniers: [], ...(extra || {}) }; };
  L("PNJ_DOROS", "H1", { confiance: -60, respect: -40, attachement: -70, crainte: 10, familiarite: 30 }, { derniers: [{ n: 1, tour: 1, resume: "Thorin a humilié Doros au marché.", acteur: "H1", cible: "PNJ_DOROS", ecarts: { respect: -8, attachement: -10 } },
                 // (v417) un témoignage : Doros a vu Thorin bousculer Koré — pas « entre eux », l'encart ne le montre pas
                 { n: 7, tour: 2, resume: "Thorin a bousculé Dame Koré.", acteur: "H1", cible: "PNJ_KORE", ecarts: { confiance: -3 } }] });
  L("PNJ_DOROS", "H2", { confiance: 60, attachement: 70, respect: 50, dette: 45, familiarite: 80 });
  L("PNJ_DOROS", "PNJ_KORE", { respect: 40, crainte: 20, confiance: 10, familiarite: 90 }, { origine: "preexistant", etiquette: "patron", histoire: "Koré possède les quais." });
  L("PNJ_DOROS", "PNJ_MYRTO", { attachement: 50, confiance: 40, familiarite: 70 });
  L("H1", "PNJ_DOROS", { attachement: -20, familiarite: 40 }); L("H2", "PNJ_DOROS", { attachement: 30, confiance: 20, familiarite: 50 });
  L("PNJ_KORE", "PNJ_DOROS", { respect: 10, confiance: 15, familiarite: 90 }, { etiquette: "employé" });
  for (let i = 1; i <= 14; i++) { ame("PNJ_N" + i, "pnj", "Voisin " + i); fiche("PNJ_N" + i, "Voisin " + i, "Pêcheur"); L("PNJ_DOROS", "PNJ_N" + i, { confiance: ((i * 37) % 100) - 50, attachement: ((i * 53) % 100) - 50, familiarite: 10 + i * 3 }); }
  d[P + "Souvenirs/s1"] = { ame: "PNJ_DOROS", texte: "Thorin m'a humilié au marché, devant mes frères.", sujets: ["H1"], importance: 3, tour: 1, dateJeu: "Jour 2 de l'an 1000" };
  d[P + "Souvenirs/s2"] = { ame: "PNJ_DOROS", texte: "Lyra m'a soigné la main.", sujets: ["H2"], importance: 1, tour: 3, dateJeu: "Jour 4 de l'an 1000" };
  d[P + "Social/etat"] = { tour: 3, compteur: 1, historique: [], messages: [] };
  d[P + "Evenements_Sociaux/000001"] = { numero: 1, tour: 1, type: "humilier", acteur: "H1", cible: "PNJ_DOROS", gravite: 2, resume: "Thorin a humilié Doros au marché.", temoins: [], annule: false,
    changements: [{ de: "PNJ_DOROS", vers: "H1", axe: "respect", avant: -32, apres: -40 }, { de: "PNJ_DOROS", vers: "H1", axe: "attachement", avant: -60, apres: -70 }] };
});
const G = (f, a) => p.evaluate(f, a);
const lien = (de, vers) => G(([de, vers]) => window.__docs[`Systeme_Parties/P1/Liens/${de}~${vers}`] || null, [de, vers]);
const surLaDoublePage = () => G(() => { const [g] = window.GRIMOIRE.pagesLiens(); const i = window.GRIMOIRE.indexDe(g), ici = window.GRIMOIRE_PAGEFLIP.getCurrentPageIndex(); return i > 0 && (ici === i || ici === i + 1); });
const noeuds = () => G(() => [...document.querySelectorAll("#grimoire-liens-d .noeud-liens:not(.centre)")].map(n => ({ id: n.dataset.id, aff: Number(n.dataset.aff), x: parseFloat(n.style.left), y: parseFloat(n.style.top) })));
const toucher = (sel) => G((sel) => { const el = document.querySelector(sel); if (!el) return false; el.click(); return true; }, sel);

// =========================================================================
titre("1. LES PARAMÈTRES : « LES FILS INVISIBLES » OUVRENT LEUR DOUBLE PAGE (v416 : PLUS AU SOMMAIRE)");
// =========================================================================
await section(async () => {
  // (v416) Nico : « vire les fils invisibles du sommaire et mets-les dans les paramètres ».
  verifier("(v416) le sommaire n'a plus d'entrée « Les fils invisibles »", !(await G(() => document.getElementById("grimoire-index-liens"))) && !!(await G(() => document.getElementById("grimoire-index-recit"))));
  await p.waitForTimeout(1600);   // (v670) le chapitre « Charger » se range 1,6 s après l'entrée en partie
  await G(() => window.GRIMOIRE_PARAMETRES.ouvrir());
  await pose();
  await p.fill("#grimoire-mdp-param", "rune");
  await cliquer("#grimoire-param-deverrouiller");
  await attendreQue(() => G(() => !!document.getElementById("grimoire-param-liens")), 4000);
  const e = await G(() => { const el = document.getElementById("grimoire-param-liens"); return el ? el.textContent.trim() + " / " + el.closest(".encart-parametres").dataset.cat : ""; });
  verifier("les Paramètres ont leur entrée, chez le Maître du Jeu", e === "Relations / mj", e);
  await cliquer("#grimoire-param-liens");
  verifier("le livre tourne jusqu'à leur double page (après les Aventuriers)", await attendreQue(surLaDoublePage, 8000)
           && await G(() => window.GRIMOIRE.indexDe(window.GRIMOIRE.pagesLiens()[0]) > window.GRIMOIRE.indexDe(window.GRIMOIRE.pagesFiches().slice(-1)[0] || null)));
  await attendreQue(() => G(() => !!document.querySelector("#grimoire-liens-g .nom-liens")), 5000);
  await G(() => window.GRIMOIRE_LIENS.centrer("PNJ_DOROS"));
  await p.waitForTimeout(300);
  
});

// =========================================================================
titre("2. SANS LE MODE DEV : PAS DE ROUE");
// =========================================================================
const ouvrirThorin = async () => { await G(() => window.GRIMOIRE_LIENS.centrer("PNJ_DOROS")); await p.waitForTimeout(600);
  await toucher('#grimoire-liens-d .noeud-liens[data-id="H1"]'); await p.waitForTimeout(200); };
await section(async () => {
  await G(() => localStorage.setItem("ivalis_DEV_MODE", "off"));
  await ouvrirThorin();
  verifier("l'encart « Doros → Thorin » s'ouvre, ses sept barres (v497 : l'attirance en plus)", await G(() => document.querySelectorAll("#grimoire-liens-d .encart-liens .axe-liens").length === 7));
  verifier("…sans aucune roue crantée", await G(() => document.querySelectorAll("#grimoire-liens-d .roue-liens").length === 0));
  verifier("(v426) …ni l'ancien bouton « Ajuster », même pour un admin", await G(async () => { window.COMPTE_JOUEUR = { ...(window.COMPTE_JOUEUR || {}), admin: true }; window.GRIMOIRE_LIENS.rendre();
    const r = !document.querySelector('#grimoire-liens-d [data-cb="ajuster"]') && !document.querySelector("#grimoire-liens-d .ajuste-liens"); window.COMPTE_JOUEUR.admin = false; return r; }));
  verifier("…et la réglette refuse de s'ouvrir hors mode DEV", await G(async () => { const lien = window.__docs["Systeme_Parties/P1/Liens/PNJ_DOROS~H1"]; const avant = JSON.stringify(lien.axes);
    try { await window.SOCIAL.ajusterLien("P1", "PNJ_DOROS", "H1", { confiance: 50 }); } catch (e) {} return JSON.stringify(window.__docs["Systeme_Parties/P1/Liens/PNJ_DOROS~H1"].axes) === avant; }));
});
// =========================================================================
titre("3. EN MODE DEV : UNE ROUE ROUGE À CÔTÉ DE CHAQUE BARRE, ET SA RÉGLETTE");
// =========================================================================
await section(async () => {
  await G(() => localStorage.setItem("ivalis_DEV_MODE", "on"));
  await toucher('#grimoire-liens-d .encart-liens [data-cb="fermer"]');
  await ouvrirThorin();
  await G(() => document.body.classList.add("outils-dev-visibles"));   // (v701) l'interrupteur du bouton DEV
  const roues = await G(() => [...document.querySelectorAll("#grimoire-liens-d .encart-liens .axe-liens")].map(r => { const b = r.querySelector(".roue-liens"), barre = r.querySelector(".barre-liens"); if (!b) return null;
    const q = b.getBoundingClientRect(), z = barre.getBoundingClientRect(); return { axe: b.dataset.axe, rouge: getComputedStyle(b.querySelector("svg")).fill, petite: q.width < 30 && q.width > 6, aCote: q.left >= z.right - 1 && Math.abs((q.top + q.bottom) / 2 - (z.top + z.bottom) / 2) < 12 }; }));
  verifier("une roue à côté de chacune des sept barres (Confiance… Attirance)", roues.length === 7 && roues.every(r => r && r.aCote) && roues.map(r => r.axe).join() === "confiance,respect,attachement,dette,crainte,familiarite,attirance", JSON.stringify(roues.map(r => r && [r.axe, r.aCote])));
  verifier("…toute petite, et rouge", roues.every(r => r && r.petite && /rgb\(192, 38, 28\)/.test(r.rouge)), roues[0] && roues[0].rouge);
  await cap("v425-roues");
  await toucher('#grimoire-liens-d .roue-liens[data-axe="confiance"]');
  verifier("un toucher : la réglette de la Confiance s'ouvre (de −100 à +100, sur sa valeur)", await G(() => { const c = document.querySelector("#grimoire-liens-d .curseur-liens"); return !!c && c.dataset.axe === "confiance" && c.min === "-100" && c.max === "100" && Math.round(window.__docs["Systeme_Parties/P1/Liens/PNJ_DOROS~H1"].axes.confiance) === Number(c.value); }));
  await cap("v425-reglette");
  await G(() => { const c = document.querySelector("#grimoire-liens-d .curseur-liens"); c.value = "42"; c.dispatchEvent(new Event("input", { bubbles: true })); });
  verifier("le chiffre suit la réglette (+42)", await G(() => document.querySelector("#grimoire-liens-d .reglette-liens output").textContent === "+42"));
  await G(() => document.querySelector("#grimoire-liens-d .curseur-liens").dispatchEvent(new Event("change", { bubbles: true })));
  verifier("relâchée : la confiance de Doros envers Thorin passe à +42 en base", await attendreQue(() => G(() => window.__docs["Systeme_Parties/P1/Liens/PNJ_DOROS~H1"].axes.confiance === 42), 4000), String(await G(() => window.__docs["Systeme_Parties/P1/Liens/PNJ_DOROS~H1"].axes.confiance)));
  verifier("…l'encart se redessine (+42 sur la barre)", await attendreQue(() => G(() => { const r = [...document.querySelectorAll("#grimoire-liens-d .encart-liens .axe-liens")].find(x => /Confiance/.test(x.textContent)); return !!r && /\+42/.test(r.querySelector("b").textContent); }), 4000));
  verifier("…et le changement est noté au journal (« Réglé en mode DEV »)", await G(() => Object.entries(window.__docs).some(([k, v]) => k.startsWith("Systeme_Parties/P1/Evenements_Sociaux/") && v.type === "ajustement" && /Réglé en mode DEV par Ben/.test(v.resume) && v.changements.some(c => c.axe === "confiance" && c.apres === 42))));
  await toucher('#grimoire-liens-d .roue-liens[data-axe="crainte"]');
  verifier("une autre roue : sa réglette remplace la première (la Crainte, de 0 à 100)", await G(() => { const l = document.querySelectorAll("#grimoire-liens-d .curseur-liens"); return l.length === 1 && l[0].dataset.axe === "crainte" && l[0].min === "0"; }));
  await toucher('#grimoire-liens-d .roue-liens[data-axe="crainte"]');
  verifier("…retouchée, elle se referme", await G(() => !document.querySelector("#grimoire-liens-d .curseur-liens")));
  await toucher('#grimoire-liens-d .regard-liens[data-regard="in"]'); await p.waitForTimeout(600);
  await toucher('#grimoire-liens-d .noeud-liens[data-id="PNJ_KORE"]');
  await attendreQue(() => G(() => /Koré → Doros/.test((document.querySelector("#grimoire-liens-d .titre-encart-liens") || {}).textContent || "")), 3000);
  await toucher('#grimoire-liens-d .roue-liens[data-axe="attachement"]');
  await attendreQue(() => G(() => !!document.querySelector("#grimoire-liens-d .curseur-liens")), 3000);
  await G(() => { const c = document.querySelector("#grimoire-liens-d .curseur-liens"); c.value = "-15"; c.dispatchEvent(new Event("change", { bubbles: true })); });
  verifier("« Ce qu'on ressent pour lui » : la réglette règle le lien de Koré envers Doros", await attendreQue(() => G(() => (window.__docs["Systeme_Parties/P1/Liens/PNJ_KORE~PNJ_DOROS"] || {}).axes && window.__docs["Systeme_Parties/P1/Liens/PNJ_KORE~PNJ_DOROS"].axes.attachement === -15), 4000));
  await G(() => localStorage.setItem("ivalis_DEV_MODE", "off"));
});
// =========================================================================
titre("4. (v464) EN MODE DEV : SUPPRIMER UN PNJ TOTALEMENT (SES IMAGES, SA FICHE, SON ÂME, SES LIENS, SES SOUVENIRS)");
// =========================================================================
// Nico : « dans la page des fils invisibles d'un PNJ, la possibilité de le supprimer totalement : ses images, et son
// existence de la base de données ».
await section(async () => {
  await G(() => { localStorage.setItem("ivalis_DEV_MODE", "off"); window.__docs["Systeme_Parties/P1"] = window.__docs["Systeme_Parties/P1"] || {}; window.__docs["Systeme_Parties/P1"].Suiveurs = [{ id: "PNJ_DOROS", nom: "Doros", etat: "avec" }, { id: "PNJ_KORE", nom: "Dame Koré", etat: "avec" }];
    window.__docs["Monde_PNJ/PNJ_DOROS"].URL_Token = "https://res.cloudinary.com/x/image/upload/v1/Tokens/doros_pion.png"; });
  await G(() => window.GRIMOIRE_LIENS.ouvrir({ id: "PNJ_DOROS" })); await attendreQue(surLaDoublePage, 8000); await p.waitForTimeout(600);
  verifier("(v464) hors mode DEV : pas de bouton pour supprimer", await G(() => !document.querySelector("#grimoire-liens-g [data-cb=supprimer-pnj]")));
  await G(() => { localStorage.setItem("ivalis_DEV_MODE", "on"); return window.GRIMOIRE_LIENS.ouvrir({ id: "H1" }); }); await p.waitForTimeout(600);
  verifier("(v464) un héros : jamais de bouton pour le supprimer", await G(() => !document.querySelector("#grimoire-liens-g [data-cb=supprimer-pnj]")));
  await G(() => window.GRIMOIRE_LIENS.ouvrir({ id: "PNJ_DOROS" })); await p.waitForTimeout(600);
  verifier("(v464) en mode DEV, sur la fiche de Doros : « Supprimer Doros » (v701 : dans le bouton DEV)", await G(() => /Supprimer .*Doros/.test((document.querySelector("#grimoire-liens-g [data-cb=supprimer-pnj]") || { dataset: {} }).dataset.dev || "")));
  await cap("v464-supprimer");
  await G(() => { window.__effacees = []; window.IMAGES.supprimer = async (u) => { window.__effacees.push(u); return true; }; /* (v566) le service des images */ window.__confirme = ""; window.confirm = (t) => { window.__confirme = t; return true; }; });
  await G(() => document.querySelector("#grimoire-liens-g [data-cb=supprimer-pnj]").click());
  await attendreQue(() => G(() => !window.__docs["Monde_PNJ/PNJ_DOROS"]), 5000); await p.waitForTimeout(400);
  const r = await G(() => { const d = window.__docs, k = Object.keys(d);
    return { confirme: window.__confirme, fiche: !!d["Monde_PNJ/PNJ_DOROS"], ame: !!d["Systeme_Parties/P1/Ames/PNJ_DOROS"],
             liens: k.filter(x => x.startsWith("Systeme_Parties/P1/Liens/") && x.includes("PNJ_DOROS")).length,
             souvenirs: k.filter(x => x.startsWith("Systeme_Parties/P1/Souvenirs/") && d[x].ame === "PNJ_DOROS").length,
             suiveurs: (d["Systeme_Parties/P1"].Suiveurs || []).map(x => x.id), images: (window.__effacees || []).slice().sort(),
             kore: !!d["Monde_PNJ/PNJ_KORE"] && !!d["Systeme_Parties/P1/Ames/PNJ_KORE"],
             page: [...document.querySelectorAll("#grimoire-liens-d select.index-liens option")].map(o => o.value) }; });
  verifier("(v464) on confirme d'abord (c'est sans retour)", /Supprimer Doros de la partie, totalement/.test(r.confirme) && /sans retour/.test(r.confirme), r.confirme);
  verifier("(v464) sa fiche, son âme, ses liens (dans les deux sens), ses souvenirs : effacés", !r.fiche && !r.ame && r.liens === 0 && r.souvenirs === 0, JSON.stringify(r));
  verifier("(v464) …ses images aussi (son portrait, son pion)", JSON.stringify(r.images) === JSON.stringify(["https://res.cloudinary.com/x/image/upload/v1/PNJ/doros.png", "https://res.cloudinary.com/x/image/upload/v1/Tokens/doros_pion.png"]), JSON.stringify(r.images));
  verifier("(v464) …il ne suit plus la compagnie ; les autres restent (Dame Koré)", JSON.stringify(r.suiveurs) === '["PNJ_KORE"]' && r.kore, JSON.stringify(r.suiveurs));
  verifier("(v464) la page se redessine sans lui", r.page.length > 0 && !r.page.includes("PNJ_DOROS"), JSON.stringify(r.page.slice(0, 5)));
  await G(() => localStorage.setItem("ivalis_DEV_MODE", "off"));
});
verifier("aucune erreur dans la page", erreurs.length === 0, erreurs.slice(0, 3).join(" | "));
console.log(echecs === 0 ? "\nTOUT EST BON" : `\n${echecs} CONTRÔLE(S) EN ÉCHEC`);
await b.close(); serveur.close();
process.exit(echecs ? 1 : 0);
