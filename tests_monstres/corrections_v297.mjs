// v297 — LE GRIMOIRE : L'ACCUEIL DEVIENT UN VIEUX LIVRE (StPageFlip).
//
// Nico : « tout le jeu aura comme interface un vieux grimoire » ; d'abord
// l'accueil : la couverture sur la table, le livre qui s'ouvre sans zoom,
// le titre à gauche, le journal du joueur à droite (Nouvelle partie, Charger
// partie, Compte), une double page par chapitre, tourner en arrière pour
// revenir, puis l'ancienne interface. Sur la VRAIE page (banc), les portes
// du jeu remplacées par des témoins. Se charge sur l'ancien code : il y
// échoue, sans planter.
import fs from 'fs';
import http from 'http';
import path from 'path';

const RACINE = process.env.IVALIS_RACINE || '/home/user/Ivalis';
let echecs = 0;
const verifier = (l, c, d = "") => { if (!c) echecs++; console.log(`  ${l.padEnd(78)} ${c ? "OK" : "ÉCHEC"} ${d}`); };
const lire = (f) => { try { return fs.readFileSync(path.join(RACINE, f), 'utf-8'); } catch (e) { return ""; } };
const TYPES = { '.svg': 'image/svg+xml', '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json' };
const serveur = http.createServer((req, res) => {
  const chemin = path.join(RACINE, decodeURIComponent(req.url.split('?')[0]));
  if (!chemin.startsWith(RACINE) || !fs.existsSync(chemin) || fs.statSync(chemin).isDirectory()) { res.writeHead(404); res.end('non trouvé'); return; }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(chemin)] || 'text/plain' }); res.end(fs.readFileSync(chemin));
});
await new Promise(r => serveur.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${serveur.address().port}`;
const FAUX_APP = `export const initializeApp = () => ({}); export const getApp = () => ({}); export const BANC_IVALIS = true;`;
const FAUX_FIRESTORE = `
  export const initializeFirestore = () => ({}); export const getFirestore = () => ({});
  export const doc = (_db, ...c) => ({ chemin: c.join("/") }); export const collection = (_db, ...c) => ({ col: c.join("/") });
  export const getDoc = async (r) => ({ exists: () => false, data: () => ({}) });
  export const query = (c) => c; export const where = () => ({}); export const orderBy = () => ({}); export const limit = () => ({});
  export const getDocs = async () => ({ forEach() {}, docs: [], empty: true, size: 0 });
  export const setDoc = async () => {}; export const updateDoc = async (r, d) => { (window.__majs = window.__majs || []).push({ chemin: r.chemin, data: d }); };
  export const deleteDoc = async () => {}; export const addDoc = async (c, d) => { (window.__ajouts = window.__ajouts || []).push({ col: c.col, data: d }); return { id: "m" }; };
  export const onSnapshot = () => () => {}; export const writeBatch = () => ({ set() {}, update() {}, delete() {}, commit: async () => {} });
  export const runTransaction = async () => null; export const increment = (k) => k; export const deleteField = () => null;
  export const arrayUnion = (...v) => v; export const arrayRemove = (...v) => v; export const serverTimestamp = () => Date.now();
  export class FieldPath {} export const Timestamp = { now: () => Date.now() };
`;
const { chromium } = await import('/opt/node22/lib/node_modules/playwright/index.mjs');
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1194, height: 834 } });
await p.route('**', r => r.request().url().startsWith(base) ? r.continue() : r.abort());
// v314 : la couverture de Nico (Cloudinary, hors d'atteinte du banc) : l'ancienne image locale la remplace ici.
await p.route(/IMG_2214_etfv11\.png/, r => r.fulfill({ status: 200, contentType: 'image/webp', body: fs.readFileSync(path.join(RACINE, "images/grimoire/couverture.webp")) }));
await p.route('**/firebase-app.js', r => r.fulfill({ contentType: 'text/javascript', headers: {'Access-Control-Allow-Origin':'*'}, body: FAUX_APP }));
await p.route('**/firebase-firestore.js', r => r.fulfill({ contentType: 'text/javascript', headers: {'Access-Control-Allow-Origin':'*'}, body: FAUX_FIRESTORE }));
const erreurs = []; p.on('pageerror', e => erreurs.push(e.message));
await p.goto(base + '/index.html'); await p.waitForTimeout(1200);
const titre = (t) => console.log("\n" + t);
const section = async (f) => { try { await f(); } catch (e) { verifier("la section a pu tourner", false, String(e && e.message || e).slice(0, 160)); } };
const etat = () => p.evaluate(() => window.grimoireEtat ? window.grimoireEtat() : null);
const attendreQue = async (f, ms = 6000) => { for (let i = 0; i < ms / 100; i++) { if (await f()) return true; await p.waitForTimeout(100); } return false; };
const cliquer = (sel) => p.evaluate((sel) => document.querySelector(sel).click(), sel);
// Les pages bien posées sur le livre dessiné : la zone des pages de l'image (x 251 → 1765, y 62 → 1046 sur 2000 × 1117).
const alignement = () => p.evaluate(() => {
  const fond = document.getElementById("grimoire-scene").getBoundingClientRect();   // (v568) le cadre de l'ancienne image
  const k = fond.width / 2000;
  const g = document.getElementById("grimoire-page-1").getBoundingClientRect(), d = document.getElementById("grimoire-page-2").getBoundingClientRect();
  const attendu = { gauche: fond.left + 251 * k, dos: fond.left + 1008 * k, droite: fond.left + 1765 * k, haut: fond.top + 62 * k, bas: fond.top + 1046 * k };
  return { ecart: Math.max(Math.abs(g.left - attendu.gauche), Math.abs(g.right - attendu.dos), Math.abs(d.left - attendu.dos), Math.abs(d.right - attendu.droite), Math.abs(g.top - attendu.haut), Math.abs(g.bottom - attendu.bas)), k };
});

// =========================================================================
titre("1. APRÈS LA CONNEXION : LE GRIMOIRE FERMÉ, SUR LA TABLE");
// =========================================================================
await section(async () => {
  await p.evaluate(() => {
    window.jouerSonClic = () => {};
    window.COMPTE_JOUEUR = { nom: "Nico", email: "nico@ivalis.fr", admin: true };
    window.LISTE_PARTIES_CACHE = [{ id: "P1", nom: "Les Lames d'Héra" }, { id: "P2", nom: "La Compagnie du Sel" }];
    document.getElementById("ecran-accueil").style.display = "none";
    window.afficherEcranConnexion();   // un banc : le joueur est reconnu, l'accueil enchaîne
  });
  const vu = await attendreQue(async () => !!(await etat()) && (await etat()).visible, 6000);
  await p.waitForTimeout(1300);
  const r = await p.evaluate(() => {
    const ecran = document.getElementById("ecran-grimoire"), scene = document.getElementById("grimoire-scene");
    const fond = getComputedStyle(ecran).backgroundImage + getComputedStyle(ecran, "::before").backgroundImage /* v299 : le fond sur ::before */, couv = document.querySelector(".page-couverture img");
    const rc = couv.getBoundingClientRect();
    return { menu: document.getElementById("ecran-menu") ? getComputedStyle(document.getElementById("ecran-menu")).display : "none" /* (v379 : l'ancien menu est parti) */, ferme: scene.classList.contains("ferme"),
             table: !!document.getElementById("grimoire-table") /* v305 : la table de bois remplace le beige */, couverture: couv.complete && couv.naturalWidth === 1344 && /IMG_2214_etfv11/.test(couv.src),
             couvCentre: Math.abs((rc.left + rc.right) / 2 - innerWidth / 2), livreOuvertCache: getComputedStyle(document.querySelector(".grimoire-fond-livre")).opacity === "0",
             pf: !!window.GRIMOIRE_PAGEFLIP, page: window.GRIMOIRE_PAGEFLIP ? window.GRIMOIRE_PAGEFLIP.getCurrentPageIndex() : -1, zoom: getComputedStyle(scene).transform };
  });
  verifier("après l'écran noir de connexion, le grimoire apparaît (à la place de l'ancien menu)", vu && r.menu === "none", r.menu);
  verifier("sur son fond (v305 : la table de bois)", r.table);
  verifier("livre fermé : on ne voit que la couverture (les Chroniques d'Ivalis)", r.ferme && r.couverture && r.livreOuvertCache && r.page === 0, JSON.stringify({ ferme: r.ferme, page: r.page }));
  // v305 : la couverture est posée à sa place sur la table (corrections_v305), à peu près au milieu.
  verifier("la couverture au milieu de l'écran, posée sur la table sans zoom", r.couvCentre < 1194 * 0.05 && /matrix\(1, 0, 0, 1,/.test(r.zoom), `${r.couvCentre.toFixed(1)} px du centre, ${r.zoom.slice(0, 30)}`);
  verifier("StPageFlip (vendor/page-flip, 2.0.7) tient le livre", r.pf);
});

// =========================================================================
titre("2. UN TOUCHER : LE PLAT ET LES GARDES PIVOTENT SANS ZOOM");
// =========================================================================
await section(async () => {
  const taille = () => p.evaluate(() => {
    const rect = sel => document.querySelector(sel).getBoundingClientRect();
    const scene = rect(".grimoire-scene"), table = rect("#grimoire-table");
    return [scene.width, scene.height, scene.top, table.left, table.top, table.width, table.height];
  });
  const avant = await taille();
  const motifs = await p.evaluate(async () => {
    const cadre = new Image();
    cadre.src = "images/grimoire/cadre_meandre.svg";
    await cadre.decode();
    const recit = document.createElement("div");
    recit.className = "page-papier gauche page-suite";
    document.querySelector("#ecran-grimoire").append(recit);
    const encadre = getComputedStyle(recit).backgroundImage.includes("cadre_meandre.svg");
    recit.remove();
    return encadre && ["#grimoire-page-1", "#grimoire-page-2", ".grimoire-garde"].every(sel =>
      !getComputedStyle(document.querySelector(sel)).backgroundImage.includes("cadre_meandre.svg"));
  });
  verifier("hors ligne, le cadre en méandre reste sur le récit seul", motifs);
  // v572 : certains PC signalent une réduction des animations. Le clic doit
  // quand même faire pivoter le plat et les trois gardes.
  await p.emulateMedia({ reducedMotion: "reduce" });
  await p.mouse.click(597, 417);
  const pendant = await p.evaluate(() => {
    // Mesurer au même instant du geste, même si le navigateur n'a rendu que deux images.
    const scene = document.getElementById("grimoire-scene");
    scene.getAnimations({subtree: true}).forEach(a => { a.currentTime = 320; });
    const style = sel => getComputedStyle(document.querySelector(sel));
    const angles = [...document.querySelectorAll(".grimoire-garde")].map(e => getComputedStyle(e).transform);
    return { plat: style(".grimoire-plat").transform, tranche: parseFloat(style(".grimoire-tranche").width),
             gardes: new Set(angles).size, attente: document.querySelector(".grimoire-livre").inert };
  });
  const milieu = await taille();
  await p.waitForSelector(".grimoire-scene.ouvert:not(.ouverture)", {timeout: 3000});
  await p.emulateMedia({ reducedMotion: "no-preference" });
  const apres = await taille();
  verifier("le décor ne bouge pas, la scène glisse sans zoom", avant.every((x,i) => x === milieu[i] && x === apres[i]));
  verifier("clic avec animations système réduites : couverture en volume et trois gardes décalées", pendant.plat.startsWith("matrix3d") && pendant.tranche > 8 && pendant.gardes === 3 && pendant.attente, JSON.stringify(pendant));
  verifier("les pages redeviennent interactives", await p.evaluate(() => !document.querySelector(".grimoire-livre").inert));
  const r = await p.evaluate(() => {
    // (v568) le cadre de l'ancienne image (2000 × 1117) : la scène ; le nouveau livre est calé dedans.
    const scene = document.getElementById("grimoire-scene"), fond = scene.getBoundingClientRect();
    return { page: window.GRIMOIRE_PAGEFLIP.getCurrentPageIndex(), ouvert: scene.classList.contains("ouvert"), zoom: getComputedStyle(scene).transform,
             livreVisible: getComputedStyle(document.querySelector(".grimoire-fond-livre")).opacity === "1", haut: fond.top, bas: innerHeight - fond.bottom, largeur: fond.width, gauche: fond.left, vw: innerWidth, vh: innerHeight,
             image: /q_auto,f_auto\/Livre_ancien_v4_nwd5ag\.png/.test(document.querySelector(".grimoire-fond-livre").src) };   // (v568) le nouveau livre de Nico
  });
  verifier("le livre ouvert apparaît, sur la double page titre + journal", r.page === 1 && r.ouvert && r.livreVisible && r.image, JSON.stringify({ page: r.page, ouvert: r.ouvert }));
  // v298 : « ne l'agrandis pas, juste descends-le » : tout le livre tient à l'écran, posé en bas.
  // (v549) Nico : « que les bords du livre (sans les marque-pages) aillent au bord de l'écran et/ou au bord du bandeau ; un
  // bandeau d'espace libre entre » : sur l'iPad (1194 × 834), la reliure (x 68 → 1999 de l'image) va d'un bord à l'autre.
  { const k = r.largeur / 2000, g = r.gauche + 68 * k, d = r.gauche + 1999 * k, b = r.vh - r.bas - 37 * k;
    verifier("la reliure va d'un bord de l'écran à l'autre, le bas dans l'écran", r.zoom === "none" && Math.abs(g) < 1.5 && Math.abs(d - r.vw) < 1.5 && b <= r.vh + 1, `reliure ${g.toFixed(0)} → ${d.toFixed(0)}, bas ${b.toFixed(0)} / ${r.vh}`); }
  const a = await alignement();
  verifier("les deux pages se posent exactement sur celles du livre dessiné", a.ecart < 3, `${a.ecart.toFixed(1)} px`);
});

// =========================================================================
titre("3. LES DEUX PAGES : LA TEXTURE, LE TITRE, LE JOURNAL À LA PLUME");
// =========================================================================
await section(async () => {
  const r = await p.evaluate(() => {
    const avant = (id) => getComputedStyle(document.getElementById(id), "::before");
    const g = avant("grimoire-page-1"), d = avant("grimoire-page-2");
    const t = (sel) => (document.querySelector(sel) || {}).textContent || "";
    return { texG: /3A860DB7/.test(g.backgroundImage), texD: /page_droite_v2_qvgmzt/.test(d.backgroundImage),
             titre: t("#grimoire-page-1 .titre-ivalis"), sous: t("#grimoire-page-1 .titre-sous"), auteurs: !!document.querySelector(".titre-auteurs, .titre-haut"),
             entrees: [...document.querySelectorAll("#grimoire-page-2 .entree-accueil")].map(b => b.textContent.trim()) };
  });
  verifier("les deux textures du sommaire de la v573", r.texG && r.texD);
  verifier("page de gauche : « Ivalis — le jeu de rôle »", /Ivalis/i.test(r.titre) && /le jeu de rôle/.test(r.sous), `${r.titre} / ${r.sous}`);
  verifier("… (v388) sans « Imaginé par… » ni « Les Chroniques »", r.auteurs === false, String(r.auteurs));
  verifier("le journal de la v515", r.entrees.join(",") === "Nouvelle partie,Charger partie,Paramètres,Compte,Quitter", r.entrees.join(","));
  if (process.env.V297_CAPTURES) await p.screenshot({ path: process.env.V297_CAPTURES + "/v297_journal.png" });
});

// =========================================================================
titre("4. CHARGER PARTIE : LA PAGE TOURNE TOUTE SEULE ; LE SCEAU, PUIS LA PARTIE");
// =========================================================================
await section(async () => {
  await p.evaluate(() => {
    window.__appels = [];
    window.PORTES_GRIMOIRE_VRAIES = window.PORTES_GRIMOIRE;
    window.PORTES_GRIMOIRE = {
      verifierCle: async (s) => { window.__appels.push(["cle", s]); return s === "rune"; },
      creerPartie: async (n, m) => { window.__appels.push(["creer", n, m]); return "P_NEUVE"; },
      verifierMdpPartie: async (id, s) => { window.__appels.push(["mdp", id, s]); return { ok: s === "sel" }; },
      entrerDansPartie: (id) => { window.__appels.push(["entrer", id]); }
    };
  });
  await cliquer("#grimoire-btn-charger");
  await p.waitForTimeout(1500);
  let r = await p.evaluate(() => ({ page: window.GRIMOIRE_PAGEFLIP.getCurrentPageIndex(), titre: document.querySelector("#grimoire-page-3 h2").textContent,
    parties: Array.from(document.querySelectorAll("#grimoire-liste-parties .bouton-grimoire")).map(b => b.textContent.trim()) }));
  verifier("« Charger partie » : le livre tourne tout seul vers la double page des archives", r.page === 3 && r.titre === "Archives d'Ivalis", JSON.stringify(r));
  verifier("les sessions en cours, chacune dans son cadre", r.parties.join(",") === "Les Lames d'Héra,La Compagnie du Sel", r.parties.join(","));
  await p.evaluate(() => window.grimoirePartiesMaj([{ id: "P1", nom: "Les Lames d'Héra" }, { id: "P2", nom: "La Compagnie du Sel" }, { id: "P3", nom: "Les Fils d'Arcaï" }]));
  verifier("la liste suit les parties en direct", (await p.evaluate(() => document.querySelectorAll("#grimoire-liste-parties .bouton-grimoire").length)) === 3);
  await cliquer('#grimoire-liste-parties [data-id="P2"]');
  await p.waitForTimeout(200);
  // Le champ prend le doigt et le clavier (StPageFlip n'y voit pas une page tournée).
  const champ = await p.$("#grimoire-mdp-partie");
  const bb = await champ.boundingBox();
  await p.mouse.click(bb.x + bb.width / 2, bb.y + bb.height / 2);
  await p.keyboard.type("mauvais");
  await p.keyboard.press("Enter");
  await p.waitForTimeout(300);
  r = await p.evaluate(() => ({ sceau: (document.querySelector("#grimoire-sceau-partie h3") || {}).textContent, texte: document.getElementById("grimoire-sceau-partie").textContent,
    msg: document.getElementById("grimoire-msg-partie").textContent, page: window.GRIMOIRE_PAGEFLIP.getCurrentPageIndex(), appels: window.__appels.slice() }));
  verifier("une session choisie : le sceau de sécurité, sur la page de droite", r.sceau === "Sceau de sécurité" && /La Compagnie du Sel/.test(r.texte));
  verifier("le champ se tape au clavier, sans tourner la page", r.page === 3 && JSON.stringify(r.appels) === '[["mdp","P2","mauvais"]]', JSON.stringify(r.appels));
  verifier("mauvais mot de passe : « Mot de passe incorrect. »", r.msg === "Mot de passe incorrect.", r.msg);
  await p.fill("#grimoire-mdp-partie", "sel");
  await cliquer("#grimoire-valider-partie");
  await p.waitForTimeout(1200);
  r = await p.evaluate(() => ({ appels: window.__appels.slice(-1), ecran: getComputedStyle(document.getElementById("ecran-grimoire")).display, enPartie: window.grimoireEtat().enPartie }));
  // v299 : le grimoire ne s'efface plus, il se pose sur la carte, ouvert à l'index (corrections_v299).
  verifier("le bon : on entre dans la partie (v299 : le livre reste, par-dessus la carte)", JSON.stringify(r.appels) === '[["entrer","P2"]]' && r.ecran === "block" && r.enPartie === true, JSON.stringify(r));
});

// =========================================================================
titre("5. RETOUR AU MENU : LE GRIMOIRE SE ROUVRE SUR LE JOURNAL");
// =========================================================================
await section(async () => {
  await p.evaluate(() => { window.fermerToutesLesFenetres = () => {}; window.confirmerRetourMenu(); });
  await p.waitForTimeout(1500);
  const r = await p.evaluate(() => ({ e: window.grimoireEtat(), menu: document.getElementById("ecran-menu") ? getComputedStyle(document.getElementById("ecran-menu")).display : "none", jeu: getComputedStyle(document.getElementById("ecran-jeu")).display }));
  verifier("« Retour au menu » : le grimoire, ouvert sur le journal (pas l'ancien menu)", r.e.visible && r.e.ouvert && r.e.page === 1 && r.menu === "none" && r.jeu === "none", JSON.stringify(r));
  const a = await alignement();
  verifier("… toujours bien posé sur le livre", a.ecart < 3, `${a.ecart.toFixed(1)} px`);
});

// =========================================================================
titre("6. NOUVELLE PARTIE : LA CLÉ DE RUNE, PUIS LE GROUPE");
// =========================================================================
await section(async () => {
  await p.evaluate(() => { window.__appels = []; });
  await cliquer("#grimoire-btn-nouvelle");
  await p.waitForTimeout(1500);
  let r = await p.evaluate(() => ({ page: window.GRIMOIRE_PAGEFLIP.getCurrentPageIndex(), titre: document.querySelector("#grimoire-page-3 h2").textContent,
    cle: !document.getElementById("grimoire-form-cle").hidden, groupe: !document.getElementById("grimoire-form-groupe").hidden }));
  verifier("« Nouvelle partie » : le livre tourne vers sa double page ; la Clé de Rune d'abord", r.page === 3 && r.titre === "Nouvelle partie" && r.cle && !r.groupe, JSON.stringify(r));
  await p.fill("#grimoire-saisie-cle", "faux");
  await cliquer("#grimoire-valider-cle");
  await p.waitForTimeout(200);
  verifier("mauvaise clé : « Clé incorrecte. »", (await p.evaluate(() => document.getElementById("grimoire-msg-cle").textContent)) === "Clé incorrecte.");
  await p.fill("#grimoire-saisie-cle", "rune");
  await p.press("#grimoire-saisie-cle", "Enter");
  await p.waitForTimeout(200);
  r = await p.evaluate(() => ({ cle: !document.getElementById("grimoire-form-cle").hidden, groupe: !document.getElementById("grimoire-form-groupe").hidden }));
  verifier("la bonne clé : le nom du groupe et son mot de passe", !r.cle && r.groupe);
  await cliquer("#grimoire-creer-groupe");
  await p.waitForTimeout(150);
  verifier("sans nom ni mot de passe : le grimoire les exige", /exige un nom de groupe/.test(await p.evaluate(() => document.getElementById("grimoire-msg-groupe").textContent)));
  await p.fill("#grimoire-nom-groupe", "Les Veilleurs");
  await p.fill("#grimoire-mdp-groupe", "nuit");
  await cliquer("#grimoire-creer-groupe");
  await p.waitForTimeout(1200);
  r = await p.evaluate(() => ({ appels: window.__appels.slice(), enPartie: window.grimoireEtat().enPartie }));
  verifier("le groupe est fondé, et l'on entre dans la nouvelle partie", JSON.stringify(r.appels.slice(-2)) === '[["creer","Les Veilleurs","nuit"],["entrer","P_NEUVE"]]' && r.enPartie === true, JSON.stringify(r.appels));
});

// =========================================================================
titre("7. COMPTE ; REVENIR AU JOURNAL EN TOURNANT LA PAGE ; REFERMER");
// =========================================================================
await section(async () => {
  await p.evaluate(() => {
    window.__compte = [];
    window.basculerConnexionAuto = (c) => window.__compte.push(["auto", c]);
    window.connexionAutomatique = () => true;
    window.changerMotDePasseCompte = async (a, n, c) => { window.__compte.push(["mdp", a, n, c]); return { ok: true, texte: "Ton mot de passe est changé." }; };
    window.seDeconnecter = () => window.__compte.push(["deconnexion"]);
    window.ouvrirDemandesInscription = () => window.__compte.push(["demandes"]);
    window.afficherGrimoire({ ouvert: true });
  });
  await p.waitForTimeout(1300);
  await cliquer("#grimoire-btn-compte");
  await p.waitForTimeout(1500);
  const r = await p.evaluate(() => ({ page: window.GRIMOIRE_PAGEFLIP.getCurrentPageIndex(), lignes: Array.from(document.querySelectorAll(".ligne-compte")).map(l => Array.from(l.children).map(x => x.textContent.trim()).join(" ")),
    auto: document.getElementById("grimoire-connexion-auto").checked, demandes: !!document.getElementById("grimoire-btn-demandes") }));
  verifier("« Compte » : sa double page (nom, e-mail, rôle)", r.page === 3 && r.lignes.join("|") === "Nom Nico|E-mail nico@ivalis.fr|Rôle Valide les inscriptions", r.lignes.join("|"));
  verifier("… la connexion automatique, et pour Nico et Ben les demandes d'inscription", r.auto && r.demandes);
  await cliquer("#grimoire-connexion-auto");
  await p.fill("#grimoire-mdp-actuel", "a"); await p.fill("#grimoire-mdp-nouveau", "bbbbbb"); await p.fill("#grimoire-mdp-confirmer", "bbbbbb");
  await cliquer("#grimoire-changer-mdp");
  await p.waitForTimeout(200);
  await cliquer("#grimoire-btn-demandes");
  const c = await p.evaluate(() => ({ appels: window.__compte, msg: document.getElementById("grimoire-msg-mdp").textContent }));
  verifier("la case, le mot de passe (sur la page de droite) et les demandes répondent", JSON.stringify(c.appels) === '[["auto",false],["mdp","a","bbbbbb","bbbbbb"],["demandes"]]' && c.msg === "Ton mot de passe est changé.", JSON.stringify(c));
  // Tourner la page en arrière, en la faisant glisser : retour au journal.
  const g = await p.evaluate(() => { const r = document.getElementById("grimoire-page-3").getBoundingClientRect(); return { x: r.left + 20, y: r.top + r.height * 0.85, w: r.width }; });
  await p.mouse.move(g.x, g.y); await p.mouse.down();
  for (let i = 1; i <= 20; i++) { await p.mouse.move(g.x + g.w * 1.5 * i / 20, g.y - 8 * i / 20); await p.waitForTimeout(20); }
  await p.mouse.up();
  await p.waitForTimeout(1500);
  verifier("glisser la page vers la droite : on revient au journal (l'écran principal)", (await p.evaluate(() => window.GRIMOIRE_PAGEFLIP.getCurrentPageIndex())) === 1);
  // Au-delà du chapitre, rien : le livre revient au chapitre.
  await cliquer("#grimoire-btn-charger");
  await p.waitForTimeout(1500);
  await p.evaluate(() => window.GRIMOIRE_PAGEFLIP.flipNext("top"));
  await p.waitForTimeout(2600);
  // v306 : Nico, « qu'on ne puisse pas fermer la dernière page du livre ; qu'on tourne
  // plutôt une page vierge ». Après le chapitre, des pages vierges ; la dernière ne se tourne pas.
  const v = await p.evaluate(() => ({ ici: window.GRIMOIRE_PAGEFLIP.getCurrentPageIndex(), vierge: !!document.querySelector("#grimoire-vierge-0"), ouvert: window.grimoireEtat().ouvert }));
  verifier("au-delà du chapitre, une page vierge (v306) : le livre reste ouvert", v.ici === 5 && v.vierge && v.ouvert, JSON.stringify(v));
  await p.evaluate(() => window.GRIMOIRE_PAGEFLIP.turnToPage(window.grimoireEtat().nbPages - 3));
  await p.waitForTimeout(300);
  const d = await p.evaluate(() => { const r = document.getElementById("grimoire-livre").getBoundingClientRect(); return { x: r.right - 25, y: r.top + r.height * 0.8, w: r.width / 2 }; });
  await p.mouse.move(d.x, d.y); await p.mouse.down();
  for (let i = 1; i <= 20; i++) { await p.mouse.move(d.x - d.w * 1.6 * i / 20, d.y - 8 * i / 20); await p.waitForTimeout(20); }
  await p.mouse.up();
  await p.waitForTimeout(1500);
  const fin = await p.evaluate(() => ({ ici: window.GRIMOIRE_PAGEFLIP.getCurrentPageIndex(), n: window.grimoireEtat().nbPages, ouvert: window.grimoireEtat().ouvert }));
  verifier("la dernière page vierge ne se tourne pas : le livre ne se referme jamais par la fin", fin.ici === fin.n - 3 && fin.ouvert, JSON.stringify(fin));
  await p.evaluate(() => window.GRIMOIRE_PAGEFLIP.turnToPage(3));
  await p.waitForTimeout(300);
  await cliquer("#grimoire-page-3 .revenir");
  await p.waitForTimeout(1500);
  verifier("« ← Revenir au journal » ramène aussi au journal", (await p.evaluate(() => window.GRIMOIRE_PAGEFLIP.getCurrentPageIndex())) === 1);
  await p.evaluate(() => window.GRIMOIRE_PAGEFLIP.flipPrev("top"));
  await p.waitForTimeout(1600);
  const f = await p.evaluate(() => ({ page: window.GRIMOIRE_PAGEFLIP.getCurrentPageIndex(), ferme: document.getElementById("grimoire-scene").classList.contains("ferme"), attrape: getComputedStyle(document.getElementById("grimoire-attrape")).display }));
  // v312 : Nico, « bloque le fait qu'on puisse refermer le livre » : il se rouvre aussitôt.
  verifier("v312 : tourné jusqu'à la couverture, le livre ne se referme pas (il se rouvre)", f.page === 1 && !f.ferme && f.attrape === "none", JSON.stringify(f));
});

// =========================================================================
titre("8. TOUS LES ÉCRANS : LE LIVRE SUIT LA TAILLE ; LES PORTES DU JEU");
// =========================================================================
await section(async () => {
  await p.evaluate(() => window.ouvrirGrimoire());
  await p.waitForTimeout(1600);
  for (const [w, h] of [[1440, 900], [844, 390], [390, 844]]) {
    await p.setViewportSize({ width: w, height: h });
    await p.waitForTimeout(500);
    const a = await alignement();
    const dbl = await p.evaluate(() => { const g = document.getElementById("grimoire-page-1").getBoundingClientRect(), d = document.getElementById("grimoire-page-2").getBoundingClientRect(); return g.width > 0 && d.width > 0 && d.left >= g.right - 2; });
    verifier(`${w} × ${h} : double page, posée sur le livre`, a.ecart < 3 && dbl, `${a.ecart.toFixed(1)} px`);
  }
  await p.setViewportSize({ width: 1194, height: 834 });
  const portes = await p.evaluate(() => { const v = window.PORTES_GRIMOIRE_VRAIES || {}; return ["verifierCle", "creerPartie", "verifierMdpPartie", "entrerDansPartie"].every(k => typeof v[k] === "function"); });
  verifier("app.js ouvre au grimoire les mêmes portes que les anciennes modales", portes);
  const index = lire("index.html");
  verifier("la page charge StPageFlip (vendor, MIT) puis le grimoire", /vendor\/page-flip\/page-flip\.browser\.js\?v=2\.0\.7/.test(index) && /grimoire\.js\?v=\d+/.test(index) && /grimoire\.css\?v=\d+/.test(index)
           && fs.existsSync(path.join(RACINE, "vendor/page-flip/LICENSE")) && Number((lire("trace_combat.js").match(/VERSION_IVALIS = (\d+)/) || [])[1]) >= 297);
});

verifier("aucune erreur dans la page", erreurs.length === 0, erreurs.slice(0, 3).join(" | "));
console.log(echecs === 0 ? "\nTOUT EST BON" : `\n${echecs} CONTRÔLE(S) EN ÉCHEC`);
await b.close(); serveur.close();
process.exit(echecs ? 1 : 0);
