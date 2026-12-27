// v541 — LE GRIMOIRE DES TECHNIQUES.
// Nico : « Dans les paramètres, tu vas me créer un bouton pour accéder au grimoire. Grimoire va être une
// fenêtre où le développeur va créer plein de techniques, que les joueurs pourront utiliser pour leurs
// personnages s'ils n'ont pas envie de les créer eux-mêmes. De plus ces techniques vont servir plus tard à
// être données aux monstres. Tu vas faire deux onglets, un grimoire joueur/monstres et un autre onglet
// Créatures, pour les compétences des créatures ennemies plus tard. Dedans, un système de filtres pour
// afficher / masquer selon les filtres que l'on clique. Par exemple feu et persistance terrain : ça
// n'affichera que les techniques en contenant. Dans la forge, vire la génération de techniques par IA et
// remplace ce bouton par Grimoire : ça ouvrira le grimoire pour choisir une compétence. Les compétences que
// le personnage ne peut pas équiper à cause des caps des caracs ne sont pas affichées. Classer les
// compétences par types d'armes, et dans Magie les différents types de magie. »
//
// Ce banc joue la vraie page (index.html) dans Chromium, avec une base Firestore en mémoire.
// Lancer : node tests_monstres/corrections_v541.mjs
import fs from 'fs';
import http from 'http';
import path from 'path';
import { isDeepStrictEqual } from 'node:util';

const RACINE = process.env.IVALIS_RACINE || '/home/user/Ivalis';
let echecs = 0;
const verifier = (l, c, d = "") => { if (!c) echecs++; console.log(`  ${l.padEnd(84)} ${c ? "OK" : "ÉCHEC"} ${d}`); };
const titre = (t) => console.log("\n" + t);
const section = async (corps) => { try { await corps(); } catch (e) { verifier("la section a pu tourner", false, String(e && e.message || e).slice(0, 200)); } };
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
// Firestore en mémoire : window.__docs { "Col/id": data } ; les écritures et les effacements y sont notés.
const FAUX_FIRESTORE = `
  export const initializeFirestore = () => ({}); export const getFirestore = () => ({});
  export const doc = (_db, ...s) => ({ chemin: s.join("/"), id: s[s.length - 1] });
  export const collection = (_db, ...c) => ({ col: c.join("/") });
  const docs = () => (window.__docs = window.__docs || {});
  const instantane = (chemin) => { const d = docs()[chemin]; return { id: chemin.split("/").pop(), exists: () => !!d, data: () => d ? JSON.parse(JSON.stringify(d)) : undefined }; };
  export const getDoc = async (ref) => instantane(ref.chemin);
  export const getDocs = async (q) => {
    const col = (q && (q.col || (q.a && q.a[0] && q.a[0].col))) || "";
    if (window.__echecLecture && col === window.__echecLecture) throw new Error("hors ligne");
    const liste = Object.keys(docs()).filter(c => c.startsWith(col + "/") && !c.slice(col.length + 1).includes("/")).map(instantane);
    return { docs: liste, empty: !liste.length, size: liste.length, forEach: (f) => liste.forEach(f) };
  };
  export const setDoc = async (ref, data) => { (window.__ecrits = window.__ecrits || []).push({ chemin: ref.chemin, data: JSON.parse(JSON.stringify(data)) }); docs()[ref.chemin] = JSON.parse(JSON.stringify(data)); };
  export const updateDoc = async (ref, data) => { docs()[ref.chemin] = Object.assign(docs()[ref.chemin] || {}, data); };
  export const deleteDoc = async (ref) => { (window.__effaces = window.__effaces || []).push(ref.chemin); delete docs()[ref.chemin]; };
  export const addDoc = async () => ({ id: "n" });
  export const deleteField = () => "x"; export class FieldPath { constructor(...s){this.s=s;} }
  export const arrayUnion = (...v) => v; export const arrayRemove = (...v) => v;
  export const increment = (n) => n; export const serverTimestamp = () => Date.now();
  export const onSnapshot = () => () => {};
  export const query = (...a) => ({ a, col: a[0] && a[0].col });
  export const where = (...a) => ({a}); export const orderBy = (...a) => ({a});
  export const limit = (...a) => ({a}); export const startAfter = (...a) => ({a}); export const documentId = () => "__id__";
  export const writeBatch = () => ({ update(){}, set(){}, delete(){}, commit: async()=>{} });
  export const runTransaction = async (_d, fn) => fn({ get: async()=>({exists:()=>true,data:()=>({})}), update(){}, set(){} });
  export const Timestamp = { now: () => Date.now() };
`;

const { chromium } = await import('/opt/node22/lib/node_modules/playwright/index.mjs');
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1194, height: 834 } });
await p.route('**', r => r.request().url().startsWith(base) ? r.continue() : r.abort());
await p.route('**/firebase-app.js', r => r.fulfill({ contentType: 'text/javascript', headers: {'Access-Control-Allow-Origin':'*'}, body: FAUX_APP }));
await p.route('**/firebase-firestore.js', r => r.fulfill({ contentType: 'text/javascript', headers: {'Access-Control-Allow-Origin':'*'}, body: FAUX_FIRESTORE }));
await p.route('**/firebase-auth.js', r => r.fulfill({ contentType: 'text/javascript', headers: {'Access-Control-Allow-Origin':'*'},
  body: `export const getAuth = () => ({}); export const onAuthStateChanged = () => () => {}; export const signOut = async () => {};
         export const signInWithEmailAndPassword = async () => ({}); export const createUserWithEmailAndPassword = async () => ({});
         export const sendPasswordResetEmail = async () => {}; export const setPersistence = async () => {}; export const browserLocalPersistence = {};
         export const GoogleAuthProvider = class {}; export const signInWithPopup = async () => ({}); export const sendEmailVerification = async () => {};` }));
const erreurs = []; p.on('pageerror', e => erreurs.push(e.message));
await p.goto(base + '/index.html'); await p.waitForTimeout(1800);

