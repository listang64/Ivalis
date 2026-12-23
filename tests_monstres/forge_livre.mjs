import assert from 'node:assert/strict';
import { testerEnPartie } from './partie_simulee.mjs';

await testerEnPartie(async ({p, wait})=>{
    p.setDefaultTimeout(5000)
    await p.evaluate(()=>{
        window.EFFETS_BDD_CACHE = {
            EFF_PROVOCATION:{Nom:'Provocation', Modificateur:'AUCUN',Type_Mecanique:'Action/Global', Type_Mecanique_2:'Physique',Cout_PT:1,Pourcent_Base:10,Pourcent_Max:60,Tours:2,Description:'Provoque'},
            EFF_ATTAQUE_LOURDE:{Nom:'Attaque lourde',Modificateur:'FORCE',Type_Mecanique:'Action/Global',Cout_PT:1,Valeur:2,Description:'Inflige des dégâts'},
            EFF_DISTANCE:{Nom:'Distance',Modificateur:'AUCUN',Type_Mecanique:'Spatial',Cout_PT:2,Valeur:1,Description:'Améliore la portée'}
        }
        window.outilsForge.typesArmesEquipeesPourForge=()=>null
        window.GRIMOIRE_FICHES.ouvrir('H1','onglet-competences')
    })
    await wait(1800)
    await p.evaluate(()=>GRIMOIRE_FICHES.agir({dataset:{fa:"forger"}}))
    await wait(1900)
    assert.equal(await p.locator('.arme-forge:visible').count(),6)
    assert.equal(await p.locator('.forge-dans-livre .forge-cout:visible').count(),0)
    for (const [width,height] of [[1024,768],[1194,834],[1280,920]]) {
        await p.setViewportSize({width,height})
        await wait(550)
        const positions = await p.evaluate(()=>{
            const zone = s=>document.querySelector(s).getBoundingClientRect()
            const cap = zone('.forge-cap'), fatigue = zone('.forge-medaillon-fatigue')
            return [zone('#forge-nom').bottom < cap.top, Math.abs(cap.top-fatigue.top)<2,
                Math.abs(cap.width-fatigue.width)<2, !zone("#forge-surpuissance").height, zone('#forge-dissoudre').top>cap.bottom,
                zone('.codex-ou').top>zone('.arme-forge').bottom,
                zone('.livre-codex').bottom<zone('.page-codex').bottom]
        })
        assert(positions.every(Boolean),width+' '+positions)
        if(process.env.CAPTURES)await p.screenshot({path:process.env.CAPTURES+'/forge-'+width+'.jpg'})
    }
    const dissoudre = p.locator('#forge-dissoudre')
    assert(await dissoudre.isDisabled())
    assert.equal(await p.locator('#forge-livre-apercu').innerText(),'')
    await p.fill('#forge-nom','Nom')
    assert(await dissoudre.isEnabled())
    await p.fill('#forge-nom','  ')
    assert(await dissoudre.isDisabled())
    await p.click('[data-arme="Magie"]')
    await wait(800)
    assert(await dissoudre.isEnabled())
    await p.evaluate(()=>{
        const action = (element, Modificateur) => ({idInst:element,baseEffet:{Nom:'Attaque magique',Modificateur,Type_Mecanique:'Action/Global',Cout_PT:1,Valeur:2},count:1,mods:{},element})
        forgeState.actions=[action('Feu','INTELLIGENCE'),action('Glace','SAGESSE')]
        rafraichirForge()
    })
    await wait(350)
    if(process.env.CAPTURES)await p.screenshot({path:process.env.CAPTURES+'/magie.jpg'})
    assert.match(await p.locator('.forge-entete .forge-arme').textContent(),/Magie.*🔥.*❄/)
    assert(await p.evaluate(()=>{
        const [a,b,arme] = [...document.querySelectorAll('.forge-entete .forge-tag-carac,.forge-entete .forge-arme')]
            .map(el=>el.getBoundingClientRect()).sort((a,b)=>a.left-b.left)
        return a.right < b.left && b.right < arme.left && Math.abs(a.top-arme.top)<3
    }))
    assert.equal(await p.locator('.titre-apercu-forge').textContent(),'Votre Compétence')
    await p.evaluate(()=>dissoudreCreationForge())
    await wait(300)
    assert(await dissoudre.isDisabled())
    await p.fill('#forge-nom','Cri du rempart')
    await p.click('[data-arme="Arme lourde CAC"]')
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
    assert.deepEqual(await controle(), ['incompatible',2,2,undefined])
    assert.equal(await p.evaluate(()=>porteeReelleCarte(carteEnCoursDeForge(), null).portee),1)
    await p.click('#forge-dissoudre')
    await p.click('#confirmer-dissolution [value=oui]')
    await wait(350)
    assert.deepEqual(await p.evaluate(()=>[document.getElementById('forge-nom').value,forgeState.armePrincipale,forgeState.actions.length,forgeState.bilan.totalPC]),['',null,0,0])
    await p.click('.ouvrir-grimoire-codex')
    await p.waitForSelector('[data-gt=fermer]')
    await p.click('[data-gt=fermer]')
    await p.evaluate(()=>{
        GRIMOIRE_FICHES.rangerLaForge()
        __docs["Grimoire_Techniques/T1"]={Nom:'Tir',Arme:'Arme légère Distance',Effets_Compiles:[]}
        __docs["Grimoire_Techniques/T2"]={Nom:'Flèche',Arme:'Arme légère Distance',Effets_Compiles:[{nom:'Distance',desc:"Portée de l'arme + 2 hexagones"}]}
        GRIMOIRE_TECHNIQUES.ouvrir()
    })
    await p.waitForSelector('.gt-technique')
    assert.equal(await p.locator('.gt-onglet').count(),1)
    assert.equal(await p.locator('.gt-effets').filter({hasText:'(+ Portée de l’arme)'}).count(),2)
    await p.click('[data-gt=nouvelle]')
    await p.evaluate(()=>{selectionnerArme("Arme lourde CAC");ajouterComposantPrincipal("EFF_PROVOCATION")})
    assert.deepEqual(await controle(),['ok',1,3,1])
    await p.evaluate(()=>ajouterComposantPrincipal('EFF_ATTAQUE_LOURDE'))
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
