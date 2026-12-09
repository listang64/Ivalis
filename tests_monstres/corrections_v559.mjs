// v559 — LE GRIMOIRE DES TECHNIQUES ET PARLER EN PRIVÉ.
//   · la portée d'une technique d'arme à distance : « (portée de l'arme) », comme la carte du menu personnage ;
//   · parler en privé : « Ita : blabla », Entrée pour avancer, et les fils invisibles du héros d'un joueur absent ;
//   · recruter un PNJ (DEV) : son portrait de PNJ d'abord, référence de ses images du camp.
// Lancer : node tests_monstres/corrections_v559.mjs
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




const CP = await import(path.join(RACINE, 'camp_pur.js'));
const suite = (valeurs) => { let i = 0; return () => valeurs[i++ % valeurs.length]; };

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






await p.evaluate(() => document.querySelector("#grimoire-btn-charger").click()); await p.waitForTimeout(900);
await p.evaluate(() => document.querySelector('#grimoire-liste-parties [data-id="P1"]').click()); await p.waitForTimeout(150);
await p.fill("#grimoire-mdp-partie", "sel");
await p.evaluate(() => document.querySelector("#grimoire-valider-partie").click());
await p.waitForTimeout(3500);
await p.evaluate(() => {
  window.__docs = window.__docs || {};
  window.__docs["Systeme_Parties/P1"] = { Camp: { Position: { Region: 5, x: 0.5, y: 0.5 }, Caisse: 10, Provisions: 20, Membres: { H1: { Type: "heros", Joueur: "J1" }, PNJ_ARA: { Type: "pnj", Nom: "Ara" } } } };
  window.PARTIE_DATA = window.__docs["Systeme_Parties/P1"]; window.appliquerCampDeLaPartie(window.PARTIE_DATA);
  window.__docs["Monde_PNJ/PNJ_ARA"] = { Nom_PNJ: "Ara", Occupation: "chasseuse", Race: "Elfe", Statut: "Vivant", ID_Partie: "P1" };
  window.PERSOS_JOUEURS_PARTIE = [{ idPersonnage: "H1", idJoueur: "J1", prenom: "Lyra", genre: "Femme", race: "Humain", classe: "Rôdeur", statut: "Vivant", actif: true }];
  window.GROUPE = window.GROUPE || {}; window.GROUPE.herosDeLaPartie = () => window.PERSOS_JOUEURS_PARTIE;
  // une IA qui répond toujours la même chose (et note ce qu'on lui demande)
  window.__ia = [];
  window.fetchGemini = async (role, corps) => { window.__ia.push(JSON.parse(corps)); const texte = role === "discussion" && /JSON seul/.test(JSON.stringify(JSON.parse(corps).systemInstruction || {})) ? '{"replique":"*recule* Doucement.","partir":false}' : "Ara t'observe, sans bouger.";
    return { ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: texte }] } }] }) }; };
  // une dictée simulée : le navigateur « entend » des phrases
  window.__reco = [];
  window.SpeechRecognition = class { constructor() { window.__reco.push(this); } start() { this.on = true; } stop() { this.on = false; if (this.onend) setTimeout(() => this.onend(), 0); } abort() { this.stop(); }
    dire(t, fini = true) { const r = [{ 0: { transcript: t }, isFinal: fini, length: 1 }]; this.onresult && this.onresult({ results: r }); } };
});


