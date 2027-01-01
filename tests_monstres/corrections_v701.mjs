// v701 — LE BOUTON DEV DU BANDEAU : tous les outils DEV de la page ouverte, au même endroit ; la roue des Paramètres à côté.
import assert from 'node:assert/strict'
import { testerEnPartie } from './partie_simulee.mjs'

await testerEnPartie(async ({ p, wait }) => {
    p.setDefaultTimeout(7500)
    const capture = async nom => { if (process.env.CAPTURES) { await wait(450); await p.screenshot({ path: process.env.CAPTURES + '/' + nom + '.png' }) } }
    const pose = async () => { await wait(900); await p.waitForFunction(() => GRIMOIRE.pageFlip().getState() === 'read' && !GRIMOIRE.defileEnCours(), null, { timeout: 15000 }); await wait(900) }
    const visible = s => p.evaluate(s => { const e = document.querySelector(s), r = e?.getBoundingClientRect(); return !!r?.width && getComputedStyle(e).visibility !== 'hidden' }, s)
    const outils = () => p.locator('#boutons-dev button').allInnerTexts()
    const titre = () => p.locator('#titre-dev').innerText()
    await p.setViewportSize({ width: 1194, height: 834 })
    await p.evaluate(() => { window.basculerDevMode(false) })

    // 1. SANS LE MODE DEV : la roue, à droite sous le bandeau ; aucun bouton DEV, aucun outil sur les pages.
    assert.equal(await visible('#btn-dev'), false)
    const roue = await p.locator('#grimoire-btn-parametres').boundingBox()
    assert(roue.x + roue.width > 1194 - 12 && roue.y < 120, 'la roue, à droite dans la barre')
    assert.equal(await p.locator('#conteneur-regions-dev, #popup-regions-dev').count(), 0, 'plus de bouton rouge, ni d’onglet « Ancien »')

    // 2. AVEC : le mot DEV en rouge, à gauche de la roue ; la frise ne passe pas dessous.
    await p.evaluate(() => window.basculerDevMode(true))
    assert.equal(await p.locator('#btn-dev').innerText(), 'DEV')
    const dev = await p.locator('#btn-dev').boundingBox()
    assert(dev.x + dev.width <= roue.x + 1)
    const [r, g, b] = (await p.locator('#btn-dev').evaluate(e => getComputedStyle(e).color)).match(/\d+/g).map(Number)
    assert(r > 200 && g < 120 && b < 120, 'rouge')
    const ecart = () => p.evaluate(() => document.getElementById('barre-dev').getBoundingClientRect().left - document.getElementById('sous-menu-livre').getBoundingClientRect().right)

    // 3. LE CONTENU SUIT LA PAGE. La carte du monde : ses outils, et eux seuls.
    await p.tap('.onglet-livre[data-onglet=carte]'); await pose()
    await p.tap('#btn-dev')
    assert.equal(await titre(), 'DEV · Carte du monde')
    for (const id of ['btn-noms-carte', 'case-zones-livre-visibles', 'btn-zones-livre-nouvelle', 'btn-gerer-regions', 'btn-groupe-teleport-monde', 'btn-tester-environnement'])
        assert(await visible('#panneau-dev #' + id), id)
    await capture('carte')
    await p.tap('.onglet-livre[data-onglet=personnages]'); await pose()
    assert.equal(await titre(), 'DEV · Personnages')
    assert.deepEqual(await outils(), ['Remplacer son personnage', '+ Recruter un PNJ'])
    assert.equal(await visible('#outils-dev-carte'), false, 'les outils de la carte restent sur la carte')
    assert.equal(await p.locator('[data-dev]:visible').count(), 0, 'plus de bouton DEV sur la page')
    assert(await ecart() >= 0)
    await capture('personnages')

    // 4. LA FICHE : la double page DEV est dans le panneau.
    await p.evaluate(() => GRIMOIRE_FICHES.ouvrir('H1')); await pose()
    assert.equal(await titre(), 'DEV · Fiche du personnage')
    for (const id of ['btn-dev-proprio', 'btn-dev-talents', 'btn-dev-niveau-plus', 'btn-supprimer-perso']) assert.equal(await p.locator('#panneau-dev #' + id).count(), 1, id)
    assert(await visible('#btn-dev-niveau-plus'))
    assert.equal(await visible('.interrupteur-dev'), false, 'pas d’outil posé sur cette page : pas d’interrupteur')
    assert.equal(await p.evaluate(() => 'dev-g' in GRIMOIRE_FICHES.pages()), false)
    // (Nico) Tout tient d'un coup d'œil : un grand panneau, rien à faire défiler, rien qui dépasse ni ne se coupe.
    const zone = () => p.evaluate(() => { const e = document.getElementById('panneau-dev'), r = e.getBoundingClientRect(); return {
        defile: e.scrollHeight - e.clientHeight, bas: innerHeight - r.bottom, gauche: r.left, largeur: r.width,
        coupes: [...e.querySelectorAll('.carte-dev *')].filter(x => x.getClientRects().length && (x.getBoundingClientRect().right > r.right || x.scrollWidth > x.clientWidth + 2 && x.tagName === 'BUTTON')).length } })
    for (const [width, height] of [[1194, 834], [834, 1194], [1920, 1080]]) {
        await p.setViewportSize({ width, height }); await wait(700)
        const z = await zone(); assert(z.defile <= 1 && z.bas >= 0 && z.gauche >= 0 && z.largeur > 700 && !z.coupes, width + ' ' + JSON.stringify(z))
        await capture('fiche-' + width)
    }
    await p.setViewportSize({ width: 1194, height: 834 }); await pose()
    // « Appliquer les statistiques » marche depuis le panneau (son bouton n'est plus sous #onglet-dev).
    assert.equal(await p.evaluate(async () => { window.alert = () => {}; document.getElementById('champ-id-personnage').value = 'H1'; try { await window.appliquerModificateursDev(); return '' } catch (e) { return e.message } }), '')

    // 5. L'ENTRAÎNEMENT : un bouton du panneau fait ce que faisait celui de la page.
    await p.evaluate(() => GRIMOIRE_COMBATS.ouvrir()); await pose()
    assert.deepEqual(await outils(), ['Passer le combat (compté gagné)', 'Lancer un combat du récit'])
    assert(await p.locator('#boutons-dev button').first().isDisabled(), 'pas de combat à passer')
    await p.evaluate(() => { const o = document.querySelector('[data-dev="Lancer un combat du récit"]'); o.addEventListener('click', e => { window.__clic = 1; e.stopImmediatePropagation() }, true) })
    await p.locator('#boutons-dev button', { hasText: 'Lancer un combat' }).tap()
    assert.equal(await p.evaluate(() => window.__clic), 1)

    // 6. LE RÉCIT : les outils posés sur les chapitres, avec l'interrupteur.
    await p.evaluate(() => GRIMOIRE_RECIT.allerAuSommaireDuRecit()); await pose()
    assert.equal(await titre(), 'DEV · Récit')
    assert.equal(await p.locator('.roue-sommaire').count(), 0)
    assert.equal(await visible('.copie-sommaire'), false)
    await p.locator('#case-outils-dev').check(); await capture('recit')
    assert(await visible('.copie-sommaire') && await visible('.reset-sommaire'))
    await capture('recit')
    await p.locator('#case-outils-dev').uncheck()
    assert.equal(await visible('.copie-sommaire'), false)

    // 7. LES PARAMÈTRES : pas de bouton DEV, et son panneau se ferme.
    await p.evaluate(() => MENU_DEV.ouvrir())
    await p.evaluate(() => GRIMOIRE.allerALaPage(3)); await pose()
    assert.equal(await p.evaluate(() => GRIMOIRE.section()), 'hors')
    assert.equal(await visible('#btn-dev'), false)
    assert.equal(await visible('#panneau-dev'), false)
    await capture('parametres')
}, {})
console.log('OK corrections_v701')
