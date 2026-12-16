// v564 — LA REFONTE DES COLLECTIONS DU MONDE (LE SOCLE), LES BÂTIMENTS NÉS QUAND ON Y ENTRE, PLUS D'OUTILS DEV DES CARTES
// RÉGIONALES, LES BOÎTES DES RÉGIONS DE LA CARTE DU MONDE ET LEUR DESCRIPTIF, LE POINT ROUGE DU GROUPE.
// Nico : « Lance la refonte des collections du monde, lance le chantier. » ; « Normalement les bâtiments se créent quand
// les joueurs vont dedans en RP, pas à la création d'un lieu. » ; « Outils DEV : vire tout ce qui était en rapport avec
// les maps régionales. » ; « un outil DEV pour la map principale, que je puisse faire des box par région, de ses limites,
// et qu'ensuite en mode édition, en cliquant sur la box, ça ouvre une popup pour rentrer la description de cette
// région. » ; « un petit point doré qui clignote à l'endroit où se trouve le groupe. »
// Lancer : node tests_monstres/corrections_v564.mjs
import fs from 'fs';
import http from 'http';
import path from 'path';

const RACINE = process.env.IVALIS_RACINE || '/home/user/Ivalis';
let echecs = 0;
const verifier = (l, c, d = "") => { if (!c) echecs++; console.log(`  ${l.padEnd(92)} ${c ? "OK" : "ÉCHEC"} ${d}`); };
const titre = (t) => console.log("\n" + t);
const section = async (corps) => { try { await corps(); } catch (e) { verifier("la section a pu tourner", false, String(e && e.message || e).slice(0, 160)); } };
const lire = (f) => { try { return fs.readFileSync(path.join(RACINE, f), 'utf-8'); } catch (e) { return ""; } };

// =========================================================================
titre("1. LE CODE : PLUS D'OUTILS DEV DES CARTES RÉGIONALES ; LE SOCLE DU MONDE");
// =========================================================================
await section(async () => {
  const ix = lire("index.html"), vr = lire("villages_regionaux.js"), tr = lire("terrains_regionaux.js"), cr = lire("cartes_regionales.js"), vg = lire("voyage_groupe.js"), gc = lire("grimoire_carte.js");
  verifier("index.html : plus de bloc DEV de la carte régionale (titre, villages, terrains, téléport régional)", !/id="regions-dev-carte"/.test(ix) && !/btn-generer-villages|btn-valider-villages|btn-retirer-pastilles|btn-terrain-nouveau|case-region-titre|btn-lieux-tout-supprimer/.test(ix));
  verifier("villages : plus de pastilles, de création ni de suppression de lieux (ni la cascade entre parties)", !/genererPastillesVillages|creerVillagesRegion|supprimerLieuEnBase|supprimerTousLesLieuxRegion|selectionnerVillageRegion|inventerVillage/.test(vr));
  verifier("terrains : plus d'édition (ils restent lus pour le voyage)", !/editionTerrainsRegion|basculerEditionTerrains|creerTerrainRegion|supprimerTerrainRegion/.test(tr) && /export function pointSurTerrainRegion|window\.pointSurTerrainRegion/.test(tr));
  verifier("carte régionale : plus d'édition du titre ; le voyage n'appelle plus l'édition des terrains", !/basculerEditionTitreRegion|actualiserDevCarteRegionale/.test(cr) && !/editionTerrainsRegion|basculerEditionTerrains/.test(vg));
  verifier("la carte du monde : plus d'outils régionaux glissés dans le popup DEV", !/placerOutilsRegion/.test(gc + lire("grimoire_regions.js")));
  verifier("…ni leurs styles (pastilles, cercle de sélection, terrains, titre en édition)", !/pastille-village|village-cercle|terrain-forme|carte-region-titre\.edition/.test(lire("style.css")) && +(ix.match(/style\.css\?v=(\d+)/) || [])[1] >= 168); // (v566) style.css a remonté depuis
  verifier("les modules touchés ont monté de version", ['cartes_regionales.js?v=28', 'villages_regionaux.js?v=21', 'terrains_regionaux.js?v=4', 'grimoire_carte.js?v=7', 'grimoire_regions.js?v=21', 'descriptifs_regions.js?v=3', 'decouvertes.js?v=2', 'poi_creation.js?v=8', 'ia_master.js?v=66', 'app.js?v=209'].every(x => { const [f, v] = x.split("?v="); return +(ix.match(new RegExp(f.replace(".", "\\.") + "\\?v=(\\d+)")) || [])[1] >= +v; }) && (+(ix.match(/grimoire_parametres\.js\?v=(\d+)/) || [])[1] >= 12)); // (v565) grimoire_parametres a remonté depuis ; (v566) au moins ces versions, plusieurs ont remonté depuis
  const ia = lire("ia_master.js");
  verifier("le narrateur ne voit que les bâtiments du monde commun et ceux de sa partie", /b\.ID_Partie === idPartieCourante/.test(ia) && /b\.ID_Partie === idPartie\) batimentsExistants\.push/.test(ia));
  const gp = lire("grimoire_parametres.js");
  // (v566) Nico : « vire simuler migration » : l'entrée et la simulation sont parties.
  verifier("(v566) plus de « Simuler la migration du monde » ; le service du monde n'écrit que par instancier (transaction)", !/Simuler la migration|simulerMigration/.test(gp + lire("monde_service.js")) && /import \{ doc, runTransaction \}/.test(lire("monde_service.js")) && !/setDoc|updateDoc|deleteDoc|writeBatch|addDoc/.test(lire("monde_service.js")));
  const regles = lire("firestore.rules.proposition"), fb = lire("firebase.json");
  verifier("la proposition de règles existe et n'est pas déployée (firebase.json ne pointe que vers firestore.rules)", /Membres_Joueurs/.test(regles) && /NE PAS PUBLIER/.test(regles) && !/proposition/.test(fb));
  verifier("app.js prévient quand la partie change (les lieux d'une partie ne se montrent qu'à elle)", (lire("app.js").match(/partie-courante-maj/g) || []).length === 2 && /partie-courante-maj/.test(vr));
});

// =========================================================================
//  LE NAVIGATEUR
// =========================================================================
const TYPES = { '.png': 'image/png', '.webp': 'image/webp', '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.jpg': 'image/jpeg' };
const serveur = http.createServer((req, res) => {
  const chemin = path.join(RACINE, decodeURIComponent(req.url.split('?')[0]));
  if (!chemin.startsWith(RACINE) || !fs.existsSync(chemin) || fs.statSync(chemin).isDirectory()) { res.writeHead(404); res.end('non trouvé'); return; }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(chemin)] || 'text/plain' }); res.end(fs.readFileSync(chemin));
});
await new Promise(r => serveur.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${serveur.address().port}`;
const FAUX_APP = `export const initializeApp = () => ({}); export const getApp = () => ({});`;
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
      .map(([k, v]) => ({ id: k.split("/").pop(), ref: { chemin: k }, data: () => cloner(v) }));
    return { forEach: (f) => liste.forEach(f), docs: liste, empty: liste.length === 0, size: liste.length };
  };
  export const setDoc = async (ref, data, options) => { ecrire(ref.chemin, data, options && options.merge ? "merge" : "set"); };
  export const updateDoc = async (ref, data) => { ecrire(ref.chemin, data, "update"); };
  export const deleteDoc = async (ref) => { delete docs()[ref.chemin]; };
  let n = 0;
  export const addDoc = async (c, data) => { const id = "m" + (++n) + "_" + Date.now(); docs()[c.col + "/" + id] = cloner(data); (window.__ajouts = window.__ajouts || []).push({ col: c.col, id, data: cloner(data) }); return { id }; };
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
                 set(r, d, o) { ops.push(() => ecrire(r.chemin, d, o && o.merge ? "merge" : "set")); return tx; } };
    const res = await fn(tx);
    ops.forEach(f => f());
    return res;
  };
  export const Timestamp = { now: () => Date.now() };
`;
const { chromium } = await import('/opt/node22/lib/node_modules/playwright/index.mjs');
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1194, height: 834 } });
await p.route('**', r => r.request().url().startsWith(base) ? r.continue() : r.abort());
const urlCarte = "https://res.cloudinary.com/dlkjq4kvg/image/upload/q_auto,f_auto/v1797183603/Ivalis/Cartes/monde-587-8e88b1fb7052.png";
await p.route(urlCarte, r => r.fulfill({ path: path.join(RACINE, "images/grimoire/monde-587.webp"), contentType: "image/webp" }));
await p.route('**/firebase-app.js', r => r.fulfill({ contentType: 'text/javascript', headers: {'Access-Control-Allow-Origin':'*'}, body: FAUX_APP }));
await p.route('**/firebase-firestore.js', r => r.fulfill({ contentType: 'text/javascript', headers: {'Access-Control-Allow-Origin':'*'}, body: FAUX_FIRESTORE }));
// Gemini (MIA_POI, MIA_Batiment) : des réponses fixées ici ; les prompts sont gardés.
const ia = { prompts: [], batiment: { action: "aucun" } };
const LIEU_POI = { nom: "Gué des Saules", type_lieu: "Hameau", description: "Trois maisons au bord d'un gué.", securite: "Inconnue", peuple: "Humains",
  accroche_mj: "ACCROCHE_SECRETE", stigmates: "L'eau qui chante.", visuel_carte: "a hamlet", prompt_image: "a hamlet by a ford",
  batiments: [{ nom: "La Forge du Gué", description: "Une forge basse aux murs noircis.", stigmates: "Le fer qui sonne.", prompt_image: "a low forge" },
              { nom: "Le Moulin", description: "Une roue qui grince.", stigmates: "La farine.", prompt_image: "a mill" }] };
