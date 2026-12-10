// v567 — LES SOUVENIRS DU MOMENT À PART, ET DES RETOUCHES.
//   · un souvenir à la première personne que l'IA range chez celui dont il parle revient à celui qui dit « je » ;
//   · le marque-page du récit : une légère ombre portée côté droit ; les deux flèches du bas plus écartées ;
//   · le halo blanc des boutons du camp ; Paramètres grisé tant qu'aucune partie n'est chargée ;
//   · Personnages : plus de fondu en bas des avatars, le fleuron centré ; le compteur du Grimoire des techniques ;
//   · la pose « se laver le visage » devient « s'étirer » ; les blessures : une seule chance de mourir (le 50).
// Lancer : node tests_monstres/corrections_v567.mjs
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

// =========================================================================
titre("1. LA PAGE PRINCIPALE : PARAMÈTRES GRISÉ TANT QU'AUCUNE PARTIE N'EST CHARGÉE");
// Nico : « dans la page principale, faire griser le bouton Paramètres tant qu'une partie n'est pas chargée ».
await section(async () => {
  const r = await p.evaluate(async () => {
    const b = document.querySelector("#grimoire-btn-parametres");
    let ouvert = 0; const avant = window.GRIMOIRE_PARAMETRES && window.GRIMOIRE_PARAMETRES.ouvrir;
    if (window.GRIMOIRE_PARAMETRES) window.GRIMOIRE_PARAMETRES.ouvrir = () => { ouvert++; };
    b && b.click(); b && b.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    await new Promise(r => setTimeout(r, 200));
    if (window.GRIMOIRE_PARAMETRES) window.GRIMOIRE_PARAMETRES.ouvrir = avant;
    const st = b ? getComputedStyle(b) : {};
    return { existe: !!b, desactive: !!(b && b.disabled), eteinte: !!(b && b.classList.contains("eteinte")), opacite: Number(st.opacity), filtre: st.filter, ouvert,
             autres: ["nouvelle", "charger", "compte", "quitter"].map(a => { const x = document.querySelector("#grimoire-btn-" + a); return x ? !x.disabled : null; }) };
  });
  verifier("sans partie : Paramètres désactivé et grisé (opacité, niveaux de gris)", r.existe && r.desactive && r.eteinte && r.opacite < 0.6 && /grayscale/.test(r.filtre), JSON.stringify(r));
  verifier("…le toucher n'ouvre pas les Paramètres", r.ouvert === 0, String(r.ouvert));
  verifier("…les autres entrées restent actives (Nouvelle partie, Charger, Compte, Quitter)", r.autres.every(x => x === true), JSON.stringify(r.autres));
});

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

await p.waitForTimeout(400);
await section(async () => {
  const r = await p.evaluate(() => { const b = document.querySelector("#grimoire-btn-parametres"); return b ? { desactive: b.disabled, eteinte: b.classList.contains("eteinte") } : null; });
  verifier("une partie chargée : Paramètres redevient actif", !!r && !r.desactive && !r.eteinte, JSON.stringify(r));
});

