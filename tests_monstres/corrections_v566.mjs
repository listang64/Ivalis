// v566 — LE SERVICE DES IMAGES (prêt pour R2 + Sharp) ; plus de « Simuler la migration du monde ».
// Nico : « Oui vire simuler migration la. » Puis : « Je souhaite continuer à utiliser Cloudinary actuellement, mais je
// prévois de migrer ultérieurement vers Cloudflare R2 pour le stockage et Sharp pour les transformations d'images.
// Prépare l'architecture dès maintenant : centraliser toutes les opérations d'images dans un service unique ; créer un
// adaptateur Cloudinary interchangeable ; utiliser des identifiants d'images indépendants du fournisseur ; éviter les URL
// Cloudinary codées en dur dans l'application ; centraliser les règles de compression, recadrage et redimensionnement ;
// conserver les références aux images originales ; prévoir la compatibilité avec les anciennes données Firestore ;
// garder les identifiants et clés secrètes côté serveur. Ne réalise pas encore la migration vers R2. Conserve toutes
// les fonctionnalités actuelles. »
// Lancer : node tests_monstres/corrections_v566.mjs
import fs from 'fs';
import http from 'http';
import path from 'path';
import crypto from 'crypto';

const RACINE = process.env.IVALIS_RACINE || '/home/user/Ivalis';
let echecs = 0;
const verifier = (l, c, d = "") => { if (!c) echecs++; console.log(`  ${l.padEnd(100)} ${c ? "OK" : "ÉCHEC"} ${d}`); };
const titre = (t) => console.log("\n" + t);
const section = async (corps) => { try { await corps(); } catch (e) { verifier("la section a pu tourner", false, String(e && e.stack || e).slice(0, 300)); } };
const lire = (f) => { try { return fs.readFileSync(path.join(RACINE, f), 'utf-8'); } catch (e) { return ""; } };
const sha1 = (t) => crypto.createHash("sha1").update(t).digest("hex");

// Le service sous Node : un faux localStorage et un faux fetch, posés avant le chargement.
const stockage = {};
globalThis.localStorage = { getItem: (k) => (k in stockage ? stockage[k] : null), setItem: (k, v) => { stockage[k] = String(v); }, removeItem: (k) => { delete stockage[k]; } };
let appels = [];
let reponse = () => ({ status: 200, json: {} });
globalThis.fetch = async (url, opts = {}) => {
  const corps = opts.body instanceof FormData ? Object.fromEntries([...opts.body.entries()].map(([k, v]) => [k, typeof v === "string" ? v : "<fichier>"])) : (opts.body ? JSON.parse(opts.body) : null);
  appels.push({ url: String(url), entetes: opts.headers || {}, corps });
  const r = reponse(String(url), corps);
  return { ok: r.status < 400, status: r.status, json: async () => r.json };
};
await import(path.join(RACINE, "images_service.js"));
await import(path.join(RACINE, "images_cloudinary.js"));
const I = globalThis.IMAGES;
const C = I.fournisseurs.cloudinary;
const COMPTE = C.ESPACES.img.compte, COMPTE_MUSIQUE = C.ESPACES.musique.compte;
const H = "https://res.cloudinary.com/";