await p.route(/generativelanguage\.googleapis\.com/, r => {
  const corps = r.request().postData() || "";
  ia.prompts.push(corps);
  const part = /MIA_Batiment/.test(corps) ? { functionCall: { name: "gererDecor", args: ia.batiment } } : { text: JSON.stringify(LIEU_POI) };
  r.fulfill({ contentType: 'application/json', headers: {'Access-Control-Allow-Origin':'*'}, body: JSON.stringify({ candidates: [{ content: { parts: [part] } }] }) });
});
const erreurs = []; p.on('pageerror', e => erreurs.push(e.message));
await p.goto(base + '/index.html'); await p.waitForTimeout(1500);
// La partie P1 : le groupe en région 3 ; des lieux du monde commun et d'autres parties ; un bâtiment commun.
titre("v602. LE MONDE DE RÉFÉRENCE");
await section(async () => {
  const etat = await p.evaluate(async () => {
    const { CITES } = await import("./cites_monde.js?v=5");
    const { positionLivre } = await import("./distances_carte.js?v=2");
    const zones = Object.values(window.ZONES_LIVRE);
    return {
      zones: zones.length, points: zones.reduce((n, z) => n + z.points.length, 0),
      liens: zones.every(z => window.ZONE_VERS_REGION[z.numero] === z.region &&
        typeof window.ACTIONS_ZONES_LIVRE[z.numero] === "function" && window.CARTES_REGIONALES[z.region]),
      nord: window.CARTES_REGIONALES[14]?.nom,
      arrivees: CITES.map(c => positionLivre(c.region, c.position))
    };
  });
  verifier("les 12 boîtes et 310 sommets sont actifs sans attendre Firestore", etat.zones === 12 &&
    etat.points === 310 && etat.liens && etat.nord === "Les terres givrées", JSON.stringify(etat));
  verifier("les trajets vers les cités aboutissent aux carrés exportés",
    JSON.stringify(etat.arrivees) === JSON.stringify([{ x: 328, y: 270 }, { x: 861, y: 614 }]));
});

await p.evaluate(() => {
  window.jouerSonClic = () => {}; window.alert = () => {}; window.jouerSonEvenement = () => true; window.fermerToutesLesFenetres = () => {};
  localStorage.setItem("ID_JOUEUR_COURANT", "J1");
  localStorage.setItem("ivalis_GEMINI_API_KEY", "cle");
  window.__docs = window.__docs || {};
  window.COMPTE_JOUEUR = { nom: "Ben", admin: false };
  window.LISTE_PARTIES_CACHE = [{ id: "P1", nom: "Les Lames" }];
  const heros = [{ idPersonnage: "H1", idJoueur: "J1", prenom: "Thorin", actif: true, creeLe: 1 }];
  window.PERSOS_JOUEURS_PARTIE = heros; window.PERSOS_PARTIE = heros.slice();
  const lieu = (id, nom, region, x, y, plus = {}) => ({ id, data: { Nom_Du_Lieu: nom, Carte_Regionale: region, Position_Region: { x, y, taille: 0.05 }, Type_Lieu: "Village", Description_Global: "Un village.", ...plus } });
  window.__lieux = [lieu("L_KESH", "Kesh", 3, 0.62, 0.5), lieu("L_NOTRE", "Notre gué", 3, 0.3, 0.3, { ID_Partie: "P1", Origine: "POI" }),
                    lieu("L_LEUR", "Leur tour", 3, 0.4, 0.4, { ID_Partie: "P2", Origine: "POI" }), lieu("L_JADIS", "Vieille ruine", 3, 0.7, 0.7, { Decouvert_Par: "P2" })];
  window.__lieux.forEach(l => { window.__docs["Monde_Lieux/" + l.id] = l.data; });
  window.__docs["Monde_Batiment/B1"] = { ID_Lieu: "L_KESH", Nom_Batiment: "La taverne du Filet", Description_Details: "Des filets séchés.", URL_Cloudinary: "" };
  window.__docs["Systeme_Parties/P1"] = { Position_Groupe: { Region: 3, x: 0.5, y: 0.5 }, Decouvertes_Amorcees: 1, Mot_De_Passe: "MDP_SECRET_42", Lieu_Actuel: "L_KESH",
    Camp: { Position: { Region: 3, x: 0.5, y: 0.5 }, Caisse: 50, Provisions: 20, Membres: { PNJ_THEMES_P1: { Narrateur: true, Moral: 60 }, H1: { Type: "heros", Joueur: "J1", Moral: 60 } } } };
  window.__docs["Systeme_Parties/P2"] = { Mot_De_Passe: "MDP_SECRET_42", Lieu_Actuel: "L_NOTRE" };
  // Les boîtes de la carte du monde : la 7 (région 3), la 12 (région 4), la 9 (un triangle).
  const rect = (x0, y0, x1, y1) => [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }];
  window.__docs["Carte_Livre/Zones_Monde_581"] = { Prochain_Numero: 13, Zones: { "7": { Numero: 7, Region: 3, Points: rect(900, 300, 1100, 450) }, "12": { Numero: 12, Points: rect(100, 100, 300, 250), Region: 4 },
    "9": { Numero: 9, Region: 8, Points: [{ x: 500, y: 100 }, { x: 700, y: 100 }, { x: 500, y: 300 }] } } };
  window.PORTES_GRIMOIRE = { verifierCle: async () => true, creerPartie: async () => "P_NEUVE", verifierMdpPartie: async (id, m) => ({ ok: m === "sel" }),
    entrerDansPartie: (id) => { window.ID_PARTIE_COURANTE = id; document.getElementById("ecran-jeu").style.display = "block"; } };
  const appliquerVoyage = window.appliquerVoyageDeLaPartie;
  window.appliquerVoyageDeLaPartie = (d) => { appliquerVoyage(d); window.PARTIE_DATA = d; if (window.appliquerCampDeLaPartie) window.appliquerCampDeLaPartie(d); };
  document.querySelectorAll('body > div[id^="ecran-"]').forEach(e => { if (e.id !== "ecran-grimoire") e.style.display = "none"; });
  window.afficherGrimoire();
});
await p.waitForTimeout(1300);
await p.evaluate(() => window.ouvrirGrimoire());
await p.waitForTimeout(1200);
const cliquer = (sel) => p.evaluate((sel) => document.querySelector(sel).click(), sel);
await cliquer("#grimoire-btn-charger"); await p.waitForTimeout(700);
await cliquer('#grimoire-liste-parties [data-id="P1"]'); await p.waitForTimeout(150);
await p.fill("#grimoire-mdp-partie", "sel");
await cliquer("#grimoire-valider-partie");
await p.waitForTimeout(1500);
await p.evaluate(() => {
  window.ID_PARTIE_COURANTE = "P1";
  window.appliquerVillagesDeLaBase(window.__lieux);
  window.appliquerVoyageDeLaPartie(JSON.parse(JSON.stringify(window.__docs["Systeme_Parties/P1"])));
  window.GRIMOIRE_CARTE.appliquer(JSON.parse(JSON.stringify(window.__docs["Carte_Livre/Zones_Monde_581"])));
});
await p.waitForTimeout(800);
const attendreQue = async (f, ms = 5000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await f()) return true; await p.waitForTimeout(100); } return false; };
const docs = (prefixe) => p.evaluate((prefixe) => Object.fromEntries(Object.entries(window.__docs).filter(([k]) => k.startsWith(prefixe)).map(([k, v]) => [k.slice(prefixe.length), JSON.parse(JSON.stringify(v))])), prefixe);