// =========================================================================
titre("1. LE GRIMOIRE DES TECHNIQUES : LA PORTÉE D'UNE ATTAQUE À DISTANCE");
// Nico : « dans grimoire pour la portée d'une technique, faire comme pour les techniques qu'on crée normalement dans le
// menu personnage. Mettre simplement pour les attaques à distance entre parenthèse (portée de l'arme) ».
await section(async () => {
  const r = await p.evaluate(async () => {
    window.jouerSonClic = () => {};
    const carte = (Nom, Arme, Effets_Compiles) => ({ Nom, Arme, Element: "Aucun", Fatigue: 10, Initiative: 90, Onglet: "joueurs", Effets_Compiles,
      Composants: { actions: [{ idInst: "A0", baseEffetId: "X", count: 1, mods: {}, zoneHexes: [], baseDuree: 0, modsDuree: {} }] } });
    const att = { nom: "Attaque légère", desc: "Inflige 5 dégâts physiques.", isMod: false };
    Object.assign(window.__docs, {
      "Grimoire_Techniques/T_TIR": carte("Tir simple", "Arme légère Distance", [att]),
      // La Forge l'a écrite « Portée de l'arme + 2 hexagones » (formatterTexteEffet, competences.js).
      "Grimoire_Techniques/T_LOIN": carte("Tir lointain", "Arme légère Distance", [att, { nom: "Distance", desc: "Portée de l'arme + 2 hexagones", isMod: true }]),
      "Grimoire_Techniques/T_SORT": carte("Trait de feu", "Magie", [{ nom: "Attaque Magique", desc: "Inflige 5 dégâts magiques.", isMod: false }, { nom: "Distance", desc: "3 hexagones", isMod: true }]),
      "Grimoire_Techniques/T_COUP": carte("Coup sec", "Arme légère CAC", [att])
    });
    window.GRIMOIRE_TECHNIQUES.ouvrir({ mode: "atelier" });
    await new Promise(r => setTimeout(r, 400));
    const lignes = (nom) => { const a = [...document.querySelectorAll("#modale-grimoire-techniques .gt-technique")].find(x => x.querySelector(".gt-technique-nom").textContent.trim() === nom);
      return a ? [...a.querySelectorAll(".gt-effets li")].map(li => li.textContent.replace(/\s+/g, " ").trim()) : null; };
    const out = { tir: lignes("Tir simple"), loin: lignes("Tir lointain"), sort: lignes("Trait de feu"), coup: lignes("Coup sec") };
    window.GRIMOIRE_TECHNIQUES.fermer();
    return out;
  });
  verifier("une attaque d'arc sans Distance : une ligne « Distance — (portée de l'arme) » en tête",
           r.tir && r.tir[0] === "Distance — (portée de l'arme)" && r.tir.length === 2, JSON.stringify(r.tir));
  verifier("avec Distance : « +2 hexagones (portée de l'arme) », sans seconde ligne",
           r.loin && r.loin.length === 2 && r.loin[1] === "Distance — +2 hexagones (portée de l'arme)", JSON.stringify(r.loin));
  verifier("un sort garde sa Distance telle quelle", r.sort && r.sort[1] === "Distance — 3 hexagones" && !/arme/.test(r.sort.join(" ")), JSON.stringify(r.sort));
  verifier("un coup au corps-à-corps n'a pas de ligne de portée", r.coup && r.coup.length === 1, JSON.stringify(r.coup));
});

