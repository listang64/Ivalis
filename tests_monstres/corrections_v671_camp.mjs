// v671 — LE CAMP SANS GESTION (il suit le groupe, retour sans RP), LE MENU EXPÉDITION, L'ENTRAÎNEMENT, LE FOND DU CONSEIL.
import assert from 'node:assert/strict'
import { testerEnPartie } from './partie_simulee.mjs'

await testerEnPartie(async ({ p, wait }) => {
    p.setDefaultTimeout(7500)
    const capture = async nom => { if (process.env.CAPTURES) { await wait(450); await p.screenshot({ path: process.env.CAPTURES + '/' + nom + '.png' }) } }
    const demandes = []
    p.on('request', r => { if (/Camps|images\/camps/i.test(decodeURIComponent(r.url()))) demandes.push(r.url()) })
    const pose = () => p.waitForFunction(() => GRIMOIRE.pageFlip().getState() === 'read' && !GRIMOIRE.defileEnCours(), null, { timeout: 15000 })
    const sousOnglets = () => p.locator('#sous-menu-livre.sorti [data-sous-onglet]').allInnerTexts()
    const onglet = async nom => { await p.tap('.onglet-livre[data-onglet=' + nom + ']'); await wait(700); await pose(); await wait(900) }
    const sousOnglet = async nom => { await p.locator('#sous-menu-livre.sorti [data-sous-onglet]', { hasText: nom }).tap(); await wait(700); await pose(); await wait(700) }
    const actifs = () => p.evaluate(() => [document.querySelector('.onglet-livre.actif')?.dataset.onglet, document.querySelector('#sous-menu-livre.sorti [aria-current=page]')?.dataset.cle])
    await p.setViewportSize({ width: 1194, height: 834 })

    // LE MENU : ni Camp, ni Tâches ; Expédition et ses sous-onglets.
    assert.deepEqual(await p.locator('.onglet-livre .libelle-livre').allTextContents(), ['Quitter', 'Carte', 'Lieux', 'Récit', 'Expédition', 'Personnages', 'Glossaire'])
    assert.equal(await p.locator('[data-onglet=expedition] .insigne-livre svg').count(), 1)
    await onglet('expedition')
    assert(await p.locator('.page-expedition-droite').isVisible(), 'la double page de l’expédition')
    assert.deepEqual(await sousOnglets(), ['Expédition', 'Former le conseil', 'Quêtes'])
    assert.deepEqual(await actifs(), ['expedition', 'expedition'])
    assert(!/intendant|chariot|ressource|provision|tâche/i.test(await p.locator('.page-expedition-droite').innerText()), 'plus rien de la gestion')
    assert.equal(await p.locator('[data-exp=caisse]').innerText(), '10')
    await capture('expedition')
    await sousOnglet('Quêtes')
    assert(await p.getByText('Aucune quête en cours.').isVisible())
    assert.deepEqual(await actifs(), ['expedition', 'quetes'])
    await capture('quetes')

    // PERSONNAGES : l'Entraînement en sous-onglet.
    await onglet('personnages')
    assert.deepEqual(await sousOnglets(), ['Personnages', 'Entraînement'])
    assert.deepEqual(await actifs(), ['personnages', 'personnages'])
    assert(!/chasse|repos|cuisin/i.test(await p.locator('.page-membres:visible').first().innerText()), 'plus de tâches')
    await capture('personnages')
    await sousOnglet('Entraînement')
    assert(await p.locator('.page-combats:visible').count() > 0)
    assert.deepEqual(await actifs(), ['personnages', 'entrainement'])
    await capture('entrainement')
    // Aux autres pages, la frise se range.
    await onglet('lieux')
    assert.deepEqual(await sousOnglets(), [])

    // LE CONSEIL : en pleine page, sur l'image du camp de sa région, chargée seulement là.
    assert.deepEqual(demandes, [], 'aucune image de camp préchargée')
    await onglet('expedition')
    await sousOnglet('Former le conseil')
    await p.locator('#ecran-conseil.visible').waitFor()
    await wait(700)
    assert(demandes.length && demandes.every(u => /bivouac-marches-645/.test(u)), 'l’image de la région 7 : ' + demandes)
    const plein = await p.evaluate(() => { const r = document.getElementById('ecran-conseil').getBoundingClientRect(), f = document.getElementById('fond-conseil').getBoundingClientRect(); return [r.width, r.height, f.width, f.height] })
    assert.deepEqual(plein, [1194, 834, 1194, 834])
    await capture('conseil')
    await p.evaluate(() => CONSEIL.fermerVue())
    await wait(700)
    // Loin du camp : le conseil refuse, et le dit sur la page de l'expédition.
    await p.evaluate(() => { const d = __docs['Systeme_Parties/P1']; d.Position_Groupe = { Region: 3, x: .5, y: .5 }; d.Expedition = { En_Cours: true, Numero: 4, Membres: ['H1', 'H2'], Suiveurs: [], Heros: ['H1', 'H2'] }; delete d.Conseil; PARTIE_DATA = d; appliquerCampDeLaPartie(d) })
    await sousOnglet('Former le conseil')
    assert.equal(await p.locator('#ecran-conseil.visible').count(), 0)
    assert((await p.locator('.note-expedition').innerText()).length > 5, 'le refus s’écrit')
    await capture('conseil-refus')

    // LE CAMP SUIT LE GROUPE : dans la région visitée, à 2 jours de marche au plus de son centre, jamais sur lui.
    const lieux = await p.evaluate(() => {
        const l = []
        for (let r = 1; r <= 14; r++) for (let i = 0; i < 12; i++) l.push([r, CAMP.placeDuCamp(r, [{ Region: r, x: .5, y: .5 }])])
        return l.map(([r, q]) => ({ r, q, loin: CAMP.regles.horsDuCamp({ Position: q }, r, .5, .5) }))
    })
    assert(lieux.every(l => l.q.Region === l.r && l.q.x > 0 && l.q.x < 1 && l.q.y > 0 && l.q.y < 1), 'dans la région')
    assert(new Set(lieux.map(l => l.q.x + ':' + l.q.y)).size > 100, 'au hasard')
    const camp = () => p.evaluate(() => { const d = __docs['Systeme_Parties/P1']; return d['Camp.Position'] || d.Camp.Position })
    const aller = (Region, x, y) => p.evaluate(async pos => { appliquerVoyageDeLaPartie(__docs['Systeme_Parties/P1']); return teleporterGroupe(pos) }, { Region, x, y })
    const avant = await camp()
    assert(await aller(3, .4, .4))
    assert.deepEqual(await camp(), avant, 'dans la même région, il ne bouge pas')
    assert(await aller(11, .4, .4))
    assert.equal((await camp()).Region, 11, 'le camp suit dans l’autre région')

    // LE RETOUR AU CAMP : pas de RP, une phrase.
    assert.equal(await p.evaluate(() => typeof window.CAMP_SCENE + typeof window.GESTION_CAMP + typeof window.RETOUR_CAMP + typeof window.DEPLACEMENT_CAMP), 'undefined'.repeat(4))
    await p.evaluate(() => { const d = __docs['Systeme_Parties/P1']; d.Camp.Position = { Region: 11, x: .5, y: .5 }; d.Expedition = { En_Cours: true, Numero: 4, Membres: ['H1', 'H2'], Suiveurs: [], Heros: ['H1', 'H2'], Depuis: 'x' }; PARTIE_DATA = d; window.__envois = []; window.__ia = 0; window.declencherTourIA = async () => { __ia++ }; appliquerCampDeLaPartie(d) })
    const r = await p.evaluate(() => EXPEDITION.forcerRetourCampDev())
    assert(r && r.retour, JSON.stringify(r))
    await wait(1200)
    const textes = await p.evaluate(() => __envois.map(m => m.Texte))
    assert.deepEqual(textes, ['Vous êtes au camp.'])
    assert.equal(await p.evaluate(() => __ia), 0, 'aucun tour du narrateur')

    // Aux autres tailles.
    for (const [width, height] of [[390, 844], [834, 1194]]) {
        await p.setViewportSize({ width, height })
        await wait(700)
        await onglet('expedition')
        await capture('expedition-' + width)
        await p.evaluate(() => { const d = __docs['Systeme_Parties/P1']; d.Position_Groupe = { ...d.Camp.Position }; delete d.Expedition; PARTIE_DATA = d; appliquerCampDeLaPartie(d); appliquerVoyageDeLaPartie(d) })
        await sousOnglet('Former le conseil')
        await p.locator('#ecran-conseil.visible').waitFor()
        await capture('conseil-' + width)
        await p.evaluate(() => CONSEIL.fermerVue())
        await wait(700)
    }
    console.log('✅ v671 : le camp, l’expédition et le conseil')
})