// =========================================================================
titre("v581. LA CARTE SUR TOUTE LA DOUBLE PAGE ET LES NOUVELLES BOÎTES");
await section(async () => {
  const etat = await p.evaluate(async () => {
    const pages = window.GRIMOIRE.pagesCarte();
    const images = pages.map(page => page.querySelector(".image-carte"));
    await Promise.all(images.map(i => i.decode()));
    const [g, d] = images.map(i => i.getBoundingClientRect());
    const [a, b] = pages.map(page => page.getBoundingClientRect());
    return {
      identiques: images[0].src === images[1].src && images.every(i => getComputedStyle(i).objectFit === "fill"),
      ecart: Math.max(Math.abs(g.left - a.left), Math.abs(g.right - b.right), Math.abs(d.left - g.left),
          Math.abs(d.right - g.right), Math.abs(g.height - a.height), Math.abs(d.height - b.height)),
      pli: pages.every(pg => getComputedStyle(pg, "::after").display !== "none" && getComputedStyle(pg, "::after").backgroundImage.includes("gradient"))
    };
  });
  verifier("une seule image, étirée d’un bord à l’autre sans décalage", etat.identiques && etat.ecart < 1, JSON.stringify(etat));
  verifier("le pli est visible sur les deux feuilles", etat.pli);
  const boite = await p.evaluate(async () => {
    const c = window.GRIMOIRE_CARTE, docs = window.__docs, chemin = "Carte_Livre/Zones_Monde_581";
    const exemple = docs[chemin];
    docs["Carte_Livre/Zones"] = { Prochain_Numero: 80, Zones: { 79: { Region: 1 } } };
    delete docs[chemin];
    localStorage.setItem("ivalis_DEV_MODE", "on");
    c.appliquer({});
    const vide = !Object.keys(window.ZONES_LIVRE).length && !Object.keys(window.ZONE_VERS_REGION).length;
    const numero = await c.creerZone();
    const vierge = !c.regionDe(numero) && !window.ACTIONS_ZONES_LIVRE[numero];
    await c.lierRegion(numero, 3);
    const liee = docs[chemin]?.Zones[numero].Region === 3 && !!window.ACTIONS_ZONES_LIVRE[numero];
    await c.supprimerZone(numero, { sansConfirmer: true });
    const supprimee = !window.ACTIONS_ZONES_LIVRE[numero] && !docs[chemin]?.Zones[numero];
    const ancienne = JSON.stringify(docs["Carte_Livre/Zones"]);
    docs[chemin] = exemple;
    c.appliquer(exemple);
    c.afficher(false);
    return { vide, numero, vierge, liee, supprimee, ancienne };
  });
  verifier("aucun ancien lien, la première boîte repart à 1 sans région", boite.vide && boite.numero === 1 && boite.vierge, JSON.stringify(boite));
  verifier("la liaison et la suppression laissent l'ancienne carte intacte", boite.liee && boite.supprimee &&
    boite.ancienne === JSON.stringify({ Prochain_Numero: 80, Zones: { 79: { Region: 1 } } }), JSON.stringify(boite));

  const carte = await p.evaluate(() => window.GRIMOIRE.carteMonde);
  verifier("v582 : la carte optimisée reste active après les mises à jour des zones",
    carte === urlCarte && await p.evaluate(src => window.GRIMOIRE.pagesCarte().every(
      page => page.querySelector(".image-carte").src === src), urlCarte), carte);
  // Une panne sur une seule moitié doit déclencher le secours sur les deux.
  await p.evaluate(() => { window.GRIMOIRE.pagesCarte()[0].querySelector(".image-carte").src += "?panne"; });
  await p.waitForFunction(() => window.GRIMOIRE.pagesCarte().every(page => {
    const i = page.querySelector(".image-carte");
    return i.complete && i.naturalWidth && i.src.endsWith("/images/grimoire/monde-587.webp");
  }), null, { timeout: 5000 });
  verifier("v582 : la carte locale assure aussi le secours pour la loupe",
    await p.evaluate(() => window.GRIMOIRE.carteMonde === "images/grimoire/monde-587.webp"));
});

titre("2. LES OUTILS DEV DES CARTES RÉGIONALES ONT DISPARU (en jeu)");
// =========================================================================
await section(async () => {
  const restes = await p.evaluate(() => ["genererPastillesVillages", "creerVillagesRegion", "supprimerLieuEnBaseIvalis", "supprimerTousLesLieuxRegion", "selectionnerVillageRegion", "redessinerVillageRegion",
    "basculerEditionTitreRegion", "actualiserDevCarteRegionale", "editionTerrainsRegion", "basculerEditionTerrains", "creerTerrainRegion", "supprimerTerrainRegion", "placerOutilsRegionDev", "pastillesVillages"].filter(n => window[n] !== undefined));
  verifier("plus aucune fonction des outils régionaux (villages, pastilles, titre, terrains, cascade de suppression)", restes.length === 0, restes.join(", "));
  verifier("plus de bloc DEV de la carte régionale dans la page", await p.evaluate(() => !document.getElementById("regions-dev-carte") && !document.getElementById("btn-generer-villages")));
  verifier("…mais les terrains se lisent encore (le voyage s'en sert)", await p.evaluate(() => typeof window.pointSurTerrainRegion === "function" && typeof window.terrainsRegion === "function"));
  const dev = await p.evaluate(() => (document.getElementById("dev-onglet-nouveau") || {}).textContent || "");
  verifier("le popup DEV, onglet « Nouveau » : « Les régions de la carte du monde »", /Les régions de la carte du monde/.test(dev) && /ouvre sa région/.test(dev), dev.slice(0, 80));
});

// =========================================================================
titre("3. LES BOÎTES DES RÉGIONS DE LA CARTE DU MONDE, ET LEUR DESCRIPTIF (grimoire_carte.js, descriptifs_regions.js)");
// =========================================================================
await section(async () => {
  const r0 = await p.evaluate(() => ({ r7: window.GRIMOIRE_CARTE.regionDe(7), r12: window.GRIMOIRE_CARTE.regionDe(12), z12: window.ZONE_VERS_REGION[12], z7: window.ZONE_VERS_REGION[7] }));
  verifier("les boîtes suivent les régions choisies (7 → région 3, 12 → 4)", r0.r7 === 3 && r0.r12 === 4 && r0.z12 === 4 && r0.z7 === 3, JSON.stringify(r0));
  // Le mode édition (DEV + « Afficher les boîtes ») : un clic sur la boîte 12 ouvre sa région.
  await p.evaluate(() => { localStorage.setItem("ivalis_DEV_MODE", "on"); window.GRIMOIRE_CARTE.afficher(true); });
  const dessinee = await attendreQue(() => p.evaluate(() => !!document.querySelector('#calque-zones-livre .region[data-numero="12"] polygon')), 6000);
  verifier("en édition, les boîtes sont dessinées, chacune avec le nom de sa région", dessinee && await p.evaluate(() => /./.test((document.querySelector('#calque-zones-livre .region[data-numero="12"] .region-nom-zone') || {}).textContent || "")));
  const clic = (numero, glisse) => p.evaluate(({ numero, glisse }) => {
    const poly = document.querySelector(`#calque-zones-livre .region[data-numero="${numero}"] polygon`);
    const r = poly.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
    poly.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, clientX: x, clientY: y, pointerId: 1 }));
    if (glisse) window.dispatchEvent(new PointerEvent("pointermove", { bubbles: true, clientX: x + 40, clientY: y + 30, pointerId: 1 }));
    window.dispatchEvent(new PointerEvent("pointerup", { bubbles: true, clientX: x + (glisse ? 40 : 0), clientY: y + (glisse ? 30 : 0), pointerId: 1 }));
  }, { numero, glisse });
  const fenetre = () => p.evaluate(() => { const el = document.getElementById("fenetre-descriptif-region"); return { ouverte: !!el && el.style.display === "flex", titre: (document.getElementById("descriptif-region-titre") || {}).textContent,
    boite: (document.getElementById("descriptif-region-zone-numero") || {}).textContent, choix: (document.getElementById("descriptif-region-choix") || {}).value, desactive: !!(document.getElementById("descriptif-region-texte") || {}).disabled,
    options: (document.getElementById("descriptif-region-choix") || { options: [] }).options.length }; });
  const avant = await p.evaluate(() => JSON.stringify(window.ZONES_LIVRE[12].points));
  await clic(12, true); await p.waitForTimeout(300);
  verifier("glisser la boîte la déplace sans ouvrir la fenêtre", !(await fenetre()).ouverte && await p.evaluate((a) => JSON.stringify(window.ZONES_LIVRE[12].points) !== a, avant));
  await clic(12, false); await p.waitForTimeout(300);
  const nom4 = await p.evaluate(() => window.CARTES_REGIONALES[4].nom), nom6 = await p.evaluate(() => window.CARTES_REGIONALES[6].nom);
  let f = await fenetre();
  verifier("un clic sur la boîte (sans la glisser) ouvre la popup de sa région : son nom, « Boîte n° 12 », le choix de la région", f.ouverte && f.titre === nom4 && f.boite === "Boîte n° 12" && f.choix === "4" && f.options >= 14, JSON.stringify(f));
  // Changer la région de la boîte : la base suit (Zones.12.Region), la table des régions aussi.
  await p.evaluate(() => { const s = document.getElementById("descriptif-region-choix"); s.value = "6"; s.dispatchEvent(new Event("change", { bubbles: true })); });
  await p.waitForTimeout(400);
  f = await fenetre();
  const apres = await p.evaluate(() => ({ base: window.__docs["Carte_Livre/Zones_Monde_581"].Zones["12"].Region, r: window.GRIMOIRE_CARTE.regionDe(12), z: window.ZONE_VERS_REGION[12] }));
  verifier("choisir la région 6 : la boîte la garde en base (Zones.12.Region) ; la fenêtre passe sur la région 6", apres.base === 6 && apres.r === 6 && apres.z === 6 && f.titre === nom6 && f.choix === "6", JSON.stringify(apres));
  // Le descriptif : écrit, puis enregistré à la fermeture dans la fiche de la région.
  await p.evaluate(() => { const t = document.getElementById("descriptif-region-texte"); t.value = "Des collines de bruyère où rôdent des loups."; t.dispatchEvent(new Event("input", { bubbles: true })); });
  await p.evaluate(() => window.fermerDescriptifRegion());
  await p.waitForTimeout(300);
  const fiche6 = await p.evaluate(() => window.__docs["Cartes_Regionales/6"] || {});
  verifier("le descriptif écrit est enregistré dans la fiche de la région (Cartes_Regionales/6.Description)", fiche6.Description === "Des collines de bruyère où rôdent des loups." && !(await fenetre()).ouverte, JSON.stringify(fiche6).slice(0, 120));
  // « — aucune — » : la boîte n'a plus de région ; le texte se ferme.
  await p.evaluate(() => window.GRIMOIRE_CARTE.ouvrirRegionDeZone(12));
  await p.evaluate(() => { const s = document.getElementById("descriptif-region-choix"); s.value = "0"; s.dispatchEvent(new Event("change", { bubbles: true })); });
  await p.waitForTimeout(400);
  f = await fenetre();
  const sans = await p.evaluate(() => ({ base: window.__docs["Carte_Livre/Zones_Monde_581"].Zones["12"].Region, r: window.GRIMOIRE_CARTE.regionDe(12), z: window.ZONE_VERS_REGION[12] }));
  verifier("« — aucune — » : la boîte n'a plus de région (0 en base) ; « Boîte sans région », le texte fermé", sans.base === 0 && sans.r === null && sans.z === undefined && f.titre === "Boîte sans région" && f.desactive, JSON.stringify({ sans, f }));
  await p.evaluate(() => { const s = document.getElementById("descriptif-region-choix"); s.value = "4"; s.dispatchEvent(new Event("change", { bubbles: true })); });
  await p.waitForTimeout(300);
  // Une autre boîte touchée, la fenêtre encore ouverte : le texte en cours n'est pas perdu.
  await p.evaluate(() => { const t = document.getElementById("descriptif-region-texte"); t.value = "Le volcan gronde sous la cendre."; t.dispatchEvent(new Event("input", { bubbles: true })); });
  await p.evaluate(() => window.GRIMOIRE_CARTE.ouvrirRegionDeZone(7));
  await p.waitForTimeout(400);
  f = await fenetre();
  const nom3 = await p.evaluate(() => window.CARTES_REGIONALES[3].nom);
  verifier("une autre boîte touchée, fenêtre ouverte : le texte de la première est enregistré, la seconde s'ouvre", await p.evaluate(() => (window.__docs["Cartes_Regionales/4"] || {}).Description === "Le volcan gronde sous la cendre.") && f.titre === nom3 && f.boite === "Boîte n° 7", JSON.stringify(f));
  await p.evaluate(() => window.fermerDescriptifRegion());
  // Hors édition : un clic sur la boîte n'ouvre rien.
  await p.evaluate(() => { window.GRIMOIRE_CARTE.afficher(false); });
  verifier("hors édition (boîtes masquées), la popup ne s'ouvre pas", await p.evaluate(() => !window.modeEditionZonesLivre()) && !(await fenetre()).ouverte);
  await p.evaluate(() => { localStorage.setItem("ivalis_DEV_MODE", "off"); });
  verifier("sans le mode DEV, la région d'une boîte ne se change pas", await p.evaluate(async () => (await window.GRIMOIRE_CARTE.lierRegion(12, 9)) === false && window.__docs["Carte_Livre/Zones_Monde_581"].Zones["12"].Region === 4));
});