// =========================================================================
titre("2. LE MOMENT À PART : LE SOUVENIR VA À CELUI QUI DIT « JE »");
// Nico : « Hera a avoué ses sentiments à un autre personnage. Dans les fils invisibles de Hera : “Hera m'as avoué ses sentiments
// romantiques, mais j'ai dû lui rappeler que mon âge et mon rôle m'interdisaient de répondre à ses avances.” Ça devrait
// plutôt être marqué dans les souvenirs de l'autre personnage. »
await section(async () => {
  const r = await p.evaluate(async () => {
    const P1 = "Systeme_Parties/P1";
    window.__docs[`${P1}/Ames/H1`] = { id: "H1", type: "heros", nom: "Héra", psyche: {}, statut: "vivant" };
    window.__docs[`${P1}/Ames/PNJ_EU`] = { id: "PNJ_EU", type: "pnj", nom: "Euphrène", psyche: {}, statut: "vivant" };
    window.__docs[`${P1}/Ames/PNJ_DOR`] = { id: "PNJ_DOR", type: "pnj", nom: "Doros", psyche: {}, statut: "vivant" };
    const heros = { idPersonnage: "H1", idJoueur: "J1", prenom: "Héra", genre: "Femme", race: "Humain", classe: "Rôdeur", statut: "Vivant" };
    let rendu = null, prompts = [];
    window.fetchGemini = async (role, corps) => {
      prompts.push(corps);
      return { ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ functionCall: { name: "noterScene", args: rendu } }] } }] }) };
    };
    const souvenirs = () => Object.entries(window.__docs).filter(([k, v]) => k.startsWith(`${P1}/Souvenirs/`) && v).map(([, v]) => v);
    const vider = () => Object.keys(window.__docs).filter(k => k.startsWith(`${P1}/Souvenirs/`)).forEach(k => delete window.__docs[k]);
    const scene = (pnjs, n) => ({ idPartie: "P1", idMessage: "m567_" + n, pnjs: pnjs.map(([id, nom]) => ({ id, fiche: { Nom_PNJ: nom } })), heros: [heros],
      texteJoueurs: "(Une discussion EN PRIVÉ.)", texteMJ: "Héra : Je t'aime.\nEuphrène : Je ne peux pas." });
    const AVEU = "Héra m'a avoué ses sentiments romantiques, mais j'ai dû lui rappeler que mon âge et mon rôle m'interdisaient de répondre à ses avances.";
    // 1. Le cas de Nico : l'IA range la phrase d'Euphrène chez Héra.
    vider(); rendu = { evenements: [], souvenirs: [{ nom: "Héra", texte: AVEU, a_propos_de: ["Euphrène"], importance: 2 }] };
    await window.SOCIAL.tourSocial(scene([["PNJ_EU", "Euphrène"]], 1));
    const cas1 = souvenirs().map(s => ({ ame: s.ame, sujets: s.sujets, aveu: s.texte === AVEU }));
    // 2. Un souvenir bien rangé reste où il est.
    vider(); rendu = { evenements: [], souvenirs: [{ nom: "Euphrène", texte: "Héra est venue me parler, seule à seule.", a_propos_de: ["Héra"] }] };
    await window.SOCIAL.tourSocial(scene([["PNJ_EU", "Euphrène"]], 2));
    const cas2 = souvenirs().map(s => s.ame);
    // 3. Une phrase de Héra à la première personne, qui ne la nomme pas : rien ne change (elle reste à Héra).
    vider(); rendu = { evenements: [], souvenirs: [{ nom: "Héra", texte: "J'ai avoué mes sentiments à Euphrène ; elle m'a repoussée.", a_propos_de: ["Euphrène"] }] };
    await window.SOCIAL.tourSocial(scene([["PNJ_EU", "Euphrène"]], 3));
    const cas3 = souvenirs().map(s => s.ame);
    // 4. Deux PNJ présents, aucun nommé : on ne sait pas qui dit « je » — la phrase n'est pas gardée.
    vider(); rendu = { evenements: [], souvenirs: [{ nom: "Héra", texte: AVEU.replace("Héra m'a", "Héra m'a"), a_propos_de: [] }] };
    await window.SOCIAL.tourSocial(scene([["PNJ_EU", "Euphrène"], ["PNJ_DOR", "Doros"]], 4));
    const cas4 = souvenirs().map(s => s.ame);
    // 5. Deux PNJ présents, la phrase en nomme un : elle va à l'autre.
    vider(); rendu = { evenements: [], souvenirs: [{ nom: "Doros", texte: "Doros m'a vu repousser Héra.", a_propos_de: ["Doros"] }] };
    await window.SOCIAL.tourSocial(scene([["PNJ_EU", "Euphrène"], ["PNJ_DOR", "Doros"]], 5));
    const cas5 = souvenirs().map(s => s.ame);
    const consigne = prompts.some(c => /celui qui SE SOUVIENT/.test(c) && /Celui qui se souvient : celui qui dit « je »/.test(c));
    return { cas1, cas2, cas3, cas4, cas5, consigne };
  });
  verifier("l'aveu rangé chez Héra revient à Euphrène (celle qui dit « je »), plus rien chez Héra", r.cas1.length === 1 && r.cas1[0].ame === "PNJ_EU" && r.cas1[0].aveu, JSON.stringify(r.cas1));
  verifier("…et il parle de Héra (ses sujets), pas d'Euphrène elle-même", r.cas1[0] && r.cas1[0].sujets.includes("H1") && !r.cas1[0].sujets.includes("PNJ_EU"), JSON.stringify(r.cas1));
  verifier("un souvenir bien rangé ne bouge pas", JSON.stringify(r.cas2) === '["PNJ_EU"]', JSON.stringify(r.cas2));
  verifier("une phrase à la première personne qui ne nomme pas son porteur reste à lui", JSON.stringify(r.cas3) === '["H1"]', JSON.stringify(r.cas3));
  verifier("deux PNJ présents et aucun nommé : la phrase n'est donnée à personne", r.cas4.length === 0, JSON.stringify(r.cas4));
  verifier("deux PNJ présents, la phrase nomme l'un : elle va à l'autre", JSON.stringify(r.cas5) === '["PNJ_EU"]', JSON.stringify(r.cas5));
  verifier("la consigne de MIA_SOCIAL dit que « nom » est celui qui se souvient (le « je »)", r.consigne);
});

