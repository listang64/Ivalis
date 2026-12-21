// Régression du récit en navigateur tactile. Le réseau est intercepté, y compris Firebase et les IA.
// Lancer avec Node et Playwright installé. CHROMIUM et PLAYWRIGHT permettent un moteur local.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

const RACINE = fileURLToPath(new URL('../', import.meta.url)).slice(0, -1);
const TYPES = { '.svg': 'image/svg+xml', '.webp': 'image/webp', '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json' };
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
  export const addDoc = async (c,d) => {if(c.col==="Messages_Chat")window.__envois.push(d); return {id:"n"}};
  export const deleteField = () => "x"; export class FieldPath { constructor(...s){this.s=s;} }
  export const arrayUnion = (...v) => v; export const arrayRemove = (...v) => v;
  export const increment = (n) => n; export const serverTimestamp = () => Date.now();
  export const onSnapshot = (ref, actualiser) => {
    if (!ref.chemin?.startsWith("Monde_Batiment/")) return () => {};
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
    await p.goto(base + '/index.html',{timeout:90000,waitUntil:'domcontentloaded'}); await p.waitForTimeout(1500);
    await p.evaluate(() => {
      window.jouerSonClic = () => {}; window.jouerSonEvenement = () => true; window.alert = () => {}; window.confirm = () => true;
      localStorage.setItem("ID_JOUEUR_COURANT", "J1");
      window.COMPTE_JOUEUR = { nom: "Ben", email: "", admin: false };
      window.LISTE_PARTIES_CACHE = [{ id: "P1", nom: "Les Lames d'Héra" }];
      window.fermerToutesLesFenetres = () => {};
      ["ouvrirChatbox", "ouvrirMenuPersonnages", "ouvrirPopupRencontre", "ouvrirParametres"].forEach(n => { window[n] = () => {}; });
      window.declencherTourIA = async () => {}; window.lancerRecitDynamique = () => {}; window.majRecitDynamique = () => {}; window.annoncerJetsDemandes = () => {}; window.afficherEcranAttente = () => {};
      window.__portes=window.PORTES_GRIMOIRE;window.PORTES_GRIMOIRE = { verifierCle: async () => true, creerPartie: async () => "P1", verifierMdpPartie: async () => ({ ok: true }),
        entrerDansPartie: (id) => { window.ID_PARTIE_COURANTE = id; document.getElementById("ecran-jeu").style.display = "block"; } };
      document.querySelectorAll('body > div[id^="ecran-"]').forEach(e => { if (e.id !== "ecran-grimoire") e.style.display = "none"; });
      window.afficherGrimoire();
    });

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

    // Lecture en expédition avec un joueur hors ligne et un héros connecté resté au camp.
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
    await p.evaluate(()=>{localStorage.setItem('ID_JOUEUR_COURANT','J2');window.GRIMOIRE_MEMBRES.maj()})
    await p.mouse.move(900,10)
    await select("recit");await wait(2500)
    await p.evaluate(()=>{
     const d=window.PARTIE_DATA; d.Lieu_Actuel="B-1";d.Position_Groupe={Region:2,x:.4,y:.3}
     window.appliquerVoyageDeLaPartie(d)
     window.livreRecitPartie(d)
     window.DECOUVERTES.appliquer([{id:"L-VOLCANISSE",data:{Etat:"visite",Region:2,Nom_Connu:"Volcanisse",Batiments_Connus:[{Id:"B-1",Nom:"La forge"}]}}])
     window.livreRecitMessages([{id:"a",Auteur_ID:"Narrateur",Est_Narration_IA:true,Texte:"Les braises rougeoient dans la forge de Volcanisse.",Timestamp:1}],{initial:true})
     window.GRIMOIRE_RECIT.allerAuRecit()
    })
    await wait(2200)

    // Un premier échec du CDN ne doit pas enregistrer un faux succès.
    let indisponible = true
    await p.route('**/decor-test.png', r => indisponible ? r.fulfill({ status:503 }) :
        r.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="1792" height="1024"><rect width="100%" height="100%" fill="blue"/></svg>'}))
    await p.evaluate(()=>{
        livreRecitMessages([{idDoc:'a',Auteur_ID:'MJ',Est_Narration_IA:true,Timestamp:1,Texte:"Les braises rougeoient.",
          Illustration:{ Url:"https://res.cloudinary.com/dlkjq4kvg/image/upload/v1/Recit/decor-test.png", Format:"double-page", Sujet:"lieu" }}])
    })
    await p.waitForFunction(()=>[...document.querySelectorAll('.fond-recit img[data-src]')].some(i=>i.complete && !i.hasAttribute('src') && !i.classList.contains('pret')),null,{timeout:3500})
    indisponible = false
    await p.waitForFunction(()=>[...document.querySelectorAll('.fond-recit img.pret')].filter(i=>i.src.includes('/q_auto,f_auto/') &&
        i.naturalWidth && i.getBoundingClientRect().width && getComputedStyle(i).opacity==='1').length===2,null,{timeout:5000})

    p.setDefaultTimeout(4500)
    await p.evaluate(async()=>{
    window.__envois=[];window.__appels=0;window.declencherTourIA=async()=>window.__appels++
    window.CAMP.joueursConnectes=async()=>new Set(['J1','J2'])
    PERSOS_JOUEURS_PARTIE.push({idJoueur:'J3',idPersonnage:'H3',prenom:'Absente'},{idJoueur:'J4',idPersonnage:'H4',prenom:'Camp'})
    PARTIE_DATA.Expedition={En_Cours:true,Membres:['H2','H3']}
    await GRIMOIRE_RECIT.rafraichirConnectes(true)
    window.__messages=[{idDoc:'a',Auteur_ID:'Narrateur',Est_Narration_IA:true,Timestamp:Date.now(),Lecture_Attendue:true,Texte:"Les braises rougeoient. Le forgeron vous montre la route.",Portraits_PNJ:[{Nom:'A',Url:'a.png'},{Nom:'B',Url:'b.png'}]}]
    livreRecitMessages(__messages)
    GRIMOIRE_RECIT.allerAuDepart()
    })
    await wait(2500)
    const menu=()=>p.locator('.piste-frise').innerText()
    assert.match(await menu(), /Terminer la lecture/)
    await p.click('[data-cle="lecture"]')
    await wait(400)
    assert.match(await menu(), /Narrateur\s+Partir/)
    assert.equal(await p.locator('.place-ecriture, #recit-partir, #recit-postit').count(),0)
    await p.evaluate(()=>{
    window.__sons = [];
    window.jouerSonEvenement = id => __sons.push(id);
    window.__requetes=[]
    localStorage.ivalis_MISTRAL_API_KEY='test'; MISTRAL_NARRATEUR.reglerReflexion('low'); MISTRAL_NARRATEUR.reglerReflexionPlume('max')
    window.SpeechRecognition=class{start(){window.__micro=this}stop(){this.onend()}}
    const originalAudio=window.AudioContext
    window.AudioContext=class extends originalAudio {
      createMediaStreamSource(){return {connect(){}}}
      createAnalyser(){return {getByteTimeDomainData(t){t.fill(142)}}}
    }
    navigator.mediaDevices.getUserMedia=async()=>({getTracks:()=>[{stop(){window.__ferme=true}}]})
    const original=window.fetch
    window.fetch=async (url, opts)=>{
     if(!String(url).startsWith('https://api.mistral.ai/'))return original(url, opts)
     __requetes.push(JSON.parse(opts.body))
     if(__requetes.length===1){
       await new Promise(resolve=>window.__repondre=resolve)
       return Response.json({}, {status:401})
     }
     if(__requetes.length===2)return Response.json({choices:[{message:{content:'Daphné : « Achille, quelle route ? »'}}]})
     if(__requetes.length===3)return Response.json({message:'Invalid reasoning_effort'}, {status:400})
     return Response.json({choices:[{message:{content:[{type:'thinking',thinking:'privé'},{type:'text',text:'Sur les braises, un reflet danse. « Quelle route ? » Le forgeron hésite.'}]},finish_reason:'stop'}]})
    }
    window.preparerEnvironnementIvalis=async()=>({pnjsPresents:{A:{idDoc:'A',Nom_PNJ:'Achille',Style_De_Parole:'brusque'}}})
    CAMP.pnjsDuRecit=async()=>[{id:'B',fiche:{idDoc:'B',Nom_PNJ:'Hector'}}]
    SOCIAL.lireAmes=async()=>({A:{humeur:{emotion:'jaloux'}}})
    })
    assert.equal(await p.locator('[data-cle=ecrire]').count(),0)
    const frises = await p.locator('#sous-menu-livre > .frise-livre').evaluateAll(els=>els.map(e=>e.getBoundingClientRect()))
    assert(frises[1].left > frises[0].right)
    assert.match(await p.locator('.mode-rp').innerText(),/Mode écrit/i)
    for (const width of [768, 1024, 1280]) {
        await p.setViewportSize({width,height:920})
        await wait(400)
        const zone=await p.locator('.plume-rp').boundingBox()
        assert(zone.x>0 && zone.x+zone.width<=width)
    }
    // Une interruption ou un refus de permission ne crée aucune ligne.
    await p.tap('.mode-rp')
    const action = p.locator('.plume-rp [data-type=Faire]')
    const pos = await action.boundingBox()
    await p.mouse.move(pos.x+pos.width/2,pos.y+pos.height/2)
    await p.mouse.down()
    await p.evaluate(()=>{__micro.onresult({results:[[{transcript:'oublier'}]]}); window.dispatchEvent(new Event('blur'))})
    await p.mouse.up()
    assert.equal(await p.locator('.ecoute, .type-provisoire').count(),0)
    await p.mouse.down()
    await p.evaluate(()=>__micro.onerror({error:'not-allowed'}))
    await p.mouse.up()
    assert.match(await p.locator('.suivi-rp').textContent(),/Micro refusé/)
    assert.equal(await p.locator('.type-provisoire').count(),0)
    await p.tap('.mode-rp')
    // Un brouillon peut être modifié ou retiré tant que la plume n'est pas partie.
    await action.tap()
    await p.fill('[data-bloc=Faire] textarea','<b>Essai</b>')
    await p.click('#recit-envoyer')
    await p.click('.corriger-rp')
    assert.equal(await p.inputValue('[data-bloc=Faire] textarea'),'<b>Essai</b>')
    await p.fill('[data-bloc=Faire] textarea','')
    await p.click('#recit-envoyer')
    assert.equal(await p.locator('.type-provisoire').count(),0)
    await wait(800)
    await p.click('.plume-rp [data-type=Faire]')
    await p.fill('[data-bloc=Faire] textarea','Je regarde les braises.')
    await p.keyboard.press('Escape')
    await p.click('.plume-rp [data-type=Faire]')
    assert.equal(await p.inputValue('[data-bloc=Faire] textarea'),'Je regarde les braises.')
    await p.click('#recit-envoyer')
    const lignes=p.locator('.page-suite .type-provisoire')
    await lignes.first().waitFor({state:'visible', timeout:4000})
    assert.match(await lignes.first().textContent(),/Daphné fait : Je regarde les braises\./)
    await p.click('.mode-rp')
    const micro = p.locator('.plume-rp [data-type=Dire]')
    const zone=await micro.boundingBox()
    await p.mouse.move(zone.x+zone.width/2,zone.y+zone.height/2)
    await p.mouse.down()
    await p.waitForFunction(()=>window.__micro && parseFloat(document.querySelector('.ecoute .niveau-rp i')?.style.height)>8)
    await p.evaluate(()=>{__micro.onresult({results:[[{transcript:'Achille, quelle route ?'}]]})})
    await wait(1400)
    await p.mouse.up()
    await lignes.last().waitFor({state:'visible'})
    assert.match(await lignes.last().textContent(), /Daphné dit : « Achille, quelle route \? »/)
    assert.equal(await p.evaluate(()=>__ferme),true)
    await wait(4000)
    assert.equal(await p.evaluate(()=>__requetes.length),0)
    assert.equal(await lignes.count(),2)
    await p.waitForSelector('.sable-plume',{timeout:3500})
    await p.waitForFunction(()=>!!window.__repondre,null,{timeout:5000})
    assert.equal(await p.locator('.suivi-rp .points-attente i:visible').count(),3)
    await p.evaluate(()=>__repondre())
    await p.waitForSelector('.reprendre-rp',{timeout:3000})
    assert.match(await p.locator('.suivi-rp').textContent(),/401/)
    assert.equal(await lignes.count(),2)
    assert.equal(await p.evaluate(()=>__envois.length),0)
    await p.click('.reprendre-rp')
    await p.waitForSelector('.reprendre-rp',{timeout:4000})
    assert.match(await p.locator('.suivi-rp').textContent(),/transcription/)
    assert.equal(await p.evaluate(()=>__envois.length),0)
    await p.click('.reprendre-rp')
    await p.waitForFunction(()=>__envois.length===1,null,{timeout:5000})
    assert.equal(await lignes.count(),0)
    assert.equal(await p.locator('.sable-plume').count(),0)
    const [requetes,docs]=await p.evaluate(()=>[__requetes,__envois])
    assert.equal(requetes.length, 4)
    const req = requetes[2]
    assert.deepEqual(requetes[3], {model:req.model, messages:req.messages})
    assert.match(req.messages[1].content, /Faire.*Dire/)
    assert.equal(req.reasoning_effort,'max')
    for(const x of ['brusque','jaloux','Hector','Le forgeron vous','Faire','Dire'])assert(req.messages[1].content.includes(x))
    assert(!req.messages[1].content.includes('Léandros'))
    assert.equal(docs.length,1);assert.match(docs[0].Texte_Livre,/Sur les braises/);assert(!docs[0].Texte_Livre.includes('privé'))
    // Retour au groupe entier, vote du narrateur et vote de départ.
    await p.evaluate(()=>{delete PARTIE_DATA.Expedition;PERSOS_JOUEURS_PARTIE.splice(2);livreRecitPartie(PARTIE_DATA);GRIMOIRE_RECIT.rendre()})
    await wait(500)
    if(await p.locator('[data-cle="forcer-lecture"]').count())await p.click('[data-cle="forcer-lecture"]')
    await wait(300)
    const changer=async id=>p.evaluate(id=>{localStorage.setItem('ID_JOUEUR_COURANT',id);livreRecitPartie(PARTIE_DATA);GRIMOIRE_RECIT.rendre()},id)
    await p.click('[data-cle=narrateur]');await wait(220);await changer('J1')
    assert.equal(await p.evaluate(()=>__appels),0)
    await p.click('[data-cle=narrateur]');await wait(300);await changer('J1')

    assert.equal(await p.evaluate(()=>__appels),1)
    await p.evaluate(()=>{
    window.__marches=[]
    window.proposerVoyageGroupe=async v=>{__marches.push(v);return {demarre:true}}
    window.fetchMistral=async()=>{window.__ia=(window.__ia||0)+1;return Response.json({candidates:[{content:{parts:[{text:'{"action":"aucun"}'}]}}]})}
    __messages.push({idDoc:'b',Texte:'Nous partons vers l’est',Auteur_Nom:'Kaël',Auteur_ID:'H1',Timestamp:Date.now()})
    livreRecitMessages(__messages)
    })
    await wait(900)
    await p.click('[data-cle=depart]');await wait(300);await changer('J2')
    console.log('partir',await p.evaluate(()=>[window.__ia,PARTIE_DATA.Depart_Recit]))
    assert.equal(await p.evaluate(()=>window.__ia),undefined)
    await p.click('[data-cle=depart]');await wait(500)
    await changer('J1')
    assert.equal(await p.evaluate(()=>__marches.length),0)
    assert.equal(await p.locator('.avis-depart:visible').innerText(),"Vous ne pouvez pas partir pour le moment.")
    assert(await p.locator('[data-cle=depart]').isDisabled())
    assert.equal(await p.locator('[data-cle=depart]').evaluate(b=>getComputedStyle(b).filter),'grayscale(1)')
    await p.evaluate(()=>{
      Object.assign(PARTIE_DATA,{IA_En_Cours:true,IA_Tour:"T2",IA_Depuis:Date.now(),Depart_Refuse:null})
      livreRecitPartie(PARTIE_DATA)
    })
    await p.waitForSelector('.attente-narrateur:visible')
    assert.equal(await p.locator('.attente-narrateur i:visible').count(),3)
    await p.evaluate(()=>{
      __messages.push({idDoc:'c',Auteur_ID:'MJ',Est_Narration_IA:true,IA_Tour:"T2",Timestamp:Date.now(),Recit_En_Cours:true,Texte:"La voie est libre."})
      livreRecitMessages(__messages)
    })
    await p.waitForSelector('.attente-narrateur',{state:'hidden'})
    assert(await p.evaluate(()=>PARTIE_DATA.IA_En_Cours))
    await p.evaluate(()=>{
      __messages.at(-1).Recit_En_Cours=false
      livreRecitMessages(__messages)
      Object.assign(PARTIE_DATA,{IA_En_Cours:false,IA_Tour:null})
      livreRecitPartie(PARTIE_DATA)
      window.fetchMistral=async()=>{__ia++;return Response.json({candidates:[{content:{parts:[{text:'{"action":"aller","direction":"est"}'}]}}]})}
    })
    await p.waitForSelector('[data-cle=depart]:enabled')
    await p.click('[data-cle=depart]');await wait(300);await changer('J2')
    await p.click('[data-cle=depart]');await wait(500)
    console.log('destination',await p.evaluate(()=>[window.__ia,window.__marches[0]?.arrivee,window.__marches[0]?.depart,document.querySelector('#annonce-voyage')?.innerText]))
    assert.equal(await p.evaluate(()=>window.__ia),2)
    assert(await p.evaluate(()=>__marches[0].arrivee.x>__marches[0].depart.x))
    // L'illustration arrive après le texte et les portraits, sur les deux pages.
    await p.evaluate(() => {
        __messages[0].Illustration = { Url: "forge.webp", Format: "double-page", Sujet: "lieu", Batiment: "B-1", Ratio: 1.75 };
        livreRecitMessages(__messages);
    })
    await p.waitForFunction(() => document.querySelectorAll('.fond-recit[data-e="a-croquis"] img').length >= 2)
    const pic = await p.evaluate(async () => {
        const ctx = new OfflineAudioContext(1, 88200, 44100);
        SONS_EVENEMENTS["feuillet-en-flammes"](ctx, ctx.destination);
        const son = await ctx.startRendering();
        return son.getChannelData(0).reduce((max, v) => Math.max(max, Math.abs(v)), 0);
    })
    assert(pic > .01 && pic < 1, "Niveau du feu " + pic);
    assert.deepEqual(erreurs, []);
    console.log("Récit et sous-bandeau vérifiés.");
} finally {
    await b.close();
}