// =========================================================================
titre("4. LE POINT ROUGE FIXE ET SES ONDES SUR LA CARTE DU MONDE (grimoire_regions.js)");
// =========================================================================
await section(async () => {
  const pts = await p.evaluate(() => { const R = window.GRIMOIRE_REGIONS; const z12 = window.ZONES_LIVRE[12].points; const xs = z12.map(q => q.x), ys = z12.map(q => q.y);
    return { a: R.pointDuGroupe(4, 0.25, 0.5), attendu: { x: Math.min(...xs) + 0.25 * (Math.max(...xs) - Math.min(...xs)), y: (Math.min(...ys) + Math.max(...ys)) / 2 },
             c: R.pointDuGroupe(4), t: R.pointDuGroupe(8, 0.95, 0.95), sans: R.pointDuGroupe(13, 0.5, 0.5) }; });
  verifier("la position du groupe (parts de sa région) se pose dans la boîte de la région", pts.a && Math.abs(pts.a.x - pts.attendu.x) < 0.5 && Math.abs(pts.a.y - pts.attendu.y) < 0.5, JSON.stringify(pts.a));
  verifier("sans position précise : au centre de la boîte ; une région sans boîte : rien", pts.c && Number.isFinite(pts.c.x) && pts.sans === null);
  verifier("un coin hors de la boîte (un triangle) : le point est ramené dedans", pts.t && pts.t.x + pts.t.y <= 800.5 && pts.t.x >= 500 && pts.t.y >= 100, JSON.stringify(pts.t));
  // La carte du monde : le point rouge, là où est le groupe (région 3, au milieu : la boîte 7).
  await p.evaluate(() => document.querySelector('.onglet-livre[data-onglet="carte"]').click());
  const pose = await attendreQue(() => p.evaluate(() => !!document.querySelector("#calque-groupe-livre.visible .point-groupe-livre")), 8000);
  const lirePoint = () => p.evaluate(() => {
    const g = document.querySelector("#calque-groupe-livre .point-groupe-livre");
    const coeur = g?.querySelector("circle.point-groupe-coeur");
    if (!coeur) return null;
    const st = getComputedStyle(coeur), centre = coeur.getBoundingClientRect();
    const ondes = [...g.querySelectorAll(".point-groupe-onde")].map(o => {
      const animation = o.getAnimations()[0];
      if (!animation) return null;
      const { duration, delay } = animation.effect.getTiming();
      const mesures = [0.12, 0.55, 0.99].map(f => {
        animation.currentTime = duration * f - delay;
        const r = o.getBoundingClientRect();
        return { largeur: r.width, opacite: Number(getComputedStyle(o).opacity),
          centree: Math.abs(r.x + r.width / 2 - centre.x - centre.width / 2) < 0.1 &&
                   Math.abs(r.y + r.height / 2 - centre.y - centre.height / 2) < 0.1 };
      });
      animation.currentTime = 0;
      return { duration, delay, mesures };
    });
    return { t: g.getAttribute("transform"), coeurs: g.querySelectorAll(".point-groupe-coeur").length,
      contour: st.stroke, opacite: st.opacity, anim: st.animationName, fill: st.fill, filtre: st.filter,
      rayon: +coeur.getAttribute("r"), images: document.querySelectorAll("#calque-groupe-livre image").length, ondes };
  });
  const point = await lirePoint();
  verifier("sur la carte du monde, le point est au milieu de la boîte de la région du groupe", pose && point && /translate\(1000(\.0+)? 375(\.0+)?\)/.test(point.t), JSON.stringify(point));
  verifier("le cœur rouge et son halo doré restent fixes et sans contour", point && point.coeurs === 1 && point.contour === "none"
    && point.anim === "none" && point.opacite === "1" && point.fill === "rgb(255, 24, 24)"
    && point.filtre.includes("blur(") && point.filtre.includes("255, 212, 90") && point.filtre.includes("255, 186, 36")
    && Math.abs(point.rayon - 6.8 * 0.8) < 0.001 && point.images === 0);
  const ping = ({ ondes }) => ondes.length === 2 && ondes.every(o => o && o.mesures.every(m => m.centree) &&
    o.mesures[0].largeur < o.mesures[1].largeur && o.mesures[1].largeur < o.mesures[2].largeur &&
    o.mesures[0].opacite > o.mesures[1].opacite && o.mesures[1].opacite > o.mesures[2].opacite && o.mesures[2].opacite < .03) &&
    Math.abs(ondes[0].delay - ondes[1].delay) === ondes[0].duration / 2;
  verifier("deux ondes décalées grandissent et se dissipent autour du point", ping(point));
  await p.emulateMedia({ reducedMotion: "reduce" });
  try {
    const doux = await lirePoint();
    verifier("en mode animations réduites, les ondes sont plus lentes, plus discrètes et moins étendues",
      doux.anim === "none" && ping(doux) && doux.ondes[0].duration > point.ondes[0].duration
      && doux.ondes[0].mesures[0].opacite < point.ondes[0].mesures[0].opacite
      && doux.ondes[0].mesures[2].largeur < point.ondes[0].mesures[2].largeur);
  } finally { await p.emulateMedia({ reducedMotion: "no-preference" }); }
});

