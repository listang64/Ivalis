// v512 — QUINZE RETOURS DE PARTIE.
// Nico : la fiche (bannières mémorisées entourées de rouge, sans points ; la compétence créée mémorisée s'il y a de la
// place) ; Gestion et Expédition sur deux feuilles de parchemin qui montent du bas ; un personnage créé deux fois ; le
// marque-page violet un peu à gauche ; un déplacement qui ramenait au camp ; le point du vocal orange en lecture ; le
// post-it Aux armes sans description, Rejoindre pour tous ; le parchemin du combat au milieu du bord gauche ; les totems
// du Chaman (impossibles en combat ; le premier choisi à la création) ; 1,5 s avant Fin de tour ; la défaite figée par
// le choix d'une zone d'apparition ; le narrateur forcé à quatre touchers (DEV) ; un mort qui faisait quitter
// l'expédition, et qui restait au clan ; l'intendant qui parlait des absents.
// Sur la VRAIE page (le harnais du banc v417).
// Lancer : node tests_monstres/corrections_v512.mjs
import fs from 'fs';
import http from 'http';
import path from 'path';

const RACINE = process.env.IVALIS_RACINE || '/home/user/Ivalis';
let echecs = 0;
const verifier = (l, c, d = "") => { if (!c) echecs++; console.log(`  ${l.padEnd(96)} ${c ? "OK" : "ÉCHEC"} ${d}`); };
const titre = (t) => console.log("\n" + t);
const section = async (corps) => { try { await corps(); } catch (e) { verifier("la section a pu tourner", false, String(e && e.message || e).slice(0, 160)); } };
const lire = (f) => { try { return fs.readFileSync(path.join(RACINE, f), 'utf-8'); } catch (e) { return ""; } };

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json' };
const serveur = http.createServer((req, res) => {
  const chemin = path.join(RACINE, decodeURIComponent(req.url.split('?')[0]));
  if (!chemin.startsWith(RACINE) || !fs.existsSync(chemin) || fs.statSync(chemin).isDirectory()) { res.writeHead(404); res.end('non trouvé'); return; }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(chemin)] || 'text/plain' }); res.end(fs.readFileSync(chemin));
});
await new Promise(r => serveur.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${serveur.address().port}`;
const FAUX_APP = `export const initializeApp = () => ({}); export const getApp = () => ({});`;
// Firestore en mémoire : chaque écriture change window.__docs ; une écriture
// de la partie revient au jeu comme l'écoute la lui donnerait (__surPartie).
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
// LES IMAGES : la carte de combat (1536 × 1024), l'arène, les pions, les portraits.
const CARTE = `<svg xmlns="http://www.w3.org/2000/svg" width="1536" height="1024"><rect width="1536" height="1024" fill="#c9b48a"/><rect x="0" y="0" width="1536" height="120" fill="#5a4a3a"/><circle cx="760" cy="520" r="120" fill="#3b6fa0"/><rect x="300" y="700" width="200" height="60" fill="#7a5a3a"/></svg>`;
const ARENE = `<svg xmlns="http://www.w3.org/2000/svg" width="1800" height="1200"><rect width="1800" height="1200" fill="#8a7a5a"/></svg>`;
const PION = `<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200"><circle cx="100" cy="100" r="90" fill="#6b3d1e"/></svg>`;
const PORTRAIT = `<svg xmlns="http://www.w3.org/2000/svg" width="300" height="520"><rect width="300" height="520" fill="#ff00ff"/><ellipse cx="150" cy="200" rx="90" ry="160" fill="#c08a5a"/></svg>`;
const URL_ARENE = "https://res.cloudinary.com/dlkjq4kvg/image/upload/q_auto,f_auto/v1789076932/arene_s5qs3e.png";
const URL_PORTRAIT_KORE = "https://res.cloudinary.com/dlkjq4kvg/image/upload/v1/PNJ/portrait_kore.png";

const { chromium } = await import('/opt/node22/lib/node_modules/playwright/index.mjs');
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1194, height: 834 } });
await p.route('**', r => r.request().url().startsWith(base) ? r.continue() : r.abort());
await p.route('**/firebase-app.js', r => r.fulfill({ contentType: 'text/javascript', headers: {'Access-Control-Allow-Origin':'*'}, body: FAUX_APP }));
await p.route('**/firebase-firestore.js', r => r.fulfill({ contentType: 'text/javascript', headers: {'Access-Control-Allow-Origin':'*'}, body: FAUX_FIRESTORE }));
await p.route('**res.cloudinary.com**', r => r.fulfill({ contentType: 'image/svg+xml', headers: {'Access-Control-Allow-Origin':'*'}, body: PORTRAIT }));
const PNG = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";

