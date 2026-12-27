// v671 — FORGE ET GRIMOIRE (sphères, masse, flèche, en-tête Soin, « Effacer les filtres », encart du Grimoire), LA ROUE.
import assert from 'node:assert/strict'
import { testerEnPartie } from './partie_simulee.mjs'

await testerEnPartie(async ({ p, wait }) => {
    p.setDefaultTimeout(7500)
    const capture = async nom => { if (process.env.CAPTURES) { await wait(450); await p.screenshot({ path: process.env.CAPTURES + '/' + nom + '.png' }) } }
    await p.setViewportSize({ width: 1194, height: 834 })
    await p.evaluate(() => {
        const effet = (Nom, Type_Mecanique = 'Action/Global', plus = {}) => ({ Nom, Type_Mecanique, Modificateur: 'AUCUN', Cout_PT: 1, Valeur: 1, ...plus })
        const etat = (Nom, Modificateur) => effet(Nom, 'Magique', { Modificateur, Pourcent_Base: 10, Pourcent_Max: 60, Effet_Base: '10% de chance (max 60%)', Valeur: 0, Notes: 'Ce que fait ' + Nom })
        window.EFFETS_BDD_CACHE = {
            FEU: effet('Attaque Magique', 'Action/Global', { Modificateur: 'INTELLIGENCE', Valeur: 4 }),
            DISTO: effet('Distorsion mentale', 'Action/Global', { Modificateur: 'CHARISME', Valeur: 3 }),
            SOIN: effet('Soin', 'Action/Global', { Modificateur: 'SAGESSE', Valeur: 3 }),
            LOURDE: effet('Attaque lourde', 'Action/Global', { Modificateur: 'FORCE', Valeur: 5 }),
            EFF_BRULE: etat('Brûlé', 'INTELLIGENCE'), EFF_PEUR: etat('Peur', 'CHARISME'),
            EFF_SAIGNE: etat('Saignement', 'FORCE'), EFF_VIVE: etat('Vivacité', 'DEXTÉRITÉ')
        }
        window.outilsForge.typesArmesEquipeesPourForge = () => null
        window.GRIMOIRE_FICHES.ouvrir('H1', 'onglet-competences')
    })
    const attendre = cle => p.waitForFunction(cle => {
        const i = GRIMOIRE.indexDe(GRIMOIRE_FICHES.pages()[cle]), pf = GRIMOIRE.pageFlip()
        return i >= 0 && [i, i + 1].includes(pf.getCurrentPageIndex()) && pf.getState() === 'read' && !GRIMOIRE.defileEnCours()
    }, cle, { timeout: 15000 })
    await attendre('comp-g')
    await p.evaluate(() => GRIMOIRE_FICHES.agir({ dataset: { fa: 'forger' } }))
    await attendre('forge-g')
    const chercher = p.locator('.ouvrir-grimoire-codex'), boite = l => l.boundingBox()
    await wait(600)
    await capture('forge-accueil')
    await p.tap('[data-arme="Arme lourde CAC"]')
    await p.fill('#forge-nom', 'Brise-ligne')
    await p.evaluate(() => {
        const fs = forgeState
        fs.caracs = { int: 30, sag: 30, force: 30, dex: 30, cha: 30 }
        fs.actions = [{ idInst: 'A', baseEffet: fs.effetsBDD.find(e => e.id === 'LOURDE'), count: 2, mods: { EFF_SAIGNE: 1, EFF_VIVE: 1 }, modsDuree: {}, zoneHexes: [], baseDuree: 0 }]
        rafraichirForge()
    })
    await wait(700)
    // « Chercher dans le Grimoire », en bas de la page de gauche pendant la création.
    const dansPage = await p.evaluate(() => {
        const b = document.querySelector('.ouvrir-grimoire-codex').getBoundingClientRect(), page = document.getElementById('forge-livre-gauche').closest('.page-grimoire').getBoundingClientRect()
        return { b: b.toJSON(), page: page.toJSON() }
    })
    await capture('forge-creation')
    assert(dansPage.b.left >= dansPage.page.left && dansPage.b.right <= dansPage.page.right, 'sur la page de gauche')
    assert(dansPage.b.bottom > dansPage.page.bottom - dansPage.page.height * .16 && dansPage.b.bottom < dansPage.page.bottom, 'en bas')
    // Une sphère seulement pour les effets qui en ont une dans le Grimoire.
    const orbes = sel => p.locator(sel).locator('.gt-orbe').count()
    assert.equal(await orbes('.forge-nom-effet[data-bulle-effet=EFF_SAIGNE]'), 1)
    assert.equal(await orbes('.forge-nom-effet[data-bulle-effet=EFF_VIVE]'), 0, 'Vivacité n’a pas de sphère au Grimoire')
    assert.equal(await orbes('.detail-effet[data-effet=EFF_SAIGNE]'), 1)
    assert.equal(await orbes('.detail-effet[data-effet=EFF_VIVE]'), 0)

    // LE GRIMOIRE.
    await p.evaluate(async () => {
        const tech = (Nom, Arme, Fatigue, baseEffetId, count, mods = {}, element) => {
            const base = EFFETS_BDD_CACHE[baseEffetId], soin = baseEffetId === 'SOIN'
            __docs['Grimoire_Techniques/' + Nom] = { Nom, Arme, Fatigue, Initiative: 100 - Fatigue, Composants: { actions: [{ baseEffetId, count, mods, element }] },
                Effets_Compiles: [{ nom: base.Nom, desc: base.Valeur * count + (soin ? ' PV' : ' dégâts') }, ...Object.keys(mods).map(id => ({ nom: EFFETS_BDD_CACHE[id].Nom, isMod: true, desc: '20% de chance' }))] }
        }
        tech('Brasier I', 'Magie', 8, 'FEU', 2, {}, 'Feu')
        tech('Brasier II', 'Magie', 20, 'FEU', 5, {}, 'Feu')
        tech('Tempête I', 'Magie', 8, 'FEU', 2, { EFF_BRULE: 2, EFF_PEUR: 1, EFF_SAIGNE: 1, EFF_VIVE: 1 }, 'Feu')
        tech('Tempête II', 'Magie', 20, 'FEU', 5, { EFF_BRULE: 3, EFF_PEUR: 1, EFF_SAIGNE: 1, EFF_VIVE: 1 }, 'Feu')
        tech('Baume I', 'Magie', 10, 'SOIN', 4)
        tech('Baume II', 'Magie', 14, 'SOIN', 6)
        tech('Terreur I', 'Magie', 12, 'DISTO', 6)
        window.techniquePourLaForge = t => ({ ok: true, fatigue: t.Fatigue, initiative: t.Initiative })
        await ouvrirGrimoireForge()
    })
    const g = p.locator('#modale-grimoire-techniques')
    await g.locator('.gt-serie').first().waitFor()
    await wait(500)
    const titres = g.locator('.gt-sous-section h5')
    assert.deepEqual((await titres.allInnerTexts()).map(t => t.trim()), ['🔥 Feu 2', 'Distorsion mentale 1', 'Soin 1'])
    const croix = titres.nth(2).locator('.gt-croix')
    assert.equal(await croix.locator('svg').count(), 1)
    const [r, v, b] = (await croix.evaluate(el => getComputedStyle(el).color)).match(/\d+/g).map(Number)
    assert(v > r * 1.8 && v > b * 1.8, 'la croix est verte')
    // La grosse flèche, au milieu de la hauteur de chaque encart.
    const ecarts = () => g.locator('.gt-serie').evaluateAll(cs => cs.map(c => {
        const a = c.getBoundingClientRect(), f = c.querySelector('.gt-fleche svg').getBoundingClientRect()
        return Math.max(Math.abs(a.top + a.height / 2 - f.top - f.height / 2), Math.abs(a.left + a.width / 2 - f.left - f.width / 2))
    }))
    assert((await ecarts()).every(e => e < 1.5), 'les flèches sont centrées : ' + await ecarts())
    // « Effacer les filtres », en toutes lettres.
    const effacer = g.locator('.gt-tout-effacer')
    assert(await effacer.isHidden())
    await g.locator('[data-cle="magie:soin"]').tap()
    assert.equal(await effacer.innerText(), 'Effacer les filtres')
    await capture('grimoire')
    await effacer.tap()
    assert(await effacer.isHidden())
    assert.equal(await g.locator('.gt-filtre.actif[data-gt=filtre]').count(), 0)
    await capture('grimoire-tout')
    await p.setViewportSize({ width: 390, height: 844 })
    await wait(400)
    await capture('grimoire-390')
    await p.setViewportSize({ width: 1194, height: 834 })
    await p.evaluate(() => GRIMOIRE_TECHNIQUES.fermer())

    // LA ROUE DES PARAMÈTRES : en bas à gauche de la fenêtre, tant que le sommaire est ouvert.
    const roue = p.locator('#grimoire-btn-parametres')
    assert(await roue.isHidden(), 'pas sur les autres pages')
    await p.evaluate(() => GRIMOIRE.allerALaPage(1))
    await p.waitForFunction(() => GRIMOIRE.pageFlip().getState() === 'read' && !GRIMOIRE.defileEnCours() && GRIMOIRE.pageFlip().getCurrentPageIndex() <= 2, null, { timeout: 15000 })
    for (const [width, height] of [[390, 844], [834, 1194], [1194, 834]]) {
        await p.setViewportSize({ width, height })
        await wait(700)
        assert(await roue.isVisible())
        const c = await boite(roue), s = await boite(roue.locator('svg'))
        assert(c.x < 12 && c.y + c.height > height - 12 && c.y + c.height <= height && s.width <= 22, 'la toute petite roue, en bas à gauche à ' + width)
        await capture('roue-' + width)
    }
    await roue.tap()
    await wait(1500)
    assert(await p.locator('.page-parametres:visible').count() > 0, 'elle ouvre les Paramètres')
    assert(await roue.isHidden())
    console.log('✅ v671 : la Forge, le Grimoire et la roue')
})