// =========================================================================
titre("v599. LE CAMP SUR LA CARTE DU MONDE");
await section(async () => {
  const lireCamp = () => p.evaluate(() => {
    const svg = document.getElementById("calque-groupe-livre");
    const triangle = svg.querySelector(".point-camp-coeur");
    const rouge = svg.querySelector(".point-groupe-coeur");
    const vertes = [...svg.querySelectorAll(".point-camp-onde")];
    const rouges = [...svg.querySelectorAll(".point-groupe-onde")];
    const verte = vertes[0].getAnimations()[0], rougeOnde = rouges[0].getAnimations()[0];
    const periode = verte.effect.getTiming().duration, duree = rougeOnde.effect.getTiming().duration;
    const intervalle = Math.abs(rouges[1].getAnimations()[0].effect.getTiming().delay);
    const mesure = (onde, temps) => {
      const animation = onde.getAnimations()[0];
      animation.currentTime = temps;
      return [onde.getBoundingClientRect().width, Number(getComputedStyle(onde).opacity)];
    };
    const memesOndes = [.12, .5, .95].every(f => {
      const [l, o] = mesure(vertes[0], f * duree), [largeur, opacite] = mesure(rouges[0], f * duree);
      return Math.abs(l - largeur) < .1 && Math.abs(o - opacite) < .001 && o > 0;
    });
    const pause = [.70, .83, .99].every(f => mesure(vertes[0], f * periode)[1] === 0);
    verte.currentTime = rougeOnde.currentTime = 0;
    const t = triangle.getBoundingClientRect(), r = rouge.getBoundingClientRect();
    const st = getComputedStyle(triangle);
    // Les boîtes SVG excluent le contour, qui ajoute une demi-épaisseur de chaque côté.
    const forme = triangle.getBBox(), point = rouge.getBBox(), trait = parseFloat(st.strokeWidth);
    return {
      creux: st.fill === "none" && st.stroke === "rgb(0, 133, 58)" && st.animationName === "none",
      taille: Math.abs(forme.width + trait - point.width) < .01 && Math.abs(forme.height + trait - point.height) < .01,
      distinct: t.bottom < r.top || t.top > r.bottom || t.right < r.left || t.left > r.right,
      rythme: vertes.length === 1 && rouges.length === 2 && Math.abs(periode - 3 * intervalle) < .01 &&
        memesOndes && pause
    };
  });
  const vue = await lireCamp();
  verifier("au même emplacement, triangle vert creux et point rouge restent distincts et de même taille",
    vue.creux && vue.taille && vue.distinct, JSON.stringify(vue));
  verifier("une onde verte pour trois rouges, avec la même expansion puis une pause", vue.rythme);
  await p.emulateMedia({ reducedMotion: "reduce" });
  try {
    verifier("la pause et la cadence restent correctes en animations réduites", (await lireCamp()).rythme);
  } finally { await p.emulateMedia({ reducedMotion: "no-preference" }); }
  const essais = await p.evaluate(() => {
    const lire = window.CAMP.lire, voyage = window.etatVoyageGroupe;
    const svg = document.getElementById("calque-groupe-livre");
    const actualiser = position => {
      window.CAMP.lire = () => position ? { Position: position } : null;
      window.GRIMOIRE_REGIONS.veiller();
      return svg.querySelector(".point-camp-livre");
    };
    try {
      const repere = svg.querySelector(".point-camp-livre");
      const onde = repere.querySelector("circle").getAnimations()[0];
      const attendu = window.GRIMOIRE_REGIONS.pointDuGroupe(4, .25, .6);
      const deplace = actualiser({ Region: 4, x: .25, y: .6 });
      const position = deplace.getAttribute("transform") === `translate(${attendu.x.toFixed(1)} ${attendu.y.toFixed(1)})`;
      const stable = repere === deplace && onde === deplace.querySelector("circle").getAnimations()[0];
      window.etatVoyageGroupe = () => ({});
      const seul = !!actualiser({ Region: 4, x: .7, y: .7 }) && !svg.querySelector(".point-groupe-livre");
      const sansZone = !actualiser({ Region: 13, x: .5, y: .5 });
      actualiser({ Region: 4 });
      const absent = !actualiser(null);
      return { position, stable, seul, sansZone, absent };
    } finally {
      window.CAMP.lire = lire;
      window.etatVoyageGroupe = voyage;
      window.GRIMOIRE_REGIONS.veiller();
    }
  });
  verifier("le camp suit ses coordonnées sans redémarrer les ondes, même sans point rouge",
    essais.position && essais.stable && essais.seul, JSON.stringify(essais));
  verifier("aucun triangle en l’absence de camp ou de boîte de région", essais.sansZone && essais.absent);
});

titre("v600. LES DEUX CITÉS DU MONDE");
await section(async () => {
  const etat = await p.evaluate(async () => {
    const { installerCites } = await import("./cites_monde.js?v=5");
    const docs = window.__docs;
    await installerCites("P_CITES", { Nom_Du_Groupe: "Voyageurs" });
    const cle = "Systeme_Parties/P_CITES/Decouvertes/";
    const a = docs[cle + "L-ARCAI"], v = docs[cle + "L-VOLCANISSE"];
    const connues = a.Etat === "localise" && v.Etat === "localise" && a.Region === 10 && v.Region === 2 &&
      [a, v].every(e => {
        const lieu = docs["Monde_Lieux/" + e.ID_Lieu];
        return !lieu.ID_Partie && lieu.Carte_Regionale === e.Region && lieu.Nom_Du_Lieu === e.Nom_Connu &&
          e.Position.x === lieu.Position_Region.x && lieu.URL_Cloudinary.includes("/q_auto,f_auto/");
      });
    a.Etat = "visite";
    a.Batiments_Connus = [{ Id: "B1", Nom: "Temple" }];
    await installerCites("P_CITES");
    const visite = docs[cle + "L-ARCAI"];
    return { connues, conserve: visite.Etat === "visite" && visite.Batiments_Connus[0].Nom === "Temple" &&
      Object.keys(docs).filter(k => k.startsWith(cle)).length === 2 };
  });
  verifier("deux lieux communs et deux découvertes localisées à la création", etat.connues);
  verifier("rouvrir le monde préserve les visites et les bâtiments, sans doublon", etat.conserve);
  const images = await p.evaluate(async () => {
    const { citeDe, installerCites, imageCite } = await import("./cites_monde.js?v=5");
    const cite = citeDe("L-ARCAI");
    const lieu = window.__docs["Monde_Lieux/L-ARCAI"];
    const volcanisse = window.__docs["Monde_Lieux/L-VOLCANISSE"];
    const intact = JSON.stringify(volcanisse);
    const precedente = globalThis.IMAGES.url("img:v1797267081/Ivalis/Cites/arcai-600.jpg");
    const attendue = globalThis.IMAGES.url(cite.image);
    lieu.URL_Cloudinary = precedente;
    lieu.Reputations = { libre: 7 };
    await installerCites("P_CITES_2", { Nom_Du_Groupe: "Voyageurs II" });
    const migree = attendue !== precedente && lieu.URL_Cloudinary === attendue && lieu.Reputations.libre === 7 &&
      JSON.stringify(volcanisse) === intact && imageCite(cite, precedente) === attendue;
    const perso = "https://exemple.test/ma-cite.jpg";
    lieu.URL_Cloudinary = perso;
    await installerCites("P_CITES_3", { Nom_Du_Groupe: "Voyageurs III" });
    const conserve = lieu.URL_Cloudinary === perso && imageCite(cite, perso) === perso;
    lieu.URL_Cloudinary = attendue;
    return { migree, conserve, optimisee: attendue.includes("/q_auto,f_auto/") };
  });
  verifier("le panorama d'origine d'Arcaï est actualisé sans modifier Volcanisse ni les réputations", images.migree && images.optimisee);
  verifier("une image personnalisée est conservée", images.conserve);
  const cibles = "#calque-zones-livre [data-cite]";
  verifier("seules les deux cités ont chacune un nom et un carré", await p.locator(cibles).count() === 4);
  for (const [id, nom] of [["L-VOLCANISSE", "Volcanisse"], ["L-ARCAI", "Arcaï"]]) {
    for (const piece of ["carre", "titre"]) {
      await p.click(cibles + '[data-cite="' + id + '"][data-piece="' + piece + '"]', { timeout: 2500 });
      verifier(nom + " par le " + piece, await p.locator("dialog.panorama-cite[open]").getAttribute("aria-label") === nom);
      await cliquer(".fermer-cite");
    }
  }
  await p.evaluate(() => window.basculerDevMode(true));
  await cliquer("#btn-cites-carte");
  const prendre = async () => {
    await cliquer("#btn-export-cites");
    const json = JSON.parse(await p.locator("dialog[open] textarea").inputValue());
    await cliquer("dialog[open] .nom-fermer");
    return json;
  };
  const avant = await prendre();
  verifier("les deux carrés et les lettrages ont leurs positions et tailles définitives", JSON.stringify(avant.cites) ===
    JSON.stringify({
      "L-VOLCANISSE": { carre: { x: 328, y: 270, taille: 15 }, titre: { x: 394, y: 290, taille: 125 } },
      "L-ARCAI": { carre: { x: 861, y: 614, taille: 15 }, titre: { x: 885, y: 589, taille: 105 } }
    }));
  const cible = p.locator(cibles + '[data-cite="L-ARCAI"][data-piece="titre"]');
  const r = await cible.boundingBox();
  await p.mouse.move(r.x + r.width/2, r.y + r.height/2);
  await p.mouse.down();
  await p.mouse.move(r.x + r.width/2 + 20, r.y + r.height/2 - 30, { steps: 4 });
  await p.mouse.up();
  await p.fill("#editeur-cites input", "135");
  const apres = await prendre();
  const a = apres.cites["L-ARCAI"], initial = avant.cites["L-ARCAI"];
  verifier("le code exporté distingue les tailles et positions des quatre éléments", apres.largeur === 1514 && apres.hauteur === 984 &&
    a.titre.x > initial.titre.x && a.titre.y < initial.titre.y && a.titre.taille === 135 &&
    JSON.stringify(a.carre) === JSON.stringify(initial.carre) &&
    JSON.stringify(apres.cites["L-VOLCANISSE"]) === JSON.stringify(avant.cites["L-VOLCANISSE"]));
  await cliquer(".fin-cites");
  await p.evaluate(() => window.basculerDevMode(false));
});

