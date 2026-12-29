// Partie de test en navigateur tactile. Le réseau est intercepté, y compris Firebase et les IA.
// Lancer avec Node et Playwright installé. CHROMIUM et PLAYWRIGHT permettent un moteur local.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

const RACINE = fileURLToPath(new URL('../', import.meta.url)).slice(0, -1);
const TYPES = { '.mp3': 'audio/mpeg', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json' };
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
    if (window.__avantLecture) await window.__avantLecture(col);
    if (window.__echecLecture && col === window.__echecLecture) throw new Error("hors ligne");
    const liste = Object.keys(docs()).filter(c => c.startsWith(col + "/") && !c.slice(col.length + 1).includes("/")).map(instantane);
    return { docs: liste, empty: !liste.length, size: liste.length, forEach: (f) => liste.forEach(f) };
  };
  export const setDoc = async (ref, data) => { (window.__ecrits = window.__ecrits || []).push({ chemin: ref.chemin, data: JSON.parse(JSON.stringify(data)) }); docs()[ref.chemin] = JSON.parse(JSON.stringify(data)); };
  export const updateDoc = async (ref, data) => { docs()[ref.chemin] = Object.assign(docs()[ref.chemin] || {}, data); };
  export const deleteDoc = async (ref) => { (window.__effaces = window.__effaces || []).push(ref.chemin); delete docs()[ref.chemin]; };
  export const addDoc = async (c,d) => {if(c.col==="Messages_Chat")window.__envois.push(d); window.__ajouter?.(c.col, d); return {id:"n"}};
  export const deleteField = () => "x"; export class FieldPath { constructor(...s){this.s=s;} }
  export const arrayUnion = (...v) => v; export const arrayRemove = (...v) => v;
  export const increment = (n) => n; export const serverTimestamp = () => Date.now();
  export const onSnapshot = (ref, actualiser) => {
    if (!ref.chemin?.startsWith("Monde_Batiment/")) return window.__ecouter?.(ref, actualiser) || (() => {});
    const ecoutes = window.__ecoutesBatiments ||= {};
    const lire = async () => actualiser(await getDoc(ref));
    ecoutes[ref.chemin] = lire;
    lire();
    return () => { delete ecoutes[ref.chemin]; };
  };
  export const query = (...a) => ({ a, col: a[0] && a[0].col });
  export const where = (...a) => ({a}); export const orderBy = (...a) => ({a});
  export const limit = (...a) => ({a}); export const startAfter = (...a) => ({a}); export const documentId = () => "__id__";
  export const writeBatch = () => ({ update(){}, set(){}, delete(){}, commit: async()=>{} });
  export const runTransaction = async (_d, fn) => fn({ get: getDoc, update: updateDoc, set: setDoc });
  export const Timestamp = { now: () => Date.now() };
