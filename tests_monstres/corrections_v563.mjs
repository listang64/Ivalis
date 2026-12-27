// v563 — L'EXPLORATION RP : LE VOYAGE DÉCIDÉ DANS LE RÉCIT, LE REGISTRE DES LIEUX CONNUS, LA PAGE « LIEUX », L'ÉCLAIREUR
// QUI VA PLUS LOIN, LE RP PRIVÉ AU CAMP SEULEMENT.
// Le cahier « IVALIS — Exploration RP » et les réponses de Nico : « seuls les joueurs connectés votent » ; « une liste qui peut
// chopper les mots, route etc., vois large » ; « une pop-up, l'écran qui se noircit derrière, et les jours qui défilent » ;
// « 3 jours max, on peut rentrer bredouille » ; « un retour au camp immédiat, avec le nombre de jours » ; « les joueurs
// choisissent une région pour déplacer le camp, et peuvent arrêter le convoi » ; « rp privé ne se font qu'au camp » ;
// « plus de marque-page : un bouton Lieux dans le bandeau » ; « un point d'interrogation pour un lieu non découvert » ;
// « en cliquant sur une région, la loupe, puis la page des lieux » ; « l'éclaireur : max une découverte, il va plus loin ».
// Lancer : node tests_monstres/corrections_v563.mjs
import fs from 'fs';
import http from 'http';
import path from 'path';

const RACINE = process.env.IVALIS_RACINE || '/home/user/Ivalis';
let echecs = 0;
const verifier = (l, c, d = "") => { if (!c) echecs++; console.log(`  ${l.padEnd(92)} ${c ? "OK" : "ÉCHEC"} ${d}`); };
const titre = (t) => console.log("\n" + t);
const section = async (corps) => { try { await corps(); } catch (e) { verifier("la section a pu tourner", false, String(e && e.message || e).slice(0, 160)); } };
const lire = (f) => { try { return fs.readFileSync(path.join(RACINE, f), 'utf-8'); } catch (e) { return ""; } };
const suite = (valeurs) => { let i = 0; return () => valeurs[i++ % valeurs.length]; };

const EX = await import(path.join(RACINE, 'exploration_pur.js'));
const CP = await import(path.join(RACINE, 'camp_pur.js'));

// =========================================================================
titre("1. LES RÈGLES PURES (exploration_pur.js)");
// =========================================================================
await section(async () => {
  verifier("les noms se comparent sans accents, ponctuation ni article", EX.normaliserNom("Le Temple d'Héra !") === EX.normaliserNom("temple d hera") && EX.idRumeur("La Tour Noire") === "R_tour_noire", EX.idRumeur("La Tour Noire"));
  const liste = [{ id: "L1", nom: "Kesh-les-Puits" }, { id: "L2", nom: "Thalassa", alias: ["la Cité Blanche"] }];
  verifier("retrouver un lieu par son nom, un alias, ou un nom contenu (4 lettres au moins)", EX.trouverParNom("kesh les puits", liste).id === "L1" && EX.trouverParNom("Cité blanche", liste).id === "L2" && EX.trouverParNom("Thal", liste).id === "L2" && EX.trouverParNom("le", liste) === null);
  const a = EX.fusionnerDecouverte(null, { Etat: "localise", Nom_Connu: "La ruine", Region: 3, Position: { Region: 3, x: 0.2, y: 0.3 }, Indices: [{ Source: "recit", Texte: "Au nord du gué." }] }, 10);
  const b = EX.fusionnerDecouverte(a, { Etat: "mentionne", Indices: [{ Source: "recit", Texte: "au nord du gue" }, { Source: "pnj", Texte: "Hantée." }] }, 20);
  verifier("l'état ne recule jamais (localisé reste localisé) ; les indices se dédoublonnent", b.Etat === "localise" && b.Indices.length === 2 && b.Position && b.Position.x === 0.2, JSON.stringify(b.Indices));
  const c = EX.fusionnerDecouverte(b, { Etat: "visite", Nom_Connu: "Ruines d'Orsa", Nom_Sur: true, Description_Connue: "Des colonnes brisées." }, 30);
  verifier("la visite : le vrai nom prend la place, l'ancien devient un alias ; la description observée", c.Etat === "visite" && c.Nom_Connu === "Ruines d'Orsa" && c.Alias.includes("La ruine") && c.Description_Connue === "Des colonnes brisées." && c.Derniere_Visite === 30);
  verifier("une rumeur (« mentionné ») ne garde pas de position", EX.fusionnerDecouverte(null, { Etat: "mentionne", Nom_Connu: "X", Position: { Region: 1, x: 0.5, y: 0.5 } }).Position === null);
  verifier("la liste large des mots du voyage : route, partir, rentrer au camp, vers le nord…", ["Partons sur la route du sud.", "On rentre au camp ?", "Je propose qu'on aille vers le nord", "Allons à Kesh demain", "Mettons-nous en marche"].every(EX.parleDeVoyage));
  verifier("…mais pas une scène sans voyage (aucune IA appelée pour rien)", !EX.parleDeVoyage("Je bois une bière et je regarde le barde."));
  const i = EX.lireIntention('```json\n{"action":"chercher","nom":"Tour Noire","region":3,"autresActions":true}\n```');
  verifier("l'intention de MIA_VOYAGE se lit (chercher, nom, région, autres actions) ; un charabia : aucun", i.action === "chercher" && i.nom === "Tour Noire" && i.region === 3 && i.autresActions && EX.lireIntention("n'importe quoi").action === "aucun");
  verifier("chercher : 3 jours au plus ; 35 %, +15 % par indice, 80 % au plus", EX.JOURS_RECHERCHE_MAX === 3 && EX.chanceRecherche(0) === 0.35 && Math.abs(EX.chanceRecherche(2) - 0.65) < 1e-9 && EX.chanceRecherche(9) === 0.8);
  verifier("l'éclaireur : sa chance divisée par 1 + n/2 à chaque trouvaille ; plus loin (0,10 → 0,42 au plus)",
    EX.chanceEclaireurLoin(0.4, 0) === 0.4 && Math.abs(EX.chanceEclaireurLoin(0.4, 1) - 0.4 / 1.5) < 1e-9 && EX.chanceEclaireurLoin(0.4, 2) === 0.2
    && EX.distanceEclaireur(0) === 0.1 && EX.distanceEclaireur(2) === 0.2 && EX.distanceEclaireur(50) === 0.42);
  const camp = { Region: 3, x: 0.5, y: 0.5 };
  const lieux = [{ id: "A", numero: 3, x: 0.5, y: 0.52 }, { id: "B", numero: 3, x: 0.62, y: 0.5 }, { id: "C", numero: 3, x: 0.5, y: 0.7 }, { id: "D", numero: 4, x: 0.6, y: 0.5 }];
  verifier("le repère devient un lieu du monde inconnu du groupe, le plus près de sa distance (pas sur le camp, pas ailleurs)",
    (EX.lieuPourRepere(lieux, camp, 0.1) || {}).id === "B" && (EX.lieuPourRepere(lieux, camp, 0.2) || {}).id === "C" && (EX.lieuPourRepere(lieux, camp, 0.15, (id) => (id === "B" ? 2 : 0)) || {}).id === "C" && EX.lieuPourRepere([lieux[0], lieux[3]], camp, 0.1) === null);
  const pl = EX.placeAuLoin(camp, 0.2, suite([0.25, 0.5]));
  verifier("…sinon une place neuve à environ cette distance du camp", pl && pl.Region === 3 && Math.abs(Math.hypot(pl.x - 0.5, pl.y - 0.5) - 0.2) < 0.01, JSON.stringify(pl));
});

