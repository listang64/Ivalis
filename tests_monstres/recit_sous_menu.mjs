import assert from 'node:assert/strict';
import { testerEnPartie } from './partie_simulee.mjs';

await testerEnPartie(async ({p, wait, select})=>{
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
    // (v698) Plus de Narrateur ni de Partir dans la bande : le lieu, puis le mode ; Faire, Dire, Actions à droite.
    assert.match(await menu(), /^Volcanisse : La forge\s+Mode écrit$/i)
    assert.deepEqual((await p.locator('.plume-rp button').allInnerTexts()).map(x=>x.trim().toLowerCase()),['faire','dire','actions'])
    await p.click('.actions-rp')
    assert.deepEqual((await p.locator('#recit-actions [data-cle]').allInnerTexts()).map(x=>x.trim().replace(/ · .*/,'')),['Narrateur','Partir','Achat/Vente'])
    await p.click('#recit-actions [data-cle=commerce]')
    assert(await p.locator('#recit-actions').isVisible())
    if(process.env.CAPTURE)await p.screenshot({path:process.env.CAPTURE+'_popup.png'})
    await p.keyboard.press('Escape')
    assert.equal(await p.locator('#recit-actions').isVisible(),false)
    if(process.env.CAPTURE)await p.screenshot({path:process.env.CAPTURE+'_bande.png'})
    await p.click('.actions-rp');await p.mouse.click(5,600)
    assert.equal(await p.locator('#recit-actions').isVisible(),false)
    assert.equal(await p.locator('.place-ecriture, #recit-partir, #recit-postit').count(),0)
    await p.evaluate(()=>{
    window.__sons = [];
    window.jouerSonEvenement = id => __sons.push(id);
    window.__requetes=[]
    localStorage.ivalis_MISTRAL_API_KEY='test'; AGENTS_IA.appliquer({ Agents: { plume: { effort: 'max' } } })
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
    await wait(1600)
    assert.equal(await p.locator('.sable-plume:visible').count(),1)
    assert.equal(await p.evaluate(()=>__envois.length),0)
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
    assert.equal(await p.locator('[data-cle="forcer-lecture"]').count(),0)   // (v701) dans le bouton DEV
    if(await p.locator('#btn-dev').isVisible()){await p.click('#btn-dev');const f=p.locator('#boutons-dev button',{hasText:'Terminer la lecture'});if(await f.count())await f.click();await p.click('.popup-regions-fermer')}
    await wait(300)
    const choisir=async cle=>{await p.click('.actions-rp');await p.click(`#recit-actions [data-cle=${cle}]`);assert.equal(await p.locator('#recit-actions').isVisible(),false)}
    const changer=async id=>p.evaluate(id=>{localStorage.setItem('ID_JOUEUR_COURANT',id);livreRecitPartie(PARTIE_DATA);GRIMOIRE_RECIT.rendre()},id)
    await choisir('narrateur');await wait(220);await changer('J1')
    assert.match(await p.locator('.actions-rp').innerText(),/1\/2/)
    assert.equal(await p.evaluate(()=>__appels),0)
    await choisir('narrateur');await wait(300);await changer('J1')

    assert.equal(await p.evaluate(()=>__appels),1)
    await p.evaluate(()=>{
    window.__marches=[]
    window.proposerVoyageGroupe=async v=>{__marches.push(v);return {demarre:true}}
    window.fetchMistral=async()=>{window.__ia=(window.__ia||0)+1;return Response.json({candidates:[{content:{parts:[{text:'{"action":"aucun"}'}]}}]})}
    __messages.push({idDoc:'b',Texte:'Nous partons vers l’est',Auteur_Nom:'Kaël',Auteur_ID:'H1',Timestamp:Date.now()})
    livreRecitMessages(__messages)
    })
    await wait(900)
    await choisir('depart');await wait(300);await changer('J2')
    console.log('partir',await p.evaluate(()=>[window.__ia,PARTIE_DATA.Depart_Recit]))
    assert.equal(await p.evaluate(()=>window.__ia),undefined)
    await p.click('.piste-frise [data-cle=depart]');await wait(500)
    await changer('J1')
    assert.equal(await p.evaluate(()=>__marches.length),0)
    assert.equal(await p.locator('.avis-depart:visible').innerText(),"Vous ne pouvez pas partir pour le moment.")
    assert(await p.locator('#recit-actions [data-cle=depart]').isDisabled())
    assert.equal(await p.locator('#recit-actions [data-cle=depart]').evaluate(b=>getComputedStyle(b).filter),'grayscale(1)')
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
    await p.waitForSelector('#recit-actions [data-cle=depart]:enabled',{state:'attached'})
    await choisir('depart');await wait(300);await changer('J2')
    await p.click('.piste-frise [data-cle=depart]');await wait(500)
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
    console.log("Récit et sous-bandeau vérifiés.");
})