// LES EFFETS DU GRIMOIRE DE LA FORGE (Combat_Effets), en petit.
const EFFETS = {
  EFF_ATT_L: { Nom: "Attaque légère", Cout_PT: "2", Modificateur: "DEXTÉRITÉ", Type_Mecanique: "Action/Global", Type_Mecanique_2: "Physique", Valeur: 5, Pourcent_Base: 0, Pourcent_Max: 0, Tours: 0, Effet_Base: "Inflige 5 dégâts physiques." },
  EFF_ATT_MAG: { Nom: "Attaque Magique", Cout_PT: "2", Modificateur: "INTELLIGENCE", Type_Mecanique: "Action/Global", Type_Mecanique_2: "Magique", Valeur: 5, Pourcent_Base: 0, Pourcent_Max: 0, Tours: 0, Effet_Base: "Inflige 5 dégâts magiques." },
  EFF_SOIN_T: { Nom: "Soin", Cout_PT: "2", Modificateur: "SAGESSE", Type_Mecanique: "Action/Global", Type_Mecanique_2: "Magique", Valeur: 5, Pourcent_Base: 0, Pourcent_Max: 0, Tours: 0, Effet_Base: "Soigne 5 PV." },
  EFF_PERSIST_T: { Nom: "Persistance terrain", Cout_PT: "2", Modificateur: "AUCUN", Type_Mecanique: "Spatial", Type_Mecanique_2: "Aucun", Valeur: 1, Pourcent_Base: 0, Pourcent_Max: 0, Tours: 1, Effet_Base: "Le terrain garde l'effet 1 tour." },
  EFF_TENEBRES_T: { Nom: "Ténèbres", Cout_PT: "2", Modificateur: "INTELLIGENCE", Type_Mecanique: "Action/Global", Type_Mecanique_2: "Magique", Valeur: 5, Pourcent_Base: 0, Pourcent_Max: 0, Tours: 0, Effet_Base: "Les ombres frappent.", Classe: "Nécromancien" },
  "EFF_DUREE+": { Nom: "Durée +", Cout_PT: "5", Modificateur: "AUCUN", Type_Mecanique: "Action/Global", Type_Mecanique_2: "Aucun", Valeur: 1, Pourcent_Base: 0, Pourcent_Max: 0, Tours: 1, Effet_Base: "+1 tour" }
};
const carte = (id, Nom, Arme, actions, autre = {}) => [`Grimoire_Techniques/${id}`, { Nom, Arme, Element: "Aucun", Fatigue: 10, Initiative: 90, Onglet: "joueurs",
  Effets_Compiles: actions.map(a => ({ nom: EFFETS[a.baseEffetId].Nom, desc: `<span style="color:#9333ea">${EFFETS[a.baseEffetId].Effet_Base}</span>`, isMod: false })),
  Composants: { actions: actions.map((a, i) => ({ idInst: "A" + i, count: 1, mods: {}, zoneHexes: [], baseDuree: 0, modsDuree: {}, ...a })) }, ...autre }];
const GRIMOIRE = Object.fromEntries([
  carte("T_LAME", "Lame vive", "Arme légère CAC", [{ baseEffetId: "EFF_ATT_L" }]),
  carte("T_HACHE", "Fendoir", "Arme lourde CAC", [{ baseEffetId: "EFF_ATT_L" }]),
  carte("T_BRASIER", "Brasier durable", "Magie", [{ baseEffetId: "EFF_ATT_MAG", element: "Feu", mods: { EFF_PERSIST_T: 1 } }], { Element: "Feu" }),
  carte("T_FLAMME", "Flammèche", "Magie", [{ baseEffetId: "EFF_ATT_MAG", element: "Feu" }], { Element: "Feu" }),
  carte("T_TEMPETE", "Tempête de feu", "Magie", [{ baseEffetId: "EFF_ATT_MAG", element: "Feu", count: 6 }], { Element: "Feu" }),
  carte("T_GIVRE", "Givre tenace", "Magie", [{ baseEffetId: "EFF_ATT_MAG", element: "Glace", mods: { EFF_PERSIST_T: 1 } }], { Element: "Glace" }),
  carte("T_SOIN", "Main douce", "Magie", [{ baseEffetId: "EFF_SOIN_T" }]),
  carte("T_OMBRE", "Voile d'ombre", "Magie", [{ baseEffetId: "EFF_TENEBRES_T" }]),
  carte("T_MORSURE", "Morsure", "Sans arme / Arme rp", [{ baseEffetId: "EFF_ATT_L" }], { Onglet: "creatures" })
]);

await p.evaluate(({ EFFETS, GRIMOIRE }) => {
  window.jouerSonClic = () => {};
  window.EFFETS_BDD_CACHE = JSON.parse(JSON.stringify(EFFETS));
  window.completerEffetsDeSecours(window.EFFETS_BDD_CACHE);
  window.__docs = { ...JSON.parse(JSON.stringify(GRIMOIRE)) };
  window.__ecrits = []; window.__effaces = [];
}, { EFFETS, GRIMOIRE });

const fenetre = () => p.evaluate(() => {
  const f = document.getElementById("modale-grimoire-techniques");
  if (!f) return null;
  const noms = (racine) => [...racine.querySelectorAll(".gt-technique-nom")].map(n => n.textContent.trim());
  return {
    visible: f.style.display !== "none" && getComputedStyle(f).display !== "none",
    zIndex: Number(getComputedStyle(f).zIndex),
    onglets: [...f.querySelectorAll(".gt-onglet")].map(o => ({ t: o.textContent.trim(), actif: o.classList.contains("actif") })),
    sections: [...f.querySelectorAll(".gt-section")].map(s => ({ titre: s.querySelector("h4").childNodes[0].textContent.trim(),
      sous: [...s.querySelectorAll(".gt-sous-section")].map(ss => ({ titre: ss.querySelector("h5").childNodes[0].textContent.trim(), noms: noms(ss) })), noms: noms(s) })),
    noms: noms(f),
    filtres: [...f.querySelectorAll(".gt-filtre")].map(x => ({ cle: x.dataset.cle, actif: x.classList.contains("actif") })),
    total: (f.querySelector(".gt-erreur") || {}).textContent || "",
    vide: (f.querySelector(".gt-vide") || {}).textContent || "",
    nouvelle: !!f.querySelector('[data-gt="nouvelle"]'),
    texte: f.textContent
  };
});
const clic = (sel) => p.evaluate((sel) => { const e = document.querySelector(sel); if (!e) throw new Error("absent : " + sel); e.click(); }, sel);
const attendre = (ms = 120) => p.waitForTimeout(ms);