// =========================================================================
titre("2. PARLER EN PRIVÉ : « Ita : blabla », ET ENTRÉE POUR AVANCER");
// Nico : « dans parler en privé met le nom du personnage devant son historique de parole. Genre Ita : blabla. Et il faut
// cliquer pour passer ce qu'elle dit mais fait aussi appuyer sur entrée fonctionne. »
await section(async () => {
  const r = await p.evaluate(async () => {
    window.DISCUSSION.analyser = async () => null;
    await window.DISCUSSION.ouvrir({ id: "PNJ_ARA", nom: "Ara", fiche: window.__docs["Monde_PNJ/PNJ_ARA"] });
    const f = document.getElementById("discussion-privee");
    const encart = f.querySelector(".encart-dp.pnj .texte-dp").textContent.replace(/\s+/g, " ").trim();
    const enTete = !!f.querySelector(".encart-dp.pnj .nom-dp");
    const avant = f.dataset.tour;
    document.body.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    const apresEntree = f.dataset.tour;
    const rappel = f.querySelector(".rappel-dp").textContent.replace(/\s+/g, " ").trim();
    // Au joueur : Entrée dans la saisie envoie sa réplique (et ne fait pas avancer à sa place).
    const champ = f.querySelector(".saisie-dp");
    champ.value = "Bonjour.";
    champ.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    await new Promise(r => setTimeout(r, 300));
    const reponse = f.querySelector(".encart-dp.pnj .texte-dp").textContent.replace(/\s+/g, " ").trim();
    const tourReponse = f.dataset.tour;
    document.body.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    const encore = f.dataset.tour;
    await window.DISCUSSION.fermer("joueur");
    // La fenêtre fermée, Entrée ne fait plus rien (l'écoute est retirée).
    let erreur = "";
    try { document.body.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true })); } catch (e) { erreur = e.message; }
    return { encart, enTete, avant, apresEntree, rappel, reponse, tourReponse, encore, ferme: !document.getElementById("discussion-privee"), erreur };
  });
  verifier("la réplique du PNJ commence par son nom : « Ara : Oui ? »", r.encart === "Ara : Oui ?", r.encart);
  verifier("(plus de nom en en-tête au-dessus : il serait en double)", !r.enTete);
  verifier("Entrée fait comme le toucher : au joueur de répondre", r.avant === "pnj" && r.apresEntree === "pj", JSON.stringify(r));
  verifier("la phrase rappelée en bas porte le nom aussi : « Ara : Oui ? »", r.rappel === "Ara : Oui ?", r.rappel);
  verifier("Entrée dans la saisie envoie la réplique, la réponse arrive avec le nom", /^Ara : /.test(r.reponse) && r.tourReponse === "pnj", JSON.stringify(r));
  verifier("…et Entrée passe de nouveau à la réplique suivante", r.encore === "pj", r.encore);
  verifier("la fenêtre fermée, Entrée ne fait plus rien", r.ferme && !r.erreur, r.erreur);
});