titre("v597. LES INSCRIPTIONS SUIVENT LES FEUILLES DE LA CARTE");
await section(async () => {
  const etat = () => p.evaluate(() => {
    const source = document.querySelector("#calque-zones-livre > defs > #legendes-monde");
    const pages = window.GRIMOIRE.pagesCarte();
    return {
      etat: window.GRIMOIRE_PAGEFLIP.getState(),
      noms: source?.querySelectorAll(".nom-texte").length,
      titre: source?.querySelector('[data-nom="6ac4e6cb-c4b1-480f-8842-3d6df56bbfb0"] text')?.textContent,
      fixe: !!document.querySelector("#calque-zones-livre > g .nom-texte, #calque-zones-livre > .noms-carte"),
      feuilles: pages.every((page, i) => {
        const encre = page.querySelector(".contenu-carte .encre-carte");
        const use = encre?.querySelector("use");
        return encre?.getAttribute("viewBox") === [757 * i, 0, 757, 984].join(" ") &&
          use?.getAttribute("href") === "#legendes-monde" && use.getBBox().width > 1300 &&
          getComputedStyle(encre).pointerEvents === "none";
      })
    };
  });
  const repos = await etat();
  verifier("14 noms, dont Ivalis, partagés entre les deux feuilles sans texte fixe",
    repos.noms === 14 && repos.titre === "Ivalis" && repos.feuilles && !repos.fixe, JSON.stringify(repos));
  const livre = await p.locator("#grimoire-livre").boundingBox();
  const tirer = (x, y) => p.mouse.move(livre.x + livre.width * x, livre.y + livre.height * y);
  await tirer(.985, .84);
  await p.mouse.down();
  await tirer(.70, .69);
  await p.waitForTimeout(150);
  const pli = await etat();
  await tirer(.98, .83);
  await p.mouse.up();
  verifier("la prise du coin conserve les tracés dans les feuilles", pli.etat === "user_fold" &&
    pli.feuilles && !pli.fixe && pli.noms === 14, JSON.stringify(pli));
  verifier("après un geste annulé, les noms et les zones restent disponibles", await attendreQue(() =>
    p.evaluate(() => window.GRIMOIRE_CARTE.surLaCarte() && document.querySelector("#calque-zones-livre.visible") !== null)) &&
    (await etat()).feuilles);
});

titre("v585. LES NOMS COURBÉS DU MONDE");
await section(async () => {
  const barre = "#editeur-noms-carte", chemin = "Carte_Livre/Noms_Monde_581";
  const noms = () => p.evaluate(c => Object.values(window.__docs[c] || {}), chemin);
  const saisir = async nom => {
    await p.fill(barre + " input", nom, { timeout: 3000 });
    await cliquer(barre + " [type=submit]");
  };
  const zones = JSON.stringify(await docs("Carte_Livre/Zones"));
  await p.evaluate(() => { window.basculerDevMode(true); window.basculerPopupRegions(true); });
  await cliquer("#btn-noms-carte");
  const { NOMS_MONDE } = await import(path.join(RACINE, "noms_monde.js"));
  verifier("les 14 légendes sont disponibles sans données distantes",
    Object.keys(NOMS_MONDE).length === 14 && JSON.stringify(await p.locator(".nom-texte").allTextContents()) ===
      JSON.stringify(Object.values(NOMS_MONDE).map(n => n.texte)));
  await saisir("Col des loups");
  verifier("le nom sélectionné possède trois poignées", await p.locator(".noms-carte .nom-point").count() === 3);
  const glisser = async (selecteur, dx, dy) => {
    const { x, y, width, height } = await p.locator(selecteur).boundingBox({ timeout: 2000 });
    await p.mouse.move(x + width / 2, y + height / 2);
    await p.mouse.down();
    await p.mouse.move(x + width / 2 + dx, y + height / 2 + dy, { steps: 4 });
    await p.mouse.up();
  };
  await glisser(".noms-carte .choisi .nom-texte", -125, 40);
  const avant = (await noms())[0].points;
  await glisser('[data-poignee="1"] .nom-point', 0, -30);
  await glisser('[data-poignee="0"] .nom-point', -30, 0);
  await glisser('[data-poignee="2"] .nom-point', 30, 0);
  const [a, m, b] = (await noms())[0].points;
  verifier("le texte se déplace et chaque point déforme sa courbe", avant[1].x < 700 &&
    a.x < avant[0].x && m.y < avant[1].y && b.x > avant[2].x);
  const milieu = '[data-poignee="1"] .nom-point';
  const placerMilieu = async (x, y) => {
    const actuel = (await noms())[0].points[1];
    const echelle = await p.locator("#calque-zones-livre").evaluate(svg => {
      const repere = svg.getScreenCTM();
      return { x: repere.a, y: repere.d };
    });
    await glisser(milieu, (x - actuel.x) * echelle.x, (y - actuel.y) * echelle.y);
    return (await noms())[0].points;
  };
  const [debut, haut, fin] = await placerMilieu(a.x + 24, 35);
  verifier("arc vers le haut : sommet libre près du bord, sans déplacer les extrémités",
    Math.abs(haut.y - 35) <= 1 && Math.abs(haut.x - a.x - 24) <= 1 &&
    debut.x === a.x && debut.y === a.y && fin.x === b.x && fin.y === b.y);
  const [, bas] = await placerMilieu(b.x - 24, 949);
  verifier("même liberté en sens inverse", Math.abs(bas.y - 949) <= 1 && Math.abs(bas.x - b.x + 24) <= 1);
  const [, sommet] = await placerMilieu((a.x + b.x) / 2, a.y - 235);
  verifier("un grand arc passe par la poignée centrale et s’arrondit au sommet",
    await p.locator(".choisi .nom-courbe").evaluate((arc, m) => {
      const centre = arc.getTotalLength() / 2;
      const p = arc.getPointAtLength(centre);
      return Math.hypot(p.x - m.x, p.y - m.y) < 2 &&
        [centre - 45, centre + 45].every(s => Math.abs(arc.getPointAtLength(s).y - m.y) < 10);
    }, sommet));
  verifier("halo beige à mi-intensité, contour beige et encre brune opaque",
    await p.locator(".choisi .nom-texte").evaluate(t => {
      const style = getComputedStyle(t);
      return style.fill === "rgb(57, 25, 7)" && style.stroke === "rgba(243, 217, 170, 0.43)" &&
        (style.textShadow.match(/rgba\(243, 217, 170, 0\.5\)/g) || []).length === 2;
    }));
  const nomLong = "Les Hautes Terres de l’Ancien Royaume des Falaises du Septentrion";
  await saisir(nomLong);
  const complet = await p.locator(".choisi .nom-texte").evaluate(t => {
    const n = t.getNumberOfChars(), fin = t.getExtentOfChar(n - 1);
    return { texte: t.textContent, n, visible: fin.width > 0 && fin.height > 0,
      ajuste: t.getComputedTextLength() < t.parentNode.querySelector(".nom-courbe").getTotalLength() };
  });
  verifier("renommer au-delà de 60 caractères garde la courbe et la dernière lettre visible",
    (await noms())[0].texte === nomLong && (await noms())[0].points[1].y === sommet.y &&
    complet.texte === nomLong && complet.n === nomLong.length && complet.visible && complet.ajuste, JSON.stringify(complet));
  await saisir("Les Hautes Terres");
  await cliquer(barre + " .nom-nouveau");
  await saisir(nomLong + " et des Îles du Crépuscule");
  verifier("un nouveau nom long est conservé en entier", (await noms())[1].texte === nomLong + " et des Îles du Crépuscule");
  verifier("ajouter ne remplace ni le premier nom ni sa courbe", (await noms()).length === 2 &&
    (await noms())[0].texte === "Les Hautes Terres" && (await noms())[0].points[1].y === sommet.y);
  await cliquer(barre + " .nom-exporter");
  const code = await p.inputValue(".export-noms-carte textarea");
  const sortie = JSON.parse(code);
  verifier("export des 14 légendes et des deux ajouts avec leurs trois points exacts",
    sortie.largeur === 1514 && sortie.hauteur === 984 &&
    JSON.stringify(sortie.noms) === JSON.stringify({ ...NOMS_MONDE, ...await p.evaluate(c => window.__docs[c], chemin) }));
  await p.evaluate(() => Object.defineProperty(navigator, "clipboard", { configurable: true,
    value: { writeText: async texte => { window.__copieNoms = texte; } } }));
  await cliquer(".nom-copier");
  verifier("copie du code complet", await p.evaluate(() => window.__copieNoms) === code);
  await p.evaluate(() => { delete navigator.clipboard; });
  await cliquer(".nom-fermer");
  p.once("dialog", d => d.accept());
  await cliquer(barre + " .nom-supprimer");
  await cliquer(barre + " .nom-fin");
  verifier("suppression ciblée et retour au jeu sans poignée ni interception des clics", (await noms()).length === 1 &&
    await p.evaluate(() => document.querySelectorAll(".nom-texte").length === 15 &&
      [...document.querySelectorAll(".nom-texte")].some(t => t.textContent === "Les Hautes Terres") &&
      getComputedStyle(document.querySelector(".nom-texte")).pointerEvents === "none" && !document.querySelector(".nom-point")));
  await cliquer("#btn-noms-carte");
  await p.evaluate(() => window.basculerDevMode(false));
  verifier("couper DEV masque l'éditeur et préserve les zones", !await p.isVisible(barre) &&
    JSON.stringify(await docs("Carte_Livre/Zones")) === zones);
});

