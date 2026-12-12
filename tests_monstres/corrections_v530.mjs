// v530 — LES AVATARS DU CAMP : le personnage seul sur le magenta (plus le décor du camp), une image pas détourée est
// jetée et redessinée ; le bouton DEV refait les avatars de tout le camp. UN COMPAGNON DU CLAN À UNE PLACE vit dans le
// RP : le Narrateur a sa fiche et la consigne de le faire parler, son joueur écrit pour lui, ses actions sont arbitrées.
// Lancer : node tests_monstres/corrections_v530.mjs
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





const { chromium } = await import('/opt/node22/lib/node_modules/playwright/index.mjs');
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1194, height: 834 } });
await p.route('**', r => r.request().url().startsWith(base) ? r.continue() : r.abort());
await p.route('**/firebase-app.js', r => r.fulfill({ contentType: 'text/javascript', headers: {'Access-Control-Allow-Origin':'*'}, body: FAUX_APP }));
await p.route('**/firebase-firestore.js', r => r.fulfill({ contentType: 'text/javascript', headers: {'Access-Control-Allow-Origin':'*'}, body: FAUX_FIRESTORE }));
// Les images « hébergées » : un carré plein (décor compris, pas détouré) ou un personnage sur fond transparent.
const CARRE = '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="300"><rect width="200" height="300" fill="#c9a36a"/><rect x="70" y="60" width="60" height="200" fill="#222"/></svg>';
const DETOURE = '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="300"><rect x="70" y="40" width="60" height="259" fill="#222"/></svg>';
await p.route('https://img/**', r => r.fulfill({ contentType: 'image/svg+xml', headers: {'Access-Control-Allow-Origin':'*'}, body: /carre/.test(r.request().url()) ? CARRE : DETOURE }));
const erreurs = []; p.on('pageerror', e => erreurs.push(e.message));
await p.goto(base + '/index.html'); await p.waitForTimeout(1500);
await p.evaluate(() => {
  window.jouerSonClic = () => {}; window.alert = () => {}; window.confirm = () => true;
  localStorage.setItem("ID_JOUEUR_COURANT", "J1"); localStorage.setItem("ivalis_DEV_MODE", "on");
  window.COMPTE_JOUEUR = { nom: "Ben" };
  window.__docs = window.__docs || {}; window.ID_PARTIE_COURANTE = "P1";
  const camp = { Position: { Region: 7, x: 0.5, y: 0.5 }, Membres: { PNJ_THEMES_P1: { Type: "pnj", Nom: "Thémès" }, PNJ_ARA: { Type: "pnj", Nom: "Ara" }, PNJ_BEK: { Type: "pnj", Nom: "Bek" }, H1: { Type: "heros", Joueur: "J1" } } };
  window.__docs["Systeme_Parties/P1"] = { Camp: camp };
  window.PARTIE_DATA = window.__docs["Systeme_Parties/P1"]; window.appliquerCampDeLaPartie(window.PARTIE_DATA);
  window.PERSOS_JOUEURS_PARTIE = [];
  ["THEMES_P1", "ARA", "BEK"].forEach(n => { window.__docs["Monde_PNJ/PNJ_" + n] = { Nom_PNJ: n === "THEMES_P1" ? "Thémès" : n[0] + n.slice(1).toLowerCase(), Statut: "Vivant", URL_Cloudinary: `https://img/${n}.png`,
    Images_Camp: [{ url: `https://img/vieux_${n}.png`, pose: "x" }, { url: `https://img/vieux2_${n}.png`, pose: "y" }] }; });
});

