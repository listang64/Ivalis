// v537 — LE RP PRIVÉ ET LE MOMENT À PART : la dictée à voix haute ; pas d'escalade de violence (le PNJ recule, puis
// s'en va, la scène se ferme) ; le narrateur du moment à part sait qui est là et qu'on est au camp, en sécurité ; les fils
// invisibles et les souvenirs lus pendant et à la fin. LE VOCAL : une voix qui arrive sans s'entendre est rebranchée.
// Lancer : node tests_monstres/corrections_v537.mjs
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

titre("1. LA DICTÉE À VOIX HAUTE DANS L'ENCART DE LA DISCUSSION PRIVÉE");
await section(async () => {
  const r = await p.evaluate(async () => {
    await window.DISCUSSION.ouvrir({ id: "PNJ_ARA", nom: "Ara", fiche: window.__docs["Monde_PNJ/PNJ_ARA"] });
    const f = document.getElementById("discussion-privee"); f.click();   // au joueur
    await new Promise(r => setTimeout(r, 100));
    const champ = f.querySelector(".saisie-dp"), b = f.querySelector(".dicter-dp");
    champ.value = "Bonjour,";
    let annonce = null; window.addEventListener("ivalis-dictee", (e) => { annonce = e.detail.active; }, { once: true });
    b.click();
    const ecoute = b.classList.contains("ecoute");
    window.__reco[window.__reco.length - 1].dire("je voulais te parler de la chasse");
    const texte = champ.value;
    b.click();
    return { bouton: !!b, svg: !!b.querySelector("svg"), ecoute, annonce, texte, arrete: !b.classList.contains("ecoute") && !window.DICTEE_PLUME.enCours() };
  });
  verifier("un bouton « Parler » (une tête qui parle) dans l'encart du joueur, à côté de « Dire »", r.bouton && r.svg, JSON.stringify(r));
  verifier("touché : il écoute, le micro du vocal se ferme (« ivalis-dictee »), ce qui est dit s'ajoute à ce qui est écrit", r.ecoute && r.annonce === true && r.texte === "Bonjour, je voulais te parler de la chasse", JSON.stringify(r));
  verifier("…touché de nouveau : il s'arrête", r.arrete, JSON.stringify(r));
});