// =========================================================================
titre("2. L'ÉCLAIREUR DU CAMP : MAX UNE DÉCOUVERTE PAR JOUR, PLUS LOIN À CHAQUE TROUVAILLE (camp_pur.js)");
// =========================================================================
await section(async () => {
  const campDe = (membres, plus = {}) => ({ Provisions: 28, Caisse: 40, Ressources: { Jauge: 90 }, Membres: membres, Position: { Region: 3, x: 0.5, y: 0.5 }, ...plus });
  const infos = { E1: { caracs: { con: 12 } }, E2: { caracs: { con: 12 } } };    // m +1 : 30 %
  let r = CP.journeeDuCamp({ camp: campDe({ E1: { Tache: "eclaireur", Moral: 60 } }), infos, partis: [], jour: 4 }, suite([0.29]));
  const rep = (r.camp.Lieux_Reperes || [])[0] || {};
  verifier("30 % le premier jour : un repère à résoudre, tout près (0,10), et une trouvaille comptée ici", r.evenements.lieuRepere && rep.Id === "LR4" && rep.Par === "E1" && rep.Distance === 0.1 && rep.Statut === "a_resoudre" && r.camp.Eclaireur_Trouvailles.N === 1, JSON.stringify(rep));
  verifier("…le journal le dit (il en parlera au prochain conseil)", /près du camp : il en parlera au prochain conseil/.test(r.journal.join(" ")));
  const r2 = CP.journeeDuCamp({ camp: r.camp, infos, partis: [], jour: 5 }, suite([0.21]));
  verifier("le lendemain, au même camp : 20 % seulement (0,21 : rien)", !r2.evenements.lieuRepere && r2.camp.Lieux_Reperes.length === 1);
  const r3 = CP.journeeDuCamp({ camp: r2.camp, infos, partis: [], jour: 6 }, suite([0.19]));
  verifier("…0,19 : un second repère, plus loin (0,15) ; « plus loin du camp »", r3.evenements.lieuRepere && r3.camp.Lieux_Reperes[1].Distance === 0.15 && r3.camp.Eclaireur_Trouvailles.N === 2 && /plus loin du camp/.test(r3.journal.join(" ")));
  const bilan = CP.bilanDuJour(r3.camp, infos, []);
  verifier("la gestion montre la chance du jour, plus faible (30 % → 15 %)", bilan.parTache.eclaireur.production === 15, String(bilan.parTache.eclaireur.production));
  const ailleurs = CP.journeeDuCamp({ camp: { ...r3.camp, Position: { Region: 4, x: 0.3, y: 0.3 } }, infos, partis: [], jour: 7 }, suite([0.29]));
  verifier("le camp déplacé : il repart de près (30 %, 0,10)", ailleurs.evenements.lieuRepere && ailleurs.camp.Lieux_Reperes[2].Distance === 0.1 && ailleurs.camp.Eclaireur_Trouvailles.N === 1);
  const deux = CP.journeeDuCamp({ camp: campDe({ E1: { Tache: "eclaireur", Moral: 60 }, E2: { Tache: "eclaireur", Moral: 60 } }), infos, partis: [], jour: 8 }, suite([0]));
  verifier("deux éclaireurs, deux réussites : une seule découverte ce jour-là", deux.camp.Lieux_Reperes.length === 1);
  verifier("l'aide de la gestion le dit (une par jour, plus loin, plus de jours)", /une découverte par jour au plus/.test(CP.TACHES.eclaireur.aide) && /plus loin/.test(CP.TACHES.eclaireur.aide));
});

