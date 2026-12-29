// v693 — COMBAT : LA GRILLE D'HEXAGONES APPARAÎT ET DISPARAÎT EN FONDU.
// Lancer : node tests_monstres/corrections_v693.mjs
import assert from 'node:assert/strict'
import { testerEnPartie } from './partie_simulee.mjs'

const ok = l => console.log('  ' + l.padEnd(88) + ' OK')
await testerEnPartie(async ({ p, wait, erreurs }) => {
    await p.evaluate(() => {
        const h = { idPersonnage: 'H1', idJoueur: 'J1', prenom: 'Léandros', camp: 'Allié', PV_Actuels: 50, PV_Max: 50, fatigueActuelle: 74,
            Fatigue_Max: 110, Etats_Alteres: [] }
        localStorage.setItem('ID_JOUEUR_COURANT', 'J1')
        window.PERSOS_PARTIE = [h]
        window.__docs['Systeme_Parties/P1'] = window.PARTIE_DATA = { Phase_Combat: 'Preparation', Tour_Combat: 1, Ordre_Initiative: ['H1'], File_Attente_Combat: [] }
        window.TOKENS_VTT_DATA = { H1: { url: '', q: 0, r: 0 } }
        window.verifierChangementTour = () => {}
        window.ouvrirCombat()
        window.COMBAT_PERSOS_JOUEUR = [h]
        const pl = window.PLATEAU_VTT
        const encre = () => { const d = pl.ctx.getImageData(0, 0, pl.canvas.width, 500).data; for (let i = 3; i < d.length; i += 4) if (d[i]) return true; return false }
        const lire = () => +getComputedStyle(pl.canvas).opacity
        window.__etat = () => ({ encre: encre(), o: lire(), masquee: pl.grilleMasquee, animations: pl.canvas.getAnimations().length })
        window.__basculer = id => { window.TOKEN_SELECTIONNE = id; window.appliquerTokensVTT(window.TOKENS_VTT_DATA) }
        window.__suivre = async (id, duree = 750) => {
            let peintures = 0; const peindre = pl.renderMap
            pl.renderMap = function () { peintures++; return peindre.call(this) }
            const pas = [lire()]
            window.__basculer(id); pas.push(lire())
            const milieu = new Promise(r => setTimeout(() => r(encre()), 200))
            const fin = performance.now() + duree
            while (performance.now() < fin) { await new Promise(requestAnimationFrame); pas.push(lire()) }
            delete pl.renderMap
            return { pas, encreAuMilieu: await milieu, peintures, fin: window.__etat() }
        }
        window.__basculer(null)
    })
    await wait(700)
    assert.deepEqual(await p.evaluate(() => window.__etat()), { encre: false, o: 1, masquee: true, animations: 0 })

    const fondu = (r, sens) => {
        const pas = r.pas.slice(1)
        assert(new Set(pas.filter(o => o > .05 && o < .95)).size >= 4, 'pas de fondu : ' + pas.join(' '))
        assert(r.encreAuMilieu, 'la grille reste dessinée pendant le fondu')
        assert(r.peintures <= 3, 'la carte ne doit pas être repeinte à chaque image : ' + r.peintures)
        const vus = sens > 0 ? pas : pas.slice(0, pas.findIndex(o => o < .02) + 1)
        assert(vus.every((o, i) => !i || sens * (o - vus[i - 1]) >= -.001), 'pas de clignotement')
    }
    let r = await p.evaluate(() => window.__suivre('H1'))
    fondu(r, 1); assert(r.pas[1] < .1, 'elle part de rien')
    assert.deepEqual(r.fin, { encre: true, o: 1, masquee: false, animations: 0 })
    ok('la grille apparaît en fondu')
    r = await p.evaluate(() => window.__suivre(null))
    fondu(r, -1)
    assert.deepEqual(r.fin, { encre: false, o: 1, masquee: true, animations: 0 })
    ok('la grille disparaît en fondu')

    // Le tour change pendant le fondu : elle repart de l'opacité où elle en était.
    await p.evaluate(() => window.__basculer('H1'))
    await wait(700)
    r = await p.evaluate(async () => { window.__basculer(null); await new Promise(f => setTimeout(f, 220)); return window.__suivre('H1') })
    assert(r.pas[0] > .05 && r.pas[0] < .95 && Math.abs(r.pas[1] - r.pas[0]) < .1, 'pas de saut : ' + r.pas.slice(0, 3))
    assert.deepEqual(r.fin, { encre: true, o: 1, masquee: false, animations: 0 })
    ok('rappelée en plein fondu, elle revient sans saut')

    // L'œil d'or se lit sur le même calque : aucun fondu pendant l'appui.
    const oeil = await p.evaluate(() => {
        window.PLATEAU_VTT.setCaseState(1, 0, { isBlocked: true })
        window.activerRevelationTerrain(); window.__basculer(null)
        return window.__etat()
    })
    assert.equal(oeil.o, 1); assert.equal(oeil.masquee, true); assert.equal(oeil.animations, 0)
    ok('pendant l\'appui sur l\'œil d\'or, les murs restent bien visibles')
    assert.deepEqual(erreurs, [])
})
console.log('\nTOUS LES CONTRÔLES PASSENT')