// =========================================================================
titre("1. LES PARAMÈTRES : UN BOUTON POUR LE GRIMOIRE");
// =========================================================================
await section(async () => {
  const r = await p.evaluate(() => {
    const cat = (window.GRIMOIRE_PARAMETRES.CATEGORIES || []).find(c => c.entrees.some(e => e[0] === "grimoire"));
    return { cat: cat && cat.id, texte: cat && cat.entrees.find(e => e[0] === "grimoire")[1] };
  });
  verifier("Paramètres › Le monde et ses règles › « Grimoire des techniques »", r.cat === "monde" && r.texte === "Grimoire des techniques", JSON.stringify(r));
  // L'entrée ouvre la fenêtre (comme un clic dans le livre).
  await p.evaluate(() => window.GRIMOIRE_PARAMETRES.CATEGORIES.find(c => c.id === "monde").entrees.find(e => e[0] === "grimoire")[2]());
  await attendre(200);
  const f = await fenetre();
  verifier("l'entrée ouvre la fenêtre du Grimoire", f && f.visible, JSON.stringify(f && f.vide));
  verifier("deux onglets : Joueurs / monstres (ouvert) et Créatures",
    f && JSON.stringify(f.onglets) === JSON.stringify([{ t: "Joueurs / monstres", actif: true }, { t: "Créatures", actif: false }]), JSON.stringify(f && f.onglets));
  verifier("le développeur y a « ＋ Nouvelle technique »", f && f.nouvelle);
});

// =========================================================================
const borne = (cle, val) => p.fill(`[data-borne="${cle}"]`, String(val));
const trier = cle => p.selectOption(".gt-tri select", cle);
titre("v580. LES PLAGES ET LE TRI SUR TOUTES LES ARMES");
await section(async () => {
  verifier("tri initial par arme et éléments en DEV", await p.inputValue(".gt-tri select") === "arme");
  await trier("defaut");
  // Ces cartes sont ajoutées à la vue seulement. Recharger retrouve le jeu de départ.
  await p.evaluate(() => {
    window.EFFETS_BDD_CACHE.TEST_SOIN = { Nom: "Soin", Valeur: "1,5" };
    const ajouter = (Nom, Fatigue, actions) => window.GRIMOIRE_TECHNIQUES.inscrite({
      id: Nom, Nom, Fatigue, Arme: "Magie", Composants: { actions: actions.map(baseEffetId => ({ baseEffetId })) }
    });
    ajouter("Mur", 22, ["EFF_PERSIST_T"]);
    ajouter("Brume", 12, ["EFF_PERSIST_T"]);
    ajouter("Double", 9, ["EFF_ATT_MAG", "EFF_ATT_MAG"]);
    ajouter("Mixte", 2, ["EFF_ATT_MAG", "TEST_SOIN"]);
    ajouter("Remède", 0, ["EFF_SOIN_T"]);
  });
  const noms = async () => (await fenetre()).noms;
  const debut = (await noms()).slice(0, 5);
  verifier("effets seuls en tête, puis dégâts et soins, par fatigue dans chaque groupe",
    debut.join() === "Brume,Mur,Remède,Mixte,Double", debut.join());
  await trier("fatigue");
  verifier("fatigue croissante toutes armes et effets confondus", (await noms()).join() ===
    "Remède,Mixte,Double,Brasier durable,Fendoir,Flammèche,Givre tenace,Lame vive,Main douce,Tempête de feu,Voile d'ombre,Brume,Mur");
  await borne("fatigueMax", 0);
  verifier("zéro est une borne valide", (await noms()).join() === "Remède");
  await borne("fatigueMax", 9);
  await borne("fatigueMin", 2);
  verifier("les deux bornes sont incluses", (await noms()).join() === "Mixte,Double");
  await borne("fatigueMin", 12);
  verifier("intervalle inversé signalé", (await noms()).length === 0 && /minimum dépasse/.test((await fenetre()).total));
  await clic('[data-gt="effacer-filtres"]');
  await trier("degats");
  const attaques = await noms();
  verifier("tri des dégâts, effets sans dégâts conservés en fin de liste",
    attaques.length === 13 && attaques[0] === "Mixte" && attaques[7] === "Double" && attaques[8] === "Tempête de feu");
  await borne("puissanceMin", 10);   // (v669) Dégâts & Soins : une seule plage, deux chiffres
  verifier("deux attaques cumulées, puis une attaque à six crans", (await noms()).join() === "Double,Tempête de feu");
  await clic('.gt-filtre[data-cle="element:Feu"]');
  verifier("les puces se combinent avec les plages", (await noms()).join() === "Tempête de feu");
  await clic('[data-gt="effacer-filtres"]');
  await trier("soins");
  verifier("tri des soins, puis fatigue à montants égaux", (await noms()).slice(0, 3).join() === "Mixte,Remède,Main douce");
  await borne("puissanceMax", 2);
  verifier("soin décimal seul, sans les effets qui ne font ni dégâts ni soin", (await noms()).join() === "Mixte");
  await borne("fatigueMax", 2);
  verifier("les deux plages ensemble, sans perdre le focus", (await noms()).join() === "Mixte"
      && await p.evaluate(() => document.activeElement.dataset.borne === "fatigueMax"));
  await trier("puissance");
  verifier("changer de tri conserve les bornes", (await noms()).join() === "Mixte");
  await clic('[data-gt="effacer-filtres"]');
  const ensemble = await noms();
  verifier("dégâts et soins cumulés, toutes armes mélangées", ensemble.indexOf("Mixte") === 8 && ensemble[9] === "Double");
  await p.evaluate(() => window.GRIMOIRE_TECHNIQUES.recharger());
});