// =========================================================================
titre("3. LE CODE : LE BANDEAU, LES MARQUE-PAGES, LES CARTES RÉGIONALES, LE NARRATEUR");
// =========================================================================
await section(async () => {
  const g = lire("grimoire.js"), ix = lire("index.html"), ia = lire("ia_master.js");
  verifier("un onglet « Lieux » dans le bandeau, entre Carte et Récit", /\["carte", "Carte", "marque-page"\],[\s\S]{0,400}\["lieux", "Lieux", "marque-lieux"\],[\s\S]{0,120}\["recit", "Récit"/.test(g));
  verifier("plus de marque-page de la marche (ni bouton, ni geste, ni style)", !/marque-marche/.test(g) && !/marque-marche/.test(lire("grimoire.css")) && !/grimoire-marque-marche/.test(lire("grimoire_regions.js") + lire("loupe_cartes.js")));
  // (v564) decouvertes.js a monté de version : le numéro n'est plus vérifié ici.
  verifier("index.html charge les nouveaux modules et styles", [/decouvertes\.js\?v=\d+/, /voyage_rp\.js\?v=\d+/, /grimoire_lieux\.js\?v=\d+/, /grimoire_lieux\.css\?v=\d+/, /voyage_rp\.css\?v=\d+/].every(x => x.test(ix)));
  verifier("le narrateur : le détecteur avant lui, les lieux connus dans son contexte, les lieux cités après", /VOYAGE_RP\.avantLeMJ/.test(ia) && /DECOUVERTES\.contexteMJ\(\)/.test(ia) && /VOYAGE_RP\.apresLeMJ\(\{ texteMJ: reponseTexte \}\)/.test(ia));
  const gl = lire("grimoire_lieux.js");
  verifier("la page des lieux ne lit jamais la fiche du narrateur (Accroche_MJ, Graine_POI)", !/Accroche_MJ|Graine_POI|Secret_/.test(gl));
  verifier("le convoi du camp passe par le choix d'une région (voyage RP)", /VOYAGE_RP\.choisirRegionDuCamp\(\)/.test(lire("deplacement_camp.js")));
});

// =========================================================================
//  LE NAVIGATEUR
// =========================================================================
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.jpg': 'image/jpeg' };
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
  export const onSnapshot = (ref, actualiser) => {
    if (!ref.chemin?.startsWith("Monde_Batiment/")) return () => {};
    const ecoutes = window.__ecoutesBatiments ||= {};
    const lire = async () => actualiser(await getDoc(ref));
    ecoutes[ref.chemin] = lire;
    lire();
    return () => { delete ecoutes[ref.chemin]; };
  };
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
await p.route('**/firebase-app.js', r => r.fulfill({ contentType: 'text/javascript', headers: {'Access-Control-Allow-Origin':'*'}, body: FAUX_APP }));
await p.route('**/firebase-firestore.js', r => r.fulfill({ contentType: 'text/javascript', headers: {'Access-Control-Allow-Origin':'*'}, body: FAUX_FIRESTORE }));
const paysages = new Set(), vues = new Set();
await p.route("**/Ivalis/Lieux/atlas-*.png", r => {
  const url = r.request().url();
  if (url.includes("/q_auto,f_auto/")) paysages.add(url);
  return r.fulfill({ path: path.join(RACINE, "images/lieux/paysage-0.jpg"), contentType: "image/jpeg" });
});
await p.route("**/TestLieux/*.png", r => {
  vues.add(r.request().url());
  return r.fulfill({ path: path.join(RACINE, "images/lieux/paysage-1.jpg"), contentType: "image/jpeg" });
});
let emblemeOptimise = false;
p.on("request", r => { if (/\/q_auto,f_auto\/.*Ivalis\/Lieux\/emblemes-/.test(r.url())) emblemeOptimise = true; });
const erreurs = []; p.on('pageerror', e => erreurs.push(e.message));
await p.goto(base + '/index.html'); await p.waitForTimeout(1500);
// La partie : le groupe au camp (région 3), trois lieux du monde, le registre vide.
await p.evaluate(() => {
  window.jouerSonClic = () => {}; window.alert = () => {}; window.jouerSonEvenement = () => true; window.fermerToutesLesFenetres = () => {};
  localStorage.setItem("ID_JOUEUR_COURANT", "J1");
  window.__docs = window.__docs || {};
  window.COMPTE_JOUEUR = { nom: "Ben", admin: false };
  window.LISTE_PARTIES_CACHE = [{ id: "P1", nom: "Les Lames" }];
  const heros = [{ idPersonnage: "H1", idJoueur: "J1", prenom: "Thorin", actif: true, creeLe: 1 }, { idPersonnage: "H2", idJoueur: "J2", prenom: "Lyra", actif: true, creeLe: 2 }];
  window.PERSOS_JOUEURS_PARTIE = heros; window.PERSOS_PARTIE = heros.slice();
  const lieu = (id, nom, region, x, y, plus = {}) => ({ id, data: { Nom_Du_Lieu: nom, Carte_Regionale: region, Position_Region: { x, y, taille: 0.05 }, Type_Lieu: "Village", Description_Global: "Un village de pêcheurs.", Accroche_MJ: "SECRET_DU_NARRATEUR", Graine_POI: { secret: "GRAINE_CACHEE" }, ...plus } });
  window.__lieux = [lieu("L_KESH", "Kesh", 3, 0.62, 0.5, { URL_Cloudinary: "img:TestLieux/kesh.png", Niveau_De_Securite: "Sûr" }), lieu("L_ORSA", "Ruines d'Orsa", 3, 0.3, 0.3, { Type_Lieu: "Ruine", URL_Cloudinary: "img:TestLieux/orsa.png" }),
                    lieu("L_LOIN", "Thalassa", 3, 0.5, 0.75), lieu("L_ECHO", "Grotte d'Écho", 3, 0.5, 0.25, { Type_Lieu: "Grotte" }), lieu("L_AUTRE", "Port-Sel", 4, 0.5, 0.5)];
  window.__lieux.forEach(l => { window.__docs["Monde_Lieux/" + l.id] = l.data; });
  window.__docs["Monde_Batiment/B1"] = { ID_Lieu: "L_KESH", Nom_Batiment: "La taverne du Filet", Description_Details: "Des filets séchés au plafond.", URL_Cloudinary: "" };
  window.__docs["Systeme_Parties/P1"] = { Position_Groupe: { Region: 3, x: 0.5, y: 0.5 }, Decouvertes_Amorcees: 1,
    Camp: { Position: { Region: 3, x: 0.5, y: 0.5 }, Caisse: 50, Provisions: 20, Membres: { PNJ_THEMES_P1: { Narrateur: true, Moral: 60 }, H1: { Type: "heros", Joueur: "J1", Moral: 60 }, E1: { Type: "pnj", Nom: "Ilos", Tache: "eclaireur", Moral: 60 } } } };
  window.PORTES_GRIMOIRE = { verifierCle: async () => true, creerPartie: async () => "P_NEUVE", verifierMdpPartie: async (id, m) => ({ ok: m === "sel" }),
    entrerDansPartie: (id) => { window.ID_PARTIE_COURANTE = id; document.getElementById("ecran-jeu").style.display = "block"; } };
  const appliquerVoyage = window.appliquerVoyageDeLaPartie;
  window.appliquerVoyageDeLaPartie = (d) => { appliquerVoyage(d); window.PARTIE_DATA = d; window.appliquerCampDeLaPartie(d); };
  window.__relaisPartie = true;
  window.cleGemini = () => "cle";
  window.__gemini = [];
  window.fetchGemini = async (usage, corps) => { window.__gemini.push(usage); return { ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: window.__reponseGemini || '{"action":"aucun"}' }] } }] }) }; };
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
});
await p.waitForTimeout(800);
const partie = () => p.evaluate(() => JSON.parse(JSON.stringify(window.__docs["Systeme_Parties/P1"])));
const attendreQue = async (f, ms = 5000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await f()) return true; await p.waitForTimeout(100); } return false; };
const pose = () => attendreQue(() => p.evaluate(() => window.GRIMOIRE_PAGEFLIP && window.GRIMOIRE_PAGEFLIP.getState() === "read" && !window.GRIMOIRE.defileEnCours()), 8000);
const surLesLieux = () => p.evaluate(() => { const l = window.GRIMOIRE_LIEUX.pages(); const i = window.GRIMOIRE.page(); return !!l.length && (window.GRIMOIRE.indexDe(l[0]) === i || window.GRIMOIRE.indexDe(l[1]) === i); });