// =========================================================================
titre("3. PARLER EN PRIVÉ AU HÉROS D'UN JOUEUR ABSENT : LES FILS INVISIBLES S'Y ÉCRIVENT");
// Nico : « à la fin du rp privée, rien ne s'est ajouté dans les fils invisibles du personnage. Je parlais au personnage
// d'un joueur qui n'était pas là. »
await section(async () => {
  const r = await p.evaluate(async () => {
    const P1 = "Systeme_Parties/P1";
    window.__docs[`${P1}/Ames/H1`] = { id: "H1", type: "heros", nom: "Lyra", psyche: {}, statut: "vivant" };
    window.__docs[`${P1}/Ames/H2`] = { id: "H2", type: "heros", nom: "Ita", psyche: {}, statut: "vivant" };
    window.__social = [];
    window.fetchGemini = async (role, corps) => {
      window.__social.push(role);
      const args = { evenements: [], souvenirs: [{ nom: "Ita", texte: "Lyra est venue me parler, seule à seule.", a_propos_de: ["Lyra"], importance: 1 }] };
      return { ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ functionCall: { name: "noterScene", args } }] } }] }) };
    };
    const souvenirsDe = (id) => Object.entries(window.__docs).filter(([k, v]) => k.startsWith(`${P1}/Souvenirs/`) && v && v.ame === id).map(([, v]) => v.texte);
    const heros = window.PERSOS_JOUEURS_PARTIE[0];
    const base = { idPartie: "P1", pnjs: [{ id: "H2", fiche: { Nom_PNJ: "Ita" } }], heros: [heros], texteJoueurs: "(Une discussion EN PRIVÉ.)", texteMJ: "Lyra : Bonjour.\nIta : Bonjour, Lyra." };
    // Sans la marque (comme avant) : deux héros, aucun PNJ — la scène n'était pas lue.
    await window.SOCIAL.tourSocial(base);
    const avant = { appels: window.__social.length, souvenirs: souvenirsDe("H2").length };
    const lienH2H1 = () => JSON.stringify(Object.entries(window.__docs).filter(([k, v]) => k.startsWith(`${P1}/Liens/`) && v && v.de === "H2" && v.vers === "H1").map(([, v]) => v.axes));
    // La discussion privée la marque : l'interlocuteur est joué par l'IA.
    const lienAvant = lienH2H1();
    await window.SOCIAL.tourSocial({ ...base, joueParIA: ["H2"] });
    const liensChiffres = lienH2H1() === lienAvant ? 0 : 1;
    return { avant, apres: { appels: window.__social.length, souvenirs: souvenirsDe("H2") }, liensChiffres,
             analyserPasse: /joueParIA:\s*\[x\.idPnj\]/.test(window.DISCUSSION.analyser.toString()) || null };
  });
  verifier("sans la marque, comme avant : rien n'est lu (deux héros, aucun PNJ)", r.avant.appels === 0 && r.avant.souvenirs === 0, JSON.stringify(r.avant));
  verifier("joué par l'IA : la scène est lue, le héros absent en garde un souvenir (ses fils invisibles)",
           r.apres.appels === 1 && r.apres.souvenirs.length === 1 && /seule à seule/.test(r.apres.souvenirs[0]), JSON.stringify(r.apres));
  verifier("le lien d'un héros à l'autre ne bouge pas (pas de relation chiffrée entre héros)", r.liensChiffres === 0, String(r.liensChiffres));
});
// =========================================================================
titre("4. RECRUTER UN PNJ (DEV) : SON PORTRAIT DE PNJ, AVANT SES IMAGES DU CAMP");
// Nico : « le bouton dev pour créer pnj, il ne crée pas l'avatar du pnj, mais celui du camp qui se base sur je ne sais quoi ».
await section(async () => {
  const r = await p.evaluate(async () => {
    localStorage.setItem("ivalis_DEV_MODE", "on");
    window.__portraits = [];
    const ancien = window.portraitPnjFaconAvatar;
    window.portraitPnjFaconAvatar = async (description, race) => {
      // Au moment du portrait, il n'est pas encore entré au camp (ses images du camp n'ont pas de quoi partir sans lui).
      const auCamp = Object.keys(((window.__docs["Systeme_Parties/P1"] || {}).Camp || {}).Membres || {}).length;
      window.__portraits.push({ description, race, auCamp });
      return "https://exemple.invalid/portrait_recrue.png";
    };
    const avant = Object.keys(window.__docs["Systeme_Parties/P1"].Camp.Membres).length;
    const res = await window.RECRUTEMENT.recruterPnjDev(() => 0.3);
    window.portraitPnjFaconAvatar = ancien;
    localStorage.removeItem("ivalis_DEV_MODE");
    const fiche = res && res.id ? window.__docs["Monde_PNJ/" + res.id] : null, perso = res && res.id ? window.__docs["Personnages/" + res.id] : null;
    return { res, portraits: window.__portraits, avant, fiche: fiche && fiche.URL_Cloudinary, perso: perso && perso.URL_Cloudinary,
             membre: !!(res && res.id && window.__docs["Systeme_Parties/P1"].Camp.Membres[res.id]) };
  });
  verifier("un portrait de PNJ est demandé, d'après son peuple et son allure", r.portraits.length === 1 && !!r.portraits[0].race && /^Un(e)? (homme|femme)/.test(r.portraits[0].description), JSON.stringify(r.portraits));
  verifier("…avant qu'il n'entre au camp", r.portraits.length === 1 && r.portraits[0].auCamp === r.avant, JSON.stringify(r.portraits));
  verifier("sa fiche de PNJ et sa fiche d'aventurier portent ce portrait (la référence de ses images du camp)",
           r.fiche === "https://exemple.invalid/portrait_recrue.png" && r.perso === "https://exemple.invalid/portrait_recrue.png" && r.membre, JSON.stringify(r));
});
verifier("discussion_privee.js passe l'interlocuteur comme joué par l'IA (joueParIA)", /joueParIA: \[x\.idPnj\]/.test(lire("discussion_privee.js")));
verifier("aucune erreur JavaScript", !erreurs.length, erreurs.slice(0, 3).join(" | "));

await b.close(); serveur.close();
console.log(echecs ? `\n${echecs} CONTRÔLE(S) EN ÉCHEC` : "\nTOUS LES CONTRÔLES PASSENT");
process.exit(echecs ? 1 : 0);
