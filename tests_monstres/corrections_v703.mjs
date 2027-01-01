// v703 — DEV du récit : forcer les dés en attente. Chaque personnage attendu, même celui d'un autre joueur, fait 20 ; puis
// le Narrateur reprend, une seule fois, depuis le poste qui a forcé.
import assert from 'node:assert/strict'
import { testerEnPartie } from './partie_simulee.mjs'

await testerEnPartie(async ({ p, wait }) => {
    p.setDefaultTimeout(7500)
    const forcer = p.locator('#boutons-dev button', { hasText: 'Forcer les dés' })
    await p.evaluate(async () => {
        window.__appels = 0; window.declencherTourIA = async () => { window.__appels++ }
        window.CAMP.joueursConnectes = async () => new Set(['J1', 'J2'])
        window.PERSOS_PARTIE = PERSOS_JOUEURS_PARTIE; PERSOS_PARTIE.forEach(h => { h.nom = 'Essai' })
        window.CARACS_PARTIE = { H1: { force: 14, dex: 10, con: 10, int: 10, sag: 10, cha: 10 }, H2: { force: 10, dex: 10, con: 10, int: 10, sag: 10, cha: 6 } }
        const t = Date.now() - 5000
        window.__messages = [{ idDoc: 'n', Auteur_ID: 'MJ', Est_Narration_IA: true, Timestamp: t, Texte: 'La porte est close.' },
            { idDoc: 'd', Auteur_ID: 'ARBITRE_DES', Timestamp: t + 1, Texte: '🎲', Jets_Demandes: [
                { idPerso: 'H1', heros: 'Léandros', caracteristique: 'FORCE', difficulte: 'moyenne' },
                { idPerso: 'H2', heros: 'Daphné', caracteristique: 'CHARISME', difficulte: 'difficile' }] }]
        // Comme l'écoute de la base : tous les messages, à chaque message ajouté.
        window.__envois = []; window.__ajoutes = () => window.__envois.map((d, i) => ({ idDoc: 'j' + i, ...d }))
        livreRecitMessages(window.__messages, { initial: true })
        window.basculerDevMode(true)
        GRIMOIRE_RECIT.allerAuDepart()
    })
    await wait(2500)
    await p.evaluate(() => MENU_DEV.ouvrir())
    assert.deepEqual(await forcer.allInnerTexts(), ['Forcer les dés en attente à 20 (2)'])
    if (process.env.CAPTURES) await p.screenshot({ path: process.env.CAPTURES + '/des.png' })
    await forcer.click(); await wait(300)

    const jets = await p.evaluate(() => window.__ajoutes())
    assert.deepEqual(jets.map(j => j.Auteur_ID).sort(), ['H1', 'H2'], 'un jet chacun, aussi pour le héros d’un autre joueur')
    for (const j of jets) assert.match(j.Texte, /Résultat : 20 /, 'le dé fait 20')
    assert.match(jets.find(j => j.Auteur_ID === 'H1').Texte, /FORCE.* 20 \+2 = \*\*22\*\*/i, 'son bonus s’ajoute')
    assert.equal(await p.evaluate(() => !!PARTIE_DATA.Action_Des), false, 'sans la scène du dé')

    // Les jets arrivent un par un : plus rien en attente, le Narrateur repart une fois.
    for (let i = 1; i <= 2; i++) await p.evaluate(i => livreRecitMessages([...window.__messages, ...window.__ajoutes().slice(0, i)]), i)
    await wait(1200)
    assert.equal(await p.evaluate(() => window.__appels), 1, 'le Narrateur reprend, une fois')
    await p.evaluate(() => MENU_DEV.actualiser())
    assert.equal(await forcer.count(), 0, 'plus de dés en attente : plus de bouton')

    // Chez l'autre joueur, les mêmes messages ne relancent rien.
    await p.evaluate(() => { window.__appels = 0; localStorage.setItem('ID_JOUEUR_COURANT', 'J2'); livreRecitMessages(window.__messages); livreRecitMessages([...window.__messages, ...window.__ajoutes()]) })
    await wait(1000)
    assert.equal(await p.evaluate(() => window.__appels), 0, 'un seul poste relance le Narrateur')
})
console.log('OK corrections_v703')