// =========================================================================
titre("4. LE REGISTRE DES LIEUX CONNUS (decouvertes.js) ET L'ONGLET « LIEUX »");
// =========================================================================
await section(async () => {
  const onglets = await p.evaluate(() => [...document.querySelectorAll(".onglet-livre")].map(b => b.textContent.trim()).join("|"));
  verifier("le bandeau : Quitter (v670) | Carte | Lieux | Récit | …", /^Quitter\|Carte\|Lieux\|Récit\|/.test(onglets), onglets);
  verifier("plus de marque-page de la marche dans le livre", await p.evaluate(() => !document.getElementById("grimoire-marque-marche")));
  // Le registre : Kesh visité (avec son bâtiment), Orsa localisé, une rumeur (la Tour Noire) entendue.
  await p.evaluate(async () => {
    window.DECOUVERTES.appliquer([]);
    await window.DECOUVERTES.visiter("L_KESH");
    await window.DECOUVERTES.localiser("L_ORSA", { source: "pnj", indice: "Au nord-ouest du camp." });
    await window.DECOUVERTES.mentionner([{ nom: "la Tour Noire", indice: "Une tour qu'on dit hantée, quelque part au sud.", region: 3 }]);
  });
  const reg = await p.evaluate(() => Object.fromEntries(Object.entries(window.__docs).filter(([k]) => k.startsWith("Systeme_Parties/P1/Decouvertes/")).map(([k, v]) => [k.split("/").pop(), v.Etat])));
  verifier("le registre de la partie : visité, localisé, mentionné (la rumeur a son propre identifiant)", reg.L_KESH === "visite" && reg.L_ORSA === "localise" && reg.R_tour_noire === "mentionne", JSON.stringify(reg));
  const kesh = await p.evaluate(() => window.DECOUVERTES.entree("L_KESH"));
  // (v564) Nico : « les bâtiments se créent quand les joueurs vont dedans en RP » : la visite ne les note plus
  // (corrections_v564.mjs, MIA_Batiment et DECOUVERTES.entrerBatiment).
  verifier("…(v564) la visite ne note plus les bâtiments du lieu (ils viennent quand on y entre)", kesh && (kesh.Batiments_Connus || []).length === 0);
  // …le groupe entre dans la taverne (MIA_Batiment) : elle rejoint le registre (la fiche du lieu la montre plus bas).
  await p.evaluate(() => window.DECOUVERTES.entrerBatiment("L_KESH", { Id: "B1", Nom: "La taverne du Filet" }));
  const notes = await p.evaluate(() => [...document.querySelectorAll("#notes-lieux .note-lieu")].map(n => n.textContent));
  verifier("une notification discrète à chaque nouveauté (« Lieu visité », « Lieu localisé », « Nouvelle connaissance »)", notes.some(t => /Lieu visité/.test(t)) && notes.some(t => /Lieu localisé/.test(t)) && notes.some(t => /Nouvelle connaissance/.test(t)), JSON.stringify(notes));
  verifier("…l'onglet Lieux s'allume d'un signal discret", await p.evaluate(() => document.querySelector('.onglet-livre[data-onglet="lieux"]').classList.contains("nouveaute")));
  const ctx = await p.evaluate(() => window.DECOUVERTES.contexteMJ());
  verifier("le narrateur sait ce que le groupe connaît (et rien de caché)", /Kesh \(visité/.test(ctx) && /Ruines d'Orsa \(localisé/.test(ctx) && /la Tour Noire \(mentionné/.test(ctx) && !/SECRET_DU_NARRATEUR/.test(ctx));
  // L'onglet Lieux : la double page du registre.
  await p.evaluate(() => document.querySelector('.onglet-livre[data-onglet="lieux"]').click());
  await pose(); await p.waitForTimeout(400);
  verifier("l'onglet ouvre la double page des lieux découverts", await surLesLieux());
  const page = await p.evaluate(() => { const [g, d] = window.GRIMOIRE_LIEUX.pages(); return { g: g.innerText, d: d.innerText, html: g.innerHTML + d.innerHTML,
    lignes: [...d.querySelectorAll(".lieu-connu")].map(l => ({ id: l.dataset.id, inconnu: !!l.querySelector(".vignette-lieu.inconnue"), img: !!l.querySelector(".vignette-lieu img"), etat: l.parentElement.querySelector(".trajet-atlas").innerText })) }; });
  verifier("à gauche : « Lieux découverts », les régions et le nombre de lieux connus", /Lieux découverts/.test(page.g) && /Toutes les régions/.test(page.g) && /3\s*\/\s*20/.test(page.g) && !page.html.includes("recherche-lieux"), page.g.slice(0, 160).replace(/\n/g, " "));
  verifier("à droite : les lieux du plus proche au plus éloigné, puis la rumeur", page.lignes.map(l => l.id).join() === "L_KESH,L_ORSA,R_tour_noire", page.lignes.map(l => l.id).join());
  verifier("un « ? » pour un lieu pas encore visité ; l'image seulement une fois visité", page.lignes[0].img && !page.lignes[0].inconnu && page.lignes[1].inconnu && page.lignes[2].inconnu);
  verifier("le groupe est là où il est : distance en jours pour un lieu localisé", /Y aller\s*\d+ jours?/i.test(page.lignes[1].etat), page.lignes[1].etat);
  verifier("Le lieu le plus proche passe devant un lieu déjà visité, sauf sur place", await p.evaluate(() => {
    const registre = window.GRIMOIRE_LIEUX, partie = window.PARTIE_DATA;
    const origine = partie.Position_Groupe, ici = partie.Lieu_Actuel;
    const ordre = () => {
      registre.maj();
      return [...registre.pages()[1].querySelectorAll(".lieu-connu")].map(b => b.dataset.id).join();
    };
    try {
      partie.Position_Groupe = { Region: 3, x: .30, y: .33 };
      if (ordre() !== "L_ORSA,L_KESH,R_tour_noire") return false;
      partie.Lieu_Actuel = "L_KESH";
      return ordre() === "L_KESH,L_ORSA,R_tour_noire";
    } finally {
      partie.Position_Groupe = origine; partie.Lieu_Actuel = ici; registre.maj();
    }
  }));
  verifier("La miniature rejoint les trois côtés du cadre, le fondu reste à droite", await p.evaluate(() => {
    const v = document.querySelector(".vignette-lieu:not(.inconnue)"), cadre = v.closest(".ligne-atlas").getBoundingClientRect();
    const r = v.getBoundingClientRect(), style = getComputedStyle(v);
    return ["left", "top", "bottom"].every(k => Math.abs(r[k] - cadre[k]) < 2)
      && style.clipPath.startsWith("polygon") && style.maskImage.match(/linear-gradient/g)?.length === 1;
  }));
  verifier("jamais la fiche du narrateur à l'écran (accroche, graine)", !/SECRET_DU_NARRATEUR|GRAINE_CACHEE/.test(page.html));
  verifier("…le signal de l'onglet s'éteint à l'ouverture", await p.evaluate(() => !document.querySelector('.onglet-livre[data-onglet="lieux"]').classList.contains("nouveaute")));
  verifier("Les 12 panoramas optimisés sont demandés avant le premier changement de région",
    await attendreQue(() => paysages.size === 12), String(paysages.size));
  const imagesKesh = () => [360, 900].every(w => [...vues].some(u => u.includes(`w_${w},c_limit,q_auto,f_auto/TestLieux/kesh.png`)));
  verifier("Les deux tailles du lieu visité sont prêtes sans charger le lieu seulement localisé",
    await attendreQue(imagesKesh) && ![...vues].some(u => u.endsWith("orsa.png")), JSON.stringify([...vues]));
  const atlas = await p.evaluate(async () => {
    const registre = window.GRIMOIRE_LIEUX, [g,d] = registre.pages();
    const ids = registre.regionsConnues([], 0, 0).map(r => r.numero);
    const illustration = () => d.querySelector(".panorama-atlas img").src;
    const avant = illustration();
    await registre.agir(g.querySelector('[data-region="14"]'));
    const res = { ids, enCours: !!d.querySelector(".panorama-atlas .lavis-lieu"), icones: g.querySelectorAll(".region-lieux .gravure-atlas img").length,
      distinct: illustration() !== avant && illustration().includes("q_auto,f_auto"),
      vide: d.innerText.includes("Terres givrées") && d.innerText.includes("0 / 20") && !d.querySelector(".lieu-connu") };
    await registre.agir(g.querySelector('[data-region="3"]'));
    return res;
  });
  verifier("douze régions connues sans découverte, les deux cités restent des lieux", atlas.ids.join() === "1,2,3,5,6,7,8,10,11,12,13,14" && atlas.icones === 12, JSON.stringify(atlas));
  verifier("une région vierge a son propre panorama optimisé et son compteur à zéro", atlas.distinct && atlas.vide);
  verifier("Le lavis démarre sur le panorama", atlas.enCours);
  await p.waitForTimeout(720);
  const fin = await p.evaluate(() => {
    const [g, d] = window.GRIMOIRE_LIEUX.pages();
    const image = d.querySelector(".panorama-atlas img");
    return !d.querySelector(".lavis-lieu") && image.naturalWidth && image.clientWidth > 0 &&
      image.src.includes(",y_632,") && !!g.querySelector(".choisie[data-region='3']");
  });
  verifier("Après deux changements rapprochés, seul le dernier panorama reste visible", fin);
  await p.emulateMedia({ reducedMotion: "reduce" });
  verifier("Mouvements réduits : changement immédiat", await p.evaluate(async () => {
    const registre = window.GRIMOIRE_LIEUX, [g, d] = registre.pages();
    await registre.agir(g.querySelector('[data-region="14"]'));
    const direct = !d.querySelector(".lavis-lieu") && registre.vue().region === 14;
    await registre.agir(g.querySelector('[data-region="3"]'));
    return direct;
  }));
  await p.emulateMedia({ reducedMotion: "no-preference" });
  const depart = await p.evaluate(() => window.GRIMOIRE.page());
  await p.click('.lieu-connu[data-id="L_KESH"]');
  await p.waitForTimeout(100);
  verifier("Un clic sur le lieu lance le mouvement de la feuille", await p.evaluate(() => window.GRIMOIRE.etat() !== "read"));
  await pose();
  verifier("La fiche occupe les deux feuilles suivantes", await surLesLieux() && await p.evaluate(() => window.GRIMOIRE.page()) === depart + 2);
  const dossier = await p.locator(".dossier-lieu").boundingBox();
  await p.mouse.move(dossier.x + 30, dossier.y + dossier.height * .45);
  await p.mouse.down();
  await p.mouse.move(dossier.x + dossier.width * 1.8, dossier.y + dossier.height * .45, {steps: 12});
  await p.mouse.up();
  await pose();
  verifier("Glisser sur le texte ramène au registre de la même région", await p.evaluate(i => {
    const v = window.GRIMOIRE_LIEUX.vue();
    return window.GRIMOIRE.page() === i && v.region === 3 && !v.fiche;
  }, depart));
  await p.click('.lieu-connu[data-id="L_KESH"]');
  await pose();
  await p.click(".retour-lieux");
  await pose();
  verifier("Le bouton de retour tourne aussi la feuille", await p.evaluate(() => window.GRIMOIRE.page()) === depart);

});

// =========================================================================
titre("5. LA FICHE D'UN LIEU : CE QUE LE GROUPE SAIT, L'IMAGE OU « ? », LES BÂTIMENTS, Y ALLER / CHERCHER");
// =========================================================================
await section(async () => {
  await p.evaluate(() => { window.__propositions = []; window.__vraiProposer = window.VOYAGE_RP.proposer; window.VOYAGE_RP.proposer = async (o) => { window.__propositions.push(o); return { vote: true }; }; });
  await p.evaluate(() => window.GRIMOIRE_LIEUX.agir({ dataset: { li: "fiche", id: "R_tour_noire" } }));
  await pose();
  let f = await p.evaluate(() => { const [g, d] = window.GRIMOIRE_LIEUX.pages(); return { g: g.innerText, d: d.innerText, html: g.innerHTML + d.innerHTML }; });
  verifier("une rumeur : fiche partielle, « on ne sait pas où », ce qu'on en dit, un « ? » à la place de l'image", /la Tour Noire/.test(f.g) && /seulement entendu parler/.test(f.g) && /hantée/.test(f.g) && /\?/.test(f.d) && /pas encore allé/.test(f.d));
  verifier("Population tient entièrement sur une seule ligne", await p.evaluate(() => {
    const titre = window.GRIMOIRE_LIEUX.pages()[0].querySelector(".donnee-lieu h3");
    return titre.clientWidth > 0 && getComputedStyle(titre).whiteSpace === "nowrap" && titre.scrollWidth <= titre.clientWidth + 1;
  }));
  verifier("les quatre encarts restent en place sans inventer d'informations", await p.evaluate(() => {
    const [g,d] = window.GRIMOIRE_LIEUX.pages();
    return [...g.querySelectorAll(".dossier-lieu h3")].map(t=>t.textContent).join() === "Description,Population,Sécurité,Rumeurs"
      && [...g.querySelectorAll(".description-lieu p,.donnee-lieu p")].every(t=>!t.textContent.trim())
      && !d.querySelector(".batiment-lieu") && !!d.querySelector(".titre-batiments");
  }));
  verifier("…le bouton « Chercher ce lieu » (pas « Y aller »)", /Chercher ce lieu/.test(f.g) && !/Y aller/.test(f.g));
  await p.evaluate(() => document.querySelector('.fiche-lieu [data-li="chercher"]').click());
  await p.waitForTimeout(200);
  let prop = await p.evaluate(() => window.__propositions.slice(-1)[0]);
  verifier("…qui propose le voyage au vote (mode chercher), jamais un téléport", prop && prop.mode === "chercher" && prop.cibleId === "R_tour_noire" && prop.source === "lieux", JSON.stringify(prop));
  verifier("…et dit que le vote est lancé", /Le vote est lancé/.test(await p.evaluate(() => document.querySelector(".fiche-lieu .message-lieux").textContent)));
  await p.evaluate(() => window.GRIMOIRE_LIEUX.agir({ dataset: { li: "fiche", id: "L_KESH" } }));
  f = await p.evaluate(() => { const [g, d] = window.GRIMOIRE_LIEUX.pages(); return { g: g.innerText, d: d.innerText, img: !!d.querySelector(".image-lieu img"), html: g.innerHTML + d.innerHTML }; });
  verifier("un lieu visité : sa description observée, sa sécurité, son image, ses bâtiments connus", /Un village de pêcheurs/.test(f.g) && /Sécurité\s+Sûr/.test(f.g) && f.img && /La taverne du Filet/.test(f.d));
  verifier("La gravure reste dans l’encart des rumeurs vide, sous le titre", await p.evaluate(() => {
    const r = window.GRIMOIRE_LIEUX.pages()[0].querySelector(".rumeurs-lieu");
    const motif = r.querySelector(".motif-lieu").getBoundingClientRect();
    return !r.querySelector("li") && motif.height > 0 && motif.top >= r.querySelector("h3").getBoundingClientRect().bottom
      && motif.bottom < r.getBoundingClientRect().bottom;
  }));
  verifier("…toujours rien de la fiche du narrateur", !/SECRET_DU_NARRATEUR|GRAINE_CACHEE/.test(f.html));
  await p.waitForFunction(() => document.querySelector(".detail-batiment")?.textContent.includes("Des filets séchés"));
  // Ce banc coupe les requêtes externes. Le lien optimisé est essayé avant la copie locale.
  await p.waitForFunction(() => document.querySelector(".embleme-batiment img")?.naturalWidth > 0);
  verifier("le lien optimisé des emblèmes est demandé avant le secours local", emblemeOptimise);
  verifier("le bâtiment garde son emblème et sa description, sans illustration générique avant la génération RP", await p.evaluate(() => {
    const b = window.GRIMOIRE_LIEUX.pages()[1].querySelector(".batiment-lieu");
    return b.getAttribute("aria-expanded") === "false" && b.querySelector(".embleme-batiment img").src.endsWith("/images/lieux/emblemes.webp")
      && b.querySelector(".vue-batiment").childElementCount === 0;
  }));
  await p.route("**/Batiments/taverne-B1.gif", r => r.fulfill({
    contentType: "image/gif", body: Buffer.from("R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==", "base64")
  }));
  await p.evaluate(async () => {
    window.__docs["Monde_Batiment/B1"].URL_Cloudinary = "https://res.cloudinary.com/dlkjq4kvg/image/upload/v1234567890/Batiments/taverne-B1.gif";
    await window.__ecoutesBatiments["Monde_Batiment/B1"]();
  });
  await p.waitForSelector(".vue-batiment > img");
  const imageRP = await p.locator(".vue-batiment > img").getAttribute("src");
  verifier("l’image RP du bon bâtiment arrive sans rechargement, optimisée, puis l’écoute s’arrête",
    imageRP.includes("q_auto,f_auto") && imageRP.endsWith("/Batiments/taverne-B1.gif")
    && await p.evaluate(() => !window.__ecoutesBatiments["Monde_Batiment/B1"]), imageRP);
  await p.evaluate(() => window.GRIMOIRE_LIEUX.agir({ dataset: { li: "batiment", id: "B1" } }));
  await p.waitForTimeout(200);
  verifier("la vue dépliée conserve exactement la même image RP", await p.locator('.batiment-lieu[aria-expanded="true"] .vue-batiment > img').getAttribute("src") === imageRP);
  verifier("un bâtiment touché : son détail dans la même double page", /Des filets séchés au plafond/.test(await p.evaluate(() => window.GRIMOIRE_LIEUX.pages()[1].querySelector('.batiment-lieu[aria-expanded="true"]').innerText)));
  await p.evaluate(() => window.GRIMOIRE_LIEUX.agir({ dataset: { li: "fiche", id: "L_ORSA" } }));
  await p.evaluate(() => document.querySelector('.fiche-lieu [data-li="aller"]').click());
  await p.waitForTimeout(200);
  prop = await p.evaluate(() => window.__propositions.slice(-1)[0]);
  verifier("un lieu localisé : « Y aller » propose le voyage (mode aller, vers ce lieu)", prop && prop.mode === "aller" && prop.cibleId === "L_ORSA", JSON.stringify(prop));
  verifier("un identifiant inconnu n'ouvre aucune fiche", await p.evaluate(() => { window.GRIMOIRE_LIEUX.ouvrir({ fiche: "L_LOIN" }); return window.GRIMOIRE_LIEUX.vue().fiche === ""; }));
  await pose();
  await p.evaluate(() => { window.VOYAGE_RP.proposer = window.__vraiProposer; });
  // La notification : un clic ouvre la fiche.
  await p.evaluate(async () => { document.querySelectorAll(".note-lieu").forEach(n => n.remove()); await window.DECOUVERTES.localiser("L_LOIN", { source: "eclaireur" }); });
  await p.waitForTimeout(100);
  await p.evaluate(() => document.querySelector("#notes-lieux .note-lieu").click());
  await p.waitForTimeout(300);
  await pose();
  verifier("un clic sur la notification ouvre la fiche du lieu", await p.evaluate(() => window.GRIMOIRE_LIEUX.vue().fiche === "L_LOIN"));
});

// =========================================================================
titre("6. LA CARTE DU MONDE : UNE RÉGION TOUCHÉE → LES LIEUX DE LA RÉGION (plus de carte régionale)");
// =========================================================================
await section(async () => {
  await p.evaluate(() => window.GRIMOIRE.allerALaCarte()); await pose(); await p.waitForTimeout(400);
  await p.evaluate(() => window.GRIMOIRE_CARTE.appliquer({ Zones: {
    7: { Region: 3, Points: [{ x: 100, y: 120 }, { x: 175, y: 110 }, { x: 120, y: 225 }] }
  } }));
  const echelle = await p.locator("#calque-zones-livre .echelle-marche").evaluate(g => ({
    legende: g.textContent, segments: [...g.querySelectorAll("rect")].map(r => ({
      x: r.x.baseVal.value, largeur: r.width.baseVal.value, couleur: r.getAttribute("fill")
    })),
    clics: getComputedStyle(g).pointerEvents
  }));
  verifier("la règle conserve ses deux extrémités et affiche cinq segments alternés sans intercepter les clics",
    echelle.legende === "5 jours de marche" && echelle.clics === "none" && echelle.segments.length === 5 &&
    echelle.segments.every((s, i, liste) => Math.abs(s.x - (i * 19.2 - 48)) < 0.001 &&
      Math.abs(s.largeur - 19.2) < 0.001 && (!i || s.couleur !== liste[i - 1].couleur)));
  const zone = await p.evaluate(() => Object.keys(window.ZONE_VERS_REGION).find(z => window.ZONE_VERS_REGION[z] === 3));
  const direct = await p.evaluate(z => {
    window.ACTIONS_ZONES_LIVRE[z]();
    return window.LOUPE_CARTES.etat() === "repos" && window.GRIMOIRE_LIEUX.vue().region === 3;
  }, zone);
  verifier("v575 : sélection immédiate de la région, sans sortie de la loupe", direct);
  await pose(); await p.waitForTimeout(300);
  const ici = await p.evaluate(() => ({ region: window.GRIMOIRE_LIEUX.vue().region, fiche: window.GRIMOIRE_LIEUX.vue().fiche, carte: !!(window.carteRegionaleOuverte && window.carteRegionaleOuverte()) }));
  verifier("…puis le livre est sur les lieux de cette région, sans carte régionale montée", (await surLesLieux()) && ici.region === 3 && !ici.fiche && !ici.carte, JSON.stringify(ici));
  verifier("…la région choisie est en tête de la page de droite", /^\s*(Région 5|.+)\n/.test(await p.evaluate(() => window.GRIMOIRE_LIEUX.pages()[1].innerText)) && await p.evaluate(() => window.GRIMOIRE_LIEUX.pages()[0].querySelector(".region-lieux.choisie").dataset.region === "3"));
});

// =========================================================================
titre("v592. LES DISTANCES DU LIVRE");
await section(async () => {
  const r = await p.evaluate(() => {
    const rect = (Region, x, largeur, hauteur) => ({ Region, Points: [
      { x, y: 100 }, { x: x + largeur, y: 100 }, { x: x + largeur, y: 100 + hauteur }, { x, y: 100 + hauteur }
    ] });
    const carte = (largeur, voisin) => window.GRIMOIRE_CARTE.appliquer({ Zones: {
      7: rect(3, 100, largeur, 384), 12: rect(4, voisin, 160, 384), 4: rect(0, 1100, 50, 50)
    } });
    const trajet = cibleId => {
      const o = { mode: "aller", cibleId }, r = window.VOYAGE_RP.construire(o);
      return [window.VOYAGE_RP.estimerJours(o), r.jours, r.prop?.etapes.length + (r.prop?.suite?.Etapes.length || 0)];
    };
    const anciennes = window.REGIONS_CARTE;
    try {
      window.REGIONS_CARTE = { 3: { numero: 3, points: rect(3, 2000, 100, 100).Points },
        4: { numero: 4, points: rect(4, 100, 100, 100).Points } };
      carte(800, 920);
      const horizontal = trajet("L_KESH"), vertical = trajet("L_LOIN");
      const tropLoin = !window.lieuxProchesDuGroupe().some(v => v.id === "L_KESH");
      carte(480, 600);
      const proches = window.lieuxProchesDuGroupe().find(v => v.id === "L_KESH")?.jours;
      carte(400, 520);
      const reduit = trajet("L_KESH"), voisin = trajet("L_AUTRE");
      const libre = window.regionsVoisines(3, 4);
      window.basculerModeVoyage(true);
      window.surChoixRegionCarte(4);
      window.poserGroupeSurLaCarteDuLivre();
      const prop = window.choixVoyageGroupe()?.proposition;
      const carteJours = prop?.jours + prop?.suite?.Jours;
      const route = !!document.querySelector(".route-groupe-livre.provisoire");
      window.quitterChoixVoyage();
      carte(400, 820);
      const loin = !window.regionsVoisines(3, 4);
      return { horizontal, vertical, tropLoin, proches, reduit, voisin, libre, loin, carteJours, route };
    } finally {
      window.REGIONS_CARTE = anciennes;
      window.GRIMOIRE_CARTE.appliquer({ Zones: { 7: rect(3, 100, 300, 240) } });
    }
  });
  verifier("96 unités valent cinq jours sur chaque axe, estimation, trajet et étapes compris",
    r.horizontal.join() === "5,5,5" && r.vertical.join() === "5,5,5", JSON.stringify(r));
  verifier("le narrateur retient le lieu à trois jours, mais pas à cinq", r.tropLoin && Math.abs(r.proches - 3) < 1e-6);
  verifier("redimensionner la boîte actualise le trajet ; autre région à 300 unités",
    r.reduit.join() === "3,3,3" && r.voisin.join() === "16,16,16", JSON.stringify(r));
  verifier("depuis la carte, une région voisine affiche son trajet et compte les deux étapes", r.route && r.carteJours === 16, JSON.stringify(r));
  verifier("les boîtes liées priment sur les anciens contours pour les régions voisines", r.libre && r.loin);
});

titre("7. LE VOYAGE DÉCIDÉ DANS LE RP (voyage_rp.js)");
// =========================================================================
await section(async () => {
  // Le groupe loin du camp.
  await p.evaluate(() => { const d = JSON.parse(JSON.stringify(window.__docs["Systeme_Parties/P1"])); d.Position_Groupe = { Region: 3, x: 0.3, y: 0.32 }; window.__docs["Systeme_Parties/P1"] = d; window.appliquerVoyageDeLaPartie(JSON.parse(JSON.stringify(d))); });
  await p.waitForTimeout(300);
  const retour = await p.evaluate(() => window.VOYAGE_RP.construire({ mode: "retour_camp" }));
  verifier("rentrer au camp : la route jusqu'au camp, le nombre de jours", retour.prop && retour.prop.rp.Mode === "retour_camp" && retour.jours >= 1 && retour.prop.arrivee.x === 0.5 && retour.prop.arrivee.y === 0.5, JSON.stringify(retour.prop && retour.prop.rp));
  const aller = await p.evaluate(() => window.VOYAGE_RP.construire({ mode: "aller", cibleId: "L_KESH" }));
  verifier("aller à un lieu localisé ou visité : la route jusqu'à lui", aller.prop && aller.prop.rp.Cible === "L_KESH" && aller.prop.rp.Mode === "aller");
  const rumeur = await p.evaluate(() => window.VOYAGE_RP.construire({ mode: "aller", nom: "la Tour Noire" }));
  verifier("une rumeur : il faut la chercher (35 % + 15 % par indice, un lieu imposé à créer)", rumeur.prop && rumeur.prop.rp.Mode === "chercher" && rumeur.prop.rp.Chance === 0.5 && rumeur.prop.rp.Impose && rumeur.prop.rp.Impose.rumeur && rumeur.prop.rp.Impose.nom === "la Tour Noire", JSON.stringify(rumeur.prop && rumeur.prop.rp));
  verifier("…la recherche : l'approche, puis trois jours au plus", rumeur.prop && rumeur.prop.rp.Jours_Approche >= 0 && rumeur.jours >= rumeur.prop.rp.Jours_Approche + 1 && rumeur.jours <= rumeur.prop.rp.Jours_Approche + 3 + 1, `${rumeur.jours} / ${rumeur.prop && rumeur.prop.rp.Jours_Approche}`);
  const loin = await p.evaluate(() => { window.VOISINES_DEV[3] = { 9: false }; return window.VOYAGE_RP.construire({ mode: "aller", region: 9 }); });
  verifier("une région qui n'est pas voisine : trop loin, refusé", /trop loin/.test(loin.refus || ""), loin.refus);
  // Le détecteur : pas un mot de voyage, pas d'IA.
  const msg = (t, ts) => ({ idDoc: "m" + ts, ID_Partie: "P1", Auteur_ID: "H1", Auteur_Nom: "Thorin", Texte: t, Timestamp: ts });
  const NARR = { idDoc: "n1", ID_Partie: "P1", Auteur_ID: "MJ", Est_Narration_IA: true, Texte: "Le vent tourne.", Timestamp: 100 };
  const r0 = await p.evaluate(async ([m]) => { window.__gemini = []; const r = await window.VOYAGE_RP.avantLeMJ({ messages: m }); return { r, n: window.__gemini.length }; }, [[NARR, msg("Je bois une bière.", 200)]]);
  verifier("le détecteur : sans mot de voyage, l'IA n'est pas appelée", r0.n === 0 && !r0.r, JSON.stringify(r0));
  // « On rentre au camp » : l'IA le dit, le vote des joueurs connectés commence, le Narrateur attend.
  const r1 = await p.evaluate(async ([m]) => {
    window.__gemini = []; window.__reponseGemini = '{"action":"retour_camp"}';
    window.CAMP.joueursConnectes = async () => new Set(["J1"]);
    const r = await window.VOYAGE_RP.avantLeMJ({ messages: m, partie: window.PARTIE_DATA });
    await new Promise(x => setTimeout(x, 300));
    return { r, n: window.__gemini.slice(), v: JSON.parse(JSON.stringify(window.__docs["Systeme_Parties/P1"].Voyage_Groupe || null)) };
  }, [[NARR, msg("Allez, on rentre au camp.", 300)]]);
  verifier("« On rentre au camp » : MIA_VOYAGE, puis le voyage (les joueurs connectés seulement votent)", r1.n.length === 1 && r1.r && r1.r.attendre && r1.v && r1.v.RP && r1.v.RP.Mode === "retour_camp" && r1.v.Votants.length === 1 && r1.v.Votants[0].id === "J1", JSON.stringify(r1.v && { e: r1.v.Etat, rp: r1.v.RP, vt: r1.v.Votants }));
  verifier("…seul connecté, le groupe part tout de suite (immédiat)", r1.v && r1.v.Etat === "marche", r1.v && r1.v.Etat);
  const voile = await attendreQue(() => p.evaluate(() => { const v = document.getElementById("voile-voyage-rp"); return !!v && v.classList.contains("visible") && /Jour 1 sur \d+/.test(v.innerText); }), 3000);
  verifier("la fenêtre du voyage : l'écran noirci, « Jour 1 sur N »", voile, await p.evaluate(() => { const v = document.getElementById("voile-voyage-rp"); return v ? v.innerText.replace(/\n/g, " ").slice(0, 120) : "absente"; }));
  const r2 = await p.evaluate(async ([m]) => { window.__gemini = []; const r = await window.VOYAGE_RP.avantLeMJ({ messages: m, partie: window.PARTIE_DATA }); return { r, n: window.__gemini.length }; }, [[NARR, msg("Allez, on rentre au camp.", 300)]]);
  verifier("…la même phrase n'est pas relue (déjà consommée)", r2.n === 0, JSON.stringify(r2));
  await p.evaluate(async () => { const d = JSON.parse(JSON.stringify(window.__docs["Systeme_Parties/P1"])); delete d.Voyage_Groupe; d.Position_Groupe = { Region: 3, x: 0.5, y: 0.5 }; window.__docs["Systeme_Parties/P1"] = d; window.appliquerVoyageDeLaPartie(JSON.parse(JSON.stringify(d))); });
  await p.waitForTimeout(400);
});

// =========================================================================
titre("8. L'ÉCLAIREUR : SON REPÈRE DEVIENT UN VRAI LIEU, LOCALISÉ (decouvertes.js)");
// =========================================================================
await section(async () => {
  await p.evaluate(() => {
    const d = JSON.parse(JSON.stringify(window.__docs["Systeme_Parties/P1"]));
    d.Camp.Lieux_Reperes = [{ Id: "LR9", Par: "E1", Jour: 9, Distance: 0.25, Statut: "a_resoudre" }];
    window.__docs["Systeme_Parties/P1"] = d; window.appliquerVoyageDeLaPartie(JSON.parse(JSON.stringify(d)));
    window.peutCreerPoi = () => false;
  });
  await p.waitForTimeout(200);
  const id = await p.evaluate(() => window.DECOUVERTES.resoudreReperes());
  const d = await partie();
  const r = d.Camp.Lieux_Reperes[0];
  verifier("un lieu du monde que le groupe ne situait pas, à cette distance du camp (la Grotte d'Écho, 0,25 ; pas Thalassa, déjà localisé)", id === "L_ECHO" && r.Statut === "resolu" && r.Lieu_Id === "L_ECHO" && r.Nom === "Grotte d'Écho", JSON.stringify(r));
  const e = await p.evaluate(() => window.DECOUVERTES.entree("L_ECHO"));
  verifier("…au registre : localisé, « repéré par Ilos, l'éclaireur du camp »", e && e.Etat === "localise" && (e.Indices || []).some(i => /Repéré par Ilos, l'éclaireur du camp/.test(i.Texte)));
  // Rien à trouver, pas de clés : le repère attend.
  await p.evaluate(() => { const d = JSON.parse(JSON.stringify(window.__docs["Systeme_Parties/P1"])); d.Camp.Lieux_Reperes = [{ Id: "LR10", Par: "E1", Distance: 0.4, Statut: "a_resoudre" }]; window.__docs["Systeme_Parties/P1"] = d; window.appliquerVoyageDeLaPartie(JSON.parse(JSON.stringify(d))); });
  await p.waitForTimeout(200);
  const rien = await p.evaluate(() => window.DECOUVERTES.resoudreReperes());
  verifier("sans lieu à cette distance ni clés pour en créer un : le repère attend", rien === null && (await partie()).Camp.Lieux_Reperes[0].Statut === "a_resoudre");
  // Avec les clés : un lieu neuf, sans images, né de l'éclaireur.
  const neuf = await p.evaluate(async () => {
    window.peutCreerPoi = () => true; window.__poi = null;
    window.creerLieuPoi = async (o) => { window.__poi = o; const id = "L_NEUF"; window.appliquerLieuLocal(id, { Nom_Du_Lieu: "Sanctuaire d'Eos", Carte_Regionale: o.region, Position_Region: { x: o.x, y: o.y, taille: 0.05 }, Type_Lieu: "Sanctuaire", Origine: o.origine }); return { id, nom: "Sanctuaire d'Eos", type: "Sanctuaire" }; };
    const id = await window.DECOUVERTES.resoudreReperes();
    return { id, o: window.__poi };
  });
  const r2 = (await partie()).Camp.Lieux_Reperes[0];
  verifier("avec les clés : un lieu neuf à cette distance, sans images, d'origine « Eclaireur »", neuf.id === "L_NEUF" && neuf.o && neuf.o.sansImages && neuf.o.origine === "Eclaireur" && Math.abs(Math.hypot(neuf.o.x - 0.5, neuf.o.y - 0.5) - 0.4) < 0.07 && r2.Statut === "resolu" && r2.Lieu_Id === "L_NEUF", JSON.stringify(neuf.o));
  verifier("le conseil en parle par son nom ; la tâche votée y mène", /Aller voir \$\{lieu\.Nom\}/.test(lire("conseil.js")) && /o\.lieu = \{ Id: v\.id, Nom: v\.nom/.test(lire("tache_en_cours.js")));
});

// =========================================================================
titre("9. LE RP PRIVÉ : SEULEMENT AU CAMP ; QUITTER LE CAMP LE FERME (rp_prive.js)");
// =========================================================================
await section(async () => {
  const refus = await p.evaluate(async () => { const avant = window.CAMP.auCamp; window.CAMP.auCamp = () => false; const r = await window.RP_PRIVE.commencer({ idPnj: "E1", nomPnj: "Ilos", heros: { idPersonnage: "H1", prenom: "Thorin" } }); window.CAMP.auCamp = avant; return r; });
  verifier("hors du camp : « un moment à part ne se vit qu'au camp »", /qu'au camp/.test(refus), refus);
  await p.evaluate(async () => {
    window.DISCUSSION = window.DISCUSSION || {}; window.DISCUSSION.connaissances = async () => ({});
    window.__ilEstAuCamp = true; window.__vraiAuCamp = window.CAMP.auCamp; window.CAMP.auCamp = () => window.__ilEstAuCamp;
    window.__reponseGemini = "Ilos te suit à l'écart.";
    await window.RP_PRIVE.commencer({ idPnj: "E1", nomPnj: "Ilos", heros: { idPersonnage: "H1", prenom: "Thorin" } });
  });
  verifier("au camp : le moment à part s'ouvre", await p.evaluate(() => !!window.RP_PRIVE.scene()));
  await p.evaluate(() => { window.__ilEstAuCamp = false; });
  const ferme = await attendreQue(() => p.evaluate(() => !window.RP_PRIVE.scene()), 5000);
  verifier("le groupe quitte le camp : le moment à part se termine de lui-même", ferme);
  await p.evaluate(() => { window.CAMP.auCamp = window.__vraiAuCamp; });
});

titre("10. SANS ERREUR");
verifier("aucune erreur JavaScript", erreurs.length === 0, erreurs.slice(0, 3).join(" | "));

await b.close(); serveur.close();
console.log(`\n${echecs} ÉCHEC(S)`);
process.exit(echecs ? 1 : 0);
