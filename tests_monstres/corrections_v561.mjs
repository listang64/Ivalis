// v561 — LES MERCENAIRES : PLUS DE SOLDE ; UN PAIEMENT UNIQUE DE LA BOURSE DU JOUEUR, PAR UN POST-IT ; PUIS L'ENTRETIEN.
// Nico : « Les mercenaires, ya pas de soldes à devoir leur payer. Même si dans le RP ils viennent pour de l'argent. Si jamais
// ça arrive il faut un paiement unique avec l'argent du joueur qui s'engage, et le mercenaire en RP rejoint le camp et après
// est payé via l'entretien du camp. Par contre pour payer faut sortir un post-it du livre comme pour lancer les dés pour que
// le joueur valide ou non la transaction dans ses fonds propres. »
// Lancer : node tests_monstres/corrections_v561.mjs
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

// =========================================================================
titre("1. LES RÈGLES : PLUS DE SOLDE, L'ENTRETIEN DU CAMP, LA BOURSE DU JOUEUR (camp_pur.js)");
// =========================================================================
await section(async () => {
  const src = lire("camp_pur.js");
  verifier("plus de solde nulle part (ni la journée du camp, ni le déplacement)", !/SOLDE_MERCENAIRE|Jours_Sans_Solde|sansSolde/.test(src) && CP.SOLDE_MERCENAIRE === undefined && CP.MORAL_JOUR.sansSolde === undefined);
  const camp = { Caisse: 10, Provisions: 20, Membres: { PNJ_THEMES_P1: { Narrateur: true }, M1: { Type: "mercenaire", Nom: "Brutus", Moral: 40 }, P1: { Type: "pnj", Moral: 60 }, H1: { Type: "heros", Joueur: "J1" } } };
  verifier("le mercenaire est entretenu par le camp, comme un PNJ (pas Thémès, pas les héros)", JSON.stringify(CP.pnjEntretenus(camp, {}, []).sort()) === '["M1","P1"]', JSON.stringify(CP.pnjEntretenus(camp, {}, [])));
  const avecMerc = CP.coutEntretien(camp, {}, []), sans = CP.coutEntretien({ ...camp, Membres: Object.fromEntries(Object.entries(camp.Membres).filter(([k]) => k !== "M1")) }, {}, []);
  verifier("…il compte dans le coût de l'entretien", avecMerc.pnj === 2 && avecMerc.total > sans.total, `${avecMerc.total} / ${sans.total}`);
  verifier("le prix se paie de la bourse du joueur (pas de la caisse)", CP.peutPayerMercenaire({ J1: 30 }, "J1", 30) === "" && /Il faut 30 drachmes dans ta bourse \(tu en as 12\)/.test(CP.peutPayerMercenaire({ J1: 12 }, "J1", 30)) && CP.peutEngager === undefined);
});

