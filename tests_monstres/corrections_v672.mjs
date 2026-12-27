// v672 — PERSONNAGES (un choix au toucher, Thémès à gauche, encarts à la mesure de la page, titres sur l'image), LE COMPTE À
// DROITE, LE NOM DU HÉROS, L'EXPÉDITION PARTIE SANS SON PERSONNAGE.
import assert from 'node:assert/strict'
import { testerEnPartie } from './partie_simulee.mjs'

await testerEnPartie(async ({ p, wait }) => {
    p.setDefaultTimeout(7500)
    if (process.env.ROUTE) await (await import(process.env.ROUTE)).default(p)
    const capture = async nom => { if (process.env.CAPTURES) { await wait(450); await p.screenshot({ path: process.env.CAPTURES + '/' + nom + '.png' }) } }
    const pose = () => p.waitForFunction(() => GRIMOIRE.pageFlip().getState() === 'read' && !GRIMOIRE.defileEnCours(), null, { timeout: 15000 })
    const onglet = async nom => { await p.tap('.onglet-livre[data-onglet=' + nom + ']'); await wait(700); await pose(); await wait(900) }
    const G = '#grimoire-membres-g', D = '#grimoire-membres-d', choix = p.locator('#choix-membre')
    const toucher = nom => p.locator('.page-membres .toucher-clan[aria-label="' + nom + '"]').tap()
    const propositions = () => choix.locator('button').allInnerTexts()
    await p.setViewportSize({ width: 1194, height: 834 })
    await onglet('personnages')

    // LES DEUX PAGES : Thémès avec les héros, plus de boutons ni de lauriers aux titres, le nom du joueur à part.
    const noms = page => p.locator(page + ' .identite-clan b').allInnerTexts()
    assert.deepEqual(await noms(G), ['Léandros', 'Daphné', 'Thémès'])
    assert.deepEqual(await noms(D), ['Boros', 'Kaël', 'Nysa', 'Orion'])
    assert.equal(await p.locator('.page-membres :is(.gestes-clan, header .laurier-clan, .chevron-clan)').count(), 0)
    assert.deepEqual(await p.locator('.page-membres .joueur-clan').allInnerTexts(), ['Benjamin', 'Camille'])
    assert.deepEqual(await p.locator(G + ' .identite-clan i').allInnerTexts(), ['Protecteur', 'Oracle', 'Le narrateur'])
    assert(!/repos|chasse|cueillette|cuisin/i.test(await p.locator(D).innerText()), 'plus de repos ni de tâches')
    const mesure = () => p.evaluate(g => {
        const page = document.querySelector(g), r = s => page.querySelector(s).getBoundingClientRect(), z = document.querySelector(g + ' .joueur-clan')
        const membres = [...page.querySelectorAll('.membre-clan')].map(e => e.getBoundingClientRect()), liste = r('.liste-clan'), h2 = r('h2'), im = r('header .gravure-clan')
        const avatars = [...page.querySelectorAll('.portrait-clan')].map(e => e.getBoundingClientRect()), li = z.parentNode.getBoundingClientRect(), j = z.getBoundingClientRect()
        const dev = [...page.querySelectorAll('.bouton-dev-clan')].map(e => e.getBoundingClientRect()), frise = [...page.querySelectorAll('.grecque-lieu')].at(-1).getBoundingClientRect(), p = page.getBoundingClientRect()
        return { hauteurs: membres.map(m => m.height), haut: membres[0].top - liste.top, bas: liste.bottom - membres.at(-1).bottom, deborde: page.querySelector('.liste-clan').scrollHeight - page.querySelector('.liste-clan').clientHeight,
            avatars: avatars.map(a => a.height), titre: [h2.top >= im.top - 1, h2.bottom <= im.bottom + 1, getComputedStyle(page.querySelector('h2')).color], image: (im.top - p.top) / p.height,
            joueur: [li.right - j.right < li.width * .06, li.bottom - j.bottom < li.height * .15, getComputedStyle(z).color, j.height < r('.identite-clan b').height],
            dev: [dev[0].top === dev[1].top, dev[0].right < dev[1].left, dev[0].top >= frise.bottom - 1, dev[1].bottom < p.bottom, dev[0].left > p.left] }
    }, G)
    const m3 = await mesure()
    assert.deepEqual(m3.titre, [true, true, 'rgb(255, 255, 255)'], 'le titre blanc sur l’image')
    assert(m3.image < .03, 'l’image en haut de la page')
    assert.deepEqual(m3.joueur, [true, true, 'rgb(0, 0, 0)', true], 'le joueur en bas à droite, en noir, plus petit')
    assert.deepEqual(m3.dev, [true, true, true, true, true], 'les boutons DEV sur une ligne, sous la frise')
    await capture('personnages')

    // LES ENCARTS prennent la place et restent centrés, quel que soit le nombre ; l'avatar suit.
    const remplir = async n => {
        await p.evaluate(n => {
            const camp = PARTIE_DATA.Camp, daphne = (window.__daphne ||= PERSOS_JOUEURS_PARTIE[1])
            for (const id of Object.keys(camp.Membres)) if (/^H\d/.test(id) && Number(id.slice(1)) > 2) delete camp.Membres[id]
            window.PERSOS_JOUEURS_PARTIE = window.PERSOS_JOUEURS_PARTIE.filter(h => Number(h.idPersonnage.slice(1)) <= Math.max(n, 1))
            for (let i = 1; i <= n; i++) {
                camp.Membres['H' + i] ||= { Type: 'heros', Nom: 'Héros ' + i }
                if (!PERSOS_JOUEURS_PARTIE.some(h => h.idPersonnage === 'H' + i)) PERSOS_JOUEURS_PARTIE.push(i === 2 ? daphne : { idPersonnage: 'H' + i, idJoueur: 'J3', prenom: 'Héros ' + i, classe: 'Oracle', niveau: 3, statut: 'Vivant', urlCloudinary: 'img:visage-1.svg' })
            }
            if (n < 2) delete camp.Membres.H2
            appliquerCampDeLaPartie(PARTIE_DATA)
            return GRIMOIRE_MEMBRES.preparer(true)
        }, n)
        await p.waitForFunction(n => document.querySelectorAll('#grimoire-membres-g .membre-clan').length === n + 1, n)
        await wait(300)
    }
    const suivi = []
    for (const n of [1, 3, 5, 9]) {
        await remplir(n)
        const m = await mesure()
        assert(Math.abs(m.haut - m.bas) < 3 || m.deborde > 0, n + ' héros : centrés ' + JSON.stringify(m))
        assert(Math.max(...m.hauteurs) - Math.min(...m.hauteurs) < 1.5, 'même taille')
        assert(m.avatars.every((a, i) => a > m.hauteurs[i] * .85 && a <= m.hauteurs[i]), 'l’avatar remplit la hauteur')
        if (n < 9) assert(m.deborde <= 0, n + ' héros tiennent')
        suivi.push(m.hauteurs[0])
        await capture('personnages-' + n)
    }
    assert(suivi[0] >= suivi[1] && suivi[1] > suivi[2] && suivi[2] >= suivi[3], 'plus ils sont nombreux, plus ils sont petits : ' + suivi)
    await remplir(2)

    // LE CHOIX : partout sur l'encart, l'image comme le texte.
    for (const s of ['.portrait-clan', '.identite-clan', '.niveau-clan']) {
        const c = await p.locator(D + ' .membre-clan').first().locator(s).boundingBox()
        await p.touchscreen.tap(c.x + c.width / 2, c.y + c.height / 2)
        await choix.waitFor()
        assert.deepEqual(await propositions(), ['Fiche personnage', 'Relations', 'Parler en privé'], s)
        if (s === '.portrait-clan') await capture('choix')
        await p.touchscreen.tap(12, 400)
        await choix.waitFor({ state: 'detached' })
    }
    await toucher('Daphné'); assert.deepEqual(await propositions(), ['Fiche personnage', 'Relations', 'Parler en privé']); await p.keyboard.press('Escape')
    await toucher('Léandros'); assert.deepEqual(await propositions(), ['Fiche personnage', 'Relations'], 'son propre héros'); await p.keyboard.press('Escape')
    await toucher('Thémès'); assert.deepEqual(await propositions(), ['Relations', 'Parler en privé'], 'le narrateur n’a pas de fiche'); await p.keyboard.press('Escape')
    // Chaque choix fait ce qu'il dit.
    await p.evaluate(() => {
        window.__gestes = []
        window.__liens = GRIMOIRE_LIENS.ouvrir; GRIMOIRE_LIENS.ouvrir = o => __gestes.push(['liens', o.id])
        window.__fiche = GRIMOIRE_FICHES.ouvrir; GRIMOIRE_FICHES.ouvrir = id => __gestes.push(['fiche', id])
    })
    await toucher('Daphné'); await choix.getByText('Relations').tap()
    await toucher('Daphné'); await choix.getByText('Fiche personnage').tap()
    assert.deepEqual(await p.evaluate(() => __gestes), [['liens', 'H2'], ['fiche', 'H2']])
    assert.equal(await choix.count(), 0)
    // Le héros d'un joueur en ligne ne répond que par lui.
    await p.evaluate(() => { window.__connectes = CAMP.joueursConnectes; CAMP.joueursConnectes = async () => new Set(['J1', 'J2']) })
    await toucher('Daphné'); await choix.getByText('Parler en privé').tap()
    await p.waitForFunction(() => /Camille est en ligne/.test(document.querySelector('#choix-membre p').textContent))
    await p.keyboard.press('Escape')
    await p.evaluate(() => { CAMP.joueursConnectes = async () => new Set(['J1']) })
    await toucher('Daphné'); await choix.getByText('Parler en privé').tap()
    await p.locator('#discussion-privee').waitFor()
    await p.locator('.quitter-dp').tap()
    await p.locator('#discussion-privee').waitFor({ state: 'detached' })

    // L'EXPÉDITION PARTIE SANS SON PERSONNAGE : écrit dans le récit, et l'on parle à ceux du camp, pas aux partis.
    await p.evaluate(() => {
        const d = __docs['Systeme_Parties/P1']
        d.Expedition = { En_Cours: true, Numero: 4, Membres: ['H2', 'PNJ_2'], Suiveurs: ['PNJ_2'], Heros: ['H2'], Emplacements: [{ Perso: 'H2', Joueur: 'J2' }, null, null] }
        PARTIE_DATA = d; appliquerCampDeLaPartie(d)
    })
    assert.equal(await p.evaluate(() => CAMP.resteAuCamp()?.idPersonnage), 'H1')
    await onglet('recit')
    const mot = p.locator('.reste-au-camp')
    await p.evaluate(() => GRIMOIRE_RECIT.maj?.())
    await mot.waitFor({ timeout: 20000 })
    assert.equal(await mot.innerText(), 'L’expédition est partie sans Léandros : ton personnage est au camp.')
    await capture('recit-sans-moi')
    await p.locator('#sous-menu-livre.sorti [data-sous-onglet]', { hasText: 'Parler à ceux du camp' }).tap()
    await wait(700); await pose(); await wait(500)
    await toucher('Kaël'); await choix.getByText('Parler en privé').tap()
    await p.waitForFunction(() => /en expédition, loin du camp/.test(document.querySelector('#choix-membre p').textContent))
    await capture('choix-parti')
    await p.keyboard.press('Escape')
    // Même si le groupe parti se bat.
    await p.evaluate(() => { window.__combat = combatRPActif; window.combatRPActif = () => true })
    await toucher('Boros'); await choix.getByText('Parler en privé').tap()
    await p.locator('#discussion-privee').waitFor()
    assert.equal(await p.locator('.inviter-dp').count(), 1, 'un moment à part reste possible')
    assert.equal(await p.locator('.encart-dp.pj .nom-dp').textContent(), 'Léandros')
    const consigne = await p.evaluate(() => DISCUSSION.promptPnj({ idPnj: 'PNJ_5', nomPnj: 'Boros', fiche: {}, heros: CAMP.resteAuCamp(), lignes: [] }, { souvenirs: [] }))
    assert(/partie sans vous deux/.test(consigne))
    await capture('discussion')
    await p.locator('.quitter-dp').tap()
    // Le voilà de l'expédition : plus de mot.
    await p.evaluate(() => { window.combatRPActif = __combat; PARTIE_DATA.Expedition.Membres.push('H1') })
    assert.equal(await p.evaluate(() => CAMP.resteAuCamp()), null)
    await onglet('recit')
    await wait(600)
    assert.equal(await mot.isVisible(), false)

    // LE NOM À LA CRÉATION : une majuscule, le reste en minuscules.
    const nom = await p.evaluate(() => ['  jEAN   DUPONT ', 'éLOÏSE'].map(t => { const c = document.getElementById('champ-nom'); c.value = t; c.dispatchEvent(new Event('change')); return c.value }))
    assert.deepEqual(nom, ['Jean dupont', 'Éloïse'])

    // LE COMPTE : en haut à droite de la fenêtre.
    for (const [w, h] of [[1194, 834], [390, 844]]) {
        await p.setViewportSize({ width: w, height: h })
        const b = await p.evaluate(() => { const c = document.getElementById('grimoire-btn-compte'); c.textContent ||= 'moi@exemple.fr'; const r = c.getBoundingClientRect(); return [innerWidth - r.right, r.top, r.left] })
        assert(b[0] >= 8 && b[0] < 40 && b[1] < 60 && b[2] > w * .3, 'à droite : ' + b)
    }
    console.log('v672 : OK')
})
