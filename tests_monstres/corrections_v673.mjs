// v673 — « Durée + » sur un seul effet de la compétence (jamais l'Étalement), le panneau qui demande lequel, la même
// règle pour les cartes d'avant ; Repli sans orbe.
import assert from 'node:assert/strict';
import { testerEnPartie } from './partie_simulee.mjs';

await testerEnPartie(async ({p, wait}) => {
    p.setDefaultTimeout(8000)
    const capture = nom => process.env.CAPTURES ? p.screenshot({path:`${process.env.CAPTURES}/${nom}.png`}) : null
    await p.setViewportSize({width:1194,height:834})
    await p.evaluate(() => {
        const effet = (Nom,Type_Mecanique,plus={}) => ({Nom,Type_Mecanique,Modificateur:'INTELLIGENCE',Cout_PT:'0,1',Description:Nom,...plus})
        window.EFFETS_BDD_CACHE = {
            MAGIE:effet('Attaque Magique','Action/Global',{Valeur:3}), REPLI:effet('Repli','Action/Global',{Valeur:2}),
            DOT:effet('Durée étalement dégâts','Duree',{Tours:2,Cout_PT:'/1,3'}), DUREE:effet('Durée +','Duree',{Pourcent_Max:3}),
            PEUR:effet('Peur','Magique',{Tours:2,Pourcent_Base:10,Pourcent_Max:50}), SILENCE:effet('Silence','Magique',{Tours:2,Pourcent_Base:10,Pourcent_Max:50}),
            EMPOISONNEMENT:effet('Empoisonnement','Magique',{Tours:2,Pourcent_Base:10,Pourcent_Max:50})
        }
        window.outilsForge.typesArmesEquipeesPourForge = () => null
        window.GRIMOIRE_FICHES.ouvrir('H1','onglet-competences')
    })
    const attendre = cle => p.waitForFunction(cle => {
        const i = GRIMOIRE.indexDe(GRIMOIRE_FICHES.pages()[cle]), pf = GRIMOIRE.pageFlip()
        return i >= 0 && [i,i+1].includes(pf.getCurrentPageIndex()) && pf.getState() === 'read' && !GRIMOIRE.defileEnCours()
    }, cle, {timeout:15000})
    await attendre('comp-g')
    await p.evaluate(() => GRIMOIRE_FICHES.agir({dataset:{fa:'forger'}}))
    await attendre('forge-g')
    await p.click('[data-arme="Magie"]')
    await p.waitForSelector('.sceau-forge')
    await p.waitForSelector('.sceau-forge',{state:'detached'})

    const poser = mods => p.evaluate(mods => {
        const action = (id,cle,mods={}) => ({idInst:id,baseEffet:forgeState.effetsBDD.find(e=>e.id===cle),count:1,mods,zoneHexes:[],baseDuree:0,modsDuree:{},...(cle==='MAGIE'?{element:'Arcane'}:{})})
        forgeState.actions = [action('A','MAGIE',mods), action('R','REPLI')]
        rafraichirForge()
    }, mods)
    const durees = () => p.evaluate(() => Object.fromEntries(Object.entries(forgeState.actions[0].modsDuree).filter(([,n])=>n)))
    const menuType = async () => { await wait(350); await p.tap('[data-menu=Type]'); await wait(400) }
    const DUREE = '.options-livre [data-bulle-effet=DUREE]', option = nom => `.options-livre .option-livre:has-text("${nom}")`

    // L'Étalement (et une durée fixe) seul : pas de « Durée + ».
    await poser({DOT:1,EMPOISONNEMENT:1})
    assert.equal(await p.evaluate(()=>[...document.querySelectorAll('[data-menu=Type] + template')].some(t=>/Durée \+/.test(t.innerHTML))),false,'ni Étalement ni durée fixe')
    // Un seul effet possible : posé tout de suite.
    await poser({DOT:1,PEUR:1}); await menuType()
    assert.equal(await p.locator(DUREE).count(),1)
    await p.tap(DUREE)
    assert.deepEqual(await durees(),{PEUR:1})
    // Plusieurs : le panneau demande lequel, sans l'Étalement.
    await poser({DOT:1,PEUR:1,SILENCE:1}); await menuType()
    assert.equal(await p.locator(DUREE).count(),1,'un seul « Durée + » dans le menu')
    await p.tap(DUREE); await wait(300)
    assert.deepEqual(await durees(),{},'rien de posé avant le choix')
    assert.equal(await p.locator('#choix-forge h3').innerText(),'Durée + : sur quel effet ?')
    assert.deepEqual((await p.locator('.options-livre .option-livre > span').allInnerTexts()).map(t=>t.trim()).sort(),['Peur','Silence'])
    await capture('duree-panneau')
    await p.tap(option('Peur'))
    assert.deepEqual(await durees(),{PEUR:1})
    // Encore sur le même : un tour de plus ; sur l'autre : les tours y passent.
    await menuType(); await p.tap(DUREE); await wait(300); await capture('duree-panneau-2')
    await p.tap(option('Peur')); assert.deepEqual(await durees(),{PEUR:2})
    await menuType(); await p.tap(DUREE); await wait(300)
    await p.tap(option('Silence')); assert.deepEqual(await durees(),{SILENCE:2})
    assert.equal(await p.locator('.duree-active').count(),1)
    await wait(350); await capture('forge')

    // Repli : plus d'orbe, les autres gardent la leur.
    const ligne = id => p.locator(`.forge-nom-effet[data-bulle-effet=${id}] .gt-orbe`).count()
    assert.equal(await ligne('REPLI'),0,'Repli sans orbe')
    assert.deepEqual(await p.evaluate(() => ['Repli','Contre'].map(n => !!GRIMOIRE_TECHNIQUES.orbe(n))),[false,true])

    // Une carte d'avant : un seul effet prolongé, celui qui en a le plus ; l'Étalement revient à sa durée ; le texte suit.
    const span = n => ` <span style="color:#9333ea;">(+ ⏳ ${n} Trs)</span>`
    const r = await p.evaluate(([un,deux]) => {
        const carte = { Fatigue:30, Composants:{actions:[{baseEffetId:'MAGIE',count:1,mods:{DOT:1,PEUR:1,SILENCE:1},modsDuree:{DOT:3,PEUR:1,SILENCE:2}}]},
            Effets_Compiles:[{nom:'Attaque Magique',desc:'3',isMod:false},{nom:'Peur',desc:'Peur'+un,isMod:true},{nom:'Silence',desc:'Silence'+deux,isMod:true},
                {nom:'Durée étalement dégâts',desc:'Dégâts ou soins divisés par 5 : rien au lancement, une part à chaque fin de manche pendant 5 tours.'+un,isMod:true}] }
        uneSeuleDuree(carte)
        const fois1 = JSON.stringify(carte)
        return { durees:carte.Composants.actions[0].modsDuree, textes:carte.Effets_Compiles.map(e=>e.desc), stable:JSON.stringify(uneSeuleDuree(carte)) === fois1,
            vide:uneSeuleDuree(null), sans:JSON.stringify(uneSeuleDuree({Nom:'x'})) }
    }, [span(1),span(2)])
    assert.deepEqual(r.durees,{SILENCE:2})
    assert.deepEqual(r.textes,['3','Peur','Silence'+span(2),'Dégâts ou soins divisés par 2 : rien au lancement, une part à chaque fin de manche pendant 2 tours.'])
    assert(r.stable && r.vide === null && r.sans === '{"Nom":"x"}')
    console.log('v673 : OK')
})
