import assert from 'node:assert/strict';
import { testerEnPartie } from './partie_simulee.mjs';

await testerEnPartie(async ({p, wait})=>{
    p.setDefaultTimeout(5000)
    await p.route('**/ankylar-volcanisse-657.png*', r=>r.fulfill({
        headers:{'Access-Control-Allow-Origin':'*'},
        ...(process.env.CAPTURES ? {path:process.env.CAPTURES+'/forge.webp',contentType:'image/jpeg'} :
        {contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="300" height="400"><rect width="300" height="400" fill="brown"/></svg>'})
    }))
    await p.evaluate(()=>{
        window.EFFETS_BDD_CACHE = {
            EFF_PROVOCATION:{Nom:'Provocation', Modificateur:'AUCUN',Type_Mecanique:'Action/Global', Type_Mecanique_2:'Physique',Cout_PT:1,Pourcent_Base:10,Pourcent_Max:60,Tours:2,Description:'Provoque'},
            EFF_ATTAQUE_LOURDE:{Nom:'Attaque lourde',Modificateur:'FORCE',Type_Mecanique:'Action/Global',Cout_PT:1,Valeur:2,Description:'Inflige des dégâts'},
            EFF_DISTANCE:{Nom:'Distance',Modificateur:'AUCUN',Type_Mecanique:'Spatial',Cout_PT:2,Valeur:1,Description:'Améliore la portée',Notes:'Portée de la cible.'}
        }
        Object.assign(EFFETS_BDD_CACHE,{
            DUREE:{Nom:'Durée +',Modificateur:'AUCUN',Type_Mecanique:'Duree',Cout_PT:1},
            DOT:{Nom:'Durée étalement dégâts',Modificateur:'AUCUN',Type_Mecanique:'Duree',Cout_PT:'/1,3',Tours:2},
            POUSSEE:{Nom:'Poussée',Modificateur:'FORCE',Type_Mecanique:'Physique',Type_Mecanique_2:'Magique',Cout_PT:1,Valeur:1},
        })
        const noms=['Bond','Contre','Saignement','Ralentissement','Esquive','Confusion','Électrocution','Brûlé','Glacé','Peur','Absorption','Purification','Illusion','Silence','Inspiration']
        noms.forEach((Nom,i)=>{
            EFFETS_BDD_CACHE['E'+i]={Nom,Modificateur:['FORCE','DEXTÉRITÉ','INTELLIGENCE','SAGESSE','CHARISME'][Math.floor(i/3)],
                Type_Mecanique:'Action/Global',Type_Mecanique_2:'Magique',Cout_PT:1,Description:'Applique un état à la cible.'}
        })
        window.outilsForge.typesArmesEquipeesPourForge=()=>null
        window.GRIMOIRE_FICHES.ouvrir('H1','onglet-competences')
    })
    const attendrePage = cle => p.waitForFunction(cle=>{
        const i=GRIMOIRE.indexDe(GRIMOIRE_FICHES.pages()[cle]), pf=GRIMOIRE.pageFlip()
        return i>=0 && [i,i+1].includes(pf.getCurrentPageIndex()) && pf.getState()==='read' && !GRIMOIRE.defileEnCours()
    },cle,{timeout:10000})
    await attendrePage('comp-g')
    await p.evaluate(()=>GRIMOIRE_FICHES.agir({dataset:{fa:"forger"}}))
    await attendrePage('forge-g')
    assert.equal(await p.locator('.arme-forge:visible').count(),6)
    assert.equal(await p.locator('.forge-dans-livre .forge-cout:visible').count(),0)
    for (const [width,height] of [[1024,768],[1194,834],[1280,920]]) {
        await p.setViewportSize({width,height})
        await wait(550)
        const positions = await p.evaluate(()=>{
            const zone = s=>document.querySelector(s).getBoundingClientRect()
            return [!zone('#forge-nom').width,!zone('.forge-cap').width,!zone('#forge-dissoudre').width,
                zone('.arme-forge').right < zone('.fonderie').left,
                document.querySelector('.fonderie img').naturalWidth>0,
                Math.abs(zone('.fonderie').width-zone('.illustration-forge').width)<1,
                Math.abs(zone('.fonderie').height-zone('.illustration-forge').height)<1,
                Math.abs(zone('.pli-fonderie img').left-zone('.fonderie img').left)<2,
                !zone('.illustration-forge .entete-fiche').height,
                zone('.codex-ou').top>zone('.arme-forge').bottom,
                zone('.livre-codex').bottom<zone('.page-codex').bottom]
        })
        assert(positions.every(Boolean),width+' '+positions)
        if(process.env.CAPTURES)await p.screenshot({path:process.env.CAPTURES+'/forge-'+width+'.jpg'})
    }
    const dissoudre = p.locator('#forge-dissoudre')
    assert(await dissoudre.isDisabled())
    assert.equal(await p.locator('#forge-livre-apercu').innerText(),'')
    await p.click('[data-arme="Magie"]')
    await p.waitForSelector('.sceau-forge')
    await p.waitForFunction(()=>[...document.querySelectorAll('.page-forge[inert]')].filter(el=>
        getComputedStyle(el).maskImage!=='none' && el.style.opacity).length===2)
    if(process.env.CAPTURES) {
        await wait(160)
        await p.screenshot({path:process.env.CAPTURES+'/sceau.jpg'})
    }
    await p.waitForSelector('.sceau-forge',{state:'detached'})
    await p.waitForSelector('#forge-nom')
    assert(await p.locator('.fonderie').isHidden())
    assert(await dissoudre.isEnabled())
    assert(await p.locator('#forge-livre-gauche .forge-arme svg').isVisible())
    assert(await p.locator('.droite #forge-dissoudre').isVisible())
    assert(await p.locator('.droite #forge-livre-apercu').isVisible())
    assert.equal(await p.locator('#forge-nom').getAttribute('placeholder'),'Nom de la compétence')
    const capture=async nom=>{if(process.env.CAPTURES)await p.screenshot({path:process.env.CAPTURES+'/'+nom+'.jpg'})}
    const tient = async s=>assert.deepEqual(await p.locator(s).evaluate(e=>
        [e,...e.querySelectorAll('.forge-grimoire-groupe,section,button')].filter(b=>
            b.scrollHeight>b.clientHeight+1 || b.scrollWidth>b.clientWidth+1).map(b=>
            [b.className,b.scrollWidth,b.clientWidth,b.scrollHeight,b.clientHeight])),[],s)
    await capture('creation')
    assert.deepEqual(await p.evaluate(()=>{
        const avant = window.atoutRace
        const montre = (Fatigue, nom='Attaque magique')=>ligneEffetsCarte({Fatigue,Effets_Compiles:[{nom,desc:'10 dégâts'}]}, {}, {resumeForge:true}).includes("encart-surpuissance")
        const result = [montre(69),montre(70),montre(95)]
        window.atoutRace=()=>({sansSurpuissanceOffensive:true})
        result.push(montre(95),montre(95,'Soin'))
        window.atoutRace=avant
        return result
    }),[false,true,true,false,true])
    assert(await p.locator('#forge-surpuissance').isHidden())
    await p.fill('#forge-nom','Essai de magie')
    await p.click('[data-fa=guide-effets]')
    await p.waitForSelector('#guide-effets:not([inert])')
    await wait(350)
    await capture('guide')
    assert(await p.locator('#forge-nom').isHidden())
    assert.doesNotMatch((await p.locator('.guide-effets').allInnerTexts()).join(' '),/Distance|Durée \+|étalement/)
    await p.click('[data-fa=guide-effets]')
    await p.click('[data-fa=guide-personnalisation]')
    await wait(350)
    await capture('manuel')
    await tient('#guide-effets')
    await tient('#guide-gauche')
    assert.match(await p.locator('#guide-gauche').innerText(),/95/)
    assert.match(await p.locator('#guide-effets').innerText(),/Étalement des dégâts/)
    await p.click('[data-fa=guide-personnalisation]')
    await p.click('.forge-entete .forge-arme')
    await p.click('.changer-arme [data-arme="Magie"]')
    assert.equal(await p.inputValue('#forge-nom'),'Essai de magie')
    await p.setViewportSize({width:1024,height:768})
    await wait(550)
    await p.tap('.ajouter-forge')
    await wait(500)
    await capture('ajouts')

    await tient('#forge-menu-caracs')
    assert.equal(await p.locator('#forge-menu-caracs .desactive').count(),0)
    assert.equal(await p.locator('#forge-menu-caracs [data-bulle-effet=EFF_ATTAQUE_LOURDE]').count(),0)
    await p.click('#forge-menu-caracs [data-bulle-effet=EFF_PROVOCATION]')
    await wait(300)
    assert(await p.locator('.ajouter-forge[aria-expanded=false]').count())
    assert.equal(await p.evaluate(()=>forgeState.actions.length),1)
    await p.click('[data-menu=Type]')
    await wait(310)
    await capture('type')
    await p.click('.options-livre [data-bulle-effet=DUREE]')
    await p.waitForSelector('.duree-active')
    assert.equal(await p.evaluate(()=>forgeState.actions[0].baseDuree),1)
    await p.click('.duree-active')
    assert.equal(await p.evaluate(()=>forgeState.actions[0].baseDuree),0)
    await p.tap('[data-menu=Effet]')
    await wait(350)
    await capture('effets')
    await tient('.options-livre')
    assert.equal(await p.locator('.options-livre [data-mod=POUSSEE]').count(),1)
    await p.tap('.options-livre [data-mod=POUSSEE]')
    await wait(350)
    await capture('poussee')
    assert.equal(await p.evaluate(()=>forgeState.actions[0].mods.POUSSEE),1)
    assert.equal(await p.locator('.forge-action .forge-desc,.forge-action .forge-tag-mini,.forge-action .forge-compteur-duree').count(),0)

    await p.evaluate(()=>{
        const action = (element, Modificateur) => ({idInst:element,baseEffet:{Nom:'Attaque magique',Modificateur,Type_Mecanique:'Action/Global',Cout_PT:1,Valeur:2},count:1,mods:{},element})
        forgeState.actions=[action('Feu','INTELLIGENCE'),action('Glace','SAGESSE')]
        rafraichirForge()
    })
    await wait(350)
    if(process.env.CAPTURES)await p.screenshot({path:process.env.CAPTURES+'/magie.jpg'})
    assert.match(await p.locator('.forge-entete .forge-arme').textContent(),/Magie.*🔥.*❄/)
    assert.equal(await p.locator('.forge-entete .forge-element-pastille').count(),0)
    assert.equal(await p.locator('.forge-action .signe-forge.element').count(),2)
    await p.locator('[data-menu=Type]').first().click()
    await p.waitForSelector('[data-mod=DOT]')
    assert.match(await p.locator('[data-mod=DOT]').innerText(),/Étalement des dégâts/)
    await p.click('[data-fa=fermer-choix]')
    assert(await p.evaluate(()=>{
        const [a,b,arme] = [...document.querySelectorAll('.forge-entete .forge-tag-carac,.forge-entete .forge-arme')]
            .map(el=>el.getBoundingClientRect()).sort((a,b)=>a.left-b.left)
        return a.right < b.left && b.right < arme.left && Math.abs(a.top-arme.top)<3
    }))
    assert.equal(await p.locator('.titre-apercu-forge').textContent(),'Détails des Effets')
    await p.evaluate(()=>dissoudreCreationForge())
    await wait(300)
    assert(await dissoudre.isDisabled())
    await p.emulateMedia({reducedMotion:'reduce'})
    await p.click('[data-arme="Arme lourde CAC"]')
    assert.equal(await p.locator('.sceau-forge').count(),0)
    await p.emulateMedia({reducedMotion:'no-preference'})
    await p.fill('#forge-nom','Cri du rempart')
    await wait(850)
    await p.evaluate(()=>ajouterComposantPrincipal('EFF_PROVOCATION'))
    await wait(250)
    const controle = () => p.evaluate(()=>{
        const fs = forgeState, act = fs.actions[0]
        const d = fs.effetsBDD.find(a=>a.Nom==='Distance')
        const etat = window.etatSousEffetForge(d,act)
        const avant = fs.bilan.totalPC
        window.modifierModCount(act.idInst,d.id,1)
        const apres = fs.bilan.totalPC
        return [etat, avant, apres, act.mods[d.id]]
    })
    assert.deepEqual(await controle(), ['ok',1,3,1])
    assert.equal(await p.evaluate(()=>porteeReelleCarte(carteEnCoursDeForge(), null).portee),2)
    await wait(350)
    await p.click('#forge-dissoudre')
    assert.match(await p.locator('#question-dissolution').textContent(), /Êtes-vous certain/)
    await p.click('#confirmer-dissolution [value=non]')
    assert.equal(await p.inputValue('#forge-nom'),'Cri du rempart')
    await p.evaluate(()=>ajouterComposantPrincipal('EFF_ATTAQUE_LOURDE'))
    assert.deepEqual(await p.evaluate(()=>[forgeState.actions.length,forgeState.actions[0].mods.EFF_DISTANCE]),[1,1])
    await p.evaluate(()=>{
        modifierModCount(forgeState.actions[0].idInst,'EFF_DISTANCE',-1)
        ajouterComposantPrincipal('EFF_ATTAQUE_LOURDE')
    })
    assert.deepEqual(await controle(), ['incompatible',2,2,undefined])
    assert.equal(await p.evaluate(()=>porteeReelleCarte(carteEnCoursDeForge(), null).portee),1)
    await p.click('#forge-dissoudre')
    await p.click('#confirmer-dissolution [value=oui]')
    await wait(350)
    assert.deepEqual(await p.evaluate(()=>[document.getElementById('forge-nom').value,forgeState.armePrincipale,forgeState.actions.length,forgeState.bilan.totalPC]),['',null,0,0])
    const retarderLecture = () => p.evaluate(()=>{
        window.__avantLecture=col=>col==='Grimoire_Techniques' ? new Promise(resolve=>window.__liberer=resolve) : null
    })
    await retarderLecture()
    await p.click('.ouvrir-grimoire-codex')
    await p.waitForSelector('.annuler-sceau-forge')
    assert(await p.locator('.sceau-forge').isVisible())
    assert(await p.locator('#modale-grimoire-techniques[inert]').count())
    if(process.env.CAPTURES)await p.screenshot({path:process.env.CAPTURES+'/attente.jpg'})
    await p.evaluate(()=>{window.__avantLecture=null;window.__liberer()})
    await p.waitForSelector('.sceau-forge',{state:'detached'})
    await p.waitForSelector('[data-gt=fermer]')
    await p.click('[data-gt=fermer]')
    assert(await p.locator('.accueil-forge .codex-armes').isVisible())
    await retarderLecture()
    await p.click('.ouvrir-grimoire-codex')
    await p.click('.annuler-sceau-forge')
    await p.waitForSelector('.sceau-forge',{state:'detached'})
    await p.evaluate(()=>{window.__avantLecture=null;window.__liberer()})
    assert(await p.locator('#modale-grimoire-techniques').isHidden())
    await p.evaluate(()=>{__docs['Grimoire_Techniques/Garde']={Nom:'Garde',Arme:'Arme lourde CAC',
        Composants:{actions:[{baseEffetId:'EFF_PROVOCATION',count:1}]}}})
    await p.click('.ouvrir-grimoire-codex')
    await p.waitForSelector('#modale-grimoire-techniques:not([inert]) article[data-id="Garde"] [data-gt=choisir]')
    await p.click('[data-gt=choisir]')
    await p.waitForSelector('.sceau-forge')
    await p.waitForSelector('.sceau-forge',{state:'detached'})
    await p.evaluate(()=>{delete __docs['Grimoire_Techniques/Garde']})
    await p.waitForSelector('#forge-nom')
    assert.equal(await p.inputValue('#forge-nom'),'Garde')
    assert.equal(await p.locator('.page-forge[inert],#modale-grimoire-techniques[inert]').count(),0)
    await p.evaluate(()=>{
        GRIMOIRE_FICHES.rangerLaForge()
        __docs["Grimoire_Techniques/T1"]={Nom:'Tir',Arme:'Arme légère Distance',Effets_Compiles:[]}
        __docs["Grimoire_Techniques/T2"]={Nom:'Flèche',Arme:'Arme légère Distance',Effets_Compiles:[{nom:'Distance',desc:"Portée de l'arme + 2 hexagones"}]}
        GRIMOIRE_TECHNIQUES.ouvrir()
    })
    await p.waitForSelector('.gt-technique')
    assert.equal(await p.locator('.gt-onglet').count(),1)
    await p.click('.gt-niveaux summary')   // (v669) dans le choix du niveau
    await p.click('[data-gt=mode]')
    assert.equal(await p.locator('.gt-effets').filter({hasText:'(+ Portée de l’arme)'}).count(),2)
    await p.click('[data-gt=nouvelle]')
    await p.evaluate(()=>{selectionnerArme("Arme lourde CAC");ajouterComposantPrincipal("EFF_PROVOCATION")})
    assert.deepEqual(await controle(),['ok',1,3,1])
    await p.evaluate(()=>ajouterComposantPrincipal('EFF_ATTAQUE_LOURDE'))
    assert.deepEqual(await p.evaluate(()=>[forgeState.actions.length,forgeState.actions[0].mods.EFF_DISTANCE]),[1,1])
    await p.evaluate(()=>{
        modifierModCount(forgeState.actions[0].idInst,'EFF_DISTANCE',-1)
        ajouterComposantPrincipal('EFF_ATTAQUE_LOURDE')
    })
    assert.deepEqual(await controle(),['incompatible',2,2,undefined])
    await p.evaluate(()=>{fermerForgeCompetence();GRIMOIRE_TECHNIQUES.fermer()})
    await p.route('**/portrait-test.svg',r=>r.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32"><circle r="10" cx="16" cy="16"/></svg>'}))
    for(const nom of ['Compagne A','Compagne B']) {
        await p.evaluate(async nom=>{
            const id='PNJ_'+nom
            if(nom==='Compagne A')PERSOS_JOUEURS_PARTIE.push({idPersonnage:id,librePourTous:true,urlPortraitReference:"img:portrait-test.svg"})
            else __docs["Personnages/"+id]={ID_Partie:"P1",URL_Avatar_Equipe:"img:portrait-test.svg"}
            await DISCUSSION.ouvrir({nom,id,fiche:nom==='Compagne A'?{}:{URL_Cloudinary:"img:ancien.svg"}})
        },nom)
        await p.waitForSelector('#discussion-privee img.pnj')
        assert.match(await p.locator('#discussion-privee img.pnj').getAttribute('src'),/portrait-test.svg/)
        await p.evaluate(()=>DISCUSSION.fermer('pj'))
    }
    console.log('Forge et portraits vérifiés')
})