titre("v585. NIVEAU EN FIN DE NOM ET FAMILLES DE MAGIE");
await section(async () => {
  await p.evaluate(() => {
    window.EFFETS_BDD_CACHE.TEST_DIST = { Nom: "Distorsion mentale", Valeur: 4 };
    for (const [Nom, element, baseEffetId] of [["Trait I", "Foudre"], ["Trait II", "Feu"], ["Trait Ⅳ", "Glace"],
            ["Trait IX", "Arcane"], ["Vague XIX", null, "TEST_DIST"], ["I sans rang", null, "EFF_SOIN_T"]]) {
      window.GRIMOIRE_TECHNIQUES.inscrite({ id: Nom, Nom, Fatigue: 7, Arme: "Magie",
        Composants: { actions: [{ element, baseEffetId: baseEffetId || "EFF_ATT_MAG" }] } });
    }
  });
  const filtre = cle => clic(`.gt-filtre[data-cle="${cle}"]`);
  for (const [niveau, nom] of [["I","Trait I"],["II","Trait II"],["IV","Trait Ⅳ"],["IX","Trait IX"],["XIX","Vague XIX"]]) {
    await filtre("niveau:" + niveau);
    verifier("seul le suffixe " + niveau, (await fenetre()).noms.join() === nom);
  }
  await filtre("niveau:sans");
  const sans = (await fenetre()).noms;
  verifier("sans niveau, même si le nom commence par un chiffre", sans.length === 9 && sans.includes("I sans rang"));
  await filtre("magie:soin");
  verifier("le soin et le niveau se combinent", (await fenetre()).noms.length === 2);
  await filtre("niveau:sans");
  await filtre("element:Foudre");
  verifier("Électrique correspond à Foudre", (await fenetre()).noms.join() === "Trait I");
  await filtre("magie:distorsion");
  verifier("la distorsion remplace le filtre électrique", (await fenetre()).noms.join() === "Vague XIX");
  await filtre("arme:Magie");
  verifier("Tous exclut les deux armes physiques", (await fenetre()).noms.length === 12);
  await filtre("arme:Arme lourde CAC");
  verifier("une arme remplace le filtre de magie", (await fenetre()).noms.join() === "Fendoir");
  await clic('[data-gt="effacer-filtres"]');
  await p.evaluate(() => window.GRIMOIRE_TECHNIQUES.recharger());
});

titre("2. CLASSÉES PAR TYPE D'ARME ; DANS MAGIE, PAR TYPE DE MAGIE");
// =========================================================================
await section(async () => {
  await p.selectOption(".gt-tri select", "arme");
  const f = await fenetre();
  const titres = f.sections.map(s => s.titre);
  verifier("les sections suivent l'ordre des armes de la Forge", JSON.stringify(titres) === JSON.stringify(["🗡️ Arme légère", "🪓 Arme lourde", "✨ Magie"]), JSON.stringify(titres));
  const magie = f.sections.find(s => s.titre === "✨ Magie") || { sous: [] };
  const sous = Object.fromEntries(magie.sous.map(s => [s.titre, s.noms]));
  verifier("dans Magie, les éléments d'abord (Feu, Glace), puis les autres sorts", JSON.stringify(magie.sous.map(x => x.titre)) === JSON.stringify(["🔥 Feu", "❄️ Glace", "Soin", "Ténèbres"]), JSON.stringify(magie.sous.map(x => x.titre)));
  verifier("Magie › 🔥 Feu : Brasier durable, Flammèche, Tempête de feu (par nom)",
    JSON.stringify(sous["🔥 Feu"]) === JSON.stringify(["Brasier durable", "Flammèche", "Tempête de feu"]), JSON.stringify(sous));
  verifier("Magie › ❄️ Glace : Givre tenace ; Soin : Main douce ; Ténèbres : Voile d'ombre",
    JSON.stringify(sous["❄️ Glace"]) === '["Givre tenace"]' && JSON.stringify(sous["Soin"]) === '["Main douce"]' && JSON.stringify(sous["Ténèbres"]) === '["Voile d\'ombre"]', JSON.stringify(Object.keys(sous)));
  verifier("la Morsure (onglet Créatures) n'est pas dans cet onglet", !f.noms.includes("Morsure"));
  verifier("le texte des effets s'affiche sans ses balises", /Inflige 5 dégâts magiques\./.test(f.texte) && !/<span/.test(f.texte));
});

// =========================================================================
titre("3. LES FILTRES : FEU + PERSISTANCE TERRAIN N'AFFICHE QUE CE QUI CONTIENT LES DEUX");
// =========================================================================
await section(async () => {
  let f = await fenetre();
  const cles = f.filtres.map(x => x.cle);
  verifier("les quatre armes, les magies et les effets sans les attaques de base",
    ["arme:Magie", "arme:Arme légère CAC", "arme:Arme lourde CAC", "arme:Arme polyvalente", "arme:Arme légère Distance",
     "element:Feu", "element:Glace", "element:Foudre", "element:Arcane", "magie:distorsion", "magie:soin", "effet:Persistance terrain"].every(c => cles.includes(c))
    && !cles.some(c => /^effet:(Attaque|Soin)|^arme:Sans arme/.test(c)), JSON.stringify(cles));
  await clic('.gt-filtre[data-cle="element:Feu"]'); await attendre();
  f = await fenetre();
  verifier("Feu : les trois sorts de feu", JSON.stringify(f.noms) === JSON.stringify(["Brasier durable", "Flammèche", "Tempête de feu"]), JSON.stringify(f.noms));
  await clic('.gt-filtre[data-cle="effet:Persistance terrain"]'); await attendre();
  f = await fenetre();
  verifier("Feu + Persistance terrain : seulement Brasier durable", JSON.stringify(f.noms) === '["Brasier durable"]', JSON.stringify(f.noms));
  verifier("…les deux puces sont cochées ; « 1 technique sur 9 »… de l'onglet", f.filtres.filter(x => x.actif).length === 2 && /^1 technique sur 8$/.test(f.total.trim()), f.total);
  await clic('.gt-filtre[data-cle="element:Feu"]'); await attendre();
  f = await fenetre();
  verifier("décocher Feu : Persistance terrain seule (Brasier, Givre)", JSON.stringify(f.noms) === JSON.stringify(["Brasier durable", "Givre tenace"]), JSON.stringify(f.noms));
  await clic('.gt-filtre[data-cle="arme:Arme légère CAC"]'); await attendre();
  f = await fenetre();
  verifier("Arme légère + Persistance terrain : aucune — un message le dit", f.noms.length === 0 && /Aucune technique ne contient tous ces filtres/.test(f.vide), f.vide);
  await clic('[data-gt="effacer-filtres"]'); await attendre();
  f = await fenetre();
  verifier("« Effacer les filtres » : tout revient", f.noms.length === 8 && f.filtres.every(x => !x.actif), String(f.noms.length));
});