// =========================================================================
titre("1. LE CODE : plus d'adresse Cloudinary écrite dans le jeu, plus de migration simulée");
// =========================================================================
await section(async () => {
  const ix = lire("index.html");
  const vTrace = Number((lire('trace_combat.js').match(/VERSION_IVALIS\s*=\s*(\d+)/) || [])[1]), vJson = JSON.parse(lire('version.json') || "{}").version;
  verifier("version 566 ou plus, identique dans trace_combat.js et version.json", vTrace >= 566 && vTrace === vJson, `${vTrace} / ${vJson}`);
  const vDe = (f) => (ix.match(new RegExp(`<script src="${f}\\?v=(\\d+)">`)) || [])[1];                  // (v654) le numéro suit les livraisons
  const iService = ix.indexOf(`<script src="images_service.js?v=${vDe("images_service.js")}">`), iAdapt = ix.indexOf(`<script src="images_cloudinary.js?v=${vDe("images_cloudinary.js")}">`);
  const iPremier = ix.search(/<script (type="module" )?src="(?!images_)/);
  verifier("index.html : le service puis l'adaptateur, chargés avant les autres scripts", iService > 0 && iAdapt > iService && iAdapt < iPremier, `${iService} ${iAdapt} ${iPremier}`);
  verifier("…et dans l'importmap (les modules purs les importent)", ["images_service.js", "images_cloudinary.js"].every(f => ix.includes(`"./${f}": "./${f}?v=${vDe(f)}"`)));

  // Aucun fichier du jeu (hors l'adaptateur) ne contient d'adresse Cloudinary ni de nom de compte.
  const jeu = fs.readdirSync(RACINE).filter(f => /\.(js|html|css)$/.test(f) && f !== "images_cloudinary.js");
  const avecAdresse = jeu.filter(f => lire(f).includes("res.cloudinary.com"));
  verifier("aucune adresse « res.cloudinary.com » hors de images_cloudinary.js (js, html, css)", avecAdresse.length === 0, avecAdresse.join(", "));
  const avecCompte = jeu.filter(f => { const t = lire(f); return t.includes(COMPTE) || t.includes(COMPTE_MUSIQUE); });
  verifier("…ni nom de compte Cloudinary", avecCompte.length === 0, avecCompte.join(", "));
  const avecApi = jeu.filter(f => lire(f).includes("api.cloudinary.com"));
  verifier("…ni appel direct à l'API d'envoi", avecApi.length === 0, avecApi.join(", "));
  const anciennes = jeu.filter(f => /supprimerImageCloudinary|signatureCloudinaryIvalis|idPublicCloudinary|genererSignatureCloudinary|redimensionnerImageCloudinary|reduireImageCloudinaryIvalis/.test(lire(f)));
  verifier("les anciennes fonctions Cloudinary éparpillées sont parties (tout passe par window.IMAGES)", anciennes.length === 0, anciennes.join(", "));
  const secret = jeu.filter(f => f !== "app.js" && lire(f).includes("ivalis_CLOUDINARY_API_SECRET"));
  verifier("le secret local n'est lu que par l'adaptateur (et saisi dans l'écran des clés, app.js)", secret.length === 0, secret.join(", "));

  const gp = lire("grimoire_parametres.js"), ms = lire("monde_service.js");
  verifier("Paramètres › L'atelier : plus de « Simuler la migration du monde »", !/Simuler la migration/.test(gp) && !/param-migration/.test(gp) && !/lancerMigration/.test(gp));
  verifier("…et le service du monde n'a plus la simulation", !/simulerMigration|classerMonde|telechargerRapport/.test(ms) && /window\.MONDE_SERVICE = \{ TYPES, partieDe, estDeLaPartie, champsInstance, instancier \}/.test(ms));

  verifier("les cartes régionales reconnaissent leur image par sa clé (la fiche garde l'adresse versionnée d'avant)",
           /globalThis\.IMAGES\.cle\(fiche\.Image\) !== globalThis\.IMAGES\.cle\(window\.NOUVELLES_CARTES_REGIONALES\[n\]\)/.test(lire("cartes_regionales.js")));
  const ficheVersionnee = `${H}${COMPTE}/image/upload/q_auto,f_auto/v1793949573/IMG_2229_oi0hov.png`;
  verifier("…une adresse versionnée et l'identifiant sans version : la même clé", I.cle(ficheVersionnee) === I.cle(I.url("img:IMG_2229_oi0hov.png")));
  const srv = lire("serveur_images/serveur.js");
  verifier("le serveur d'images lit ses secrets dans l'environnement (rien dans le dépôt)", /process\.env\.CLOUDINARY_API_SECRET/.test(srv) && /verifyIdToken/.test(srv) && /Statut === "Valide"/.test(srv));
  verifier("comptes.js donne le jeton du compte au service (jetonCompteIvalis)", /window\.jetonCompteIvalis = async/.test(lire("comptes.js")));
});

// =========================================================================
titre("2. LES IDENTIFIANTS ET LES ADRESSES (les anciennes données Firestore restent lisibles)");
// =========================================================================
await section(async () => {
  verifier("un identifiant → l'adresse compressée (q_auto,f_auto), sans version", I.url("img:Lieux/a.png") === `${H}${COMPTE}/image/upload/q_auto,f_auto/Lieux/a.png`);
  const gravure = I.url("img:Lieux/temple.png", { fondTransparent: true });
  verifier("Les gravures perdent le fond blanc avant la compression", gravure.endsWith("/e_make_transparent:15/q_auto,f_auto/Lieux/temple.png") && I.cle(gravure) === "Lieux/temple", gravure);
  const visage = I.url("img:Persos/a.png", { ajustement: "visage" });
  verifier("Portrait du clan optimisé, cadré uniquement si un visage est détecté", visage.includes("/if_fc_gt_0/c_thumb,g_face,z_0.68,") && visage.endsWith("/if_else/c_limit,w_480/if_end/q_auto,f_auto/Persos/a.png"), visage);
  verifier("Le médaillon conserve sa clé et son cadrage", I.cle(visage) === "Persos/a" && I.url(visage, { ajustement: "visage" }) === visage, I.url(visage));
  verifier("…une largeur : réduite sans agrandir (w_700,c_limit)", I.url("img:Lieux/a.png", 700) === `${H}${COMPTE}/image/upload/w_700,c_limit,q_auto,f_auto/Lieux/a.png`);
  verifier("…les règles nommées (pion 700, portrait 900, plateau 2200)", I.url("img:a.png", "pion").includes("w_700,c_limit") && I.url("img:a.png", "portrait").includes("w_900,c_limit") && I.url("img:a.png", "plateau").includes("w_2200,c_limit"));
  verifier("…« aucune » : l'original", I.url("img:a.png", "aucune") === `${H}${COMPTE}/image/upload/a.png`);
  verifier("…un son, une musique : sur leur ressource et leur compte", I.url("son:clic.wav", "aucune") === `${H}${COMPTE}/video/upload/clic.wav` && I.url("musique:theme.mp3", "aucune") === `${H}${COMPTE_MUSIQUE}/video/upload/theme.mp3`);
  let leve = false; try { I.url("img:a.png", "inconnue"); } catch (e) { leve = true; }
  verifier("une règle inconnue est une erreur (pas d'image silencieusement mal servie)", leve);

  const ancienne = `${H}autrecompte/image/upload/q_auto,f_auto/v1712345/PNJ/abc.webp`;
  verifier("une ancienne adresse garde son compte et sa version", I.url(ancienne) === ancienne, I.url(ancienne));
  verifier("…son original : sans transformation, version gardée", I.original(ancienne) === `${H}autrecompte/image/upload/v1712345/PNJ/abc.webp`, I.original(ancienne));
  verifier("…son identifiant et sa clé : indépendants du compte et de la version", I.id(ancienne) === "img:PNJ/abc.webp" && I.cle(ancienne) === "PNJ/abc");
  verifier("le service actualise aussi les anciennes qualités et formats fixes",
    I.url(ancienne.replace("q_auto,f_auto", "q_80,f_jpg")) === ancienne);
  const brute = `${H}autrecompte/image/upload/v1/Lieux/x.png`;
  verifier("une adresse brute reçoit la compression (et la largeur demandée)", I.url(brute, 900) === `${H}autrecompte/image/upload/w_900,c_limit,q_auto,f_auto/v1/Lieux/x.png`, I.url(brute, 900));
  const reduite = `${H}autrecompte/image/upload/w_500,c_limit,q_auto,f_auto/v1/Lieux/x.png`;
  verifier("une largeur déjà posée reste (plus de double réduction)", I.url(reduite, 900) === reduite, I.url(reduite, 900));
  const rognee = I.url(brute, { rognage: { x: 0, y: 12, largeur: 300, hauteur: 500 } });
  verifier("le rognage (camp_pur.urlRognee) : découpe puis compression", rognee === `${H}autrecompte/image/upload/c_crop,x_0,y_12,w_300,h_500/q_auto,f_auto/v1/Lieux/x.png`, rognee);
  verifier("…une découpe déjà présente reste, même avec une autre règle", I.url(rognee, 700).includes("c_crop,x_0,y_12,w_300,h_500/w_700,c_limit,q_auto,f_auto/v1/"));
  const rempli = I.url("img:Competences/c.png", { largeur: 400, hauteur: 300, ajustement: "remplir", qualite: "meilleure" });
  verifier("le recadrage « remplir » (illustrations des compétences)", rempli.endsWith("/c_fill,g_center,w_400,h_300/q_auto:best,f_auto/Competences/c.png"));
  verifier("la règle « png » (l'édition d'images d'OpenAI) part de l'original", I.url(I.original(ancienne), "png") === `${H}autrecompte/image/upload/f_png/v1712345/PNJ/abc.webp`);
  verifier("une vidéo d'un autre compte : espace « son »", I.id(`${H}autrecompte/video/upload/v3/bruit.mp3`) === "son:bruit.mp3");
  const etrangeres = ["data:image/png;base64,AAAA", "blob:http://x/1", "images/local.png", "https://exemple.org/a.png"];
  verifier("les adresses qui ne sont pas à nous passent telles quelles, sans identifiant", etrangeres.every(u => I.url(u, 700) === u && I.id(u) === "" && I.cle(u) === ""));
  verifier("vide reste vide", I.url("") === "" && I.url(null) === null && I.id(undefined) === "");
});

// =========================================================================
titre("3. DÉPOSER, SUPPRIMER (signature locale en attendant le serveur, puis le serveur)");
// =========================================================================
await section(async () => {
  verifier("sans serveur ni clés : pas prêt", I.pret() === false);
  appels = [];
  verifier("…supprimer ne lève pas et ne contacte personne", (await I.supprimer(`${H}x/image/upload/v1/PNJ/a.png`)) === false && appels.length === 0);
  let refuse = null; try { await I.deposer("data:image/png;base64,AAAA", { dossier: "Lieux" }); } catch (e) { refuse = e; }
  verifier("…déposer : refusé (refuse), rien d'envoyé", refuse && refuse.refuse === true && appels.length === 0);

  // Les anciennes clés du navigateur (écran des clés API) : la signature d'avant, à l'identique.
  stockage.ivalis_CLOUDINARY_CLOUD_NAME = "comptetest"; stockage.ivalis_CLOUDINARY_API_KEY = "cle123"; stockage.ivalis_CLOUDINARY_API_SECRET = "secretlocal";
  verifier("avec les clés locales : prêt", I.pret() === true);
  appels = [];
  reponse = () => ({ status: 200, json: { secure_url: `${H}comptetest/image/upload/v99/Lieux/neuf.png`, public_id: "Lieux/neuf" } });
  const d = await I.deposer("data:image/png;base64,AAAA", { dossier: "Lieux" });
  const env = appels[0] || { corps: {} };
  verifier("l'envoi part vers le compte des clés, dossier rangé", env.url === "https://api.cloudinary.com/v1_1/comptetest/image/upload" && env.corps.folder === "Lieux" && env.corps.api_key === "cle123");
  verifier("…signé comme Cloudinary l'attend (paramètres triés + secret)", env.corps.signature === sha1(`folder=Lieux&timestamp=${env.corps.timestamp}secretlocal`));
  verifier("…le secret ne part jamais", !JSON.stringify(appels).includes("secretlocal"));
  verifier("le dépôt rend l'identifiant, la clé, l'original et l'adresse compressée",
           d.id === "img:Lieux/neuf.png" && d.cle === "Lieux/neuf" && d.original === `${H}comptetest/image/upload/v99/Lieux/neuf.png` && d.url === `${H}comptetest/image/upload/q_auto,f_auto/v99/Lieux/neuf.png`, JSON.stringify(d));

  // Le dépôt en deux temps (détourage) : le pont, la retouche sur l'original du pont, puis la même clé.
  appels = []; let vu = "";
  const r = await I.deposerRetouchee("data:image/png;base64,BBBB", { dossier: "PNJ", retoucher: async (u) => { vu = u; return "data:image/png;base64,CCCC"; } });
  verifier("détourage : la retouche lit l'original du pont, le second envoi écrase la même clé",
           vu === `${H}comptetest/image/upload/v99/Lieux/neuf.png` && appels.length === 2 && appels[0].corps.folder === "PNJ" && appels[1].corps.public_id === "Lieux/neuf" && !appels[1].corps.folder && r.retouchee === true);
  reponse = (u) => u.includes("/upload") && appels.length > 1 ? { status: 503, json: {} } : { status: 200, json: { secure_url: `${H}comptetest/image/upload/v7/PNJ/p.png` } };
  appels = [];
  const r2 = await I.deposerRetouchee("data:image/png;base64,BBBB", { dossier: "PNJ", retoucher: async () => "data:x" });
  verifier("…si le second envoi échoue : le pont reste (retouchee: false)", r2 && r2.retouchee === false && r2.url === `${H}comptetest/image/upload/q_auto,f_auto/v7/PNJ/p.png`);
  reponse = () => ({ status: 429, json: {} });
  let sature = null; try { await I.deposer("data:x", { dossier: "Objets" }); } catch (e) { sature = e; }
  verifier("Cloudinary saturé : erreur « sature » (on pourra réessayer)", sature && sature.sature === true);

  appels = []; reponse = () => ({ status: 200, json: { result: "ok" } });
  const ok = await I.supprimer(`${H}autrecompte/image/upload/q_auto,f_auto/v5/PNJ/vieux.webp`);
  verifier("supprimer une ancienne adresse : la clé sans transformation ni version, signée", ok === true && appels[0].url.endsWith("/comptetest/image/destroy") && appels[0].corps.public_id === "PNJ/vieux"
           && appels[0].corps.signature === sha1(`public_id=PNJ/vieux&timestamp=${appels[0].corps.timestamp}secretlocal`));
  appels = [];
  verifier("…une adresse étrangère : rien", (await I.supprimer("https://exemple.org/a.png")) === false && appels.length === 0);
  globalThis.fetch = async () => { throw new Error("hors ligne"); };
  verifier("…hors ligne : false, sans lever", (await I.supprimer("img:PNJ/x.png")) === false);
  globalThis.fetch = async (url, opts = {}) => {
    const corps = opts.body instanceof FormData ? Object.fromEntries([...opts.body.entries()].map(([k, v]) => [k, typeof v === "string" ? v : "<fichier>"])) : (opts.body ? JSON.parse(opts.body) : null);
    appels.push({ url: String(url), entetes: opts.headers || {}, corps });
    const r = reponse(String(url), corps);
    return { ok: r.status < 400, status: r.status, json: async () => r.json };
  };

  // Le serveur d'images : plus aucune clé dans le navigateur.
  delete stockage.ivalis_CLOUDINARY_CLOUD_NAME; delete stockage.ivalis_CLOUDINARY_API_KEY; delete stockage.ivalis_CLOUDINARY_API_SECRET;
  stockage.ivalis_SERVEUR_IMAGES = "https://serveur.test/";
  globalThis.jetonCompteIvalis = async () => "jeton-du-compte";
  verifier("serveur configuré, aucune clé locale : prêt", I.pret() === true);
  appels = [];
  reponse = (u, corps) => u.endsWith("/signer")
    ? { status: 200, json: { ...corps.params, timestamp: "1700000000", signature: "sig-serveur", cle_api: "cle-serveur", compte: "compteserveur" } }
    : { status: 200, json: { secure_url: `${H}compteserveur/image/upload/v1/Objets/o.png` } };
  const ds = await I.deposer("data:x", { dossier: "Objets" });
  verifier("la signature est demandée au serveur, avec le jeton du compte",
           appels[0].url === "https://serveur.test/signer" && appels[0].entetes.Authorization === "Bearer jeton-du-compte"
           && JSON.stringify(appels[0].corps) === JSON.stringify({ fournisseur: "cloudinary", operation: "deposer", params: { folder: "Objets" } }));
  verifier("…puis l'image part au fournisseur avec cette signature", appels[1].url.endsWith("/compteserveur/image/upload") && appels[1].corps.signature === "sig-serveur" && appels[1].corps.api_key === "cle-serveur" && ds.id === "img:Objets/o.png");
  reponse = () => ({ status: 401, json: { erreur: "compte non validé" } });
  let refus = null; try { await I.deposer("data:x", { dossier: "Objets" }); } catch (e) { refus = e; }
  verifier("…un compte refusé par le serveur : erreur « refuse »", refus && refus.refuse === true && /compte non validé/.test(refus.message));
  delete stockage.ivalis_SERVEUR_IMAGES;
});

// =========================================================================
titre("4. LE SERVEUR D'IMAGES (serveur_images/signature.js)");
// =========================================================================
await section(async () => {
  const S = await import(path.join(RACINE, "serveur_images/signature.js"));
  const ok = (d) => S.verifierDemande(d) === "";
  verifier("accepte : déposer dans un dossier, remplacer une clé, supprimer une clé",
           ok({ fournisseur: "cloudinary", operation: "deposer", params: { folder: "Tokens/Ennemis" } }) && ok({ operation: "deposer", params: { public_id: "PNJ/abc_1" } }) && ok({ operation: "deposer", params: {} }) && ok({ operation: "supprimer", params: { public_id: "PNJ/abc" } }));
  verifier("refuse : opération ou fournisseur inconnus",
           !ok({ operation: "lister", params: {} }) && !ok({ fournisseur: "autre", operation: "deposer", params: {} }) && !ok(null));
  verifier("refuse : « .. », chemin absolu, caractères étrangers, paramètres en plus",
           !ok({ operation: "deposer", params: { folder: "../x" } }) && !ok({ operation: "deposer", params: { folder: "/x" } }) && !ok({ operation: "supprimer", params: { public_id: "a b" } })
           && !ok({ operation: "deposer", params: { folder: "a", public_id: "b" } }) && !ok({ operation: "deposer", params: { folder: "a", overwrite: true } }) && !ok({ operation: "supprimer", params: {} }));
  const signe = S.signer({ folder: "Lieux" }, "1700000000", { compte: "c", cle: "k", secret: "s3cret" }, sha1);
  verifier("la signature du serveur = celle de l'adaptateur (même chaîne, même secret)",
           signe.signature === sha1(C.chaineASigner({ folder: "Lieux", timestamp: "1700000000" }) + "s3cret") && S.chaineASigner({ b: 1, a: 2 }) === C.chaineASigner({ b: 1, a: 2 }));
  verifier("…la réponse a la forme lue par le service, sans le secret", signe.folder === "Lieux" && signe.timestamp === "1700000000" && signe.cle_api === "k" && signe.compte === "c" && !JSON.stringify(signe).includes("s3cret"));
});

// =========================================================================
titre("5. LA PAGE : les images de index.html et des feuilles de style viennent du service");
// =========================================================================
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json' };
const serveur = http.createServer((req, res) => {
  const chemin = path.join(RACINE, decodeURIComponent(req.url.split('?')[0]));
  if (!chemin.startsWith(RACINE) || !fs.existsSync(chemin) || fs.statSync(chemin).isDirectory()) { res.writeHead(404); res.end('non trouvé'); return; }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(chemin)] || 'text/plain' });
  res.end(fs.readFileSync(chemin));
});
await new Promise(r => serveur.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${serveur.address().port}`;
const FAUX_FIRESTORE = `
  export const initializeFirestore = () => ({}); export const getFirestore = () => ({});
  export const doc = (_db, ...c) => ({ chemin: c.join("/") }); export const collection = (_db, col) => ({ col });
  export const getDoc = async () => ({ exists: () => false, data: () => ({}) });
  export const getDocs = async () => ({ forEach: () => {}, docs: [], empty: true });
  export const setDoc = async () => {}; export const updateDoc = async () => {}; export const deleteDoc = async () => {};
  export const addDoc = async () => ({ id: "n" }); export const deleteField = () => "x"; export class FieldPath { constructor(...s){this.s=s;} }
  export const arrayUnion = (...v) => v; export const arrayRemove = (...v) => v; export const increment = (n) => n;
  export const serverTimestamp = () => Date.now(); export const onSnapshot = () => () => {};
  export const query = (...a) => ({a}); export const where = (...a) => ({a}); export const orderBy = (...a) => ({a}); export const limit = (...a) => ({a});
  export const writeBatch = () => ({ update(){}, set(){}, delete(){}, commit: async()=>{} });
  export const runTransaction = async (_d, fn) => fn({ get: async()=>({exists:()=>true,data:()=>({})}), update(){}, set(){} });
  export const Timestamp = { now: () => Date.now() };
`;
const { chromium } = await import('/opt/node22/lib/node_modules/playwright/index.mjs');
const navigateur = await chromium.launch();
await section(async () => {
  const p = await navigateur.newPage({ viewport: { width: 1194, height: 834 } });
  await p.route('**', r => r.request().url().startsWith(base) ? r.continue() : r.abort());
  await p.route('**/firebase-app.js', r => r.fulfill({ contentType: 'text/javascript', headers: {'Access-Control-Allow-Origin':'*'}, body: `export const initializeApp = () => ({});` }));
  await p.route('**/firebase-firestore.js', r => r.fulfill({ contentType: 'text/javascript', headers: {'Access-Control-Allow-Origin':'*'}, body: FAUX_FIRESTORE }));
  await p.route('**res.cloudinary.com**', r => r.fulfill({ contentType: 'image/svg+xml', headers: {'Access-Control-Allow-Origin':'*'}, body: '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"/>' }));
  const erreurs = [];
  p.on('pageerror', e => erreurs.push(e.message));
  await p.goto(base + '/index.html');
  await p.waitForTimeout(2000);
  const r = await p.evaluate(() => {
    const imgs = [...document.querySelectorAll("img[data-image]")];
    const fond = getComputedStyle(document.getElementById("ecran-accueil")).backgroundImage;
    const st = document.documentElement.style;
    return {
      n: imgs.length, sansSrc: imgs.filter(i => !i.getAttribute("src")).map(i => i.getAttribute("data-image")),
      srcs: imgs.map(i => i.getAttribute("src")), regle: (document.querySelector('[data-image-regle="1000"]') || {}).src || "",
      fond, vars: ["--image-ecran-accueil", "--image-page-gauche", "--image-page-droite"].map(v => st.getPropertyValue(v)),
      service: !!(window.IMAGES && window.IMAGES.fournisseurs.cloudinary), pret: window.IMAGES && window.IMAGES.pret(),
      anciennes: typeof window.supprimerImageCloudinary + typeof window.signatureCloudinaryIvalis + typeof window.redimensionnerImageCloudinary
    };
  });
  verifier("le service et l'adaptateur sont chargés dans la page", r.service);
  verifier("toutes les <img data-image> de index.html ont leur adresse, compressée", r.n >= 8 && r.sansSrc.length === 0 && r.srcs.every(s => /\/image\/upload\/(w_\d+,c_limit,)?q_auto,f_auto\//.test(s)), `${r.n} ${r.sansSrc.join(",")}`);
  verifier("…data-image-regle (largeur 1000) respectée", /\/w_1000,c_limit,q_auto,f_auto\//.test(r.regle));
  verifier("les fonds des feuilles de style (--image-…) sont posés", r.vars.every(v => /^url\(".+\/image\/upload\/q_auto,f_auto\/.+"\)$/.test(v)));
  verifier("…l'écran d'accueil s'en sert (style.css)", /image\/upload\/q_auto,f_auto\//.test(r.fond));
  verifier("sans clés ni serveur : le service le dit (pret = false), comme avant", r.pret === false);
  verifier("les anciennes fonctions globales ne sont plus là", r.anciennes === "undefinedundefinedundefined", r.anciennes);
  verifier("aucune erreur dans la page", erreurs.length === 0, erreurs.slice(0, 3).join(" | "));
  await p.close();
});
await navigateur.close();
serveur.close();
console.log(echecs === 0 ? "\nTOUS LES CONTRÔLES PASSENT" : `\n${echecs} CONTRÔLE(S) EN ÉCHEC`);
process.exit(echecs === 0 ? 0 : 1);
