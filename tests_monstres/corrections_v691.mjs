// v691 — COMBAT : LE BOUCLIER S'OUVRE ET SE REFERME EN FONDU ; UN VOILE NOIR SOUS LES EFFETS DE LA BANNIÈRE.
// Lancer : node tests_monstres/corrections_v691.mjs
import assert from 'node:assert/strict'
import { testerEnPartie } from './partie_simulee.mjs'

const ok = l => console.log('  ' + l.padEnd(88) + ' OK')
await testerEnPartie(async ({ p, wait, erreurs }) => {
    await p.evaluate(() => {
        const h = { idPersonnage: 'H1', idJoueur: 'J1', prenom: 'Léandros', camp: 'Allié', PV_Actuels: 50, PV_Max: 50, fatigueActuelle: 74,
            Fatigue_Max: 110, Bouclier_Actuel: 0, Bouclier_Max: 10, Etats_Alteres: [] }
        localStorage.setItem('ID_JOUEUR_COURANT', 'J1')
        window.PERSOS_PARTIE = [h]
        window.__docs['Systeme_Parties/P1'] = window.PARTIE_DATA = { Phase_Combat: 'Preparation', Tour_Combat: 1, Ordre_Initiative: ['H1'], File_Attente_Combat: [] }
        window.verifierChangementTour = () => {}
        window.ouvrirCombat()
        window.rafraichirAffichageCombat()
        // Suit la plaque image par image pendant un changement de bouclier.
        window.__suivre = async (valeur) => {
            const plaque = document.getElementById('hud-cartouche'), barre = plaque.querySelector('.bouclier')
            const lire = () => { const s = getComputedStyle(barre); return { h: +plaque.getBoundingClientRect().height.toFixed(1), bas: plaque.getBoundingClientRect().bottom, o: +s.opacity, vu: s.visibility } }
            const avant = lire(), pas = []
            window.PERSOS_PARTIE[0].Bouclier_Actuel = valeur
            window.rafraichirAffichageCombat()
            const fin = performance.now() + 950
            while (performance.now() < fin) { await new Promise(requestAnimationFrame); pas.push(lire()) }
            return { avant, apres: pas.at(-1), hauteurs: pas.map(x => x.h), opacites: pas.map(x => x.o), bas: pas.map(x => x.bas), texte: barre.querySelector('b').textContent }
        }
    })
    await wait(900)
    const entre = (l, a, b) => new Set(l.filter(x => x > Math.min(a, b) + .5 && x < Math.max(a, b) - .5)).size
    const verifier = (r, sens) => {
        assert(sens * (r.apres.h - r.avant.h) > 15, JSON.stringify([r.avant, r.apres]))
        assert(entre(r.hauteurs, r.avant.h, r.apres.h) >= 5, 'la plaque saute au lieu de glisser')
        assert(r.hauteurs.every((x, i) => !i || sens * (x - r.hauteurs[i - 1]) >= -.2), 'la plaque ne revient pas en arrière')
        assert(new Set(r.opacites.filter(o => o > .05 && o < .95)).size >= 4, 'pas de fondu')
        assert(Math.max(...r.bas) - Math.min(...r.bas) < 1, 'le bas de la plaque doit rester en place')
    }
    let r = await p.evaluate(() => window.__suivre(4))
    verifier(r, 1); assert.equal(r.apres.o, 1); assert.equal(r.texte, '4 / 10')
    ok('le bouclier arrive : la plaque s\'agrandit peu à peu, la jauge apparaît en fondu')
    r = await p.evaluate(() => window.__suivre(0))
    verifier(r, -1); assert.equal(r.apres.o, 0); assert.equal(r.apres.vu, 'hidden'); assert.equal(r.texte, '0 / 10')
    ok('le bouclier tombe : la jauge s\'efface en fondu, la plaque rapetisse peu à peu')

    const fond = await p.evaluate(() => {
        const e = document.querySelector('.effets-tour'), lire = () => getComputedStyle(e).backgroundColor
        const vide = lire()
        document.getElementById('voile-tour-effets').innerHTML = '<div>13</div>'
        return [vide, lire(), e.contains(document.getElementById('voile-tour-distance'))]
    })
    assert.equal(fond[0], 'rgba(0, 0, 0, 0)'); assert.match(fond[1], /^rgba\(10, 5, 4, 0\.4/); assert.equal(fond[2], true)
    ok('un voile noir léger sous les effets et la portée, aucun quand il n\'y a pas d\'effet')
    assert.deepEqual(erreurs, [])
})
console.log('\nTOUS LES CONTRÔLES PASSENT')