// =========================================================================
titre("4. L'ONGLET CRÉATURES");
// =========================================================================
await section(async () => {
  await clic('.gt-onglet[data-onglet="creatures"]'); await attendre();
  const f = await fenetre();
  verifier("Créatures : la Morsure seule, rangée sous Sans arme", JSON.stringify(f.noms) === '["Morsure"]' && f.sections[0].titre === "✊ Sans arme", JSON.stringify(f.sections.map(s => s.titre)));
  verifier("…l'onglet Créatures est l'onglet actif", f.onglets[1].actif && !f.onglets[0].actif);
});

// =========================================================================
titre("5. LE DÉVELOPPEUR CRÉE, RETOUCHE ET EFFACE (la Forge sans héros)");
// =========================================================================
await section(async () => {
  await clic('[data-gt="nouvelle"]'); await attendre(300);
  let r = await p.evaluate(() => {
    const fs = window.forgeState, forge = document.getElementById("modale-creation-competence");
    window.ouvrirMenuArme();
    const armes = ["btn-arme-legere-cac", "btn-arme-lourde-cac", "btn-arme-polyvalente", "btn-arme-legere-distance"].map(id => document.getElementById(id).style.display);
    document.getElementById("modale-menu-arme").style.display = "none";
    return { visible: forge.style.display === "block", mode: fs.modeGrimoire, bouton: document.getElementById("btn-valider-forge").textContent.trim(),
             armes, perso: fs.idPersonnage, tenebres: fs.effetsBDD.some(e => e.id === "EFF_TENEBRES_T"),
             zForge: Number(getComputedStyle(forge).zIndex), zGrimoire: Number(getComputedStyle(document.getElementById("modale-grimoire-techniques")).zIndex) };
  });
  verifier("« Nouvelle technique » ouvre la Forge, en mode Grimoire, pour l'onglet ouvert (Créatures)", r.visible && r.mode && r.mode.onglet === "creatures" && r.mode.id === null && r.perso === null, JSON.stringify(r.mode));
  verifier("son bouton : « 📖 Inscrire au Grimoire »", r.bouton === "📖 Inscrire au Grimoire", r.bouton);
  verifier("sans héros : les quatre types d'armes physiques sont proposés", r.armes.every(d => d === "block"), JSON.stringify(r.armes));
  verifier("…et les effets de classe aussi (le Grimoire les montre à qui y a droit)", r.tenebres);
  verifier("la Forge passe au-dessus du Grimoire", r.zForge > r.zGrimoire, `${r.zForge} > ${r.zGrimoire}`);
  r = await p.evaluate(() => {
    window.selectionnerArme("Sans arme / Arme rp");
    const fs = window.forgeState, att = fs.effetsBDD.find(e => e.id === "EFF_ATT_L");
    fs.actions = [{ idInst: "ACT_X", baseEffet: att, count: 2, mods: {}, zoneHexes: [], baseDuree: 0, modsDuree: {} }];
    document.getElementById("forge-nom").value = "Griffure";
    window.rafraichirForge();
    return { cap: fs.bilan.cap, fatigue: fs.bilan.fatigue, desactive: document.getElementById("btn-valider-forge").disabled };
  });
  verifier("sans héros, le cap est celui d'une carac à 16 (100)", r.cap === 100, JSON.stringify(r));
  await clic("#btn-valider-forge"); await attendre(300);
  r = await p.evaluate(() => ({ ecrit: window.__ecrits.slice(-1)[0], forge: document.getElementById("modale-creation-competence").style.display,
                                perso: window.__ecrits.filter(e => e.chemin.startsWith("Personnages/")).length, mode: window.forgeState.modeGrimoire }));
  verifier("« Inscrire » écrit dans Grimoire_Techniques, onglet Créatures, jamais chez un héros",
    r.ecrit && /^Grimoire_Techniques\/TECH_/.test(r.ecrit.chemin) && r.ecrit.data.Onglet === "creatures" && r.ecrit.data.Nom === "Griffure" && r.perso === 0, JSON.stringify(r.ecrit && r.ecrit.chemin));
  verifier("…une carte de la Forge (Arme, Fatigue, Composants, Effets_Compiles)", r.ecrit && r.ecrit.data.Arme === "Sans arme / Arme rp" && r.ecrit.data.Fatigue > 0
    && r.ecrit.data.Composants.actions[0].baseEffetId === "EFF_ATT_L" && r.ecrit.data.Composants.actions[0].count === 2 && r.ecrit.data.Effets_Compiles.length === 1);
  verifier("la Forge se referme, son mode Grimoire avec", r.forge === "none" && r.mode === null);
  let f = await fenetre();
  verifier("la nouvelle technique apparaît dans l'onglet Créatures", JSON.stringify(f.noms) === '["Griffure","Morsure"]', JSON.stringify(f.noms));

  // Retoucher : la Forge rouvre la technique, et la réécrit au même endroit.
  await clic('.gt-technique[data-id="T_MORSURE"] [data-gt="modifier"]'); await attendre(300);
  r = await p.evaluate(() => ({ nom: document.getElementById("forge-nom").value, arme: window.forgeState.armePrincipale,
    actions: window.forgeState.actions.map(a => a.baseEffet.id), mode: window.forgeState.modeGrimoire }));
  verifier("« Modifier » rouvre la Forge avec la technique (nom, arme, effets)", r.nom === "Morsure" && r.arme === "Sans arme / Arme rp" && JSON.stringify(r.actions) === '["EFF_ATT_L"]' && r.mode.id === "T_MORSURE", JSON.stringify(r));
  await p.evaluate(() => { document.getElementById("forge-nom").value = "Morsure profonde"; window.rafraichirForge(); });
  await clic("#btn-valider-forge"); await attendre(300);
  r = await p.evaluate(() => ({ ecrit: window.__ecrits.slice(-1)[0] }));
  verifier("…et la réécrit sous le même identifiant, onglet gardé, date de création gardée",
    r.ecrit.chemin === "Grimoire_Techniques/T_MORSURE" && r.ecrit.data.Nom === "Morsure profonde" && r.ecrit.data.Onglet === "creatures" && !!r.ecrit.data.Date_Modification, JSON.stringify(r.ecrit.data.Nom));

  // Effacer : deux temps.
  await clic('.gt-technique[data-id="T_MORSURE"] [data-gt="effacer"]'); await attendre();
  f = await fenetre();
  verifier("« Effacer » demande d'abord confirmation (rien n'est effacé)", /Effacer « Morsure profonde » du Grimoire \?/.test(f.texte) && (await p.evaluate(() => window.__effaces.length)) === 0);
  await clic('.gt-technique[data-id="T_MORSURE"] [data-gt="effacer"][data-ok="1"]'); await attendre(200);
  f = await fenetre();
  verifier("…puis l'efface de la base et de la liste", (await p.evaluate(() => window.__effaces.slice(-1)[0])) === "Grimoire_Techniques/T_MORSURE" && JSON.stringify(f.noms) === '["Griffure"]', JSON.stringify(f.noms));
  await clic('[data-gt="fermer"]'); await attendre();
  verifier("« Fermer » referme le Grimoire", !(await fenetre()).visible);
});

