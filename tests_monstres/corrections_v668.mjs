// v668 — RELATIONS, LE BANDEAU QUI DESCEND, LA FORGE ET LE TROISIÈME TYPE D'EFFET.
//
// Nico : « Renomme partout les fils invisibles par : Relations » ; « quand le bandeau menu apparaît,
// fais-le apparaître en glisser du haut » ; « dans effet combat, il faut rajouter une colonne Type Méc. 3
// pour pouvoir agrandir où l'effet est visible et avoir trois choix. Fais en sorte que tout soit bien
// raccordé ». (La zone, l'attaque unique et la bulle du bonus : forge_sources.mjs, ordre_forge.mjs.)
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { testerEnPartie } from './partie_simulee.mjs'

const lire = f => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8')
// Hors commentaires et journaux de la console, plus un seul « fils invisibles » à l'écran.
const racine = new URL('../', import.meta.url)
for (const f of fs.readdirSync(racine).filter(f => /\.(js|html)$/.test(f))) {
    const restes = lire(f).replace(/<!--[\s\S]*?-->/g, '').replace(/\/\*[\s\S]*?\*\//g, '').split('\n')
        .map(l => l.replace(/(^|\s)\/\/.*$/, '')).filter(l => /fils? invisibles?/i.test(l) && !/console\.|catch|journal =/.test(l))
    assert.deepEqual(restes, [], f)
}
console.log('« Relations » partout à l’écran')

await testerEnPartie(async ({ p, wait }) => {
    p.setDefaultTimeout(7500)
    // LE BANDEAU : caché au-dessus de l'écran, il descend, puis reste en place. La frise le suit.
    const trajet = await p.evaluate(async () => {
        const ecran = document.getElementById('ecran-grimoire'), menu = document.getElementById('menu-livre')
        const positions = []
        ecran.classList.remove('en-partie')
        await new Promise(requestAnimationFrame)
        const cache = getComputedStyle(menu).display
        ecran.classList.add('en-partie')
        const debut = performance.now()
        while (performance.now() - debut < 900) {
            positions.push(menu.getBoundingClientRect().bottom)
            await new Promise(requestAnimationFrame)
        }
        return { cache, positions, hauteur: menu.offsetHeight, frise: getComputedStyle(document.getElementById('sous-menu-livre')).animationName }
    })
    assert.equal(trajet.cache, 'none')
    assert(trajet.positions[0] <= 0, 'il part de plus haut que l’écran')
    assert(trajet.positions.every((y, i) => !i || y >= trajet.positions[i - 1] - .5), 'il ne fait que descendre')
    assert(Math.abs(trajet.positions.at(-1) - trajet.hauteur) < 1, 'il finit en haut de l’écran')
    assert.equal(trajet.frise, 'descente-menu')
    await p.emulateMedia({ reducedMotion: 'reduce' })
    assert.equal(await p.evaluate(() => getComputedStyle(document.getElementById('menu-livre')).animationName), 'none')
    console.log('Le bandeau descend du haut')

    // LE TABLEAU DES EFFETS : la troisième colonne, lue, enregistrée, relue.
    await p.evaluate(async () => {
        const e = (Nom, Type_Mecanique, plus = {}) => ({ Nom, Type_Mecanique, Type_Mecanique_2: 'Aucun', Cout_PT: 1, Modificateur: 'AUCUN',
            Valeur: 1, Pourcent_Base: 0, Pourcent_Max: 0, Tours: 0, Cible_Etat: '', Effet_Base: '', Notes: '', ...plus })
        Object.assign(window.__docs, {
            'Combat_Effets/FEU': e('Attaque Magique', 'Action/Global'),
            'Combat_Effets/ZONE': e('Zone', 'Spatial'),
            'Combat_Effets/PEUR': e('Peur', 'Physique', { Pourcent_Base: 10, Pourcent_Max: 50 })
        })
        window.EFFETS_BDD_CACHE = {}
        await window.chargerCacheEffetsBDD()
        await window.chargerTableauEffets()
    })
    const tableau = await p.evaluate(() => ({
        titres: [...document.querySelectorAll('#conteneur-table-effets th')].map(t => t.textContent),
        largeurs: [...document.querySelectorAll('#conteneur-table-effets th')].reduce((s, t) => s + parseFloat(t.style.width), 0),
        cases: document.querySelectorAll('#ligne-effet-PEUR > td').length,
        sousLignes: [...document.querySelectorAll('#tbody-effets td[colspan]')].map(t => t.colSpan),
        choix: [...document.querySelectorAll('#type3-PEUR option')].map(o => o.value),
        valeur: document.getElementById('type3-PEUR').value
    }))
    assert.deepEqual(tableau.titres.slice(3, 6), ['Type Méc. 1', 'Type Méc. 2', 'Type Méc. 3'])
    assert.equal(tableau.largeurs, 100)
    assert.equal(tableau.cases, tableau.titres.length)
    assert(tableau.sousLignes.length >= 2 && tableau.sousLignes.every(n => n === tableau.titres.length))
    assert.deepEqual(tableau.choix, ['Action/Global', 'Spatial', 'Physique', 'Magique', 'Duree', 'Aucun'])
    assert.equal(tableau.valeur, 'Aucun', 'un effet d’avant n’a pas de troisième type')
    if (process.env.CAPTURES) {
        await p.evaluate(() => { for (let el = document.getElementById('conteneur-table-effets'); el && el !== document.body; el = el.parentElement) {
            if (getComputedStyle(el).display === 'none') el.style.display = 'block'
            el.style.opacity = 1; if (getComputedStyle(el).visibility === 'hidden') el.style.visibility = 'visible' } })
        await wait(400)
        await p.locator('#etape-gestion-effets').screenshot({ path: process.env.CAPTURES + '/effets.png' })
    }

    // La Peur, seulement physique, n'est pas pour la Magie ; un troisième type l'y ouvre.
    const etat = () => p.evaluate(() => {
        return { cache: window.EFFETS_BDD_CACHE.PEUR.Type_Mecanique_3, base: window.__docs['Combat_Effets/PEUR'].Type_Mecanique_3 }
    })
    assert.equal((await etat()).cache, undefined)
    const menuForge = async () => {
        await p.evaluate(async () => {
            window.OUVERTURE_FORGE_EN_COURS = false
            document.getElementById('champ-id-personnage').value = 'H1'
            await window.ouvrirCreationCompetence()
            window.selectionnerArme('Magie')
            window.fermerMenuAjoutForge()
            const eff = window.forgeState.effetsBDD.find(e => e.id === 'FEU')
            window.forgeState.actions = [{ idInst: 'A', baseEffet: eff, count: 1, mods: {}, zoneHexes: [], baseDuree: 0, modsDuree: {}, element: 'Arcane' }]
            window.rafraichirForge()
        })
        return p.evaluate(() => {
            const options = [...document.querySelectorAll('#forge-contenu-carte .forge-menus [data-mod]')]
            const modeles = [...document.querySelectorAll('#forge-contenu-carte .forge-menus template')].flatMap(t => [...t.content.querySelectorAll('[data-mod]')])
            return [...options, ...modeles].map(o => o.dataset.mod)
        })
    }
    const avant = await menuForge()
    assert(avant.includes('ZONE') && !avant.includes('PEUR'), 'la Peur est absente : ' + avant)
    await p.selectOption('#type3-PEUR', 'Magique', { force: true })
    await p.evaluate(() => window.sauvegarderEffetLigne('PEUR'))
    assert.deepEqual(await etat(), { cache: 'Magique', base: 'Magique' })
    const apres = await menuForge()
    assert(apres.includes('PEUR'), 'le troisième type ouvre le menu de la Forge, sans recharger la page')
    await p.evaluate(async () => { document.getElementById('tbody-effets').innerHTML = ''; await window.chargerTableauEffets() })
    assert.equal(await p.inputValue('#type3-PEUR'), 'Magique')

    console.log('Le troisième type est affiché, enregistré, relu et suivi par la Forge')
})

// LES MONSTRES le lisent aussi : socle (« Action/Global ») ou sous-effet, quelle que soit la colonne.
const source = lire('monstres_competences.js')
const { estRacine, estModificateur } = new Function(source.slice(source.indexOf('const SLOTS_MODS'), source.indexOf('function tagDe('))
    + '; return { estRacine, estModificateur }')()
const effet = t3 => ({ Type_Mecanique: 'Aucun', Type_Mecanique_2: 'Aucun', Type_Mecanique_3: t3 })
assert.deepEqual([estRacine(effet('Action/Global')), estModificateur(effet('Action/Global'))], [true, false])
assert.deepEqual([estRacine(effet('Spatial')), estModificateur(effet('Spatial'))], [false, true])
assert.deepEqual([estRacine(effet('Aucun')), estModificateur(effet(undefined))], [false, false])
console.log('Les monstres suivent le troisième type')