// LES FICHES QUE PRÉPARE MIA_CASTING : Myrto (que le MJ fera entrer) et Damon
// (qu'il ne citera pas).
const MYRTO = { nom: "Myrto", physique: "Jeune femme aux tresses brunes, tablier de lin taché de vin", occupation: "Tavernière", race: "Humain", secret: "Elle cache un fugitif à la cave", style_parole: "Gouailleuse" };
const DAMON = { nom: "Damon", physique: "Colosse à la barbe rousse et au crâne rasé", occupation: "Videur", race: "Humain", secret: "Il doit de l'argent", style_parole: "Bourru" };
const faux = { casting: [MYRTO, DAMON], castingEnPanne: false, batiment: { action: "nouveau", nouveau_nom: "La Taverne de la Chouette", nouvelle_description: "Une salle enfumée.", nouveaux_stigmates: "Odeur de vin", prompt_image: "tavern" },
               detection: ["Phaedra", "Iris", "Nikias", "Kleon"], narration: null, delaiPortraitMs: 1500 };
const NARRATION_1 = ["La porte de la taverne s'ouvre sur une salle enfumée.\n",
                     "Myrto, la tavernière, lève les yeux de son comptoir.\nMyrto : « Entrez donc, voyageurs ! »\n",
                     "Près du feu, Phaedra, Iris, Nikias et Kleon jouent aux osselets ; un garde somnole dans un coin."];