// =========================================================================
titre("6. LA FORGE D'UN HÉROS : LE BOUTON GRIMOIRE REMPLACE L'IA");
// =========================================================================
await section(async () => {
  const r = await p.evaluate(() => ({
    bouton: (document.getElementById("btn-grimoire-forge") || {}).textContent,
    lia: !!document.getElementById("btn-aide-forge") || !!document.getElementById("modale-aide-forge") || typeof window.ouvrirAideForge === "function" || !!window.LIA,
    script: [...document.scripts].some(s => /lia_forge/.test(s.src))
  }));
  verifier("la Forge a un bouton « 📖 Grimoire » à la place de « Aide à la création »", /📖/.test(r.bouton || "") && /Grimoire/.test(r.bouton || "") && !/Aide à la création/.test(r.bouton || ""), r.bouton);
  verifier("plus rien de LIA (bouton, fenêtre, script, fonctions)", !r.lia && !r.script && !fs.existsSync(path.join(RACINE, "lia_forge.js")));
});

const ouvrirForgeHeros = (caracs) => p.evaluate(async (caracs) => {
  const dague = window.fabriquerObjet(window.MODELES_OBJETS.find(m => m.modele === "Dague"), "Commun");
  window.__docs["Personnages/H1"] = { Nom: "Aelis", Race: "Elfe", Classe: "Chasseur de mages", XP: 0, Equip_Main_Droite: dague };
  window.__docs["Caracteristiques/H1"] = caracs;
  document.getElementById("champ-id-personnage").value = "H1";
  window.OUVERTURE_FORGE_EN_COURS = false;
  await window.ouvrirCreationCompetence();
}, caracs);