// =========================================================================
titre("3. LE MARQUE-PAGE, LES FLÈCHES, LES BOUTONS DU CAMP, LES PERSONNAGES");
await section(async () => {
  const rc = lire("grimoire_recit.css"), cs = lire("camp_scene.css"), gc = lire("grimoire.css");
  const ruban = (rc.match(/\.ruban-image \{[\s\S]*?\}/) || [""])[0];
  verifier("le marque-page : une seconde ombre portée, légère, vers la droite (sur la page)", (ruban.match(/drop-shadow\(/g) || []).length === 2 && /drop-shadow\(calc\(var\(--u\) \* 0\.9\) calc\(var\(--u\) \* 0\.15\) calc\(var\(--u\) \* 0\.9\) rgba\(40, 20, 5, 0\.38\)\)/.test(ruban), ruban.slice(-200));
  verifier("les deux flèches du bas plus écartées (1,4 → 4)", /\.fleches-recit \{[^}]*gap: calc\(var\(--u\) \* 4\)/.test(rc));
  verifier("les boutons du camp : un halo blanc qui suit leurs pixels", /\.bouton-camp\.image-bouton-camp img \{ filter: drop-shadow\(0 0 1\.5px rgba\(255, 255, 255, 0\.9\)\) drop-shadow\(0 0 5px rgba\(255, 255, 255, 0\.5\)\); \}/.test(cs));
  verifier("Personnages : plus de fondu en bas des avatars", /\.portrait-clan img \{ -webkit-mask-image: none; mask-image: none; \}/.test(gc));
  verifier("…le fleuron sous « Les membres du clan » centré", /\.page-membres-gauche > \.fleuron \{[^}]*margin-left: auto; margin-right: auto;/.test(gc));
  // Dans la page : le style calculé des boutons du camp et des avatars du clan.
  const r = await p.evaluate(() => {
    const st = document.createElement("style"); document.head.appendChild(st);
    const zone = document.createElement("div"); zone.innerHTML = `<div class="barre-camp"><button class="bouton-camp image-bouton-camp"><img alt=""></button></div>
      <div class="contenu-page page-membres-gauche" style="display:flex;flex-direction:column;width:400px"><svg class="fleuron" viewBox="0 0 200 24"></svg>
      <ul class="liste-clan"><li class="membre-clan"><button class="portrait-clan"><img alt=""></button></li></ul></div>`;
    document.body.appendChild(zone);
    const res = { halo: getComputedStyle(zone.querySelector(".image-bouton-camp img")).filter, masque: getComputedStyle(zone.querySelector(".portrait-clan img")).maskImage || getComputedStyle(zone.querySelector(".portrait-clan img")).webkitMaskImage,
                  fleuron: (() => { const f = zone.querySelector(".fleuron").getBoundingClientRect(), c = zone.querySelector(".page-membres-gauche").getBoundingClientRect(); return Math.abs((f.left + f.width / 2) - (c.left + c.width / 2)); })() };
    zone.remove(); return res;
  });
  verifier("…dans la page : le halo blanc des boutons du camp", /drop-shadow/.test(r.halo) && /255, 255, 255/.test(r.halo), r.halo);
  verifier("…dans la page : l'avatar du clan sans masque", r.masque === "none", r.masque);
  verifier("…dans la page : le fleuron au milieu de la page (écart < 2 px)", r.fleuron < 2, String(r.fleuron));
});

// =========================================================================
titre("4. LE GRIMOIRE DES TECHNIQUES : LE COMPTEUR EN HAUT");
// Nico : « dans le grimoire des techniques, rajoute en haut un compteur pour indiquer le nombre de techniques créées ».
await section(async () => {
  const r = await p.evaluate(async () => {
    const carte = (Nom, Onglet) => ({ Nom, Arme: "Épée", Element: "Aucun", Fatigue: 10, Initiative: 90, Onglet, Effets_Compiles: [], Composants: { actions: [] } });
    Object.keys(window.__docs).filter(k => k.startsWith("Grimoire_Techniques/")).forEach(k => delete window.__docs[k]);
    Object.assign(window.__docs, { "Grimoire_Techniques/t1": carte("Taille", "joueurs"), "Grimoire_Techniques/t2": carte("Estoc", "joueurs"), "Grimoire_Techniques/t3": carte("Griffe", "creatures") });
    window.GRIMOIRE_TECHNIQUES.ouvrir({ mode: "atelier" });
    await new Promise(r => setTimeout(r, 600));
    const f = document.getElementById("modale-grimoire-techniques");
    const entete = f && f.querySelector(".forge-grimoire-entete");
    const c = entete && entete.querySelector(".gt-compteur");
    const ordre = entete ? [...entete.children].map(x => x.tagName.toLowerCase() + (x.className ? "." + x.className.split(" ")[0] : "")) : [];
    // Une technique de plus : le compteur suit.
    window.__docs["Grimoire_Techniques/t4"] = carte("Parade", "joueurs");
    await window.GRIMOIRE_TECHNIQUES.recharger(); await new Promise(r => setTimeout(r, 200));
    const apres = (f.querySelector(".gt-compteur") || {}).textContent;
    window.GRIMOIRE_TECHNIQUES.fermer();
    Object.keys(window.__docs).filter(k => k.startsWith("Grimoire_Techniques/")).forEach(k => delete window.__docs[k]);
    return { texte: c && c.textContent, ordre, apres };
  });
  verifier("en haut, dans l'en-tête : « 3 techniques créées » (tous onglets)", r.texte === "3 techniques créées", JSON.stringify(r));
  verifier("…entre le titre et Fermer", r.ordre[0] === "h3" && r.ordre[1] === "span.gt-compteur" && /button/.test(r.ordre[2] || ""), JSON.stringify(r.ordre));
  verifier("…une technique de plus : « 4 techniques créées »", r.apres === "4 techniques créées", r.apres);
});

// =========================================================================
titre("5. L'AVATAR DE CAMP : « S'ÉTIRER » AU LIEU DE « SE LAVER LE VISAGE »");
await section(async () => {
  verifier("plus de « se laver le visage » dans les poses du camp", !CP.POSES_CAMP.some(x => /laver le visage/.test(x)), "");
  verifier("…« s'étirer, les bras levés au-dessus de la tête » à sa place", CP.POSES_CAMP.includes("s'étirer, les bras levés au-dessus de la tête"));
  verifier("…toujours aucune pose en double", new Set(CP.POSES_CAMP).size === CP.POSES_CAMP.length, String(CP.POSES_CAMP.length));
});

// =========================================================================
titre("6. LES BLESSURES : UNE SEULE CHANCE DE MOURIR");
// Nico : « dans les blessures possibles, mets qu'une seule chance de mourir et mets les chances ainsi enlevées dans : Égratignure, n'a rien ».
await section(async () => {
  const w = { modPourTalents: () => 0, talentsDuPerso: () => ({}) };
  new Function("window", lire("blessures.js"))(w);
  const parFace = Array.from({ length: 50 }, (_, i) => w.blessuresDuScore(i + 1).map(b => b.id));
  const compte = (id) => parFace.filter(l => l.includes(id)).length;
  verifier("la Mort : une seule face sur 50 (le 50)", compte("BLE_MORT") === 1 && parFace[49].join() === "BLE_MORT", String(compte("BLE_MORT")));
  verifier("l'Égratignure (n'a rien) reprend les quatre faces : 1 et 46 à 49 (5 sur 50)", compte("BLE_EGRATIGNURE") === 5 && [1, 46, 47, 48, 49].every(f => parFace[f - 1].join() === "BLE_EGRATIGNURE"), String(compte("BLE_EGRATIGNURE")));
  verifier("les autres blessures gardent leurs faces (45 l'Agonie surmontée, 2-5 la Petite plaie)", parFace[44].join() === "BLE_AGONIE_SURMONTEE" && [2, 3, 4, 5].every(f => parFace[f - 1].join() === "BLE_PETITE_PLAIE_OUVERTE"));
  verifier("chaque face de 1 à 50 tombe sur au moins une blessure", parFace.every(l => l.length >= 1));
  const de = (face) => () => (face - 1) / 50 + 0.001;
  const heros = { idPersonnage: "H", caracs: { con: 10 }, blessures: [] };
  verifier("au jet : 47 → Égratignure (rien à inscrire), 50 → Mort", w.tirerBlessures(heros, de(47)).tirages[0].id === "BLE_EGRATIGNURE" && w.entreeBlessure("BLE_EGRATIGNURE") === null
           && w.tirerBlessures(heros, de(50)).tirages[0].id === "BLE_MORT");
  verifier("…un 50 avec 3 de retraits (CON) tombe sur le 47 : Égratignure", w.tirerBlessures(heros, de(50), { modCon: 3, chanceux: 0, veinard: 0, total: 3 }).tirages[0].id === "BLE_EGRATIGNURE");
});

// =========================================================================
titre("7. LE CODE");
await section(async () => {
  const ix = lire("index.html");
  verifier("version 567", JSON.parse(lire("version.json")).version >= 567 && +(lire("trace_combat.js").match(/VERSION_IVALIS = (\d+)/) || [])[1] >= 567);
  verifier("les fichiers touchés ont monté de version", [["grimoire.js", 62], ["grimoire.css", 45], ["social.js", 25], ["blessures.js", 6], ["grimoire_techniques.js", 5], ["grimoire_techniques.css", 4],
    ["camp_scene.css", 16], ["grimoire_recit.css", 37], ["grimoire_parametres.js", 15]].every(([f, v]) => +(ix.match(new RegExp(f.replace(".", "\\.") + "\\?v=(\\d+)")) || [])[1] >= v));
  const importeurs = ["conseil", "recrutement", "retour_camp", "camp_avatars", "camp", "camp_scene", "tache_en_cours", "deplacement_camp", "remise_monde", "expedition"];
  verifier("camp_pur.js?v=35 chez tous ses importeurs", importeurs.every(f => /camp_pur\.js\?v=(\d+)/.test(lire(f + ".js")) && +lire(f + ".js").match(/camp_pur\.js\?v=(\d+)/)[1] >= 35));
});
verifier("aucune erreur JavaScript", !erreurs.length, erreurs.slice(0, 3).join(" | "));

await b.close(); serveur.close();
console.log(echecs ? `\n${echecs} CONTRÔLE(S) EN ÉCHEC` : "\nTOUS LES CONTRÔLES PASSENT");
process.exit(echecs ? 1 : 0);