await p.exposeFunction('__fauxGemini', (o) => Object.assign(faux, o));
const requetes = [], openai = [], ames = [], sociales = [];
const appel = (nom, args) => JSON.stringify({ candidates: [{ content: { parts: [{ functionCall: { name: nom, args } }] } }] });
await p.route('**generativelanguage.googleapis.com/**', async r => {
  const url = r.request().url();
  const corps = JSON.parse(r.request().postData() || "{}");
  const systeme = corps.systemInstruction ? corps.systemInstruction.parts.map(x => x.text).join("\n") : "";
  const texteU = ((corps.contents && corps.contents[0] && corps.contents[0].parts) || []).filter(x => x.text).map(x => x.text).join("\n");
  const qui = /Continue l'histoire/.test(systeme) ? "NARRATEUR" : /Tu es MIA_CASTING/.test(systeme) ? "MIA_CASTING" : /IA de casting/.test(systeme) ? "DETECTION"
            : /MIA_PNJ, le forgeron/.test(systeme) ? "FORGE" : /MIA_Batiment/.test(systeme) ? "BATIMENT" : /Tu es Mia, l'IA d'analyse/.test(systeme) ? "MIA_FILTRE"
            : (systeme.match(/Tu es (MIA_[A-Z_]+)/) || [])[1] || "AUTRE";
  const req = { qui, t: Date.now(), systeme, texte: texteU };
  requetes.push(req);
  const json = (body, status = 200) => r.fulfill({ status, contentType: 'application/json', headers: {'Access-Control-Allow-Origin':'*'}, body });
  if (qui === "NARRATEUR") {
    const morceaux = faux.narration || NARRATION_1;
    r.fulfill({ contentType: 'text/event-stream', headers: {'Access-Control-Allow-Origin':'*'},
                body: morceaux.map(t => "data: " + JSON.stringify({ candidates: [{ content: { parts: [{ text: t }] } }], usageMetadata: { totalTokenCount: 30 } }) + "\r\n\r\n").join("") });
    return;
  }
  if (qui === "MIA_CASTING") {
    await new Promise(res => setTimeout(res, 400));
    if (faux.castingEnPanne) { json(JSON.stringify({ error: { message: "panne" } }), 500); return; }
    json(appel("preparerPNJ", { pnjs: faux.casting })); return;
  }
  if (qui === "MIA_FILTRE") { await new Promise(res => setTimeout(res, 400)); json(appel("selectionnerPNJ", { noms: [] })); return; }
  if (qui === "DETECTION") { json(appel("signalerNoms", { noms: faux.detection })); return; }
  if (qui === "FORGE") {
    const noms = faux.detection;
    json(appel("creerNouveauxPNJ", { pnjs: noms.concat(["Bonus"]).map(n => ({ nom: n, physique: "Joueur d'osselets nommé " + n, occupation: "Joueur", race: "Humain", secret: "Triche", style_parole: "Rieur" })) })); return;
  }
  if (qui === "BATIMENT") { json(appel("gererDecor", faux.batiment)); return; }
  if (qui === "MIA_SOCIAL") { sociales.push({ systeme, texte: texteU }); json(appel("noterScene", faux.social || { evenements: [] })); return; }
  if (qui === "MIA_AME") {
    let liste = []; try { liste = JSON.parse(texteU || "[]"); } catch (e) {}
    ames.push(liste.map(x => x.nom));
    json(appel("donnerAmes", { ames: liste.map(x => ({ nom: x.nom, prudence: 70, impulsivite: 20, loyaute: 80, empathie: 60, orgueil: 30, sociabilite: 55, valeurs: ["honneur"], objectifs: ["Protéger les siens"], faille: "La peur du noir", masque: "Souriant" })) })); return;
  }
  if (qui === "MIA_MORT" && faux.morts) { json(appel("declarerMorts", { noms_morts: faux.morts })); return; }
  if (qui === "MIA_DEPLACEMENT" && faux.deplacement) { json(appel("deplacerPNJ", { noms_presents: faux.deplacement })); return; }
  if (qui === "MIA_COMBAT") { json(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify({ combat: false, raison: "Un accueil." }) }] } }] })); return; }
  json(JSON.stringify({ candidates: [{ content: { parts: [{ text: "{}" }] } }], usageMetadata: { totalTokenCount: 5 } }));
});
await p.route('**api.openai.com/**', async r => {
  const d = r.request().postData() || "";
  const prompt = r.request().url().includes("generations") ? (JSON.parse(d || "{}").prompt || "") : d;
  openai.push({ t: Date.now(), url: r.request().url(), prompt, corps: d });
  await new Promise(res => setTimeout(res, faux.delaiPortraitMs));
  r.fulfill({ contentType: 'application/json', headers: {'Access-Control-Allow-Origin':'*'}, body: JSON.stringify({ data: [{ b64_json: PNG }] }) });
});
const destructions = [];
await p.route('**api.cloudinary.com/**/destroy', async r => { destructions.push(r.request().postData() || ""); r.fulfill({ contentType: 'application/json', headers: {'Access-Control-Allow-Origin':'*'}, body: JSON.stringify({ result: "ok" }) }); });
await p.route('**api.cloudinary.com/**', async r => {
  r.fulfill({ contentType: 'application/json', headers: {'Access-Control-Allow-Origin':'*'}, body: JSON.stringify({ secure_url: `https://res.cloudinary.com/dlkjq4kvg/image/upload/v1/PNJ/portrait_${Date.now()}_${Math.floor(Math.random() * 1e6)}.png` }) });
});
const erreurs = []; p.on('pageerror', e => erreurs.push(e.message));
await p.goto(base + '/index.html'); await p.waitForTimeout(1500);
const CP = await import(path.join(RACINE, 'camp_pur.js'));