titre("1. LE PROMPT : LE PERSONNAGE SEUL SUR LE MAGENTA, PAS LE DÉCOR DU CAMP");
await section(async () => {
  const pr = await p.evaluate(() => window.CAMP_AVATARS.promptImageCamp("Thémès", "attiser le feu", true, "", "", "de face"));
  verifier("le décor du camp existe déjà : NE PAS le dessiner (ni camp, ni tente, ni feu, ni sol, ni parchemin)", /NE DESSINE PAS CE DÉCOR/.test(pr) && /ni camp, ni tente, ni feu, ni sol, ni parchemin/.test(pr) && !/sera posé dans un grand décor/.test(pr));
  verifier("le monochrome vaut pour le personnage ; la seule exception : le fond magenta", /Cette règle vaut pour LE PERSONNAGE ; la SEULE exception est le fond/.test(pr));
  verifier("le fond magenta d'un bord à l'autre, ni décor, ni camp, ni parchemin, ni cadre", /MAGENTA FLUO UNI \(#FF00FF\), d'un bord à l'autre/.test(pr) && /aucun camp, aucun parchemin, aucun cadre/.test(pr));
});

titre("2. UNE IMAGE PAS DÉTOURÉE (UN CARRÉ AVEC LE DÉCOR) EST JETÉE ET REDESSINÉE EN MODE DEV");
await section(async () => {
  const r = await p.evaluate(async () => {
    const A = window.CAMP_AVATARS;
    const pur = [A.bordTransparent(10, 10, () => 255), A.bordTransparent(10, 10, () => 0), A.bordTransparent(10, 10, (x, y) => (y === 0 ? 255 : 0))];
    const lus = [await A.estDetouree("https://img/carre_test.svg"), await A.estDetouree("https://img/detoure_test.svg"), await A.estDetouree("https://inconnu/x.png")];
    window.__oubliees = []; window.__dessins = 0;
    window.imageVersBlobPng = async () => new Blob(["x"], { type: "image/png" });
    window.dessinerAvecReferences = async () => { window.__dessins++; return new Blob(["y"], { type: "image/png" }); };
    // le premier dessin revient en carré (décor), les suivants détourés
    window.hebergerDetoure = async () => window.__dessins === 1 ? "https://img/carre_1.svg" : `https://img/detoure_${window.__dessins}.svg`;
    window.oublierImages = async (urls) => { window.__oubliees.push(...urls); };
    const images = await A.dessinerImagesCamp({ id: "PNJ_THEMES_P1", nom: "Thémès", reference: "https://img/THEMES_P1.png" }, Math.random, true);
    // toujours en carré : on renonce (null), rien de carré n'est posé
    window.__heberges = 0; window.hebergerDetoure = async () => `https://img/carre_x${++window.__heberges}.svg`;
    const rate = await A.dessinerImagesCamp({ id: "PNJ_THEMES_P1", nom: "Thémès", reference: "https://img/THEMES_P1.png" }, Math.random, true);
    return { pur, lus, images: images && images.map(i => i.url), oubliees: window.__oubliees, rate, essais: window.__heberges };
  });
  verifier("le contrôle : un bord opaque → pas détourée ; un bord transparent → détourée ; une image illisible → on ne bloque pas", JSON.stringify(r.pur) === "[false,true,true]" && JSON.stringify(r.lus) === "[false,true,null]", JSON.stringify([r.pur, r.lus]));
  verifier("le carré est jeté (effacé de Cloudinary) et redessiné : deux images détourées au bout du compte", r.images && r.images.length === 2 && r.images.every(u => /detoure_/.test(u)) && r.oubliees.includes("https://img/carre_1.svg"), JSON.stringify(r));
  verifier("toujours en carré après deux essais : on renonce (la veille réessaiera), aucun carré posé", r.rate === null && r.essais === 2, JSON.stringify([r.rate, r.essais]));
});

titre("v575. UN AVATAR À L’ARRIVÉE AU CAMP");
await section(async () => {
  const r = await p.evaluate(async () => {
    const A = window.CAMP_AVATARS, docs = window.__docs;
    const ara = docs["Monde_PNJ/PNJ_ARA"], bek = docs["Monde_PNJ/PNJ_BEK"];
    const sauvegarde = JSON.parse(JSON.stringify([ara, bek]));
    ara.Images_Camp = [];
    bek.Images_Camp = [];
    docs["Personnages/H1"] = { Images_Camp: [] };
    window.PERSOS_JOUEURS_PARTIE = [{ idPersonnage: "H1", prenom: "Ben", urlCloudinary: "https://img/heros.png", imagesCamp: [] }];
    window.peutIllustrerLesObjets = () => true;
    window.__dessins = 0;
    window.hebergerDetoure = async () => "https://img/detoure_test.svg";
    const pnj = await A.veiller("PNJ_ARA"), heros = await A.veiller("H1");
    await A.veiller("PNJ_ARA");
    await A.veiller("H1"); // cache local du héros encore vide
    await A.veiller("PNJ_THEMES_P1");
    const valide = d => d.Images_Camp.length === 1 && !!d.Images_Camp[0].pose && !!d.Images_Camp[0].orientation;
    const ok = pnj && heros && valide(docs["Monde_PNJ/PNJ_ARA"]) && valide(docs["Personnages/H1"]);
    const compte = window.__dessins;
    window.hebergerDetoure = async () => "https://img/carre_1.svg";
    await A.veiller("PNJ_BEK");
    await A.veiller("PNJ_BEK");
    const echec = window.__dessins === compte + 1 && !docs["Monde_PNJ/PNJ_BEK"].Images_Camp.length;
    [docs["Monde_PNJ/PNJ_ARA"], docs["Monde_PNJ/PNJ_BEK"]] = sauvegarde;
    A.oublierPnj("PNJ_ARA"); A.oublierPnj("PNJ_BEK");
    delete docs["Personnages/H1"];
    window.PERSOS_JOUEURS_PARTIE = [];
    return { ok, compte, echec, anciennes: docs["Monde_PNJ/PNJ_THEMES_P1"].Images_Camp.length };
  });
  verifier("un dessin par arrivant, sans doublon à la veille suivante, anciennes paires conservées", r.ok && r.compte === 2 && r.anciennes === 2, JSON.stringify(r));
  verifier("un détourage raté ne déclenche pas une seconde génération", r.echec);
});

titre("3. LE BOUTON DEV : LES AVATARS DE TOUS LES PERSONNAGES DU CAMP");
await section(async () => {
  await p.evaluate(() => {
    window.__prompts = []; window.__oubliees = [];
    window.peutIllustrerLesObjets = () => true;
    window.dessinerAvecReferences = async (a, bb, prompt) => { window.__prompts.push(prompt); return new Blob(["y"], { type: "image/png" }); };
    window.hebergerDetoure = async () => `https://img/neuf_${window.__prompts.length}.svg`;
  });
  const r = await p.evaluate(async () => {
    window.__suivi = [];
    await window.CAMP_AVATARS.refaireAvatarsCamp({ sansConfirmer: true, suivre: (f) => window.__suivi.push(f) });
    for (let k = 0; k < 300 && !(window.__suivi.slice(-1)[0] || {}).fini; k++) await new Promise(r => setTimeout(r, 100));
    const im = (n) => (window.__docs["Monde_PNJ/PNJ_" + n].Images_Camp || []).map(i => i.url);
    return { suivi: window.__suivi, themes: im("THEMES_P1"), ara: im("ARA"), bek: im("BEK"), prompts: window.__prompts.length, oubliees: window.__oubliees };
  });
  const fin = r.suivi.slice(-1)[0] || {};
  verifier("tous les membres du camp : leurs anciennes images effacées, deux nouvelles chacun", fin.fini && fin.total === 3 && fin.faits === 3
    && [r.themes, r.ara, r.bek].every(l => l.length === 2 && l.every(u => /neuf_/.test(u))) && r.oubliees.length === 6 && r.prompts === 6, JSON.stringify(r));
  verifier("le bouton du camp dit « Refaire les avatars du camp »", /data-outil="avatars"[^>]*>Refaire les avatars du camp</.test(lire("camp_scene.js")));
});

titre("4. UN COMPAGNON DU CLAN À UNE PLACE : IL VIT DANS LE RP");
await section(async () => {
  const r = await p.evaluate(async () => {
    window.__docs["Monde_PNJ/PNJ_ARA"] = { ...window.__docs["Monde_PNJ/PNJ_ARA"], Occupation: "chasseuse", Race: "Elfe", Style_De_Parole: "phrases courtes, sèches", Description_Physique: "grande, cheveux nattés" };
    window.__docs["Systeme_Parties/P1/Ames/PNJ_ARA"] = { type: "pnj", nom: "Ara", psyche: { traits: { prudence: 90, impulsivite: 10, loyaute: 80, empathie: 50, orgueil: 50, sociabilite: 20 }, objectifs: ["retrouver sa sœur"], faille: "la rancune" } };
    const d = window.__docs["Systeme_Parties/P1"];
    d.Expedition = { En_Cours: true, Numero: 2, Membres: ["H1", "PNJ_ARA"], Suiveurs: [], Emplacements: [{ Perso: "H1", Joueur: "J1" }, { Perso: "PNJ_ARA", Joueur: "J1", Pnj: true, Nom_Joueur: "Ben" }, null] };
    window.PARTIE_DATA = d; window.appliquerCampDeLaPartie(d);
    window.PERSOS_JOUEURS_PARTIE = [{ idPersonnage: "H1", idJoueur: "J1", prenom: "Thorin", statut: "Vivant", actif: true },
                                    { idPersonnage: "PNJ_ARA", idJoueur: "J1", prenom: "Ara", statut: "Vivant", actif: false, librePourTous: true, classe: "Rôdeur", niveau: 2 }];
    if (window.CAMP.infosMembres) await window.CAMP.infosMembres();
    window.SOCIAL.caractereConnu("PNJ_ARA"); await new Promise(ok => setTimeout(ok, 400));
    const ctx = window.EXPEDITION.contexteExpeditionMJ();
    const mes = window.GRIMOIRE_RECIT.mesHeros().map(h => h.prenom);
    return { ctx, mes, place: window.EXPEDITION.estPnjDePlace("PNJ_ARA"), heros: window.EXPEDITION.estPnjDePlace("H1") };
  });
  verifier("le Narrateur sait qui c'est : compagnon d'une place, joué par Ben, son métier, son peuple, sa classe, son allure, sa façon de parler",
    /Ara \(compagnon du clan à une place de l'expédition, placé par Ben \(personne ne le joue : c'est toi qui le fais vivre\) — chasseuse, Elfe, Rôdeur niveau 2 — allure : grande, cheveux nattés — parle : phrases courtes, sèches/.test(r.ctx), r.ctx.slice(0, 600));
  verifier("…et son caractère (ses fils invisibles : traits, objectif, faille)", /caractère : très prudent[^\n]*objectif : retrouver sa sœur ; faille : la rancune/.test(r.ctx), (r.ctx.match(/caractère :[^\n]*/) || [""])[0]);
  verifier("la consigne : les compagnons des places parlent et agissent à chaque réponse, répondent quand on leur parle ; ce que leur joueur écrit pour eux est leur action",
    /LES COMPAGNONS DES PLACES[^\n]*AUCUN JOUEUR NE LES JOUE[^\n]*[àÀ] chaque réponse, fais-les parler ou agir au moins une fois[^\n]*ils répondent/.test(r.ctx));   /* (v532) personne ne les joue */
  /* (v532) Nico : « les PNJ placés dans les slots principaux ne peuvent pas être joués par les joueurs dans le récit ». */
  verifier("(v532) le joueur qui l'a placé ne le joue pas dans le récit", r.mes.includes("Thorin") && !r.mes.includes("Ara") && r.place && !r.heros, JSON.stringify(r.mes));
  const src = lire("ia_master.js");
  verifier("(v532) il est toujours parmi les PNJ présents du récit (il répond aux joueurs)", /async function avecLesPlaces\(e\)/.test(src) && /return avecLesPlaces\(e\);/.test(src));
});
verifier("aucune erreur de page", !erreurs.length, erreurs.join(" | ").slice(0, 300));

await b.close(); serveur.close();
console.log(echecs ? `\n❌ ${echecs} échec(s)` : "\n✅ Tous les contrôles passent.");
process.exit(echecs ? 1 : 0);
