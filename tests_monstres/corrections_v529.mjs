// v529 — LES PNJ : un nouveau venu du récit doit être écrit dans la DERNIÈRE narration, jamais le héros d'un joueur ;
// le RP du camp se joue dans le camp (pas les PNJ du lieu alentour) ; DEV : remettre le chapitre en cours à zéro ;
// les PNJ sans nom des fils invisibles s'effacent seuls ; une recrue arrive sans caractéristiques ; la feuille
// « Une nouvelle recrue ! » à cheval sur les deux pages du livre.
// Lancer : node tests_monstres/corrections_v529.mjs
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
let window_gemini_n = 0;
const CAPTURES = process.env.CAPTURES || "";
const { chromium } = await import('/opt/node22/lib/node_modules/playwright/index.mjs');
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1194, height: 834 } });
await p.route('**', r => r.request().url().startsWith(base) || (CAPTURES && /res\.cloudinary\.com/.test(r.request().url())) ? r.continue() : r.abort());
await p.route('**/firebase-app.js', r => r.fulfill({ contentType: 'text/javascript', headers: {'Access-Control-Allow-Origin':'*'}, body: FAUX_APP }));
await p.route('**/firebase-firestore.js', r => r.fulfill({ contentType: 'text/javascript', headers: {'Access-Control-Allow-Origin':'*'}, body: FAUX_FIRESTORE }));
await p.route('**/generativelanguage.googleapis.com/**', r => { window_gemini_n++; const corps = window_gemini_n === 1 ? { candidates: [{ content: { parts: [{ functionCall: { name: "signalerNoms", args: { noms: ["Gladys", "Yena", "Doran"] } } }] } }] } : { candidates: [] }; r.fulfill({ contentType: 'application/json', headers: {'Access-Control-Allow-Origin':'*'}, body: JSON.stringify(corps) }); });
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



titre("1. EN PARTIE, LE CAMP");
await section(async () => {
  await p.evaluate(() => document.querySelector("#grimoire-btn-charger").click()); await p.waitForTimeout(900);
  await p.evaluate(() => document.querySelector('#grimoire-liste-parties [data-id="P1"]').click()); await p.waitForTimeout(150);
  await p.fill("#grimoire-mdp-partie", "sel");
  await p.evaluate(() => document.querySelector("#grimoire-valider-partie").click());
  await p.waitForTimeout(3500);
  await p.evaluate(() => {
    const camp = { Position: { Region: 7, x: 0.5, y: 0.5 }, Caisse: 10, Provisions: 20,
      Membres: { PNJ_THEMES_P1: { Type: "pnj", Nom: "Thémès" }, PNJ_ZOE: { Type: "pnj", Nom: "Zoé" }, H1: { Type: "heros", Joueur: "J1" }, H2: { Type: "heros", Joueur: "J2" } } };
    window.__docs["Systeme_Parties/P1"] = { Camp: camp };
    window.PARTIE_DATA = window.__docs["Systeme_Parties/P1"];
    window.appliquerCampDeLaPartie(window.PARTIE_DATA);
    window.PERSOS_JOUEURS_PARTIE = [{ idPersonnage: "H1", idJoueur: "J1", prenom: "Thorin", statut: "Vivant", niveau: 3, classe: "Guerrier" },
                                    { idPersonnage: "H2", idJoueur: "J2", prenom: "Yena", statut: "Vivant", niveau: 2, classe: "Rôdeur" }];
    window.PERSOS_PARTIE = [window.PERSOS_JOUEURS_PARTIE[0]];   // seul Thorin est « en jeu » (l'expédition, le combat)
    window.__docs["Monde_PNJ/PNJ_ZOE"] = { Nom_PNJ: "Zoé", Statut: "Vivant", ID_Partie: "P1", ID_Lieu: "L_1", Niveau: 1 };
    window.__docs["Monde_PNJ/PNJ_THEMES_P1"] = { Nom_PNJ: "Thémès", Statut: "Vivant", ID_Partie: "P1", Narrateur: true };
    window.__docs["Monde_PNJ/PNJ_EUPH"] = { Nom_PNJ: "Euphrène", Statut: "Vivant", ID_Partie: "P1", ID_Lieu: "L_1" };
    window.__docs["Monde_Lieux/L_1"] = { Nom: "Kéros", Type: "Village" };
  });
  await p.waitForTimeout(1200);
  verifier("la partie est ouverte, le camp posé", await p.evaluate(() => !!(window.CAMP && window.CAMP.lire && window.CAMP.lire())));
});

