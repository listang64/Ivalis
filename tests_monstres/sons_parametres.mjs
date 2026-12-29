// Écouter une prise nommée dans les paramètres doit toujours rejouer le même extrait.
import assert from 'node:assert/strict'
import { testerEnPartie } from './partie_simulee.mjs'

await testerEnPartie(async ({ p }) => {
    p.setDefaultTimeout(10000)
    await p.setViewportSize({ width: 1194, height: 834 })
    await p.waitForTimeout(500)
    await p.evaluate(() => {
        window.verifierMdpParametres = async () => true
        window.GRIMOIRE_PARAMETRES.ouvrir()
    })
    await p.waitForFunction(() => window.GRIMOIRE.page() === 3 && window.GRIMOIRE.etat() === 'read' && !window.GRIMOIRE.defileEnCours())
    const panneau = p.locator('#sons-livre')
    await p.click('#grimoire-sons-livre')
    await panneau.waitFor()
    await panneau.locator('[data-fermer-sons]').click()
    await panneau.waitFor({ state: 'hidden' })
    assert.equal(await p.evaluate(() => GRIMOIRE_PARAMETRES.vue()), 'verrou')
    await p.fill('#grimoire-mdp-param', 'essai')
    await p.click('#grimoire-param-deverrouiller')
    const bouton = p.locator('#grimoire-param-son')
    await bouton.waitFor()
    assert.equal((await bouton.innerText()).trim(), 'Son')
    await bouton.click()

    const prises = panneau.locator('[data-son][data-prise]')
    await panneau.waitFor()
    await prises.first().waitFor()
    const groupes = { 'page-prise': 6, 'page-pli': 6, 'page-tourne': 6, 'pages-defilent': 3, 'livre-ouverture': 2 }
    const attendus = Object.entries(groupes).flatMap(([id, n]) => Array.from({ length: n }, (_, i) => id + '/' + i))
    const liste = await prises.evaluateAll(elements => elements.map(el => ({
        cle: el.dataset.son + '/' + el.dataset.prise,
        nom: el.innerText.trim(),
        gauche: el.getBoundingClientRect().left,
        droite: el.getBoundingClientRect().right
    })))
    assert.deepEqual(liste.map(e => e.cle).sort(), attendus.sort())
    assert.ok(liste.every(e => e.nom && e.gauche >= 0 && e.droite <= p.viewportSize().width + 1), 'Noms et largeur des prises sur tablette')
    assert.ok(await panneau.evaluate(el => el.scrollWidth <= el.clientWidth + 1), 'Débordement horizontal')
    if (process.env.CAPTURES) await p.screenshot({ path: process.env.CAPTURES + '/sons-livre.png' })

    // Intercepter les départs du fichier décodé, en laissant le son jouer normalement.
    await p.waitForFunction(() => window.echantillonPret('page-pli'))
    await p.evaluate(() => {
        window.__ecoutes = []
        const debut = AudioBufferSourceNode.prototype.start
        AudioBufferSourceNode.prototype.start = function (...args) {
            const retour = debut.apply(this, args)
            if (this.buffer === window.ECHANTILLONS_FABRIQUE['page-pli']) {
                window.__ecoutes.push([args[1], args[2], this.playbackRate.value])
            }
            return retour
        }
    })
    const extraits = await prises.evaluateAll(elements => elements.map(el => {
        el.click()
        return window.__ecoutes.shift()
    }))
    assert.equal(new Set(extraits.map(son => son[0])).size, attendus.length, 'Une prise distincte par bouton')
    assert.ok(extraits.every(son => son[1] > 0 && son[2] === 1), 'Durée positive et vitesse naturelle')
    const jouer = async i => {
        await panneau.locator('[data-son="page-pli"][data-prise="' + i + '"]').tap()
        await p.waitForFunction(() => window.__ecoutes.length > 0)
        const lectures = await p.evaluate(() => window.__ecoutes.splice(0))
        assert.equal(lectures.length, 1, 'Une lecture par appui')
        return lectures[0]
    }
    const premiere = await jouer(0)
    assert.ok(premiere[1] > 0)
    assert.notEqual((await jouer(1))[0], premiere[0], 'Deux boutons doivent lire deux prises différentes')
    assert.deepEqual(await jouer(0), premiere, 'Même prise, même durée et même vitesse')
    await panneau.locator('[data-page-entiere]').click()
    const assemblee = await p.evaluate(() => window.__ecoutes.splice(0))
    assert.equal(assemblee.length, 3)
    assert.deepEqual(assemblee[1], premiere)
    await p.keyboard.press('Escape')
    await panneau.waitFor({ state: 'hidden' })
    assert.equal(await p.evaluate(() => window.GRIMOIRE_PARAMETRES.vue()), 'menu')

    // L'ancien menu est masqué dans le livre. Déclencher son bouton d'origine.
    const ancien = p.locator('#etape-menu-parametres #btn-son')
    assert.equal((await ancien.textContent()).trim(), 'Son')
    await ancien.evaluate(el => el.click())
    await panneau.waitFor()
    assert.equal(await prises.count(), attendus.length)
    await p.setViewportSize({ width: 390, height: 844 })
    assert.ok(await panneau.evaluate(el => el.scrollWidth <= el.clientWidth + 1), 'Pas de débordement en portrait')
    await p.evaluate(() => { window.PARAMETRES_AUDIO.interface = 0 })
    await panneau.locator('[data-son="page-prise"]').first().click()
    assert.match(await panneau.locator('[role="status"]').innerText(), /volumes/)
    assert.equal(await p.evaluate(() => window.__ecoutes.length), 0, 'Muet pendant la préécoute')
    await panneau.locator('[data-fermer-sons]').click()
    await panneau.waitFor({ state: 'hidden' })
    console.log('Son vérifié dans les deux menus, 23 prises, réécoute et fermeture sur tablette')
}, { sons: true })