titre("1. LA FICHE : LES BANNIÈRES MÉMORISÉES ENTOURÉES DE ROUGE, SANS POINT ; LA NOUVELLE COMPÉTENCE MÉMORISÉE");
await section(async () => {
  const gf = lire("grimoire_fiches.js"), css = lire("grimoire_fiches.css");
  verifier("plus de point rouge (sceau-memoire) à côté", !/class="sceau-memoire"/.test(gf));
  verifier("le trait rouge de la bannière choisie sur celles qui partent au combat", /\.banniere-livre\.memorisee \.plaque, \.banniere-livre\.memorisee \.medaillon \{ stroke: #8a1a10/.test(css));
  const r = await p.evaluate(async () => {
    window.__docs = window.__docs || {};
    window.__docs["Personnages/H1"] = { Deck_Equipe: ["A"] };
    window.PERSOS_PARTIE = [{ idPersonnage: "H1", deckEquipe: ["A"] }];
    const avant = window.competencesMaxCombattant;
    window.competencesMaxCombattant = () => 2;
    const ok1 = await window.memoriserSiPlace("H1", "NEUVE", "");
    const deck1 = window.PERSOS_PARTIE[0].deckEquipe.slice();
    const ok2 = await window.memoriserSiPlace("H1", "AUTRE", "");
    window.competencesMaxCombattant = avant;
    return { ok1, deck1, ok2, base: window.__docs["Personnages/H1"].Deck_Equipe };
  });
  verifier("une place libre : la nouvelle compétence part au combat (Deck_Equipe)", r.ok1 && r.deck1.join() === "A,NEUVE" && r.base.join() === "A,NEUVE", JSON.stringify(r));
  verifier("plus de place : elle reste dans le grimoire", r.ok2 === false);
  verifier("la Forge l'appelle après l'avoir écrite", /await window\.memoriserSiPlace\(idPerso, idComp, arme\)/.test(lire("competences.js")));
});

titre("2. UN PERSONNAGE CRÉÉ UNE SEULE FOIS");
await section(async () => {
  const n = await p.evaluate(async () => {
    window.ID_PARTIE_COURANTE = "P1"; localStorage.setItem("ID_JOUEUR_COURANT", "J1");
    window.ouvrirModaleCreationCaracs = () => {};
    document.getElementById("champ-nom").value = "Doublon";
    const avant = Object.keys(window.__docs || {}).filter(k => /^Personnages\/PERSO_/.test(k)).length;
    await Promise.all([window.validerEtapeDescriptifRapide(), window.validerEtapeDescriptifRapide()]);
    await new Promise(r => setTimeout(r, 300));
    return Object.keys(window.__docs || {}).filter(k => /^Personnages\/PERSO_/.test(k)).length - avant;
  });
  verifier("deux touchers sur « Donner vie » : un seul héros", n === 1, String(n));
});

titre("3. LE COMBAT : LE PARCHEMIN AU MILIEU DU BORD GAUCHE ; 1,5 S AVANT « FIN DE TOUR » ; PAS DE ZONE D'APPARITION À LA FIN");
await section(async () => {
  verifier("le coin du parchemin, au milieu du bord gauche (0,5)", (await p.evaluate(() => window.HAUTEUR_COIN_VOLET)) === 0.5);
  const r = await p.evaluate(async () => {
    window.PARTIE_DATA = { Phase_Combat: "Resolution", File_Attente_Combat: [{ idPersonnage: "H1", idCarte: "C1" }] };
    window.COMBAT_PERSOS_JOUEUR = [{ idPersonnage: "H1" }]; window.COMBAT_INDEX_PERSO = 0;
    window.MODE_BOUTON_FINTOUR = "lancer"; window.FINTOUR_BLOQUE_JUSQUA = 0;
    window.ETAT_CIBLAGE = { actif: true };
    window.actualiserBoutonFinTour();
    const tout_de_suite = { mode: window.MODE_BOUTON_FINTOUR, peut: window.PEUT_PASSER_TOUR };
    await new Promise(r => setTimeout(r, 900));
    const a_09 = window.PEUT_PASSER_TOUR;
    await new Promise(r => setTimeout(r, 800));
    const apres = { mode: window.MODE_BOUTON_FINTOUR, peut: window.PEUT_PASSER_TOUR };
    window.ETAT_CIBLAGE = null;
    return { tout_de_suite, a_09, apres };
  });
  verifier("la compétence lancée : « Fin de tour » reste éteint…", r.tout_de_suite.peut === false && r.tout_de_suite.mode === "fin_de_tour_attente" && r.a_09 === false, JSON.stringify(r));
  verifier("…puis s'allume après 1,5 s", r.apres.peut === true && r.apres.mode === "fin_de_tour", JSON.stringify(r.apres));
  const z = await p.evaluate(() => {
    const f = document.getElementById("fenetre-combat"); const avant = f.style.display; f.style.display = "block";
    window.PLATEAU_VTT = window.PLATEAU_VTT || { pixelToHex: () => ({ q: 0, r: 0 }) };
    window.arreterPlacementApparition();
    window.PARTIE_DATA = { ID_Rencontre: "R1", Fin_Combat: { idRencontre: "R1", issue: "defaite" } };
    window.verifierPointsApparition();
    const fin = !!window.PLACEMENT_APPARITION;
    window.arreterPlacementApparition();
    window.FIN_COMBAT_VUE_LE = 0;
    window.PARTIE_DATA = { Phase_Combat: "Preparation" };
    window.APPARITION_REPORTEE = false;
    window.verifierPointsApparition();
    const arene = !!window.PLACEMENT_APPARITION;
    window.arreterPlacementApparition();
    f.style.display = avant;
    return { fin, arene };
  });
  verifier("le combat perdu (Fin_Combat) : plus de zone d'apparition demandée sous « Défaite »", z.fin === false, JSON.stringify(z));
  verifier("un combat d'arène neuf la demande toujours", z.arene === true);
});

titre("4. LES TOTEMS DU CHAMAN : CEUX QU'IL CONNAÎT ; LE PREMIER CHOISI À LA CRÉATION");
await section(async () => {
  const r = await p.evaluate(() => {
    window.CARACS_PARTIE = {};
    window.PERSOS_PARTIE = [{ idPersonnage: "CH", classe: "Chaman", totemsConnus: ["sag_soin"] }, { idPersonnage: "CH2", classe: "Chaman" }];
    const lire = () => { const f = document.getElementById("fenetre-choix-totem"); const r = f ? [...f.querySelectorAll(".totem-effet")].map(b => b.dataset.effet + (b.disabled ? ":off" : ":on") + (b.dataset.nouveau ? ":n" : "")) : null; window.fermerPoseTotem(); return r; };
    window.ouvrirPoseTotem("CH"); const connu = lire();
    window.ouvrirPoseTotem("CH2"); const aucun = lire();
    window.CARACS_PARTIE = { CH2: { cha: 10, sag: 15, int: 12 } };
    window.ouvrirPoseTotem("CH2"); const caracs = lire();
    return { connu, aucun, caracs };
  });
  verifier("il plante le totem qu'il connaît, sans dépendre des caractéristiques (absentes en combat)", r.connu && r.connu.join() === "sag_soin:on", JSON.stringify(r.connu));
  verifier("un Chaman d'avant (aucun totem connu) : il choisit le sien, rien n'est grisé faute de caractéristiques", r.aucun && r.aucun.length === 12 && r.aucun.every(x => /:on:n$/.test(x)), JSON.stringify(r.aucun));
  verifier("caractéristiques connues : un nouvel esprit demande 14 (Charisme 10 : grisés)", r.caracs && r.caracs.filter(x => /^cha_/.test(x)).every(x => /:off/.test(x)) && r.caracs.filter(x => /^sag_/.test(x)).every(x => /:on/.test(x)), JSON.stringify(r.caracs));
  const gc = lire("grimoire_creation.js"), cp = lire("creation_personnage.js"), app = lire("app.js");
  verifier("la création : une double page « Votre premier totem » pour le Chaman (les douze esprits)", /Votre premier totem/.test(gc) && /const totem = c\.nom === "Chaman"/.test(gc) && /data-ca="totem"/.test(gc));
  verifier("…le choix part avec le héros (Totems_Connus)", /totemsConnus: window\.TOTEM_TEMP/.test(cp) && /Totems_Connus: Array\.isArray\(donnees\.totemsConnus\)/.test(app) && /totemsConnus: Array\.isArray\(d\.Totems_Connus\)/.test(app));
});

titre("5. LE CAMP : LES MORTS QUITTENT LE CLAN ; L'EXPÉDITION NE RENTRE PAS SANS RAISON ; L'INTENDANT");
await section(async () => {
  const camp = lire("camp.js"), exp = lire("expedition.js");
  verifier("un mort (héros ou PNJ du camp) quitte le clan : son poste, l'intendance, l'expédition", /function mortsDuClan\(\)/.test(camp) && /maj\["Camp\.Membres\." \+ id\] = deleteField\(\)/.test(camp));
  verifier("l'expédition ne rentre que sur une vraie place du camp, jamais pendant ni juste après un combat", /placeConnue && surLeCamp && !combat && !finRecente\) return revenir\(\)/.test(exp));
  const lignes = CP.lignesDesPresents(["Ara chasse un lièvre.", "Brann répare la tente.", "Le feu crépite.", "Arabelle chante."], ["Ara"], ["Brann", "Arabelle"]);
  verifier("le journal du rapport : les lignes qui parlent d'un absent s'en vont (Ara ≠ Arabelle)", lignes.join("|") === "Ara chasse un lièvre.|Le feu crépite.", lignes.join("|"));
  const pr = CP.promptRapportIntendant({ numero: 2, jours: 3, intendant: "Ara", heros: ["Thorin"], presents: ["Ara", "Myrto"], partis: ["Thorin", "Brann"], journal: [] });
  verifier("le rapport sait qui était au camp, et qui n'y était pas", /QUI ÉTAIT AU CAMP : seuls Ara, Myrto/.test(pr) && /Partis en expédition .* Thorin, Brann/.test(pr), pr.slice(0, 0));
});

titre("6. LES PETITS RÉGLAGES");
await section(async () => {
  const css = lire("grimoire.css"), voc = lire("vocal.js"), vcss = lire("vocal.css"), rec = lire("grimoire_recit.js");
  verifier("le marque-page violet, un peu à gauche (1700)", /\.marque-page\.marque-heros \{ left: calc\(1700px/.test(css));
  verifier("le point du vocal orange en lecture (le mien, et celui des autres : Lecture)", /if \(v\.lecture\) return "orange"/.test(voc) && /p\.Lecture \? "orange"/.test(voc) && /Lecture: !!v\.lecture/.test(voc) && /\.point-magique\.orange/.test(vcss));
  verifier("le post-it Aux armes : sans la description, « Rejoindre » pour tous", !/adversaires-note-combat/.test(rec) && /<span>Rejoindre<\/span><i class="cire-combattre"/.test(rec));
  verifier("le narrateur forcé : quatre touchers en tout, en DEV", /etatForce|forceNarrateur\.n >= 3/.test(rec) && /modeDevRecit\(\)\) \{\s*const t = Date\.now\(\);/.test(rec));
});

titre("7. GESTION ET EXPÉDITION : DEUX FEUILLES DE PARCHEMIN QUI MONTENT DU BAS");
await section(async () => {
  const sc = lire("camp_scene.js");
  // (v513) Flâner est retiré ; « RP » ouvre le livre sur le récit (corrections_v513).
  verifier("le camp les ouvre sur les feuilles (RP ouvre le livre)", /window\.CAMP_FEUILLES\.ouvrir\("gestion"\)/.test(sc) && /window\.CAMP_FEUILLES\.ouvrir\("expedition"\)/.test(sc) && /quoi === "rp" \|\| quoi === "livre"\) \{ son\(\); return fermer\(/.test(sc));
  const r = await p.evaluate(async () => {
    const e = document.getElementById("ecran-camp"); if (e) { e.classList.add("affiche", "visible"); }
    const ok = window.CAMP_FEUILLES.ouvrir("gestion");
    await new Promise(r => setTimeout(r, 80));
    const f = document.getElementById("feuilles-camp");
    const milieu = f ? [...f.querySelectorAll(".feuille-camp")].map(x => Math.round(x.getBoundingClientRect().top)) : [];
    await new Promise(r => setTimeout(r, 900));
    const g = f.querySelector(".feuille-camp.gauche"), d = f.querySelector(".feuille-camp.droite");
    const m = (x) => { const t = new DOMMatrix(getComputedStyle(x).transform); return { haut: Math.round(x.getBoundingClientRect().top), bas: Math.round(x.getBoundingClientRect().bottom), angle: +(Math.atan2(t.b, t.a) * 180 / Math.PI).toFixed(2) }; };
    const pages = window.GESTION_CAMP.pages();
    const sur = pages.length === 2 && f.contains(pages[0]) && f.contains(pages[1]);
    const contenu = (f.querySelector(".page-feuille-camp.gauche") || {}).innerHTML.length > 50;
    const res = { ok, milieu, g: m(g), d: m(d), sur, contenu, h: innerHeight };
    await window.CAMP_FEUILLES.fermer();
    res.ferme = !document.getElementById("feuilles-camp");
    res.auLivre = window.GESTION_CAMP.pages().every(x => !x.closest || !x.closest("#feuilles-camp"));
    if (e) e.classList.remove("affiche", "visible");
    return res;
  });
  verifier("deux feuilles sortent, avec les pages de la Gestion du camp écrites dessus", r.ok && r.sur && r.contenu, JSON.stringify(r));
  verifier("elles montent du bas de l'écran", r.milieu.every(t => t > r.g.haut + 50), JSON.stringify({ milieu: r.milieu, fin: [r.g.haut, r.d.haut] }));
  verifier("légèrement penchées, chacune la sienne (entre 0,5° et 3°)", Math.abs(r.g.angle) >= 0.5 && Math.abs(r.g.angle) <= 3 && Math.abs(r.d.angle) >= 0.5 && Math.abs(r.d.angle) <= 3 && Math.sign(r.g.angle) !== Math.sign(r.d.angle), JSON.stringify([r.g.angle, r.d.angle]));
  verifier("entières à l'écran", r.g.haut >= 0 && r.g.bas <= r.h + 2);
  verifier("refermées : elles redescendent, et les pages retournent au livre", r.ferme && r.auLivre);
});

titre("8. LES VERSIONS");
{
  const html = lire("index.html");
  const n = (f) => Number((html.match(new RegExp('"' + f.replace(/\./g, "\\.") + "\\?v=(\\d+)\"")) || [])[1]);
  verifier("version 512 ou plus", Number((/VERSION_IVALIS = (\d+);/.exec(lire("trace_combat.js")) || [])[1]) >= 512 && JSON.parse(lire("version.json")).version >= 512);
  verifier("index.html : camp_feuilles 1, camp_scene 24, combat 194, totems 2, vocal 5, grimoire_creation 16",
    n("camp_feuilles.js") >= 1 && n("camp_scene.js") >= 24 && n("combat.js") >= 194 && n("totems.js") >= 2 && n("vocal.js") >= 5 && n("grimoire_creation.js") >= 16);
  const imp = fs.readdirSync(RACINE).filter(f => f.endsWith('.js')).filter(f => /camp_pur\.js\?v=/.test(lire(f)));
  const vs = imp.map(f => Number((lire(f).match(/camp_pur\.js\?v=(\d+)"/) || [])[1]));
  verifier("tous les modules importent la même version de camp_pur.js (25 ou plus)", new Set(vs).size === 1 && vs[0] >= 25, vs.join(","));
}
verifier("aucune erreur dans la page", erreurs.length === 0, erreurs.slice(0, 3).join(" | "));
await b.close(); serveur.close();
console.log(echecs === 0 ? "\nTOUT EST BON" : `\n${echecs} CONTRÔLE(S) EN ÉCHEC`);
process.exit(echecs === 0 ? 0 : 1);