titre("2. PAS D'ESCALADE DE VIOLENCE : LE PNJ RECULE, PUIS S'EN VA");
await section(async () => {
  const D = await p.evaluate(() => ({ v: ["Je la frappe au visage.", "Je sors mon épée et la pointe sur elle.", "Je la menace de mort.", "Je lui souris."].map(t => window.DISCUSSION.estViolent(t)),
    regle: /PAS D'ESCALADE DE VIOLENCE/.test(window.DISCUSSION.promptPnj({ nomPnj: "Ara", heros: window.PERSOS_JOUEURS_PARTIE[0], fiche: {}, lignes: [] }, { souvenirs: [] })) }));
  verifier("les gestes violents reconnus (frapper, sortir une arme, menacer), pas un sourire", JSON.stringify(D.v) === "[true,true,true,false]", JSON.stringify(D.v));
  verifier("la règle dans ce que lit le PNJ : jamais de violence en retour, il recule, puis s'en va", D.regle);
  const r = await p.evaluate(async () => {
    const f = document.getElementById("discussion-privee"), dire = async (t) => { f.click(); await new Promise(r => setTimeout(r, 60)); const c = f.querySelector(".saisie-dp"); c.value = t; f.querySelector(".encart-dp.pj").requestSubmit(); await new Promise(r => setTimeout(r, 400)); };
    await dire("Je la frappe au visage.");
    const apres1 = [f.dataset.tour, JSON.stringify(window.__ia[window.__ia.length - 1].contents).includes("tu recules et tu le mets en garde")];
    await dire("Je la gifle encore plus fort.");
    const apres2 = [f.dataset.tour, JSON.stringify(window.__ia[window.__ia.length - 1].contents).includes("tu t'en vas sur-le-champ")];
    f.click(); await new Promise(r => setTimeout(r, 300));
    return { apres1, apres2, fermee: !document.getElementById("discussion-privee") };
  });
  verifier("une première violence : il recule et met en garde (la discussion continue)", r.apres1[0] === "pnj" && r.apres1[1], JSON.stringify(r));
  verifier("une deuxième : il s'en va, la discussion se ferme (même si l'IA ne l'a pas décidé)", r.apres2[0] === "parti" && r.apres2[1] && r.fermee, JSON.stringify(r));
});

titre("3. LE MOMENT À PART : LE NARRATEUR SAIT QUI EST LÀ ET QU'ON EST AU CAMP, EN SÉCURITÉ");
await section(async () => {
  const r = await p.evaluate(async () => {
    window.__analyses = []; window.DISCUSSION.analyser = async (p, id, x) => { window.__analyses.push([id, x.lignes.length, x.lignes.filter(l => l.qui === "pj").length]); return null; };
    window.__commence = await window.RP_PRIVE.commencer({ idPnj: "PNJ_ARA", nomPnj: "Ara", fiche: window.__docs["Monde_PNJ/PNJ_ARA"], heros: window.PERSOS_JOUEURS_PARTIE[0], lignes: [] }).catch(e => "erreur " + e.message);
    await new Promise(r => setTimeout(r, 1500));
    const s = window.RP_PRIVE.scene();
    if (!s) return { prompt: "pas de scène : " + window.__commence + " / partie " + window.ID_PARTIE_COURANTE, messages: 0 };
    return { prompt: window.RP_PRIVE.promptMJ(s, { souvenirs: [] }), messages: s.messages.length };
  });
  verifier("qui est là : seulement Lyra (une femme, accordée au féminin, Humain, Rôdeur) et Ara (chasseuse, Elfe)", /QUI EST LÀ : SEULEMENT DEUX PERSONNES/.test(r.prompt) && /Lyra : une femme \(accorde au féminin : elle\), Humain, R[ôo]deu/.test(r.prompt) && /Ara, chasseuse \(Elfe\)/.test(r.prompt), r.prompt.slice(0, 700));
  verifier("où : DANS LE CAMP DU CLAN NOMADE (Le désert d'Etheria), EN SÉCURITÉ ; le récit d'avant n'est que du passé", /OÙ : DANS LE CAMP DU CLAN NOMADE \(Le désert d'Etheria\), EN SÉCURITÉ/.test(r.prompt) && /est du passé : maintenant, ils sont au camp/.test(r.prompt), "");
  verifier("…et la règle : pas d'escalade, il s'enfuit plutôt ; s'il s'en va, [FIN]", /PAS D'ESCALADE DE VIOLENCE/.test(r.prompt) && /\[FIN\]/.test(r.prompt));
});

titre("4. LE MOMENT À PART : LA DICTÉE ; LES FILS ET LES SOUVENIRS ÉVOLUENT PENDANT ET À LA FIN ; LA VIOLENCE LE FERME");
await section(async () => {
  const r = await p.evaluate(async () => {
    const pg = () => document.getElementById("grimoire-prive-d");
    const b = pg().querySelector(".dicter-prive");
    const champ = pg().querySelector(".texte-prive");
    b.click(); window.__reco[window.__reco.length - 1].dire("Je m'assois près d'elle");
    const dicte = pg().querySelector(".texte-prive").value; window.DICTEE_PLUME.arreter();
    for (let i = 0; i < 6; i++) await window.RP_PRIVE.envoyer("Je lui parle de la chasse, numéro " + i + ".");
    const pendant = window.__analyses.slice();
    await window.RP_PRIVE.envoyer("Je la frappe.");
    const avertie = !window.RP_PRIVE.scene().fini;
    await window.RP_PRIVE.envoyer("Je dégaine ma dague et la menace.");
    const s = window.RP_PRIVE.scene();
    const fin = { fini: s.fini, note: (pg().querySelector(".fin-prive") || {}).textContent || "", champ: pg().querySelector(".texte-prive").disabled };
    const refus = await window.RP_PRIVE.envoyer("Je la suis.");
    const apresFin = window.RP_PRIVE.scene().messages.length === s.messages.length;
    window.CAMP_SCENE && (window.CAMP_SCENE.ouvrir = () => {});
    await window.RP_PRIVE.finir(); await new Promise(r => setTimeout(r, 200));
    return { bouton: !!b, dicte, pendant, avertie, fin, apresFin, toutes: window.__analyses };
  });
  verifier("un bouton « Parler » dans l'encart du moment à part ; la dictée remplit le champ", r.bouton && r.dicte === "Je m'assois près d'elle", JSON.stringify(r).slice(0, 200));
  verifier("pendant la scène : les fils invisibles lisent les 6 premières répliques (rien ne se perd si l'on part sans « Revenir au camp »)", r.pendant.length === 1 && r.pendant[0][2] === 6, JSON.stringify(r.pendant));
  verifier("une violence : il met en garde ; la deuxième : il s'enfuit, la scène se ferme (le champ fermé, un mot le dit)", r.avertie && r.fin.fini && /est parti/.test(r.fin.note) && r.fin.champ && r.apresFin, JSON.stringify(r.fin));
  verifier("…à la fin : le reste de la scène est lu (souvenirs et liens), sans relire le début", r.toutes.length === 2 && r.toutes[1][2] === 2, JSON.stringify(r.toutes));
});

titre("5. LE VOCAL : UNE VOIX QUI ARRIVE SANS S'ENTENDRE EST REBRANCHÉE, PUIS LA LIAISON REFAITE");
await section(async () => {
  const v = lire("vocal.js");
  verifier("la lecture en pause relancée ; la piste arrêtée : liaison refaite", /if \(pair\.audio && pair\.audio\.paused\) pair\.audio\.play\(\)/.test(v) && /piste\.readyState === "ended"\) \{ refaire\(id, pair/.test(v));
  verifier("l'énergie sonore reçue (statistiques) sans rien d'entendu par la page : le son rebranché, puis la liaison refaite", /totalAudioEnergy/.test(v) && /rebrancherSon\(pair, "sa voix arrive mais ne s'entend plus"\)/.test(v) && /refaire\(id, pair, "sa voix arrive mais ne s'entend plus, même rebranchée"\)/.test(v) && /pair\.niveauMax = Math\.max\(pair\.niveauMax \|\| 0, n\)/.test(v));
});
verifier("aucune erreur de page", !erreurs.length, erreurs.join(" | ").slice(0, 300));
await b.close(); serveur.close();
console.log(echecs ? `\n❌ ${echecs} échec(s)` : "\n✅ Tous les contrôles passent.");
process.exit(echecs ? 1 : 0);