`;

const { chromium } = await import(process.env.PLAYWRIGHT || "playwright");
export async function testerEnPartie(verifier, { avantOuverture, sons = false } = {}) {
const b = await chromium.launch({executablePath: process.env.CHROMIUM});
try {
    const p = await b.newPage({ hasTouch:true,viewport: { width: 1280, height: 920 } });

    const base='https://jeu.invalid/Ivalis'
    await p.route('**', async r=>{
     const url=r.request().url()
     if (!url.startsWith(base+'/')) return r.abort()
     const f = path.join(RACINE, decodeURIComponent(url.slice(base.length).split('?')[0]))
     if(!f.startsWith(RACINE+'/')||!fs.existsSync(f)||!fs.statSync(f).isFile()) return r.fulfill({status:404})
     return r.fulfill({path:f, contentType:TYPES[path.extname(f)]||'text/plain'})
    })
    await p.route('**/firebase-app.js', r => r.fulfill({ contentType: 'text/javascript', headers: {'Access-Control-Allow-Origin':'*'}, body: FAUX_APP }));
    await p.route('**/firebase-firestore.js', r => r.fulfill({ contentType: 'text/javascript', headers: {'Access-Control-Allow-Origin':'*'}, body: FAUX_FIRESTORE }));
    await p.route('**/firebase-auth.js', r => r.fulfill({ contentType: 'text/javascript', headers: {'Access-Control-Allow-Origin':'*'},
      body: `export const getAuth = () => ({}); export const onAuthStateChanged = () => () => {}; export const signOut = async () => {};
             export const signInWithEmailAndPassword = async () => ({}); export const createUserWithEmailAndPassword = async () => ({});
             export const sendPasswordResetEmail = async () => {}; export const setPersistence = async () => {}; export const browserLocalPersistence = {};
             export const GoogleAuthProvider = class {}; export const signInWithPopup = async () => ({}); export const sendEmailVerification = async () => {};` }));
    const erreurs = []; p.on('pageerror', e => erreurs.push(e.message));
    if (avantOuverture) await avantOuverture(p);
    await p.goto(base + '/index.html',{timeout:90000,waitUntil:'domcontentloaded'}); await p.waitForTimeout(1500);
    await p.evaluate(sonActif => {
      window.jouerSonClic = () => {}; if (!sonActif) window.jouerSonEvenement = () => true; window.alert = () => {}; window.confirm = () => true;
      localStorage.setItem("ID_JOUEUR_COURANT", "J1");
      window.COMPTE_JOUEUR = { nom: "Ben", email: "", admin: false };
      window.LISTE_PARTIES_CACHE = [{ id: "P1", nom: "Les Lames d'Héra" }];
      window.__fermerFenetres = window.fermerToutesLesFenetres; window.fermerToutesLesFenetres = () => {};
      ["ouvrirChatbox", "ouvrirMenuPersonnages", "ouvrirPopupRencontre", "ouvrirParametres"].forEach(n => { window[n] = () => {}; });
      window.declencherTourIA = async () => {}; window.lancerRecitDynamique = () => {}; window.majRecitDynamique = () => {}; window.annoncerJetsDemandes = () => {}; window.afficherEcranAttente = () => {};
      window.__portes=window.PORTES_GRIMOIRE;window.PORTES_GRIMOIRE = { verifierCle: async () => true, creerPartie: async () => "P1", verifierMdpPartie: async () => ({ ok: true }),
        entrerDansPartie: (id) => { window.ID_PARTIE_COURANTE = id; document.getElementById("ecran-jeu").style.display = "block"; } };
      document.querySelectorAll('body > div[id^="ecran-"]').forEach(e => { if (e.id !== "ecran-grimoire") e.style.display = "none"; });
      window.afficherGrimoire();
    }, sons);

    const wait=ms=>p.waitForTimeout(ms)
    const play=async()=>{
        await p.evaluate(()=>document.querySelector('#grimoire-btn-charger').click())
        await wait(800)
        await p.evaluate(()=>document.querySelector('#grimoire-liste-parties [data-id="P1"]').click())
        await wait(150)
        await p.fill("#grimoire-mdp-partie","sel")
        await p.evaluate(()=>document.querySelector('#grimoire-valider-partie').click())
        await wait(3500)
    }
    const select=async name=>p.evaluate(n=>document.querySelector('[data-onglet="'+n+'"]').click(),name)
    await wait(1300)
    await p.evaluate(()=>document.fonts.ready)
    await p.click('#grimoire-attrape')
    await wait(1500)

    assert.equal(await p.locator('#menu-livre:visible').count(),0)
    await play()
    await p.evaluate(()=>{
     const noms=["Léandros","Daphné","Kaël","Orion","Nysa","Boros","Thémès"]
     const classes=["Protecteur","Oracle","Pisteur","Pisteur","Sentinelle","Géomancien",""]
     const niveaux=[12,10,9,7,6,5,1]
     const Membres={}
     window.__docs=window.__docs||{}
     window.PERSOS_JOUEURS_PARTIE=[]
     localStorage.setItem("ivalis_DEV_MODE","on")
     window.nomDuJoueurLivre=j=>({J1:"Benjamin",J2:"Camille",J3:"Lucas"})[j]
     noms.forEach((nom,i)=>{
      const id=i<2?"H"+(i+1):i===6?"PNJ_THEMES_P1":"PNJ_"+i
      const portrait="img:visage-"+i+".svg"
      Membres[id]={Type:i<2?"heros":"pnj",Nom:nom,Tache:[3,4].includes(i)?"chasser":null}
      if(i<2)window.PERSOS_JOUEURS_PARTIE.push({idPersonnage:id, idJoueur:"J"+(i+1),prenom:nom,classe:classes[i],niveau:niveaux[i],statut:"Vivant",urlCloudinary:portrait})
      else window.__docs["Monde_PNJ/"+id]={Nom_PNJ:nom,Classe:classes[i],Niveau:niveaux[i],URL_Cloudinary:portrait,Statut:"Vivant"}
     })
     window.__docs["Systeme_Parties/P1"]={Camp:{Membres,Caisse:10,Provisions:40,Position:{Region:7,x:.5,y:.5}}}
     window.PARTIE_DATA=window.__docs["Systeme_Parties/P1"]
     window.appliquerCampDeLaPartie(window.PARTIE_DATA)
    })
    await wait(1400)
    assert.equal(await p.locator('#menu-livre:visible').count(),1)
    await verifier({p, wait, select, erreurs})
    assert.deepEqual(erreurs, [])
} finally {
    await b.close();
}
}
