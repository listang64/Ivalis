// v674 — LA ROUE DES PARAMÈTRES PARTOUT, EXPÉDITION SANS SON SOUS-ONGLET, « LE CONSEIL DU CAMP », LES TITRES DE PERSONNAGES EN BAS
// DE LEUR IMAGE.
import assert from 'node:assert/strict'
import { testerEnPartie } from './partie_simulee.mjs'

await testerEnPartie(async ({ p, wait }) => {
    p.setDefaultTimeout(7500)
    if (process.env.ROUTE) await (await import(process.env.ROUTE)).default(p)
    const capture = async nom => { if (process.env.CAPTURES) { await wait(450); await p.screenshot({ path: process.env.CAPTURES + '/' + nom + '.png' }) } }
    const pose = () => p.waitForFunction(() => GRIMOIRE.pageFlip().getState() === 'read' && !GRIMOIRE.defileEnCours(), null, { timeout: 15000 })
    const onglet = async nom => { await p.tap('.onglet-livre[data-onglet=' + nom + ']'); await wait(700); await pose(); await wait(900) }
    const sousOnglets = p.locator('#sous-menu-livre.sorti [data-sous-onglet]')
    const roue = p.locator('#grimoire-btn-parametres')
    // Visible, et c'est bien elle que le doigt touche.
    const touchable = () => roue.evaluate(e => { const r = e.getBoundingClientRect(); return getComputedStyle(e).opacity === '1' && e.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)) })

    for (const [width, height] of [[1194, 834], [390, 844]]) {
        await p.setViewportSize({ width, height })
        await wait(600)
        for (const nom of ['carte', 'lieux', 'recit', 'expedition', 'personnages']) {
            await onglet(nom)
            assert(await touchable(), 'la roue sur ' + nom + ' à ' + width)
            await capture(nom + '-' + width)
            if (nom === 'personnages') for (const page of ['#grimoire-membres-g', '#grimoire-membres-d']) {
                const m = await p.evaluate(s => {
                    const h = document.querySelector(s + ' h2'), zone = document.createRange(); zone.selectNodeContents(h)
                    const t = zone.getBoundingClientRect(), im = document.querySelector(s + ' header .gravure-clan').getBoundingClientRect()
                    return { sous: (im.bottom - t.bottom) / im.height, dessus: (t.top - im.top) / im.height }
                }, page)
                assert(Math.abs(m.sous) < .06 && m.dessus > .3, 'le titre posé en bas de l’image ' + page + JSON.stringify(m))
            }
        }
    }
    await p.setViewportSize({ width: 1194, height: 834 })

    // EXPÉDITION : deux sous-onglets, aucun allumé sur sa page ; des Quêtes, l'onglet y ramène.
    await onglet('expedition')
    assert.deepEqual(await sousOnglets.allInnerTexts(), ['Former le conseil', 'Quêtes'])
    assert.equal(await p.locator('#sous-menu-livre [aria-current]').count(), 0)
    await sousOnglets.filter({ hasText: 'Quêtes' }).tap(); await wait(700); await pose(); await wait(700)
    assert.equal(await p.locator('#sous-menu-livre [aria-current]').innerText(), 'Quêtes')
    assert.equal(await p.evaluate(() => GRIMOIRE_GROUPE.ouverte()), false)
    await onglet('expedition')
    assert.equal(await p.evaluate(() => GRIMOIRE_GROUPE.ouverte()), true)

    // LA ROUE, hors du sommaire, ouvre les Paramètres.
    await roue.tap(); await wait(700); await pose(); await wait(700)
    assert(await p.locator('.page-parametres:visible').count() > 0, 'elle ouvre les Paramètres')
    assert(await touchable())
    await capture('parametres')
    await onglet('expedition')

    // LE CONSEIL.
    await sousOnglets.filter({ hasText: 'Former le conseil' }).tap()
    const titre = p.locator('.titre-conseil')
    await titre.waitFor()
    assert.equal(await titre.innerText(), 'Le conseil du camp')
    await wait(1200)
    await capture('conseil')
    console.log('✅ v674 : la roue partout, Expédition, le conseil du camp, les titres de Personnages')
})
