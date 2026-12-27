// v670 — LE SOMMAIRE (la roue des Paramètres, l'adresse du compte, Quitter en violet) ET « QUITTER » DANS LE BANDEAU.
import assert from 'node:assert/strict'
import { testerEnPartie } from './partie_simulee.mjs'

await testerEnPartie(async ({ p, wait }) => {
    p.setDefaultTimeout(7500)
    const capture = async nom => { if (process.env.CAPTURES) await p.screenshot({ path: process.env.CAPTURES + '/' + nom + '.png' }) }
    const pose = () => p.waitForFunction(() => GRIMOIRE.pageFlip().getState() === 'read' && !GRIMOIRE.defileEnCours(), null, { timeout: 15000 })
    await p.setViewportSize({ width: 1194, height: 834 })
    await p.evaluate(() => {
        COMPTE_JOUEUR.email = 'aventure@exemple.test'
        window.__appels = []
        window.confirmerQuitterJeu = () => __appels.push('jeu')
        const menu = window.confirmerRetourMenu
        window.confirmerRetourMenu = () => { __appels.push('partie'); menu() }
    })
    const papier = p.locator('#grimoire-papier-quitter'), compte = p.locator('#grimoire-btn-compte')
    const quitter = p.locator('.onglet-livre[data-onglet=quitter]')
    const sorti = () => papier.evaluate(el => el.classList.contains('sorti'))

    // EN PARTIE : « Quitter » prend la place de « Sommaire » dans le bandeau ; l'adresse a disparu.
    assert.deepEqual(await p.locator('.onglet-livre .libelle-livre').allTextContents(), ['Quitter', 'Carte', 'Lieux', 'Récit', 'Camp', 'Tâches', 'Personnages', 'Glossaire'])
    assert(await compte.isHidden())
    assert.equal(await quitter.locator('.insigne-livre svg').count(), 1)
    const styles = await p.evaluate(() => ['quitter', 'lieux'].map(o => { const c = getComputedStyle(document.querySelector('[data-onglet=' + o + '] .libelle-livre')); return [c.fontFamily, c.fontSize, c.color, c.fontWeight].join() }))
    assert.equal(styles[0], styles[1], 'le même style que les autres onglets')
    // Les deux choix ; l'onglet de la page reste allumé ; un second toucher ou un toucher ailleurs referme.
    await quitter.tap()
    await wait(700)
    assert(await sorti())
    assert.deepEqual(await papier.locator('button').allInnerTexts(), ['Quitter la partie', 'Quitter le jeu'])
    assert(!await quitter.evaluate(el => el.classList.contains('actif')))
    await capture('v670-choix')
    await quitter.tap()
    assert(!await sorti(), 'un second toucher referme')
    await quitter.tap()
    await wait(500)
    await p.touchscreen.tap(1000, 780)
    assert(!await sorti(), 'un toucher ailleurs referme')
    assert.deepEqual(await p.evaluate(() => __appels), [])
    // Depuis le camp aussi.
    await p.evaluate(() => CAMP_SCENE.ouvrir())
    await p.waitForFunction(() => CAMP_SCENE.ouvert())
    await wait(200)
    await quitter.tap()
    await p.waitForFunction(() => !CAMP_SCENE.ouvert() && !CAMP_SCENE.enTransition())
    assert(await sorti(), 'le choix s’affiche une fois revenu au livre')
    await wait(600)
    // « Quitter la partie » : retour au sommaire, sans bandeau, l'adresse en haut.
    await p.tap('#grimoire-quitter-partie')
    await wait(1600)
    await pose()
    assert.deepEqual(await p.evaluate(() => __appels), ['partie'])
    assert.equal(await p.locator('#menu-livre:visible').count(), 0)
    assert([1, 2].includes(await p.evaluate(() => GRIMOIRE.pageFlip().getCurrentPageIndex())), 'le sommaire')

    // LE SOMMAIRE.
    assert.deepEqual(await p.locator('#grimoire-page-2 .entree-accueil').allInnerTexts(), ['Nouvelle partie', 'Charger partie', 'Quitter'], 'ni Paramètres, ni Compte')
    assert(await compte.isVisible())
    assert.equal(await compte.innerText(), 'aventure@exemple.test')
    assert.equal(await compte.evaluate(el => getComputedStyle(el).color), 'rgb(255, 255, 255)')
    for (const [width, height] of [[1194, 834], [1024, 768], [834, 1194], [390, 844]]) {
        await p.setViewportSize({ width, height })
        await wait(500)
        const r = await p.evaluate(() => { const b = s => document.querySelector(s).getBoundingClientRect().toJSON()
            return { c: b('#grimoire-btn-compte'), page: b('#grimoire-page-2'), roue: b('#grimoire-btn-parametres svg'), q: b('#grimoire-btn-quitter') } })
        assert(r.c.top >= 0 && r.c.top < 40 && r.c.left >= 0 && r.c.right <= width, 'l’adresse, en haut de la fenêtre à ' + width)
        assert(r.roue.width <= 22 && r.roue.right > r.page.right - r.page.width * .16 && r.roue.right < r.page.right && r.roue.bottom > r.page.bottom - r.page.height * .12 && r.roue.bottom < r.page.bottom, 'la roue, petite, en bas à droite de la page à ' + width + JSON.stringify(r))
        assert(await p.evaluate(({ x, y }) => !document.elementFromPoint(x, y)?.closest('button'), { x: r.page.right - (width > 500 ? 20 : 8), y: r.page.bottom - (width > 500 ? 30 : 8) }), 'le coin de la page reste libre à ' + width)
        assert(r.q.bottom < r.roue.top || r.q.right < r.roue.left, 'elle ne touche pas Quitter')
        await capture('v670-sommaire-' + width)
    }
    await p.setViewportSize({ width: 1194, height: 834 })
    await wait(500)
    const lavis = await p.locator('#grimoire-btn-quitter .lavis').innerHTML()
    assert(/#8a5fb0|#a37cc4|#6d4890/.test(lavis) && !/#9b2c22|#7a1d14/.test(lavis), 'l’aquarelle violette')
    // L'adresse ouvre les pages du compte ; la roue, les Paramètres.
    await compte.tap()
    await wait(900)
    await pose()
    assert.equal(await p.evaluate(() => GRIMOIRE.chapitre()), 'compte')
    await p.locator('#grimoire-page-3 [data-action=revenir]').first().tap()
    await wait(900)
    await pose()
    await p.locator('#grimoire-btn-parametres').tap()
    await wait(900)
    await pose()
    assert.equal(await p.evaluate(() => GRIMOIRE.chapitre()), 'parametres')
    assert(await p.locator('#grimoire-mdp-param').isVisible(), 'toujours sous cadenas')
    await p.locator('#grimoire-page-3 [data-action=revenir]').first().tap()
    await wait(900)
    await pose()
    // Quitter, sur le sommaire : le jeu, sans choix.
    await p.locator('#grimoire-btn-quitter').tap()
    await wait(200)
    assert.deepEqual(await p.evaluate(() => __appels), ['partie', 'jeu'])
    assert(!await sorti())
    console.log('Sommaire et Quitter de la v670 vérifiés.')
})