titre("v595. LES BORDS ESTOMPÉS DE LA CARTE");
await section(async () => {
  const etat = await p.evaluate(async () => {
    const masques = () => window.GRIMOIRE.pagesCarte().map(page =>
      getComputedStyle(page.querySelector(".image-carte")).maskImage);
    const [gauche, droite] = masques();
    const image = new Image();
    image.src = "images/grimoire/masque-monde-595.png";
    await image.decode();
    const toile = document.createElement("canvas");
    toile.width = image.naturalWidth;
    toile.height = image.naturalHeight;
    const ctx = toile.getContext("2d");
    ctx.drawImage(image, 0, 0);
    const alpha = (x, y) => ctx.getImageData(x, y, 1, 1).data[3];
    window.basculerDevMode(true);
    window.basculerPopupRegions(true);
    const stable = masques().every(m => m === gauche);
    const menu = !!document.querySelector("#btn-noms-carte") &&
      !document.querySelector("#btn-pinceau-carte, #pinceau-carte, .surface-pinceau");
    window.basculerPopupRegions(false);
    window.basculerDevMode(false);
    return {
      partage: gauche === droite && gauche.includes(image.src) && stable && masques().every(m => m === gauche),
      taille: toile.width === 1514 && toile.height === 984,
      estompe: [alpha(10, 500), alpha(1500, 100), alpha(752, 8), alpha(900, 975)].every(a => a < 20),
      centre: alpha(757, 492) === 255, menu
    };
  });
  verifier("même masque sur les deux pages avec et sans DEV", etat.partage);
  verifier("les quatre bords sont estompés et le centre est intact", etat.taille && etat.estompe && etat.centre);
  verifier("l’éditeur des noms reste disponible sans le pinceau", etat.menu);
});

titre("v596. GÉRER ET EXPORTER LES RÉGIONS DU MONDE");
await section(async () => {
  const champ = "#gestion-regions input", valider = '#gestion-regions [type="submit"]';
  const envoyer = async nom => {
    await p.fill(champ, nom, { timeout: 2500 });
    await cliquer(valider);
  };
  const ferme = () => attendreQue(() => p.evaluate(() => !document.getElementById("gestion-regions")));
  const chemin = "Carte_Livre/Zones_Monde_581";
  await p.evaluate(() => {
    window.basculerDevMode(true);
    window.GRIMOIRE_CARTE.choisirOnglet("nouveau");
    window.basculerPopupRegions(true);
    // Fiche créée entre-temps par un autre poste, absente de la liste locale.
    window.__docs["Cartes_Regionales/14"] = { Numero: 14, Nom: "Les collines", Description: "À préserver" };
  });
  const avant = await p.evaluate(c => window.__docs[c], chemin);
  await cliquer("#btn-gerer-regions");
  await envoyer("  VOLCANISSE  ");
  verifier("un doublon est signalé sans écrire", await p.isVisible("#gestion-regions [role=alert]") &&
    !await p.evaluate(() => window.__docs["Cartes_Regionales/15"]));
  await envoyer("  Îles du nord  ");
  verifier("nouvelle région sans écraser un numéro pris ni modifier les boîtes", await ferme() &&
    await p.evaluate(() => window.__docs["Cartes_Regionales/14"].Description === "À préserver" &&
      window.CARTES_REGIONALES[15].nom === "Îles du nord") &&
    JSON.stringify(avant) === JSON.stringify(await p.evaluate(c => window.__docs[c], chemin)));
  await p.evaluate(() => { window.basculerPopupRegions(false); window.GRIMOIRE_CARTE.ouvrirRegionDeZone(12); });
  await p.fill("#descriptif-region-texte", "Le volcan est éteint.");
  await cliquer("#region-renommer");
  await envoyer("Volcanisse & les brumes");
  verifier("le renommage conserve le numéro, la liaison et le descriptif en cours", await ferme() &&
    await p.evaluate(() => window.__docs["Cartes_Regionales/4"].Nom === "Volcanisse & les brumes" &&
      window.ZONE_VERS_REGION[12] === 4 && window.__docs["Cartes_Regionales/4"].Description === "Le volcan est éteint." &&
      document.querySelector("#descriptif-region-choix option:checked").textContent.includes("Volcanisse & les brumes")));
  await cliquer("#region-creer");
  // Une autre session a relié la boîte pendant la saisie.
  await p.evaluate(c => { window.__docs[c].Zones[12].Region = 6; window.GRIMOIRE_CARTE.appliquer(window.__docs[c]); }, chemin);
  await envoyer("Les rives de l’Aube");
  verifier("une association concurrente est préservée sans créer de région orpheline",
    await p.evaluate(() => window.ZONE_VERS_REGION[12] === 6 && !window.__docs["Cartes_Regionales/16"] &&
      document.querySelector("#gestion-regions [role=alert]").textContent.includes("boîte a changé")));
  await cliquer('#gestion-regions [type="button"]');
  await ferme();
  await p.evaluate(() => window.GRIMOIRE_CARTE.ouvrirRegionDeZone(12));
  await cliquer("#region-creer");
  await envoyer("Les rives de l’Aube");
  verifier("création et association à la boîte sans changer ses points", await ferme() &&
    await p.evaluate(({ c, points }) => window.__docs[c].Zones[12].Region === 16 && window.ZONE_VERS_REGION[12] === 16 &&
      document.getElementById("descriptif-region-choix").value === "16" &&
      JSON.stringify(points) === JSON.stringify(window.ZONES_LIVRE[12].points), { c: chemin, points: avant.Zones[12].Points }));
  await p.evaluate(async () => {
    await window.fermerDescriptifRegion();
    await window.GRIMOIRE_CARTE.lierRegion(9, 0);
    window.basculerPopupRegions(true);
  });
  await cliquer("#btn-exporter-zones");
  const code = await p.inputValue(".export-noms-carte textarea", {timeout: 3000});
  const sortie = JSON.parse(code);
  const actuel = await p.evaluate(c => window.__docs[c], chemin);
  verifier("export fidèle des tracés, y compris le triangle sans région, et des numéros réservés",
    sortie.format === "Ivalis/Zones_Monde_581" && sortie.version === 1 && sortie.largeur === 1514 && sortie.hauteur === 984 &&
    sortie.Prochain_Numero === actuel.Prochain_Numero && Object.keys(sortie.Zones).length === 3 &&
    Object.values(actuel.Zones).every(z => sortie.Zones[z.Numero].Region === z.Region &&
      JSON.stringify(sortie.Zones[z.Numero].Points) === JSON.stringify(z.Points)));
  verifier("les noms actualisés figurent dans le code sans les descriptifs MJ ni les données privées",
    sortie.Regions[4].Nom === "Volcanisse & les brumes" && sortie.Regions[15].Nom === "Îles du nord" &&
    sortie.Regions[16].Nom === "Les rives de l’Aube" && !/Description|MDP_SECRET|Le volcan est éteint/.test(code));
  const [fichier] = await Promise.all([p.waitForEvent("download", {timeout: 4000}), cliquer(".export-noms-carte a")]);
  verifier("le JSON téléchargé et le code affiché sont identiques", fs.readFileSync(await fichier.path(), "utf8") === code);
  await cliquer(".nom-fermer");
  await p.evaluate(() => { window.basculerPopupRegions(false); window.basculerDevMode(false); });
  await cliquer("#btn-gerer-regions");
  verifier("gestion indisponible hors DEV", !await p.isVisible("#gestion-regions"));
});

titre("5. LES LIEUX D'UNE PARTIE NE SE MONTRENT QU'À ELLE (villages_regionaux.js)");
// =========================================================================
await section(async () => {
  const vus = () => p.evaluate(() => Object.keys(window.VILLAGES_REGIONAUX).sort().join(","));
  verifier("partie P1 : le monde commun et ses lieux ; ni ceux de P2 (ID_Partie), ni ceux qu'elle a découverts (Decouvert_Par)", (await vus()) === "L_KESH,L_NOTRE", await vus());
  await p.evaluate(() => { window.ID_PARTIE_COURANTE = "P2"; window.dispatchEvent(new CustomEvent("partie-courante-maj")); });
  verifier("la partie change : la carte des lieux suit (P2 voit les siens, plus ceux de P1)", (await vus()) === "L_JADIS,L_KESH,L_LEUR", await vus());
  await p.evaluate(() => { window.ID_PARTIE_COURANTE = "P1"; window.dispatchEvent(new CustomEvent("partie-courante-maj")); });
  verifier("…retour à P1", (await vus()) === "L_KESH,L_NOTRE");
});

// =========================================================================
titre("6. UN LIEU NAÎT SANS SES BÂTIMENTS : ILS SONT PRÉVUS (poi_creation.js)");
// =========================================================================
let idPoi = "";
await section(async () => {
  const avant = Object.keys(await docs("Monde_Batiment/")).length;
  const r = await p.evaluate(async () => { window.lireTerrainA = undefined; const r = await window.creerLieuPoi({ region: 3, x: 0.45, y: 0.55, sansImages: true }); return { id: r.id, batiments: r.batiments, fiche: r.fiche }; });
  idPoi = r.id;
  const apres = Object.keys(await docs("Monde_Batiment/")).length;
  verifier("le POI est créé (Monde_Lieux) avec sa partie", !!(await p.evaluate((id) => window.__docs["Monde_Lieux/" + id], r.id)) && r.fiche.ID_Partie === "P1");
  verifier("aucun bâtiment créé en base à la naissance du lieu", apres === avant && Array.isArray(r.batiments) && r.batiments.length === 0, `${avant} → ${apres}`);
  verifier("ses bâtiments sont prévus dans sa fiche (Batiments_Prevus : nom, description, atmosphère, prompt)", Array.isArray(r.fiche.Batiments_Prevus) && r.fiche.Batiments_Prevus.length === 2 && r.fiche.Batiments_Prevus[0].Nom === "La Forge du Gué" && r.fiche.Batiments_Prevus[0].Description === "Une forge basse aux murs noircis." && r.fiche.Batiments_Prevus[0].Prompt_Image === "a low forge", JSON.stringify(r.fiche.Batiments_Prevus));
});

