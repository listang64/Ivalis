// v669 — LA FORGE (« Détails des Effets », surpuissance, orbes) ET LE GRIMOIRE DU JOUEUR (filtres).
import assert from 'node:assert/strict'
import { testerEnPartie } from './partie_simulee.mjs'

await testerEnPartie(async ({ p, wait }) => {
    p.setDefaultTimeout(7500)
    const capture = async nom => { if (process.env.CAPTURES) { await wait(450); await p.screenshot({ path: process.env.CAPTURES + '/' + nom + '.png' }) } }
    await p.setViewportSize({ width: 1194, height: 834 })
    await p.evaluate(() => {
        const effet = (Nom, Type_Mecanique = 'Action/Global', plus = {}) => ({ Nom, Type_Mecanique, Modificateur: 'AUCUN', Cout_PT: 1, Valeur: 1, ...plus })
        const etat = (Nom, Modificateur, plus) => effet(Nom, 'Magique', { Modificateur, Pourcent_Base: 10, Pourcent_Max: 60, Effet_Base: '10% de chance (max 60%)', Valeur: 0, Notes: 'Ce que fait ' + Nom, ...plus })
        window.EFFETS_BDD_CACHE = {
            FEU: effet('Attaque Magique', 'Action/Global', { Modificateur: 'INTELLIGENCE', Valeur: 4 }),
            DISTO: effet('Distorsion mentale', 'Action/Global', { Modificateur: 'CHARISME', Valeur: 3 }),
            SOIN: effet('Soin', 'Action/Global', { Modificateur: 'SAGESSE', Valeur: 3 }),
            LOURDE: effet('Attaque lourde', 'Action/Global', { Modificateur: 'FORCE', Valeur: 5 }),
            LEGERE: effet('Attaque légère', 'Action/Global', { Modificateur: 'DEXTÉRITÉ', Valeur: 4 }),
            DIST: effet('Distance', 'Spatial'), ZONE: effet('Zone', 'Spatial', { Zone_Pct_2: 20 }),
            DOT: effet('Durée étalement dégâts', 'Duree', { Tours: 2, Cout_PT: '/1,3' }),
            EFF_BRULE: etat('Brûlé', 'INTELLIGENCE'), EFF_PEUR: etat('Peur', 'CHARISME'),
            EFF_SAIGNE: etat('Saignement', 'FORCE'), EFF_CONTRE: effet('Contre', 'Magique', { Modificateur: 'DEXTÉRITÉ', Valeur: 1 })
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
    await p.tap('[data-arme="Arme lourde CAC"]')
    await p.fill('#forge-nom', 'Brise-ligne')
    // LA PAGE DE DROITE : « Détails des Effets », plus de carte dessinée.
    const page = p.locator('#forge-livre-apercu')
    await page.locator('.titre-apercu-forge').waitFor()
    assert.equal(await page.locator('.titre-apercu-forge').textContent(), 'Détails des Effets')
    const action = (id, count, mods = {}, plus = {}) => p.evaluate(({ id, count, mods, plus }) => {
        const fs = forgeState
        fs.caracs = { int: 30, sag: 30, force: 30, dex: 30, cha: 30 }
        fs.actions = [{ idInst: 'A', baseEffet: fs.effetsBDD.find(e => e.id === id), count, mods, modsDuree: {}, zoneHexes: [], baseDuree: 0, ...plus }]
        rafraichirForge()
    }, { id, count, mods, plus })
    await action('LOURDE', 2)
    await wait(200)
    assert(await page.locator('.fiche-attente').isVisible())
    assert.equal(await page.locator('.carte-encre, .detail-effet').count(), 0, 'une attaque seule : aucun effet')
    await action('LOURDE', 2, { EFF_SAIGNE: 2, EFF_PEUR: 1, DIST: 1, ZONE: 1, DOT: 1 })
    const effets = page.locator('.detail-effet')
    await effets.nth(2).waitFor()
    const enCours = await effets.first().evaluate(el => Number(getComputedStyle(el).opacity))
    assert(enCours < 1, 'l’effet apparaît en fondu')
    await wait(500)
    assert.deepEqual(await effets.locator('button').allInnerTexts(), ['Saignement', 'Peur', 'Étalement des dégâts'], 'ni attaque, ni type, sauf l’étalement')
    assert.equal(await effets.first().evaluate(el => getComputedStyle(el).opacity), '1')
    const teinte = sel => p.locator(sel).first().evaluate(el => getComputedStyle(el).getPropertyValue('--encre').trim())
    assert.equal(await teinte('.detail-effet[data-effet=EFF_SAIGNE]'), await teinte('.forge-ligne:has([data-bulle-effet=EFF_SAIGNE])'), 'la couleur de la page de gauche')
    assert.equal(await effets.first().locator('.gt-orbe').evaluate(el => el.style.getPropertyValue('--orbe')), await p.evaluate(() => COULEUR_ETAT.Saignement))
    // Le détail, comme dans le guide, un seul à la fois.
    await effets.first().locator('button').tap()
    await wait(500)
    assert.match(await effets.first().innerText(), /20%[\s\S]*Ce que fait Saignement[\s\S]*de fatigue par cran/)
    await capture('forge-details')
    await effets.nth(1).locator('button').tap()
    await wait(500)
    assert.deepEqual(await effets.locator('button').evaluateAll(bs => bs.map(b => b.getAttribute('aria-expanded'))), ['false', 'true', 'false'])
    assert(await effets.first().locator('.bulle-effet-notes').isHidden())
    // Un cran de plus : la ligne reste en place, ouverte, son texte suit.
    await effets.nth(1).evaluate(el => { el.temoin = true })
    await p.evaluate(() => modifierModCount('A', 'EFF_PEUR', 1))
    await wait(150)
    assert(await effets.nth(1).evaluate(el => el.temoin && /20%/.test(el.innerText)))
    // Retiré : il s'efface en fondu, puis disparaît.
    await p.evaluate(() => { delete forgeState.actions[0].mods.EFF_SAIGNE; rafraichirForge() })
    await wait(120)
    assert(await effets.first().evaluate(el => el.classList.contains('absent') && Number(getComputedStyle(el).opacity) < 1))
    await wait(700)
    assert.deepEqual(await effets.locator('button').allInnerTexts(), ['Peur', 'Étalement des dégâts'])

    // LES SIGNES DE LA PAGE DE GAUCHE.
    const ligne = id => p.locator('.forge-action .forge-nom-effet[data-bulle-effet=' + id + ']')
    assert.equal(await ligne('LOURDE').locator('.signe-forge').textContent(), '🪓')
    assert.equal(await ligne('EFF_PEUR').locator('.signe-forge .gt-orbe').count(), 1)
    // LA SURPUISSANCE : une bulle dorée à droite de l'arme, et les chances en doré.
    const bulle = p.locator('.forge-bulle-surpuissance'), chance = ligne('EFF_PEUR').locator('.chance')
    assert.equal(await bulle.count(), 0)
    assert.doesNotMatch(await chance.getAttribute('class'), /renforce/)
    await action('LOURDE', 13, { EFF_PEUR: 1, EFF_SAIGNE: 1, EFF_CONTRE: 1 })
    await wait(600)
    assert.equal(await bulle.innerText(), '💥 Surpuissance ×1,25')
    await capture('forge-surpuissance')
    const [arme, surp] = await Promise.all([p.locator('.forge-arme').boundingBox(), bulle.boundingBox()])
    assert(surp.x >= arme.x + arme.width && Math.abs(surp.y + surp.height / 2 - arme.y - arme.height / 2) < 4, 'à droite de l’arme, sur la même ligne')
    assert.match(await chance.getAttribute('class'), /renforce/)
    assert.equal(await chance.textContent(), '15%', '10 % + 5 de surpuissance')
    assert.match(await ligne('LOURDE').locator('.degats').getAttribute('class'), /renforce/)
    assert.doesNotMatch(await ligne('EFF_CONTRE').locator('.valeur-forge').getAttribute('class'), /renforce/, 'Contre n’a pas de bonus')
    await capture('forge-surpuissance')
    // Magie : l'élément garde son émoticône, la distorsion prend le sien, le soin sa croix.
    await p.evaluate(() => { forgeState.armePrincipale = 'Magie' })
    await action('FEU', 2, {}, { element: 'Feu' })
    assert.equal(await ligne('FEU').locator('.signe-forge').textContent(), '🔥')
    assert.equal(await ligne('EFF_BRULE').locator('.gt-orbe').count(), 1)
    await wait(600)
    assert.match(await page.locator('[data-effet=EFF_BRULE] .bulle-effet-base').textContent(), /5%/, 'l’état offert, à sa vraie chance')
    await action('DISTO', 2)
    assert.equal(await ligne('DISTO').locator('.signe-forge svg').count(), 1)
    await action('SOIN', 2)
    assert.equal(await ligne('SOIN').locator('.signe-forge').textContent(), '✚')
    await p.evaluate(() => { forgeState.armePrincipale = 'Arme légère Distance' })
    await action('LEGERE', 2)
    assert.equal(await ligne('LEGERE').locator('.signe-forge').textContent(), '🏹')
    await p.evaluate(() => dissoudreCreationForge())
    await wait(300)

    // LE GRIMOIRE DU JOUEUR.
    await p.evaluate(async () => {
        const tech = (Nom, Arme, Fatigue, baseEffetId, count, mods = {}, element) => {
            const base = EFFETS_BDD_CACHE[baseEffetId], soin = baseEffetId === 'SOIN'
            __docs['Grimoire_Techniques/' + Nom] = { Nom, Arme, Fatigue, Initiative: 100 - Fatigue, Composants: { actions: [{ baseEffetId, count, mods, element }] },
                Effets_Compiles: [{ nom: base.Nom, desc: base.Valeur * count + (soin ? ' PV' : ' dégâts') }, ...Object.keys(mods).map(id => ({ nom: EFFETS_BDD_CACHE[id].Nom, isMod: true, desc: '20% de chance' }))] }
        }
        tech('Brasier I', 'Magie', 8, 'FEU', 2, { EFF_BRULE: 2 }, 'Feu')
        tech('Brasier II', 'Magie', 20, 'FEU', 5, { EFF_BRULE: 3 }, 'Feu')
        tech('Baume I', 'Magie', 10, 'SOIN', 4)
        tech('Terreur I', 'Magie', 12, 'DISTO', 6, { EFF_PEUR: 2 })
        tech('Fendoir I', 'Arme lourde CAC', 9, 'LOURDE', 1, { EFF_SAIGNE: 1 })
        window.techniquePourLaForge = t => t.Arme === 'Magie' ? { ok: true, fatigue: t.Fatigue, initiative: t.Initiative } : { ok: false }
        await ouvrirGrimoireForge()
    })
    const g = p.locator('#modale-grimoire-techniques'), titres = () => g.locator('.gt-filtres-groupe > .gt-filtres-titre').allTextContents()
    const noms = () => g.locator('.gt-liste .gt-technique-nom').allTextContents(), choix = cle => g.locator('[data-cle="' + cle + '"]')
    await g.locator('.gt-serie').waitFor()
    assert.deepEqual(await titres(), ['Magie', 'Effet'], 'ni arme, ni type : le personnage n’en a aucun')
    const textes = async i => (await g.locator('.gt-filtres-groupe').nth(i).locator('button').allTextContents()).map(t => t.trim())
    assert.deepEqual(await textes(0), ['✨ Tous', '🔥 Feu', 'Distorsion mentale', 'Soin'])
    assert.equal(await choix('magie:distorsion').locator('svg').count() + await choix('magie:soin').locator('svg').count(), 2)
    assert.deepEqual((await textes(1)).sort(), ['Brûlé', 'Peur'])
    // Le fond de chaque bulle : sa caractéristique.
    const lavis = cle => choix(cle).evaluate(el => el.style.getPropertyValue('--lavis'))
    const teintes = await p.evaluate(() => Object.fromEntries(Object.entries(GRIMOIRE_FICHES.teintesCaracs).map(([c, t]) => [c, t.couleurs[0]])))
    assert.deepEqual([await lavis('element:Feu'), await lavis('magie:distorsion'), await lavis('magie:soin'), await lavis('effet:Peur')],
        [teintes.INTELLIGENCE, teintes.CHARISME, teintes.SAGESSE, teintes.CHARISME])
    assert.notEqual(await choix('element:Feu').evaluate(el => getComputedStyle(el).backgroundColor), await choix('magie:soin').evaluate(el => getComputedStyle(el).backgroundColor))
    // Plus de phrase d'introduction, plus de compteur sous les filtres ; la flèche est grande.
    assert.equal(await g.locator('.gt-intro, .gt-total').count(), 0)
    assert((await g.locator('.gt-fleche svg').boundingBox()).width >= 45)
    // Le bandeau : une seule ligne, sur toute la largeur.
    for (const width of [1194, 1024]) {
        await p.setViewportSize({ width, height: 834 })
        const r = await g.locator('.gt-plages').evaluate(b => ({ b: b.getBoundingClientRect().toJSON(), e: [...b.children].filter(e => !e.hidden).map(e => e.getBoundingClientRect().toJSON()) }))
        assert.equal(r.e.length, 4)
        assert(Math.max(...r.e.map(e => e.top + e.height / 2)) - Math.min(...r.e.map(e => e.top + e.height / 2)) < 3, 'une ligne à ' + width)
        await capture('grimoire-' + width)
        assert(r.e[0].left - r.b.left < 3 && r.b.right - r.e[3].right < 3, 'toute la largeur à ' + width + JSON.stringify([r.b.left, r.b.right, r.e.map(e => [e.left, e.right])]))
    }
    await p.setViewportSize({ width: 1194, height: 834 })
    // Deux chiffres par borne ; Dégâts & Soins ensemble.
    assert.deepEqual(await g.locator('.gt-plage .gt-filtres-titre').allTextContents(), ['Fatigue', 'Dégâts & Soins'])
    const min = g.locator('[data-borne=puissanceMin]'), max = g.locator('[data-borne=puissanceMax]')
    await min.pressSequentially('1a23')
    assert.equal(await min.inputValue(), '12')
    assert.deepEqual((await noms()).sort(), ['Baume I', 'Brasier II', 'Terreur I'], '20 dégâts, 12 de soin, 18 dégâts')
    await max.fill('12')
    assert.deepEqual(await noms(), ['Baume I'])
    await max.fill('5')
    assert.match(await g.locator('.gt-erreur').textContent(), /minimum dépasse/)
    const effacer = g.locator('[data-gt=effacer-filtres]')
    assert(await effacer.isVisible())
    const [be, bp] = await Promise.all([effacer.boundingBox(), g.locator('.gt-plages').boundingBox()])
    assert(Math.abs(be.width - be.height) < 1 && be.width >= 40 && be.y >= bp.y - 6 && be.y + be.height <= bp.y + bp.height + 6, 'rond, gros, sur la ligne du haut')
    await capture('grimoire-effacer')
    await effacer.click()
    assert(await effacer.isHidden())
    assert.equal(await g.locator('.gt-erreur').textContent(), '')
    // Le niveau : le classement par nom y est, sous son icône.
    const niveau = g.locator('.gt-niveaux summary'), mode = g.locator('.gt-choix-niveau [data-gt=mode]')
    assert.equal(await g.locator('.gt-niveau-actuel svg').count(), 1)
    await niveau.click()
    assert.deepEqual(await g.locator('.gt-choix-niveau [data-cle]').allTextContents(), ['I', 'II'], 'les niveaux utiles')
    await capture('grimoire-niveaux')
    await choix('niveau:II').click()
    assert.deepEqual(await noms(), ['Brasier II'])
    assert.equal((await g.locator('.gt-niveau-actuel').innerText()).trim(), 'II')
    await niveau.click()
    await mode.click()
    assert.equal(await g.locator('.gt-serie').count(), 1, 'retour au classement par nom')
    await niveau.click()
    await mode.click()
    assert.equal(await g.locator('.gt-serie').count(), 0)
    assert.equal((await noms()).length, 4, 'retouché : toutes les fiches')
    // Le tri, sans titre, à droite du niveau.
    assert.equal((await g.locator('.gt-tri').evaluate(l => [...l.childNodes].filter(n => n.nodeType === 3).map(n => n.textContent.trim()).join(''))), '')
    await choix('element:Feu').click()
    assert.deepEqual(await noms(), ['Brasier I', 'Brasier II'])
    await capture('grimoire-filtre')
    // L'atelier des Paramètres garde tous ses filtres ; l'arme légère vient après la polyvalente.
    await p.evaluate(() => GRIMOIRE_TECHNIQUES.ouvrir())
    await g.locator('.gt-technique').first().waitFor()
    assert.deepEqual(await titres(), ['Arme', 'Magie', 'Type', 'Effet'])
    assert.deepEqual(await textes(0), ['🪓 Arme lourde', '⚔️ Arme polyvalente', '🗡️ Arme légère', '🏹 Arme à distance'])
    await capture('grimoire-atelier')
    console.log('Forge et Grimoire de la v669 vérifiés.')
})