// =========================================================================
//  LA PAGE
// =========================================================================
const { chromium } = await import('/opt/node22/lib/node_modules/playwright/index.mjs');
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1194, height: 834 } });
await p.route('**', r => r.request().url().startsWith(base) ? r.continue() : r.abort());
await p.route('**/firebase-app.js', r => r.fulfill({ contentType: 'text/javascript', headers: {'Access-Control-Allow-Origin':'*'}, body: FAUX_APP }));
await p.route('**/firebase-firestore.js', r => r.fulfill({ contentType: 'text/javascript', headers: {'Access-Control-Allow-Origin':'*'}, body: FAUX_FIRESTORE }));
const erreurs = []; p.on('pageerror', e => erreurs.push(e.message));
await p.goto(base + '/index.html'); await p.waitForTimeout(1500);
await p.evaluate(() => {
  window.jouerSonClic = () => {}; window.alert = () => {}; window.jouerSonEvenement = () => true; window.fermerToutesLesFenetres = () => {};
  localStorage.setItem("ID_JOUEUR_COURANT", "J1"); localStorage.setItem("ivalis_GEMINI_API_KEY", "cle-banc");
  window.__docs = window.__docs || {};
  window.COMPTE_JOUEUR = { nom: "Ben", admin: false };
  window.LISTE_PARTIES_CACHE = [{ id: "P1", nom: "Les Lames" }];
  const heros = [{ idPersonnage: "H1", idJoueur: "J1", prenom: "Thorin", actif: true, creeLe: 1 }, { idPersonnage: "H2", idJoueur: "J2", prenom: "Lyra", actif: true, creeLe: 2 }];
  window.PERSOS_JOUEURS_PARTIE = heros; window.PERSOS_PARTIE = heros.slice();
  window.__docs["Monde_PNJ/PNJ_BRUTUS"] = { Nom_PNJ: "Brutus", Occupation: "Mercenaire", ID_Partie: "P1" };
  window.__docs["Monde_PNJ/PNJ_KORE"] = { Nom_PNJ: "Koré", Occupation: "Lame à louer", ID_Partie: "P1" };
  window.__docs["Monde_PNJ/PNJ_DARO"] = { Nom_PNJ: "Daro", Occupation: "Archer à gages", ID_Partie: "P1" };
  window.__docs["Systeme_Parties/P1"] = { Bourses_Joueurs: { J1: 100, J2: 50 }, Camp: { Position: { Region: 7, x: 0.5, y: 0.5 }, Caisse: 50, Provisions: 20,
    Membres: { PNJ_THEMES_P1: { Narrateur: true, Moral: 60 }, H1: { Type: "heros", Joueur: "J1", Moral: 60 }, H2: { Type: "heros", Joueur: "J2", Moral: 60 } } } };
  window.PORTES_GRIMOIRE = { verifierCle: async () => true, creerPartie: async () => "P_NEUVE", verifierMdpPartie: async (id, m) => ({ ok: m === "sel" }),
    entrerDansPartie: (id) => { window.ID_PARTIE_COURANTE = id; document.getElementById("ecran-jeu").style.display = "block"; } };
  window.appliquerVoyageDeLaPartie = (d) => { window.PARTIE_DATA = d; window.appliquerCampDeLaPartie(d); };
  window.__relaisPartie = true;
  window.PARTIE_DATA = JSON.parse(JSON.stringify(window.__docs["Systeme_Parties/P1"]));
  window.appliquerCampDeLaPartie(window.PARTIE_DATA);
  window.cleGemini = () => "cle";
  window.fetchGemini = async () => ({ json: async () => ({ candidates: [{ content: { parts: [{ text: "{}" }] } }] }) });
  window.__tours = 0; window.declencherTourIA = async () => { window.__tours++; };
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
await p.evaluate(() => { window.ID_PARTIE_COURANTE = "P1"; window.appliquerVoyageDeLaPartie(JSON.parse(JSON.stringify(window.__docs["Systeme_Parties/P1"]))); });
const partie = () => p.evaluate(() => JSON.parse(JSON.stringify(window.__docs["Systeme_Parties/P1"])));
const relayer = (msgs, initial) => p.evaluate(([m, i]) => window.livreRecitMessages(m, { initial: i }), [msgs, !!initial]);
const NARRATION = { idDoc: "m1", ID_Partie: "P1", Auteur_ID: "MJ", Auteur_Nom: "MJ", Est_Narration_IA: true, Texte: "Brutus attend, la main sur le pommeau de son glaive.", Timestamp: 1000 };
const ACTION = { idDoc: "m2", ID_Partie: "P1", Auteur_ID: "H1", Auteur_Nom: "Thorin", Texte: "Brutus, je t'engage pour trente drachmes.", Timestamp: 2000 };
// Le tour de la compagnie (groupe.js), l'IA qui relève la demande simulée.
const tourCompagnie = (messages, demandes) => p.evaluate(async ([messages, demandes]) => {
  const avant = window.GROUPE.detecterDemandes; window.__paiements = null;
  window.GROUPE.detecterDemandes = async () => demandes;
  try {
    const res = await window.GROUPE.avantLeMJ({ messages, env: { pnjsPresents: { b: { idDoc: "PNJ_BRUTUS", Nom_PNJ: "Brutus" }, k: { idDoc: "PNJ_KORE", Nom_PNJ: "Koré" } } },
      demanderJets: async () => {}, demanderPaiements: async (l) => { window.__paiements = l; } });
    return { attendre: res.attendre, contexte: res.contexte || "", paiements: window.__paiements };
  } finally { window.GROUPE.detecterDemandes = avant; }
}, [messages, demandes]);
const DEMANDE = [{ type: "engager", pnj: "Brutus", heros: "Thorin", prix: 30 }];

// =========================================================================
titre("2. « JE T'ENGAGE » : UN POST-IT DE PAIEMENT, LE NARRATEUR ATTEND");
// =========================================================================
let demande = null;
await section(async () => {
  const r = await tourCompagnie([NARRATION, ACTION], DEMANDE);
  demande = (r.paiements || [])[0] || null;
  const d = await partie();
  verifier("l'Arbitre demande un paiement à Thorin (30 drachmes, son joueur J1) ; le Narrateur attend", r.attendre && demande && demande.idPnj === "PNJ_BRUTUS" && demande.prix === 30 && demande.heros === "Thorin" && demande.joueur === "J1", JSON.stringify(r.paiements));
  verifier("…rien n'est payé encore : ni la caisse ni la bourse, Brutus n'est pas au camp", d.Camp.Caisse === 50 && d.Bourses_Joueurs.J1 === 100 && !d.Camp.Membres.PNJ_BRUTUS);
  const ia = lire("ia_master.js");
  verifier("ia_master : l'Arbitre écrit un message par paiement (Paiement_Demande), passé à la compagnie", /async function annoncerPaiementsArbitre/.test(ia) && /Paiement_Demande: p/.test(ia) && /demanderPaiements: annoncerPaiementsArbitre/.test(ia));
  verifier("app.js : un post-it de paiement n'efface pas les dés demandés", /if \(!m\.Paiement_Demande\) window\.JETS_DEMANDES/.test(lire("app.js")));
  // Le message de l'Arbitre est là, sans réponse : le tour suivant attend toujours, sans redemander.
  const ARB = { ID_Partie: "P1", Auteur_ID: "ARBITRE_DES", Auteur_Nom: "Arbitre des dés", Texte: "💰 …", Paiement_Demande: demande, Timestamp: 3000 };
  await p.evaluate((m) => { window.__docs["Messages_Chat/PAIE1"] = m; }, ARB);
  const r2 = await tourCompagnie([NARRATION, ACTION, { idDoc: "PAIE1", ...ARB }], DEMANDE);
  verifier("tant que le joueur n'a pas répondu, le Narrateur attend (sans second post-it)", r2.attendre && !r2.paiements, JSON.stringify(r2.paiements));
});

// =========================================================================
titre("3. LE POST-IT SORT DU LIVRE, COMME POUR LES DÉS");
// =========================================================================
await section(async () => {
  await relayer([NARRATION, ACTION], true);
  await p.evaluate(() => window.GRIMOIRE_RECIT.allerAuRecit()); await p.waitForTimeout(1500);
  const ARB = await p.evaluate(() => ({ idDoc: "PAIE1", ...window.__docs["Messages_Chat/PAIE1"] }));
  // Un second post-it, pour un autre joueur (Lyra engage Koré) : le sien n'est pas à moi.
  const ARB2 = { idDoc: "PAIE2", ID_Partie: "P1", Auteur_ID: "ARBITRE_DES", Texte: "💰 …", Timestamp: 3100, Paiement_Demande: { idPnj: "PNJ_KORE", nom: "Koré", prix: 20, idPerso: "H2", heros: "Lyra", joueur: "J2" } };
  await relayer([NARRATION, ACTION, ARB, ARB2]);
  await p.waitForTimeout(900);
  const n = await p.evaluate(() => [...document.querySelectorAll(".note-paiement")].map(el => ({ sortie: el.classList.contains("sortie"), aMoi: el.classList.contains("a-moi"), texte: el.innerText.replace(/\s+/g, " ").trim(),
    payer: !el.querySelector(".note-payer").disabled, refuser: !el.querySelector(".note-refuser").disabled, haut: el.getBoundingClientRect().top })));
  const livreHaut = await p.evaluate(() => (document.querySelector(".grimoire-fond-livre") || document.body).getBoundingClientRect().top);
  verifier("un post-it par paiement sort du haut du livre (comme les dés)", n.length === 2 && n.every(x => x.sortie && x.haut < livreHaut + 40), JSON.stringify(n.map(x => Math.round(x.haut))) + " / " + Math.round(livreHaut));
  verifier("…avec le héros, le PNJ engagé et le prix (« de ta bourse » pour le sien)", /Thorin engager Brutus 30 drachmes de ta bourse Payer Refuser/.test(n[0] && n[0].texte), n[0] && n[0].texte);
  verifier("seul le joueur du héros qui engage peut payer ou refuser", n[0].aMoi && n[0].payer && n[0].refuser && !n[1].aMoi && !n[1].payer && !n[1].refuser && !/de ta bourse/.test(n[1].texte), n[1] && n[1].texte);
  const ecr = await p.evaluate(() => ({ e: document.getElementById("recit-ecriture") ? document.getElementById("recit-ecriture").classList.contains("sortie") : false, p: document.getElementById("recit-postit") ? document.getElementById("recit-postit").disabled : true }));
  verifier("tant qu'un paiement attend, personne n'écrit ni n'appelle le Narrateur", !ecr.e && ecr.p, JSON.stringify(ecr));
  verifier("rien de la demande ne s'écrit dans le récit", !(await p.evaluate(() => [...document.querySelectorAll(".para-recit")].some(x => /💰|engager Brutus pour/.test(x.innerText)))));
  // PAYER : la bourse de Ben (J1) paie, Brutus rejoint le camp, le post-it rentre, le Narrateur repart.
  await p.evaluate(() => { window.__tours = 0; document.querySelector('.note-paiement.a-moi .note-payer').click(); });
  await p.waitForTimeout(600);
  const d = await partie(), m = await p.evaluate(() => window.__docs["Messages_Chat/PAIE1"]);
  verifier("« Payer » : 30 drachmes sortent de sa bourse (100 → 70), pas de la caisse (50)", d.Bourses_Joueurs.J1 === 70 && d.Camp.Caisse === 50 && d.Bourses_Joueurs.J2 === 50, JSON.stringify(d.Bourses_Joueurs));
  verifier("…Brutus rejoint le camp en mercenaire (moral 40), sans solde", d.Camp.Membres.PNJ_BRUTUS && d.Camp.Membres.PNJ_BRUTUS.Type === "mercenaire" && d.Camp.Membres.PNJ_BRUTUS.Moral === 40 && !("Jours_Sans_Solde" in d.Camp.Membres.PNJ_BRUTUS), JSON.stringify(d.Camp.Membres.PNJ_BRUTUS));
  verifier("…la réponse s'écrit sur le message de l'Arbitre (payé)", m.Paiement_Reponse === "paye", m.Paiement_Reponse);
  await relayer([NARRATION, ACTION, { ...ARB, Paiement_Reponse: "paye" }, ARB2]);
  await p.waitForTimeout(1100);
  const apres = await p.evaluate(() => ({ notes: document.querySelectorAll(".note-paiement").length, tours: window.__tours }));
  verifier("son post-it rentre ; celui de Lyra attend : le Narrateur aussi", apres.notes === 1 && apres.tours === 0, JSON.stringify(apres));
  const souvenir = await p.evaluate(() => Object.entries(window.__docs).filter(([k]) => k.startsWith("Systeme_Parties/P1/Souvenirs/")).map(([, v]) => v).find(s => s.ame === "PNJ_BRUTUS"));
  verifier("…Brutus se souvient d'avoir été payé une fois pour toutes (plus de « solde »)", souvenir && /une fois pour toutes/.test(souvenir.texte) && !/solde/.test(souvenir.texte), souvenir && souvenir.texte);
});

// =========================================================================
titre("4. LE NARRATEUR LE SAIT ; REFUSER ; PAS ASSEZ DANS LA BOURSE ; LE JOUEUR D'UN AUTRE HÉROS");
// =========================================================================
await section(async () => {
  const ARB = await p.evaluate(() => ({ idDoc: "PAIE1", ...window.__docs["Messages_Chat/PAIE1"] }));
  const r = await tourCompagnie([NARRATION, ACTION, ARB], DEMANDE);
  verifier("payé : le Narrateur repart et sait que Thorin a payé 30 drachmes de sa bourse, une fois pour toutes", !r.attendre && !r.paiements && /Brutus ACCEPTE d'être engagé par Thorin, qui lui a payé 30 drachmes de sa propre bourse, une fois pour toutes/.test(r.contexte) && /sans solde/.test(r.contexte), r.contexte.slice(0, 260).replace(/\n/g, " "));
  // Refuser : Ben refuse un paiement de Thorin pour Daro.
  await p.evaluate(() => { window.__docs["Messages_Chat/PAIE3"] = { Auteur_ID: "ARBITRE_DES", Timestamp: 4000, Paiement_Demande: { idPnj: "PNJ_DARO", nom: "Daro", prix: 40, idPerso: "H1", heros: "Thorin", joueur: "J1" } }; });
  const ref = await p.evaluate(async () => window.RECRUTEMENT.repondreMercenaire("PAIE3", false));
  let d = await partie();
  const m3 = await p.evaluate(() => window.__docs["Messages_Chat/PAIE3"]);
  verifier("« Refuser » : rien n'est payé, Daro ne rejoint pas le camp", ref === "" && m3.Paiement_Reponse === "refuse" && d.Bourses_Joueurs.J1 === 70 && !d.Camp.Membres.PNJ_DARO, ref);
  const r3 = await tourCompagnie([NARRATION, ACTION, ARB, { idDoc: "PAIE3", ...m3 }], DEMANDE);
  verifier("…le Narrateur joue le refus de payer", /Thorin refuse de payer les 40 drachmes que demande Daro : il ne rejoint pas le clan/.test(r3.contexte), r3.contexte.slice(0, 300).replace(/\n/g, " "));
  // Pas assez dans la bourse : refusé, le post-it reste (on peut encore refuser).
  await p.evaluate(() => { window.__docs["Messages_Chat/PAIE4"] = { Auteur_ID: "ARBITRE_DES", Timestamp: 4100, Paiement_Demande: { idPnj: "PNJ_DARO", nom: "Daro", prix: 90, idPerso: "H1", heros: "Thorin", joueur: "J1" } }; });
  const pauvre = await p.evaluate(async () => window.RECRUTEMENT.repondreMercenaire("PAIE4", true));
  d = await partie();
  verifier("pas assez dans sa bourse (70 pour 90) : non, et la demande reste ouverte", /Il faut 90 drachmes dans ta bourse \(tu en as 70\)/.test(pauvre) && !d.Camp.Membres.PNJ_DARO && d.Bourses_Joueurs.J1 === 70 && !(await p.evaluate(() => window.__docs["Messages_Chat/PAIE4"].Paiement_Reponse)), pauvre);
  // Le post-it de Lyra : Ben (J1) ne peut pas y répondre à sa place.
  await p.evaluate(() => { window.__docs["Messages_Chat/PAIE2"] = { Auteur_ID: "ARBITRE_DES", Timestamp: 3100, Paiement_Demande: { idPnj: "PNJ_KORE", nom: "Koré", prix: 20, idPerso: "H2", heros: "Lyra", joueur: "J2" } }; });
  const autre = await p.evaluate(async () => window.RECRUTEMENT.repondreMercenaire("PAIE2", true));
  d = await partie();
  verifier("le post-it d'un autre joueur : c'est à lui de décider", /C'est à son joueur de décider/.test(autre) && d.Bourses_Joueurs.J2 === 50 && d.Bourses_Joueurs.J1 === 70 && !d.Camp.Membres.PNJ_KORE, autre);
  // Une réponse déjà donnée ne se rejoue pas (un second clic ne repaie pas).
  const deux = await p.evaluate(async () => window.RECRUTEMENT.repondreMercenaire("PAIE1", true));
  verifier("un post-it déjà tranché ne repaie pas", deux === "" && (await partie()).Bourses_Joueurs.J1 === 70);
});

// =========================================================================
titre("5. LA JOURNÉE DU CAMP : BRUTUS N'A PAS DE SOLDE, IL EST ENTRETENU");
// =========================================================================
await section(async () => {
  const d = await partie();
  const r = CP.journeeDuCamp({ camp: JSON.parse(JSON.stringify(d.Camp)), infos: { H1: { heros: true }, H2: { heros: true } }, partis: [] }, () => 0.5);
  verifier("la journée ne prend rien à la caisse pour lui, et il ne part pas", r.camp.Membres.PNJ_BRUTUS && !r.departs.some(x => x.id === "PNJ_BRUTUS") && !/solde/i.test(r.journal.join(" ")), r.journal.join(" | ").slice(0, 200));
  verifier("…il est compté dans l'entretien du camp", CP.pnjEntretenus(d.Camp, { H1: { heros: true }, H2: { heros: true } }, []).includes("PNJ_BRUTUS"));
});

titre("6. SANS ERREUR");
verifier("aucune erreur JavaScript", erreurs.length === 0, erreurs.slice(0, 3).join(" | "));

await b.close(); serveur.close();
console.log(`\n${echecs} ÉCHEC(S)`);
process.exit(echecs ? 1 : 0);