titre("2. LES NOUVEAUX PNJ DU RÉCIT : SEULEMENT UN NOM ÉCRIT DANS LA DERNIÈRE NARRATION, JAMAIS UN HÉROS D'UN JOUEUR");
await section(async () => {
  const r = await p.evaluate(async () => {
    localStorage.setItem("ivalis_GEMINI_API_KEY", "cle-de-banc");
    const narration = "Doran, le forgeron, essuie ses mains sur son tablier et salue Yena d'un signe de tête.";
    let annonces = null;
    await window.analyserNouveauxPNJIvalis(Promise.resolve("L_1"), [], window.nomsDeTousLesHerosIvalis(),
      "--- HISTORIQUE ---\nGladys nous avait parlé d'un forgeron.\n\n--- SUITE DE L'HISTOIRE (MJ) ---\n" + narration,
      { narration, surNoms: (n) => { annonces = n; } }).catch(e => String(e));
    return { heros: window.nomsDeTousLesHerosIvalis(), annonces };
  });
  verifier("les héros à écarter : tous ceux des joueurs (Yena, restée hors du jeu, comprise)", r.heros.includes("Thorin") && r.heros.includes("Yena"), JSON.stringify(r.heros));
  verifier("le détecteur propose Gladys, Yena et Doran : seul Doran naît (Gladys n'est pas dans la dernière narration ; Yena est l'héroïne d'un joueur)", JSON.stringify(r.annonces) === '["Doran"]', JSON.stringify(r.annonces));
  const src = lire("ia_master.js");
  verifier("le Narrateur donne tous les héros des joueurs au casting (plus seulement ceux en jeu)", /const nomsHeros = nomsDeTousLesHeros\(\);/.test(src) && /narration: reponseTexte,/.test(src));
  const ill = lire("illustrations_recit.js");
  verifier("l'illustrateur aussi : un portrait de PNJ seulement pour un nom écrit dans la narration", /nomCiteDansIvalis\(nom, o\.texteMJ/.test(ill) && /&& ecritIci\(p\.nom\)/.test(ill));
});

titre("3. LE RP DU CAMP SE JOUE DANS LE CAMP : PAS LES PNJ DU LIEU ALENTOUR");
await section(async () => {
  const r = await p.evaluate(async () => {
    const vrai = window.CAMP.auCamp;
    window.CAMP.auCamp = () => true;
    const auCamp = Object.keys((await window.preparerEnvironnementIvalis("L_1")).pnjsPresents).sort();
    window.CAMP.auCamp = () => false;
    const ailleurs = Object.keys((await window.preparerEnvironnementIvalis("L_1")).pnjsPresents).sort();
    window.CAMP.auCamp = vrai;
    return { auCamp, ailleurs };
  });
  verifier("au camp : Euphrène (du village où le camp s'est posé, pas du clan) n'est pas là ; Zoé (du clan) oui", !r.auCamp.includes("Euphrène") && r.auCamp.includes("Zoé"), JSON.stringify(r.auCamp));
  verifier("hors du camp, dans le village : Euphrène est là", r.ailleurs.includes("Euphrène") && r.ailleurs.includes("Zoé"), JSON.stringify(r.ailleurs));
});

titre("4. LE BOUTON DEV : REMETTRE LE CHAPITRE EN COURS À ZÉRO");
await section(async () => {
  await p.evaluate(() => {
    [1, 2, 3].forEach(i => { window.__docs["Messages_Chat/M" + i] = { ID_Partie: "P1", Auteur_ID: i === 2 ? "H1" : "MJ", Texte: "Ligne " + i, Est_Narration_IA: i !== 2, Timestamp: i }; });
    window.__docs["Messages_Chat/AUTRE"] = { ID_Partie: "P9", Auteur_ID: "MJ", Texte: "Une autre partie", Est_Narration_IA: true, Timestamp: 1 };
    window.GRIMOIRE_RECIT.allerAuSommaireDuRecit();
  });
  await p.waitForTimeout(2500);
  const avant = await p.evaluate(() => getComputedStyle(document.querySelector("[data-reset-chapitre]")).display !== "none");
  await p.evaluate(() => document.body.classList.add("outils-dev-visibles"));   // (v701) l'interrupteur du bouton DEV
  await p.waitForTimeout(500);
  const bouton = await p.evaluate(() => { const b = document.querySelector("[data-reset-chapitre]"); return b && { texte: b.textContent, ligne: !!b.closest(".ligne-sommaire-dev") && !!b.closest(".ligne-sommaire-dev").querySelector(".ligne-sommaire.courant") }; });
  verifier("l'interrupteur DEV allumé : un « ↺ » sur la ligne du chapitre en cours (et pas avant)", !avant && bouton && bouton.texte === "↺" && bouton.ligne, JSON.stringify(bouton));
  await cap("v529-reset");
  await p.click("[data-reset-chapitre]"); await p.waitForTimeout(800);
  const r = await p.evaluate(() => Object.entries(window.__docs).filter(([k]) => k.startsWith("Messages_Chat/")).map(([k, v]) => [k.split("/")[1], v.ID_Partie, v.Texte, !!v.Est_Narration_IA]));
  const p1 = r.filter(x => x[1] === "P1");
  verifier("le chat de la partie effacé ; il ne reste que « Vous êtes au camp. », du Narrateur", p1.length === 1 && p1[0][2] === "Vous êtes au camp." && p1[0][3], JSON.stringify(r));
  verifier("…les messages d'une autre partie n'y passent pas", r.some(x => x[0] === "AUTRE"), JSON.stringify(r));
});

titre("5. LES FILS INVISIBLES : LES PNJ SANS NOM S'EFFACENT TOUT SEULS");
await section(async () => {
  const r = await p.evaluate(async () => {
    const A = "Systeme_Parties/P1/Ames/";
    window.__docs[A + "PNJ_VIDE"] = { type: "pnj", nom: "" };
    window.__docs[A + "PNJ_FICHE_VIDE"] = { type: "pnj" };
    window.__docs["Monde_PNJ/PNJ_FICHE_VIDE"] = { Nom_PNJ: "", ID_Partie: "P1", Statut: "Vivant" };
    window.__docs[A + "PNJ_FICHE_NOMMEE"] = { type: "pnj" };
    window.__docs["Monde_PNJ/PNJ_FICHE_NOMMEE"] = { Nom_PNJ: "Kallias", ID_Partie: "P1", Statut: "Vivant" };
    window.__docs[A + "PNJ_DORAN"] = { type: "pnj", nom: "Doran" };
    window.__docs["Systeme_Parties/P1/Liens/PNJ_VIDE__PNJ_DORAN"] = { de: "PNJ_VIDE", vers: "PNJ_DORAN", affinite: 10 };
    const pur = window.GRIMOIRE_LIENS.pnjsSansNom({ ames: { a: { type: "pnj", nom: "" }, b: { type: "pnj", nom: "Bo" }, c: { type: "heros", nom: "" }, d: { type: "pnj" } }, fiches: { d: { Nom_PNJ: "Dé" } } });
    await window.GRIMOIRE_LIENS.charger();
    await new Promise(ok => setTimeout(ok, 600));
    const ames = Object.keys(window.GRIMOIRE_LIENS.vue().reseau.ames);
    return { pur, ames, restent: Object.keys(window.__docs).filter(k => k.startsWith(A)).map(k => k.slice(A.length)).sort(),
      fiches: ["PNJ_FICHE_VIDE", "PNJ_FICHE_NOMMEE"].map(id => !!window.__docs["Monde_PNJ/" + id]), lien: !!window.__docs["Systeme_Parties/P1/Liens/PNJ_VIDE__PNJ_DORAN"] };
  });
  verifier("un PNJ sans nom : ni le sien, ni celui de sa fiche (un héros n'est pas concerné)", JSON.stringify(r.pur) === '["a"]', JSON.stringify(r.pur));
  verifier("la liste ne les montre plus", !r.ames.includes("PNJ_VIDE") && !r.ames.includes("PNJ_FICHE_VIDE") && r.ames.includes("PNJ_DORAN") && r.ames.includes("PNJ_FICHE_NOMMEE"), JSON.stringify(r.ames));
  verifier("…et ils sont effacés de la partie (âme, liens, fiche vide) ; celui dont la fiche a un nom reste", JSON.stringify(r.restent) === '["PNJ_DORAN","PNJ_FICHE_NOMMEE"]' && JSON.stringify(r.fiches) === "[false,true]" && !r.lien, JSON.stringify(r));
});

titre("6. UNE RECRUE ARRIVE SANS CARACTÉRISTIQUES : LES JOUEURS LES RÉPARTISSENT");
let idRecrue = "PNJ_DORAN";
await section(async () => {
  const r = await p.evaluate(async () => {
    window.persoDocVersFront = window.persoDocVersFront || ((id, d) => ({ idPersonnage: id, prenom: d.Prenom_Personnage, race: d.Race, classe: d.Classe, librePourTous: d.Libre_Pour_Tous, statut: d.Statut }));
    window.__docs["Monde_PNJ/PNJ_DORAN"] = { Nom_PNJ: "Doran", Statut: "Vivant", ID_Partie: "P1", Race: "Humain", Occupation: "forgeron" };
    const refus = await window.RECRUTEMENT.rejoindreLeCamp("PNJ_DORAN", { type: "invite", par: "le mode DEV" });
    return { refus, membre: !!window.__docs["Systeme_Parties/P1"].Camp.Membres.PNJ_DORAN, carPnj: window.__docs["Monde_PNJ/PNJ_DORAN"].Caracs || null,
      fiche: !!window.__docs["Personnages/PNJ_DORAN"], caracs: !!window.__docs["Caracteristiques/PNJ_DORAN"] };
  });
  verifier("envoyé au camp (le bouton DEV forcé, le recrutement du récit) : membre du clan, sa fiche d'aventurier", r.refus === "" && r.membre && r.fiche, JSON.stringify(r));
  verifier("…sans caractéristiques tirées d'office (ni sur sa fiche de PNJ, ni dans Caracteristiques)", !r.carPnj && !r.caracs, JSON.stringify(r));
  verifier("plus de tirage des caracs dans le recrutement (MIA_CARACS retiré)", !/ordreDesCaracs|caracsDeRecrue/.test(lire("recrutement.js")));
});

titre("7. « UNE NOUVELLE RECRUE ! » À CHEVAL SUR LES DEUX PAGES");
await section(async () => {
  const r = await p.evaluate(async (id) => {
    window.GRIMOIRE_FICHES.ouvrir(id); await new Promise(ok => setTimeout(ok, 2800));
    const pr = document.getElementById("parchemin-recrue"), sc = document.getElementById("grimoire-scene");
    if (!pr) return null;
    const rp = pr.getBoundingClientRect(), g = document.getElementById("grimoire-fiches-fiche-g").getBoundingClientRect(), d = document.getElementById("grimoire-fiches-fiche-d").getBoundingClientRect();
    return { surLaScene: pr.parentNode === sc, dansUnePage: !!pr.closest(".page-grimoire"), visible: pr.classList.contains("visible") && getComputedStyle(pr).opacity === "1",
      gauche: Math.round(rp.left), droite: Math.round(rp.right), pli: Math.round(g.right), finG: Math.round(g.left), finD: Math.round(d.right), etapes: [...pr.querySelectorAll(".etape-recrue")].map(b => b.dataset.fa) };
  }, idRecrue);
  verifier("la feuille posée sur la scène du livre (plus dans la page de droite), visible sur sa fiche", r && r.surLaScene && !r.dansUnePage && r.visible, JSON.stringify(r));
  verifier("…à cheval sur le pli : elle mord sur la page de gauche et sur celle de droite", r && r.gauche < r.pli - 100 && r.droite > r.pli + 100 && r.gauche > r.finG && r.droite < r.finD, JSON.stringify(r));
  verifier("…ses deux étapes", r && r.etapes.join("|") === "repartir|classe-recrue", JSON.stringify(r && r.etapes));
  await cap("v529-recrue");
  await p.evaluate(() => window.GRIMOIRE_RECIT.allerAuSommaireDuRecit()); await p.waitForTimeout(2500);
  const ailleurs = await p.evaluate(() => { const pr = document.getElementById("parchemin-recrue"); return pr ? pr.classList.contains("visible") : false; });
  verifier("une autre page ouverte : la feuille s'efface", !ailleurs);
});
verifier("aucune erreur de page", !erreurs.length, erreurs.join(" | ").slice(0, 300));

await b.close(); serveur.close();
console.log(echecs ? `\n❌ ${echecs} échec(s)` : "\n✅ Tous les contrôles passent.");
process.exit(echecs ? 1 : 0);