// =========================================================================
titre("7. LES BÂTIMENTS NAISSENT QUAND LE GROUPE Y ENTRE EN RP (ia_master.js, MIA_Batiment ; decouvertes.js)");
// =========================================================================
await section(async () => {
  await p.evaluate((idPoi) => {
    window.__docs["Systeme_Parties/P1"].Lieu_Actuel = idPoi;
    window.__docs["Monde_Batiment/B_LEUR"] = { ID_Lieu: idPoi, Nom_Batiment: "Le Repaire de P2", ID_Partie: "P2" };
    window.__docs["Monde_Batiment/B_COMMUN"] = { ID_Lieu: idPoi, Nom_Batiment: "Le Puits commun" };
  }, idPoi);
  // Entrer dans un bâtiment prévu : il naît, à ce groupe, avec ce que la fiche prévoyait.
  ia.prompts.length = 0; ia.batiment = { action: "nouveau", nouveau_nom: "La forge du gue", nouvelle_description: "" };
  const id1 = await p.evaluate((idPoi) => window.analyserDeplacementBatiment("P1", idPoi, "Vous poussez la porte de la forge."), idPoi);
  const prompt1 = ia.prompts.find(x => /MIA_Batiment/.test(x)) || "";
  verifier("MIA_Batiment connaît les bâtiments prévus du lieu (pas encore visités)", /Bâtiments prévus dans ce lieu/.test(prompt1) && /La Forge du Gué/.test(prompt1) && /Le Moulin/.test(prompt1));
  verifier("…et seulement les bâtiments du monde commun ou de sa partie (pas ceux de P2)", /Le Puits commun/.test(prompt1) && !/Le Repaire de P2/.test(prompt1));
  const b1 = await p.evaluate((id) => window.__docs["Monde_Batiment/" + id] || null, id1);
  verifier("le groupe entre : le bâtiment naît (Monde_Batiment), à cette partie, d'origine « RP »", b1 && String(id1).startsWith("B-") && b1.ID_Lieu === idPoi && b1.ID_Partie === "P1" && b1.Origine === "RP", JSON.stringify(b1));
  verifier("…avec la description prévue quand MIA_Batiment n'en donne pas", b1 && b1.Description_Details === "Une forge basse aux murs noircis." && b1.Stigmates === "Le fer qui sonne.");
  verifier("…le groupe y est (Lieu_Actuel)", await p.evaluate((id) => window.__docs["Systeme_Parties/P1"].Lieu_Actuel === id, id1));
  await attendreQue(() => p.evaluate((idPoi) => { const e = window.__docs["Systeme_Parties/P1/Decouvertes/" + idPoi]; return !!(e && (e.Batiments_Connus || []).length); }, idPoi), 3000);
  const reg = await p.evaluate((idPoi) => window.__docs["Systeme_Parties/P1/Decouvertes/" + idPoi] || {}, idPoi);
  verifier("le registre des lieux connus : le lieu visité, le bâtiment connu", reg.Etat === "visite" && (reg.Batiments_Connus || []).some(b => b.Id === id1 && b.Nom === "La forge du gue"), JSON.stringify(reg.Batiments_Connus));
  // Ressortir, puis le prompt suivant : la forge existe, elle n'est plus « prévue ».
  ia.prompts.length = 0; ia.batiment = { action: "sortie" };
  const dehors = await p.evaluate((id1) => window.analyserDeplacementBatiment("P1", id1, "Vous ressortez dans la rue."), id1);
  const prompt2 = ia.prompts.find(x => /MIA_Batiment/.test(x)) || "";
  verifier("ressortir : retour au lieu ; la forge est connue, plus « prévue » (le moulin, si)", dehors === idPoi && /La forge du gue/.test(prompt2) && !/"nom":"La Forge du Gué"/.test(prompt2) && /Le Moulin/.test(prompt2));
  // Le bâtiment d'une autre partie : refusé, même si l'IA le cite.
  ia.batiment = { action: "existant", id_existant: "B_LEUR" };
  const refuse = await p.evaluate((idPoi) => window.analyserDeplacementBatiment("P1", idPoi, "Vous entrez dans le repaire."), idPoi);
  verifier("un bâtiment d'une autre partie : on n'y entre pas (Lieu_Actuel inchangé)", refuse === idPoi && await p.evaluate((idPoi) => window.__docs["Systeme_Parties/P1"].Lieu_Actuel === idPoi, idPoi));
  ia.batiment = { action: "existant", id_existant: "B_COMMUN" };
  const commun = await p.evaluate((idPoi) => window.analyserDeplacementBatiment("P1", idPoi, "Vous descendez au puits."), idPoi);
  await p.waitForTimeout(300);
  const reg2 = await p.evaluate((idPoi) => window.__docs["Systeme_Parties/P1/Decouvertes/" + idPoi] || {}, idPoi);
  verifier("un bâtiment du monde commun : on y entre, il rejoint les bâtiments connus", commun === "B_COMMUN" && (reg2.Batiments_Connus || []).some(b => b.Id === "B_COMMUN"));
  verifier("aucun bâtiment n'est créé par la seule venue d'un nouveau POI (nombre de bâtiments du lieu : 3)", Object.values(await docs("Monde_Batiment/")).filter(b => b.ID_Lieu === idPoi).length === 3);
  // Arriver dans un lieu ne note plus ses bâtiments.
  await p.evaluate(async () => { await window.DECOUVERTES.visiter("L_KESH"); });
  const kesh = await p.evaluate(() => window.DECOUVERTES.entree("L_KESH"));
  verifier("arriver dans un lieu : visité, sans bâtiment noté (ils viennent un par un, quand on y entre)", kesh && kesh.Etat === "visite" && (kesh.Batiments_Connus || []).length === 0, JSON.stringify(kesh && kesh.Batiments_Connus));
});

// =========================================================================
titre("8. LE SERVICE DU MONDE : LE CONTRAT, L'INSTANCIATION (monde_service.js)");
// =========================================================================
await section(async () => {
  const pur = await p.evaluate(async () => {
    const M = await import("/monde_service.js?v=1");
    let refus = false; try { M.champsInstance(""); } catch (e) { refus = true; }
    return { commun: M.estDeLaPartie({ Nom_Du_Lieu: "Kesh" }, "P1"), sien: M.estDeLaPartie({ ID_Partie: "P1" }, "P1"), autre: M.estDeLaPartie({ ID_Partie: "P2" }, "P1"), jadis: M.estDeLaPartie({ Decouvert_Par: "P2" }, "P1"),
             refus, champs: M.champsInstance("P1"), prefixes: [M.TYPES.lieu.prefixe, M.TYPES.batiment.prefixe, M.TYPES.pnj.prefixe].join(","), modeles: M.TYPES.lieu.modeles };
  });
  verifier("une fiche se montre à une partie si elle est commune ou à elle (ID_Partie, sinon Decouvert_Par)", pur.commun && pur.sien && !pur.autre && !pur.jadis, JSON.stringify(pur));
  verifier("une instance a toujours sa partie (champsInstance refuse une partie vide) ; préfixes L, B, PNJ_ ; modèles dans Monde_Modeles_*", pur.refus && pur.champs.ID_Partie === "P1" && pur.prefixes === "L,B,PNJ_" && pur.modeles === "Monde_Modeles_Lieux");
  // (v566) La classification et la simulation de la migration sont parties avec l'entrée des Paramètres.
  // L'instanciation : une fois par partie et par modèle ; jamais sur une instance.
  const inst = await p.evaluate(async () => {
    const M = await import("/monde_service.js?v=1");
    const a = await M.instancier("lieu", "L_KESH", "P1");
    const n1 = Object.keys(window.__docs).filter(k => k.startsWith("Monde_Lieux/")).length;
    const b = await M.instancier("lieu", "L_KESH", "P1");
    const n2 = Object.keys(window.__docs).filter(k => k.startsWith("Monde_Lieux/")).length;
    const err = async (f) => { try { await f(); return ""; } catch (e) { return e.message; } };
    return { a, b, n1, n2, fiche: window.__docs["Monde_Lieux/" + a.id], lien: window.__docs["Systeme_Parties/P1/Instances/lieu__L_KESH"],
             sansPartie: await err(() => M.instancier("lieu", "L_KESH", "")), surInstance: await err(() => M.instancier("lieu", "L_LEUR", "P1")), absent: await err(() => M.instancier("lieu", "L_RIEN", "P1")) };
  });
  verifier("instancier : une copie du modèle pour la partie (ID_Partie, ID_Modele, Origine « Instance »), et sa correspondance", inst.a.cree && inst.fiche && inst.fiche.ID_Partie === "P1" && inst.fiche.ID_Modele === "L_KESH" && inst.fiche.Origine === "Instance" && inst.fiche.Nom_Du_Lieu === "Kesh" && inst.lien && inst.lien.ID_Instance === inst.a.id, JSON.stringify(inst.a));
  verifier("…une seconde fois : la même instance, rien de recopié", !inst.b.cree && inst.b.id === inst.a.id && inst.n2 === inst.n1);
  verifier("…refusé sans partie, sur l'instance d'une autre partie, ou sans modèle", /appartient toujours à une partie/.test(inst.sansPartie) && /déjà l'instance/.test(inst.surInstance) && /introuvable/.test(inst.absent), JSON.stringify([inst.sansPartie, inst.surInstance, inst.absent]));
});

titre("9. SANS ERREUR");
verifier("aucune erreur JavaScript", erreurs.length === 0, erreurs.slice(0, 3).join(" | "));

await b.close(); serveur.close();
console.log(`\n${echecs} ÉCHEC(S)`);
process.exit(echecs ? 1 : 0);