await section(async () => {
  await ouvrirForgeHeros({ force: 10, dex: 12, con: 10, int: 10, sag: 10, cha: 10 });
  let r = await p.evaluate(() => ({ mode: window.forgeState.modeGrimoire, bouton: document.getElementById("btn-valider-forge").textContent.trim(),
    couts: Object.fromEntries(["T_LAME", "T_BRASIER", "T_TEMPETE", "T_OMBRE", "T_HACHE"].map(id => [id, window.techniquePourLaForge({ id, ...window.__docs["Grimoire_Techniques/" + id] })])) }));
  verifier("la Forge d'un héros n'est pas en mode Grimoire ; son bouton forge", r.mode === null && r.bouton === "✔️ Forger cette compétence", r.bouton);
  verifier("la Tempête de feu dépasse le cap de ce héros (Intelligence 10 : 35)", r.couts.T_TEMPETE.ok === false && r.couts.T_TEMPETE.raison === "cap" && r.couts.T_TEMPETE.cap === 35 && r.couts.T_TEMPETE.fatigue > 35, JSON.stringify(r.couts.T_TEMPETE));
  verifier("…le Brasier durable tient dessous", r.couts.T_BRASIER.ok && r.couts.T_BRASIER.fatigue <= r.couts.T_BRASIER.cap, JSON.stringify(r.couts.T_BRASIER));
  verifier("le Voile d'ombre demande un effet de classe que ce héros n'a pas", r.couts.T_OMBRE.ok === false && r.couts.T_OMBRE.raison === "effet");

  await clic("#btn-grimoire-forge"); await attendre(300);
  let f = await fenetre();
  verifier("tri initial par arme et éléments à la Forge", await p.inputValue(".gt-tri select") === "arme");
  verifier("la sélection d’un héros ne propose pas la copie dans le Grimoire", await p.locator('[data-gt="copier"]').count() === 0);
  verifier("le bouton ouvre le Grimoire, au-dessus de la Forge, sans onglets ni « Nouvelle technique »",
    f.visible && f.onglets.length === 0 && !f.nouvelle && f.zIndex > Number(await p.evaluate(() => getComputedStyle(document.getElementById("modale-creation-competence")).zIndex)), String(f.zIndex));
  verifier("seulement ce que ce héros peut équiper : ni Tempête (cap), ni Voile (classe), ni Fendoir (arme lourde), ni créatures",
    JSON.stringify(f.noms.slice().sort()) === JSON.stringify(["Brasier durable", "Flammèche", "Givre tenace", "Lame vive", "Main douce"]), JSON.stringify(f.noms));
  await clic('.gt-filtre[data-cle="niveau:II"]');
  verifier("le niveau filtre aussi la Forge", !(await fenetre()).noms.length);
  await clic('.gt-filtre[data-cle="niveau:sans"]');
  verifier("la Forge garde ses contraintes en filtrant les techniques sans rang", (await fenetre()).noms.length === 5);
  await clic('[data-gt="effacer-filtres"]');
  const brasier = await p.evaluate(() => (document.querySelector('.gt-technique[data-id="T_BRASIER"] .gt-couts') || {}).textContent || "");
  const attendu = await p.evaluate(() => window.techniquePourLaForge({ ...window.__docs["Grimoire_Techniques/T_BRASIER"] }).fatigue);
  verifier("la fatigue affichée est celle de CE héros", new RegExp(`⚡ ${attendu}\\b`).test(brasier), brasier);
  await clic('.gt-filtre[data-cle="element:Feu"]'); await attendre();
  f = await fenetre();
  verifier("Feu reste classé par nom dans le tri par arme", f.noms.join() === "Brasier durable,Flammèche");
  await trier("fatigue");
  f = await fenetre();
  verifier("Feu, par fatigue croissante du héros", f.noms.join() === "Flammèche,Brasier durable", JSON.stringify(f.noms));
  await borne("fatigueMin", attendu);
  await borne("fatigueMax", attendu);
  verifier("la plage utilise le coût de la Forge, pas celui de l'atelier", (await fenetre()).noms.join() === "Brasier durable");
  await borne("puissanceMax", 5);
  verifier("la Forge cumule élément, fatigue et dégâts", (await fenetre()).noms.join() === "Brasier durable");
  await borne("puissanceMax", 1);
  verifier("la Forge écarte une attaque au-dessus de la plage", !(await fenetre()).noms.length);
  await borne("puissanceMax", "");

  // Choisir : la Forge se remplit, recalculée pour lui.
  await clic('.gt-technique[data-id="T_BRASIER"] [data-gt="choisir"]'); await attendre(300);
  r = await p.evaluate(() => ({ nom: document.getElementById("forge-nom").value, arme: window.forgeState.armePrincipale, bilan: window.forgeState.bilan,
    actions: window.forgeState.actions.map(a => ({ id: a.baseEffet.id, el: a.element, mods: a.mods })),
    grimoire: document.getElementById("modale-grimoire-techniques").style.display, valider: document.getElementById("btn-valider-forge").disabled }));
  verifier("« Choisir » remplit la Forge : nom, arme, effets, élément", r.nom === "Brasier durable" && r.arme === "Magie"
    && r.actions.length === 1 && r.actions[0].id === "EFF_ATT_MAG" && r.actions[0].el === "Feu" && r.actions[0].mods.EFF_PERSIST_T === 1, JSON.stringify(r.actions));
  verifier("…le Grimoire se referme ; la carte tient sous le cap et peut se forger", r.grimoire === "none" && r.bilan.fatigue <= r.bilan.cap && r.valider === false, JSON.stringify(r.bilan));
  verifier("…le bilan de la Forge est celui que le Grimoire annonçait", r.bilan.fatigue === attendu, `${r.bilan.fatigue} / ${attendu}`);

  // Forge déjà garnie : on demande avant de remplacer.
  await clic("#btn-grimoire-forge"); await attendre(300);
  await clic('.gt-technique[data-id="T_LAME"] [data-gt="choisir"]'); await attendre();
  f = await fenetre();
  verifier("une Forge déjà garnie : « Remplacer » ou « Garder » (rien ne change encore)", /La Forge contient déjà des effets/.test(f.texte)
    && (await p.evaluate(() => document.getElementById("forge-nom").value)) === "Brasier durable");
  await clic('.gt-technique[data-id="T_LAME"] [data-gt="choisir"][data-ok="1"]'); await attendre(300);
  r = await p.evaluate(() => ({ nom: document.getElementById("forge-nom").value, arme: window.forgeState.armePrincipale }));
  verifier("…« Remplacer » pose la Lame vive", r.nom === "Lame vive" && r.arme === "Arme légère CAC", JSON.stringify(r));

  // Forger : chez le héros, pas dans le Grimoire.
  const avant = await p.evaluate(() => window.__ecrits.length);
  await clic("#btn-valider-forge"); await attendre(400);
  r = await p.evaluate((avant) => window.__ecrits.slice(avant).map(e => e.chemin), avant);
  verifier("forgée, elle va aux compétences du héros (Personnages/H1/Competences), pas au Grimoire",
    r.some(c => /^Personnages\/H1\/Competences\/COMP_/.test(c)) && !r.some(c => c.startsWith("Grimoire_Techniques/")), JSON.stringify(r));
});

await section(async () => {
  // Un héros plus fort : la Tempête de feu lui devient accessible.
  await ouvrirForgeHeros({ force: 10, dex: 12, con: 10, int: 16, sag: 10, cha: 10 });
  await clic("#btn-grimoire-forge"); await attendre(300);
  const f = await fenetre();
  verifier("Intelligence 16 (cap 100) : la Tempête de feu s'affiche", f.noms.includes("Tempête de feu"), JSON.stringify(f.noms));
  await clic('[data-gt="fermer"]');
  await p.evaluate(() => window.fermerForgeCompetence());
});

