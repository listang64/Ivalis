import assert from 'node:assert/strict'
import { appliquerIntention } from '../cerveau_combat.js'
import { construireEtatCombat } from '../combat_etat.js'
import { testerEnPartie } from './partie_simulee.mjs'

const perso=(id,camp)=>({idPersonnage:id,PV_Max:80,PV_Actuels:80,Fatigue_Max:100,Fatigue_Actuelle:100,
    Esquive:0,Parade:0,Critique:0,Etats_Alteres:[],statut:'Vivant',camp})
const etat = construireEtatCombat({
    idPartie:'G',cerveau:'P',graine:5,
    combattants:[{...perso('H','Allié'),idJoueur:'P'},{...perso('M','Ennemi'),estMonstre:true}],
    positions:{H:{q:0,r:0},M:{q:3,r:0}},
    partie:{Phase_Combat:'Resolution',Tour_Combat:1,Ordre_Initiative:['H','M'],
        File_Attente_Combat:[{idPersonnage:'H',idCarte:'C'},{idPersonnage:'M',idCarte:'CM'}]}
})
const pas=(type,q,apres=false)=>({type,apres,vers:{q,r:0},portee:2})
for(const trajet of [
    [pas('bond',2),pas('bond',1,true),pas('repli',-1,true)],
    [pas('repli',2),pas('bond',0,true)]
]){
    const r=appliquerIntention(etat,{id:'I',type:'carte',acteur:'H',poste:'P',idCarte:'C',
        attaques:[{nom:'Attaque lourde',valeurBrute:8,cibles:['M'],rangeMax:1}],alterations:[],coutFatigue:10,trajet},null)
    const ordre=r.entree.etapes.map(e=>e.type).filter(t=>['carte','repli','bond'].includes(t))
    assert.deepEqual(ordre,[trajet[0].type,'carte',...trajet.slice(1).map(t=>t.type)])
    assert.equal(r.etat.combattants.H.q,trajet.at(-1).vers.q)
    assert.equal(r.etat.combattants.M.pv,72)
    assert.equal(etat.combattants.H.q,0)
}
console.log('Déplacements avant et après la frappe validés')
await testerEnPartie(async({p,wait})=>{
    p.setDefaultTimeout(7500)
    await p.emulateMedia({reducedMotion:'reduce'})
    await p.setViewportSize({width:1024,height:768})
    await p.evaluate(()=>{
        const e=(Nom,Type_Mecanique='Action/Global',data={})=>({Nom,Type_Mecanique,Cout_PT:1,Modificateur:'AUCUN',Valeur:1,...data})
        window.EFFETS_BDD_CACHE={
            FEU:e('Attaque Magique'),BOND:e('Bond'),REPLI:e('Repli'),INIT:e('Initiative +'),PUR:e('Purification'),
            DIST:e('Distance','Spatial'),PROV:e('Provocation','Action/Global',{Type_Mecanique_2:'Magique'}),
            EFF_BRULE:e('Brûlé','Magique',{Pourcent_Base:10}),EFF_GLACE:e('Glacé','Magique',{Pourcent_Base:10}),
            EFF_ELECTRIFIE:e('Électrifié','Magique',{Pourcent_Base:10})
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
    await p.evaluate(()=>{window.capFatigueDeCarac=()=>200;rafraichirForge()})
    const suite='[data-menu="Attaque / Soin"]'
    const bouton=id=>'#forge-menu-caracs [data-bulle-effet='+id+']'
    const menu=nom=>p.tap('[data-menu="'+nom+'"]')
    const option=id=>'.options-livre [data-bulle-effet='+id+']'
    await p.tap('.ajouter-forge')
    assert.equal(await p.locator(bouton('INIT')).count(),0)
    await p.tap(bouton('BOND'))
    await p.tap(suite)
    await p.tap(bouton('FEU'))
    await p.tap('#modale-choix-element [data-element=Glace]')
    for (const id of ['INIT','DIST']) {await menu('Type');await p.tap(option(id))}
    for (const id of ['BOND','REPLI','EFF_BRULE','PUR']) {await menu('Effet');await p.tap(option(id))}
    await menu('Effet')
    for (const id of ['BOND','REPLI','EFF_ELECTRIFIE']) assert.equal(await p.locator(option(id)).count(),0)
    await p.tap('[data-fa=fermer-choix]')
    await wait(300)
    const lire=()=>p.evaluate(()=>forgeState.actions.map(a=>[a.baseEffet.id,Object.keys(a.mods)]))
    assert.deepEqual(await lire(),[['BOND',[]],['FEU',['INIT','DIST','EFF_BRULE']],['PUR',[]],['BOND',[]],['REPLI',[]]])
    assert.equal(await p.locator('[data-menu=Type]').count(),1)
    if(process.env.CAPTURES)await p.screenshot({path:process.env.CAPTURES+'/mouvements.jpg'})
    assert(await p.locator(".bilan-enclume").evaluate(el=>el.scrollHeight<=el.clientHeight+1),"Les commandes doivent rester visibles")
    await p.tap(suite)
    await p.tap(bouton('FEU'))
    for(const id of ['Foudre','Arcane','Glace'])assert(await p.locator('#modale-choix-element [data-element='+id+']').isDisabled())
    await p.tap('#modale-choix-element [data-element=Feu]')
    await p.evaluate(()=>{
        forgeState.actions=[]
        ajouterComposantPrincipal('PUR')
        modifierModCount(forgeState.actions[0].idInst,'PROV',1)
    })
    assert.deepEqual(await lire(),[['PUR',[]]])
    console.log('Menus, incompatibilités, deux éléments et isolation des mouvements vérifiés')
})
