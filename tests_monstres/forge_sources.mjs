import assert from 'node:assert/strict'
import { testerEnPartie } from './partie_simulee.mjs'
import { creerZonePure } from '../moteur_pur.js'

const impacts = [{valeurBrute:20, partZone:50, typeRes:'Magique'}, {valeurBrute:10, partZone:50, typeRes:'Magique'}]
const nappe = attaques => creerZonePure({version:1}, {attaques}, [{q:1,r:0}], null)
assert.equal(nappe(impacts).degats.valeurBrute,10)
assert.equal(nappe(impacts.map(a=>({...a,typesPartages:true}))).degats.valeurBrute,15)

await testerEnPartie(async ({p,wait})=>{
    p.setDefaultTimeout(7500)
    await p.emulateMedia({reducedMotion:'reduce'})
    await p.setViewportSize({width:1024,height:768})
    await p.evaluate(()=>{
        const effet = (Nom,Type_Mecanique='Action/Global',data={})=>({
            Nom,Type_Mecanique,Modificateur:'AUCUN',Cout_PT:1,Valeur:1,...data
        })
        window.EFFETS_BDD_CACHE = {
            FEU:effet('Attaque Magique','Action/Global',{Modificateur:'INTELLIGENCE',Valeur:4,Effet_Base:'4 dégâts magiques'}),
            SOIN:effet('Soin','Action/Global',{Modificateur:'SAGESSE',Valeur:3,Effet_Base:'3 points de soin'}),
            LOURDE:effet('Attaque lourde'), PEUR:effet('Peur','Magique',{Modificateur:'INTELLIGENCE'}),
            DIST:effet('Distance','Spatial'), ZONE:effet('Zone','Spatial',{Zone_Pct_2:20}),
            DOT:effet('Durée étalement dégâts','Duree',{Tours:2,Cout_PT:'/1,3'}),
            DUREE:effet('Durée +','Duree'),
            EFF_BRULE:effet('Brûlé','Magique',{Pourcent_Base:10,Pourcent_Max:50}),
            EFF_GLACE:effet('Glacé','Magique',{Pourcent_Base:10,Pourcent_Max:50})
        }
        window.outilsForge.typesArmesEquipeesPourForge=()=>null
        window.GRIMOIRE_FICHES.ouvrir('H1','onglet-competences')
    })
    const attendre=cle=>p.waitForFunction(cle=>{
        const i=GRIMOIRE.indexDe(GRIMOIRE_FICHES.pages()[cle]), pf=GRIMOIRE.pageFlip()
        return i>=0 && [i,i+1].includes(pf.getCurrentPageIndex()) && pf.getState()==='read' && !GRIMOIRE.defileEnCours()
    },cle,{timeout:15000})
    await attendre('comp-g')
    await p.evaluate(()=>GRIMOIRE_FICHES.agir({dataset:{fa:"forger"}}))
    await attendre('forge-g')
    await p.tap('[data-arme="Magie"]')
    await p.fill('#forge-nom','Double éclat')
    await p.evaluate(()=>{forgeState.caracs={int:30,sag:30};rafraichirForge()})
    const suite='[data-menu="Attaque / Soin"]'
    const choisir=id=>p.tap('#forge-menu-caracs [data-bulle-effet='+id+']')
    const element=id=>p.tap('#modale-choix-element [data-element='+id+']')
    const capture=async nom=>{if(process.env.CAPTURES){await wait(300);await p.screenshot({path:process.env.CAPTURES+'/'+nom+'.jpg'})}}
    await p.tap('.ajouter-forge')
    await choisir('FEU')
    await element('Feu')
    await p.waitForSelector(suite+':enabled')
    assert(await p.locator('.ajouter-forge').isHidden())
    // (v668) Plus de bulle du bonus à côté de Magie : l'élément se change sur son symbole, devant l'attaque.
    const pastille = p.locator('.forge-action .signe-forge.element')
    const ligne = id => p.locator('.forge-action .forge-nom-effet[data-bulle-effet='+id+']')
    assert.equal(await pastille.textContent(),'🔥')
    assert.equal(await p.locator('#forge-element-affichage').textContent(),'')
    assert.doesNotMatch(await p.locator('.forge-entete').innerText(),/Bonus/i)
    assert.equal(await ligne('FEU').locator('.degats').textContent(),'4 dégâts')
    assert.equal(await ligne('EFF_BRULE').locator('.chance').textContent(),'5%')
    assert.equal(await p.locator('.forge-action .forge-element-pastille').count(),0)
    await pastille.tap()
    await element('Glace')
    assert.equal(await pastille.textContent(),'❄️')
    await p.tap('[data-menu=Effet]')
    await p.tap('.options-livre [data-bulle-effet=EFF_BRULE]')
    assert.equal(await ligne('EFF_BRULE').locator('.signe-forge .gt-orbe').count(),1)   // (v669) l'orbe du Grimoire
    assert.equal(await ligne('EFF_BRULE').locator('.chance').textContent(),'10%')
    assert.equal(await ligne('EFF_GLACE').locator('.chance').textContent(),'5%')
    // (v669) « Détails des Effets » : les deux états, l'offert compris.
    assert.deepEqual((await p.locator('.detail-effet:not(.absent) button').allInnerTexts()).sort(),['Brûlé','Glacé'])
    await capture('croise')
    await ligne('EFF_BRULE').locator('../..').locator('.forge-btn-moins').tap()
    await pastille.tap()
    await element('Feu')
    await p.tap(suite)
    assert.deepEqual((await p.locator('#forge-menu-caracs button').evaluateAll(bs=>bs.map(b=>b.dataset.bulleEffet))).sort(),['SOIN'])   // (v668) une seule attaque
    await capture('choix')
    await p.tap('[data-fa=fermer-choix]')
    // Une carte forgée avant la v668, avec ses deux attaques, reste lisible et jouable.
    await p.evaluate(()=>{
        forgeState.actions.push({...forgeState.actions[0],idInst:'ANCIENNE',mods:{},modsDuree:{},zoneHexes:[],element:'Glace'})
        rafraichirForge()
    })
    await p.waitForSelector(suite+':enabled')
    assert.equal(await p.locator('.forge-action').count(),1)
    assert.equal(await p.locator('[data-menu=Type]').count(),1)
    const type=async id=>{await p.tap('[data-menu=Type]');await p.tap('.options-livre [data-bulle-effet='+id+']')}
    await type('DIST')
    await type('ZONE')
    // (v668) La Zone ajoutée ouvre son éditeur ; ce qu'on y coche va sur l'attaque.
    await p.waitForSelector('#modale-editeur-zone',{state:'visible'})
    await capture('editeur-zone')
    await p.evaluate(()=>{clicHexagoneZone(1,0);fermerEditeurZone(true)})
    assert.deepEqual(await p.evaluate(()=>[forgeState.actions[0].element,forgeState.actions[0].zoneHexes.length>0]),['Feu',true])
    await p.evaluate(()=>{
        const a=forgeState.actions[0]
        a.zoneHexes=[{q:0,r:0},{q:1,r:0}];a.mods.ZONE=2
        rafraichirForge()
    })
    await type('DOT')
    const resultat = await p.evaluate(async ()=>{
        const carte=carteEnCoursDeForge()
        window.PERSOS_PARTIE=[{idPersonnage:'H1',camp:'Allié',prenom:'Ilda',classe:'',race:'Humain',xp:0,PV_Max:40,PV_Actuels:40,Etats_Alteres:[],statut:'Vivant'}]
        window.TOKENS_VTT_DATA={H1:{q:0,r:0}}
        window.COMPETENCES_CACHE={DEUX:carte}
        window.CACHE_COMPETENCES_GLOBAL={H1:window.COMPETENCES_CACHE}
        const r=await demarrerCiblage('DEUX',{extraire:true,idLanceur:'H1'})
        return {prix:forgeState.bilan.totalPC, attaques:r.attaques.map(a=>[a.element,a.enZone,a.rangeMax,a.toursEtalement]),
            relecture:techniquePourLaForge(carte).fatigue}
    })
    assert.deepEqual(resultat.attaques,[['Feu',true,2,2],['Glace',true,2,2]])
    assert(Math.abs(resultat.prix-(1+2/1.3+3*.2))<.0001)
    assert.equal(resultat.relecture,Math.floor(resultat.prix*5))
    await capture('duo')
    await p.tap(suite)
    assert.equal(await p.locator('#forge-menu-caracs button').count(),1)
    await choisir('SOIN')
    await p.waitForSelector('.forge-action .soin-sur-soi')
    assert(await p.locator(suite).isDisabled())
    assert.equal(await p.locator('.forge-action > .forge-ligne:not(.forge-sous-effet)').count(),3)
    assert.equal(await ligne('SOIN').locator('.soin').textContent(),'3 PV')
    assert.equal(await pastille.count(),2)
    const verifierLignes = async () => assert.deepEqual(await p.locator('.forge-action .forge-ligne-texte').evaluateAll(lignes =>
        lignes.filter(el=>el.scrollWidth>el.clientWidth+1).map(el=>el.innerText)),[])
    await verifierLignes()
    await capture('soin')
    const lignes = p.locator('.forge-action > .forge-ligne:not(.forge-sous-effet)')
    await lignes.nth(2).locator(`[aria-label="Monter l'effet"]`).tap()
    assert.equal(await lignes.nth(1).locator('.soin-sur-soi').count(),1)
    assert.deepEqual(await p.evaluate(()=>carteEnCoursDeForge().Composants.typesPartages),[0,2])
    await lignes.nth(1).locator(`[aria-label="Descendre l'effet"]`).tap()
    await p.locator('.forge-action .forge-compteur .forge-btn-moins').first().tap()
    assert.deepEqual(await p.evaluate(()=>[forgeState.actions[0].element,forgeState.actions[0].mods,forgeState.actions[0].zoneHexes.length]),['Glace',{DIST:1,ZONE:2,DOT:1},2])
    assert(await p.locator(suite).isDisabled())   // (v668) l'attaque restante suffit
    await p.evaluate(()=>dissoudreCreationForge())
    await p.tap('[data-arme="Arme lourde CAC"]')
    await p.tap('.ajouter-forge')
    await choisir('LOURDE')
    await p.tap(suite)
    assert.deepEqual(await p.locator('#forge-menu-caracs button').evaluateAll(bs=>bs.map(b=>b.dataset.bulleEffet)),['SOIN'])
    await choisir('SOIN')
    await p.waitForSelector('.forge-action .soin-sur-soi')
    assert(await p.locator(suite).isDisabled())
    await p.evaluate(()=>{
        const [attaque,soin]=forgeState.actions
        attaque.count=4
        soin.count=2
        for (const Nom of ['Empoisonnement','Provocation','Saignement']) {
            forgeState.effetsBDD.push({id:Nom,Nom,Modificateur:'FORCE',Pourcent_Base:10,Pourcent_Max:50,Cout_PT:1,Type_Mecanique:'Physique'})
            attaque.mods[Nom]=2
        }
        rafraichirForge()
    })
    for (const id of ['Empoisonnement','Provocation','Saignement']) {
        assert.equal(await ligne(id).locator('.signe-forge .gt-orbe').count(),1)
        assert.equal(await ligne(id).locator('.chance').textContent(),'20%')
    }
    assert.equal(await ligne('SOIN').locator('.soin').textContent(),'6 PV')
    await verifierLignes()
    await capture('etats')
    await p.setViewportSize({width:1440,height:900})
    await wait(600)
    await verifierLignes()
    await capture('etats-pc')
    await p.evaluate(()=>{forgeState.actions[0].count=6;rafraichirForge()})
    assert.equal(await ligne('LOURDE').locator('.degats.renforce').textContent(),'8 dégâts')
    assert.equal(await ligne('SOIN').locator('.soin.renforce').textContent(),'8 PV')
    assert.equal(await ligne('Saignement').locator('.chance.renforce').textContent(),'25%')
    await verifierLignes()
    console.log("Valeurs, symboles, sources, coûts, relecture, ciblage et retrait vérifiés")
})