// =========================================================================
titre("v586. COPIER UNE TECHNIQUE DANS UNE NOUVELLE FICHE");
await section(async () => {
  const [chemin, modele] = carte("T_DOUBLE", "Brume ardente II", "Magie", [
    { baseEffetId: "EFF_ATT_MAG", element: "Feu", count: 2, mods: { EFF_PERSIST_T: 1 },
      zoneHexes: [{ q: 1, r: 0 }], baseDuree: 1, modsDuree: { EFF_PERSIST_T: 1 } },
    { baseEffetId: "EFF_ATT_MAG", element: "Glace" }
  ], { Element: "Feu", Date_Creation: "2025-01-01", Date_Modification: "2025-01-02" });
  const avant = await p.evaluate(([cle, source]) => {
    window.__docs[cle] = source;
    window.GRIMOIRE_TECHNIQUES.ouvrir();
    return window.__ecrits.length;
  }, [chemin, modele]);
  const copier = '.gt-technique[data-id="T_DOUBLE"] [data-gt="copier"]';
  await p.waitForSelector(copier, { timeout: 3000 });
  verifier("Copier suit Modifier sur chaque fiche", await p.locator('[data-gt="modifier"] + [data-gt="copier"]').count() === (await fenetre()).noms.length);
  await clic(copier);
  const brouillon = await p.evaluate(() => {
    const fs = window.forgeState;
    fs.actions[0].zoneHexes[0].q = 3;
    fs.actions[0].mods.EFF_PERSIST_T = 2;
    fs.actions[0].modsDuree.EFF_PERSIST_T = 2;
    window.fermerForgeCompetence();
    return { nom: document.getElementById("forge-nom").value, arme: fs.armePrincipale,
      mode: fs.modeGrimoire, actions: fs.actions.length, ecrits: window.__ecrits.length };
  });
  verifier("la copie est préremplie, sans identifiant ni date, et son annulation n'écrit rien",
    brouillon.nom === modele.Nom && brouillon.arme === modele.Arme && brouillon.actions === 2 &&
    brouillon.mode.id === null && brouillon.mode.dateCreation === null && brouillon.ecrits === avant);
  await clic(copier);
  await p.fill("#forge-nom", "Brume ardente III");
  await clic("#btn-valider-forge");
  const resultat = await p.evaluate(cle => ({ original: window.__docs[cle], ecrits: window.__ecrits }), chemin);
  const copie = resultat.ecrits[avant];
  verifier("une seule inscription distincte, sans modification de l'original",
    resultat.ecrits.length === avant + 1 && copie.chemin.startsWith("Grimoire_Techniques/TECH_") &&
    isDeepStrictEqual(resultat.original, modele) && copie.data.Date_Creation !== modele.Date_Creation &&
    !copie.data.Date_Modification && copie.data.Nom === "Brume ardente III" && copie.data.Onglet === "joueurs");
  verifier("les deux actions, éléments, quantités, zones, durées et sous-effets sont conservés",
    isDeepStrictEqual(copie.data.Composants, modele.Composants), JSON.stringify(copie.data.Composants));
  await clic('.gt-onglet[data-onglet="creatures"]');
  await clic('[data-gt="copier"]');
  verifier("la copie de créature reste dans son onglet", await p.evaluate(() =>
    window.forgeState.modeGrimoire.onglet === "creatures" && window.forgeState.modeGrimoire.id === null));
  await p.evaluate(() => window.fermerForgeCompetence());
  await clic('[data-gt="fermer"]');
});

titre("7. LA FORGE SE CALCULE COMME AVANT (bilanDesActions)");
// =========================================================================
await section(async () => {
  const r = await p.evaluate(() => {
    const fs = window.forgeState, bdd = fs.effetsBDD;
    Object.assign(fs, { statsPerso: {}, caracs: { int: 12, dex: 14 }, armePrincipale: "Magie", modeGrimoire: null,
      actions: [{ idInst: "A1", baseEffet: bdd.find(e => e.id === "EFF_ATT_MAG"), element: "Feu", count: 3, mods: { EFF_PERSIST_T: 1 }, zoneHexes: [], baseDuree: 1, modsDuree: {} }] });
    window.rafraichirForge();
    const lus = { fatigue: Number(document.getElementById("forge-fatigue-val").innerText), cap: Number(document.getElementById("forge-cap-fatigue").innerText),
                  init: Number(document.getElementById("forge-initiative-val").innerText), pc: document.getElementById("forge-cout-pc").innerText };
    return { lus, bilan: fs.bilan, cap: window.capFatigueDeCarac(12, {}) };
  });
  verifier("l'écran de la Forge montre le bilan calculé (fatigue, cap, initiative)",
    r.lus.fatigue === r.bilan.fatigue && r.lus.cap === r.bilan.cap && r.lus.init === r.bilan.initiative && r.bilan.cap === r.cap && r.lus.fatigue > 0, JSON.stringify(r));
  // (Ce chiffre est celui que donnait la Forge de la v540 pour la même carte : la mise en fonction n'a rien changé.)
  verifier("…la même carte qu'en v540 : 9,5 PC, 47 de fatigue, 53 d'initiative, cap 55", r.lus.pc === "9.5 PC" && r.bilan.fatigue === 47 && r.bilan.initiative === 53 && r.bilan.cap === 55, JSON.stringify(r.lus));
});

// =========================================================================
titre("8. LE CODE ET LES VERSIONS");
// =========================================================================
await section(async () => {
  const html = lire("index.html"), co = lire("competences.js"), gt = lire("grimoire_techniques.js");
  const v = (f) => Number((new RegExp(f.replace(/\./g, "\\.") + "\\?v=(\\d+)").exec(html) || [])[1]);
  verifier("index.html charge grimoire_techniques.js et .css, plus lia_forge.js", v("grimoire_techniques.js") >= 1 && v("grimoire_techniques.css") >= 1 && !/lia_forge/.test(html));
  verifier("les fichiers touchés ont changé de version", v("competences.js") >= 92 && v("grimoire_parametres.js") >= 11 && v("grimoire_fiches.js") >= 37 && v("style.css") >= 167);
  verifier("le Grimoire ne lit et n'efface que Grimoire_Techniques", /const COLLECTION = "Grimoire_Techniques";/.test(gt) && !/setDoc|updateDoc|addDoc/.test(gt));
  verifier("la Forge n'écrit au Grimoire qu'en mode Grimoire", /if \(grimoire\) \{[\s\S]{0,600}setDoc\(doc\(db, "Grimoire_Techniques", idTech\)/.test(co));
  const version = JSON.parse(lire("version.json")).version, trace = Number((/VERSION_IVALIS = (\d+);/.exec(lire("trace_combat.js")) || [])[1]);
  verifier("version 541 ou plus (version.json, trace_combat.js)", version >= 541 && trace >= 541, `${version} / ${trace}`);
});

verifier("aucune erreur de page", erreurs.length === 0, erreurs.slice(0, 3).join(" | "));
await b.close(); serveur.close();
console.log(`\n${echecs === 0 ? "TOUT EST VERT" : echecs + " ÉCHEC(S)"}`);
process.exit(echecs ? 1 : 0);
