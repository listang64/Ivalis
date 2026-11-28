// v510 — LA PSYCHOLOGIE DES HÉROS, À LA CRÉATION.
// Nico : « dans la création des personnages, rajoute le champ : psychologie du personnage. Et aussi les jauges comme pour
// les PNJ (prudence, loyauté, orgueil, impulsivité, empathie, sociabilité). Comme ça si les personnages sont en PNJ joués
// par l'IA, elle saura comment les jouer. »
// Sur la VRAIE page (le harnais du banc v417).
// Lancer : node tests_monstres/corrections_v510.mjs
import fs from 'fs';
import http from 'http';
import path from 'path';

const RACINE = process.env.IVALIS_RACINE || '/home/user/Ivalis';
let echecs = 0;
const verifier = (l, c, d = "") => { if (!c) echecs++; console.log(`  ${l.padEnd(92)} ${c ? "OK" : "ÉCHEC"} ${d}`); };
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

titre("1. LE FORMULAIRE : LA PSYCHOLOGIE ET SES SIX JAUGES");
await section(async () => {
  const r = await p.evaluate(() => {
    const champ = document.getElementById("champ-psychologie");
    const bloc = champ && champ.closest(".bloc-formulaire");
    const jauges = [...document.querySelectorAll("#modale-creation-hero input[data-trait]")];
    return { tag: champ && champ.tagName, label: champ && champ.closest(".champ-formulaire").querySelector("label").textContent.trim(),
      titre: bloc && bloc.querySelector("h4").textContent.trim(),
      noms: jauges.map(j => j.closest(".jauge-psy").querySelector("span").textContent.trim()), traits: jauges.map(j => j.dataset.trait),
      valeurs: jauges.map(j => j.value), memeBloc: jauges.every(j => j.closest(".bloc-formulaire") === bloc),
      bornes: jauges.every(j => j.type === "range" && j.min === "0" && j.max === "100") };
  });
  verifier("un champ « Psychologie du personnage » (zone de texte)", r.tag === "TEXTAREA" && r.label === "Psychologie du personnage", JSON.stringify(r));
  verifier("six jauges, dans l'ordre demandé (Prudence, Loyauté, Orgueil, Impulsivité, Empathie, Sociabilité)",
    r.noms.join(",") === "Prudence,Loyauté,Orgueil,Impulsivité,Empathie,Sociabilité" && r.traits.join(",") === "prudence,loyaute,orgueil,impulsivite,empathie,sociabilite", r.noms.join(","));
  verifier("les mêmes que celles des PNJ (social_pur.js, TRAITS), de 0 à 100, à 50 au départ", r.bornes && r.valeurs.every(v => v === "50") && r.memeBloc);
  const l = await p.evaluate(async () => {
    const j = document.getElementById("champ-trait-prudence");
    j.value = 85; j.dispatchEvent(new Event("input", { bubbles: true }));
    const o = document.getElementById("champ-trait-orgueil"); o.value = 0; o.dispatchEvent(new Event("input", { bubbles: true }));
    const lu = window.lireJaugesPsy();
    const affiche = j.nextElementSibling.textContent;
    window.remettreJaugesPsy();
    return { lu, affiche, apres: window.lireJaugesPsy(), afficheApres: j.nextElementSibling.textContent };
  });
  verifier("la jauge affiche sa valeur et se lit (85 ; 0 reste 0)", l.affiche === "85" && l.lu.prudence === 85 && l.lu.orgueil === 0 && l.lu.loyaute === 50, JSON.stringify(l.lu));
  verifier("un nouveau héros repart à 50 partout", Object.values(l.apres).every(v => v === 50) && l.afficheApres === "50");
  const g = lire("grimoire_creation.js");
  verifier("dans le livre : la double page de l'équipement, avant lui (grimoire_creation.js, BLOCS)", /\["form2-d", \["psychologie", "equipement de depart"\]/.test(g));
});

titre("2. LE HÉROS LES GARDE (Personnages : Psychologie, Traits_Psy)");
let fiche = null;
await section(async () => {
  const r = await p.evaluate(async () => {
    window.ID_PARTIE_COURANTE = "P1";
    localStorage.setItem("ID_JOUEUR_COURANT", "J1");
    window.ouvrirModaleCreationCaracs = () => {};
    document.getElementById("champ-nom").value = "Aldo";
    document.getElementById("champ-psychologie").value = "Taciturne, se méfie des nobles, prêt à tout pour sa sœur.";
    const regle = (t, v) => { const j = document.getElementById("champ-trait-" + t); j.value = v; j.dispatchEvent(new Event("input")); };
    regle("prudence", 90); regle("loyaute", 85); regle("orgueil", 10); regle("impulsivite", 15); regle("empathie", 40); regle("sociabilite", 20);
    await window.validerEtapeDescriptifRapide();
    await new Promise(r => setTimeout(r, 300));
    const cle = Object.keys(window.__docs || {}).find(k => /^Personnages\/PERSO_/.test(k));
    const d = cle ? window.__docs[cle] : null;
    const front = d ? window.persoDocVersFront(cle.split("/")[1], d) : null;
    return { d: d && { Psychologie: d.Psychologie, Traits_Psy: d.Traits_Psy }, front: front && { psychologie: front.psychologie, traits: front.traits, idPersonnage: front.idPersonnage, prenom: front.prenom } };
  });
  verifier("écrits sur la fiche", r.d && /Taciturne/.test(r.d.Psychologie) && r.d.Traits_Psy && r.d.Traits_Psy.prudence === 90 && r.d.Traits_Psy.orgueil === 10, JSON.stringify(r.d));
  verifier("relus avec le héros (psychologie, traits)", r.front && /Taciturne/.test(r.front.psychologie) && r.front.traits.loyaute === 85, JSON.stringify(r.front));
  fiche = r.front;
  const app = lire("app.js");
  verifier("la fiche réécrite en entier les garde (frontVersPersoDoc)", /Psychologie: donnees\.psychologie \|\| ""/.test(app) && /Traits_Psy: donnees\.traits/.test(app));
});

titre("3. SON ÂME PREND LES JAUGES DE SON JOUEUR, PAS L'ESTIMATION DE L'IA");
await section(async () => {
  const r = await p.evaluate(async (h) => {
    ["GEMINI_API_KEY", "GEMINI_API_KEY_2"].forEach(k => localStorage.setItem("ivalis_" + k, "cle-" + k));
    const res = await window.SOCIAL.assurerAmes({ idPartie: "P1", heros: [{ ...h, idPersonnage: h.idPersonnage || "PERSO_A" }], pnjs: [] });
    const ame = Object.values(res.ames)[0];
    const sans = await window.SOCIAL.assurerAmes({ idPartie: "P1", heros: [{ idPersonnage: "PERSO_B", prenom: "Brann", psychologie: "" }], pnjs: [] });
    return { ame, sans: sans.ames.PERSO_B };
  }, fiche);
  verifier("ses six traits sont ceux de la création (90, 85, 10, 15, 40, 20)", r.ame && r.ame.psyche.traits.prudence === 90 && r.ame.psyche.traits.loyaute === 85 && r.ame.psyche.traits.orgueil === 10
    && r.ame.psyche.traits.impulsivite === 15 && r.ame.psyche.traits.empathie === 40 && r.ame.psyche.traits.sociabilite === 20, JSON.stringify(r.ame && r.ame.psyche.traits));
  verifier("…l'IA complète le reste (valeurs, objectifs, faille, masque)", r.ame && r.ame.psyche.valeurs.includes("honneur") && /noir/.test(r.ame.psyche.faille) && r.ame.Traits_Du_Joueur === true);
  verifier("un héros d'avant (sans jauges) : l'estimation de l'IA, comme avant", r.sans && r.sans.psyche.traits.prudence === 70 && !r.sans.Traits_Du_Joueur, JSON.stringify(r.sans && r.sans.psyche.traits));
  const demande = requetes.filter(x => x.qui === "MIA_AME").map(x => x.texte).join("\n");
  const systeme = requetes.filter(x => x.qui === "MIA_AME").map(x => x.systeme).join("\n");
  verifier("MIA_AME reçoit sa psychologie et ses traits, avec la consigne de les reprendre", /Taciturne/.test(demande) && /"prudence":90/.test(demande) && /ce sont les siens/.test(systeme));
});

titre("4. QUAND L'IA LE JOUE : LE CONSEIL, L'EXPÉDITION");
await section(async () => {
  const r = await p.evaluate((h) => ({ avec: window.SOCIAL.psychologieDuHeros(h), sans: window.SOCIAL.psychologieDuHeros({ prenom: "X" }),
    seule: window.SOCIAL.psychologieDuHeros({ psychologie: "Rieur" }) }), fiche);
  verifier("ce qu'on dit d'elle : son caractère d'après les jauges, puis sa psychologie", /^caractère : .*très prudent.*très loyal.*pas du tout orgueilleux/.test(r.avec) && /psychologie : Taciturne/.test(r.avec), r.avec);
  verifier("rien à dire d'un héros sans jauges ni psychologie ; la psychologie seule suffit", r.sans === "" && r.seule === "psychologie : Rieur");
  const c = lire("conseil.js"), e = lire("expedition.js");
  verifier("au conseil, le héros d'un absent parle avec SA psychologie (conseil.js, caractereAuConseil)", /caractere: caractereAuConseil\(p\.id, ames\[p\.id\]\)/.test(c) && /psychologieDuHeros\(h\)/.test(c));
  verifier("en expédition, le narrateur la connaît (expedition.js, contexteExpeditionMJ)", /psychologieDuHeros\(h\)/.test(e));
});

titre("5. LES VERSIONS");
{
  const html = lire("index.html");
  verifier("version 510 ou plus", Number((/VERSION_IVALIS = (\d+);/.exec(lire("trace_combat.js")) || [])[1]) >= 510 && JSON.parse(lire("version.json")).version >= 510);
  const v = (f) => Number((html.match(new RegExp(f.replace(".", "\\.") + "\\?v=(\\d+)\"")) || [])[1]);
  verifier("index.html : social 20, app 197, conseil 18, expedition 20, creation_personnage 30, grimoire_creation 15 (css 10)",
    v("social.js") >= 20 && v("app.js") >= 197 && v("conseil.js") >= 18 && v("expedition.js") >= 20 && v("creation_personnage.js") >= 30 && v("grimoire_creation.js") >= 15 && v("grimoire_creation.css") >= 10);
}
verifier("aucune erreur dans la page", erreurs.length === 0, erreurs.slice(0, 3).join(" | "));
await b.close(); serveur.close();
console.log(echecs === 0 ? "\nTOUT EST BON" : `\n${echecs} CONTRÔLE(S) EN ÉCHEC`);
process.exit(echecs === 0 ? 0 : 1);
