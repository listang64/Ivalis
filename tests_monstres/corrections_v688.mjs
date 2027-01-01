// v688 — LES SOUS-ONGLETS DE LA FICHE, LES RELATIONS DU MÊME ENDROIT, ET LE COMBAT (mon avatar au tour des autres, la
// bannière du tour, la vie des pions, la limite du haut, la fatigue après un repos long).
import assert from 'node:assert/strict'
import { testerEnPartie } from './partie_simulee.mjs'

await testerEnPartie(async ({ p, wait }) => {
    p.setDefaultTimeout(7500)
    if (process.env.ROUTE) await (await import(process.env.ROUTE)).default(p)
    const capture = async nom => { if (process.env.CAPTURES) { await wait(450); await p.screenshot({ path: process.env.CAPTURES + '/' + nom + '.png' }) } }
    const pose = () => p.waitForFunction(() => GRIMOIRE.pageFlip().getState() === 'read' && !GRIMOIRE.defileEnCours(), null, { timeout: 15000 })
    await p.setViewportSize({ width: 1194, height: 834 })
    await p.evaluate(() => { window.fermerToutesLesFenetres = window.__fermerFenetres })

    // 1. LA FICHE : trois sous-onglets, celui de la page ouverte allumé.
    const sous = () => p.locator('#sous-menu-livre.sorti [data-sous-onglet]').allInnerTexts()
    const actif = () => p.evaluate(() => document.querySelector('#sous-menu-livre.sorti [aria-current=page]')?.dataset.cle || '')
    await p.tap('.onglet-livre[data-onglet=personnages]'); await wait(900); await pose(); await wait(900)
    assert.deepEqual(await sous(), ['Personnages', 'Entraînement'])
    await p.evaluate(() => GRIMOIRE_FICHES.ouvrir('H1')); await wait(900); await pose(); await wait(900)
    assert.deepEqual(await sous(), ['Compétences', 'Inventaire', 'Talents'])
    assert.equal(await actif(), '')
    await capture('sous-onglets')
    for (const [nom, cle, feuilles] of [['Inventaire', 'inventaire', ['inv-g', 'inv-d']], ['Talents', 'talents', ['tal-g', 'tal-d']], ['Compétences', 'competences', ['comp-g', 'comp-d']]]) {
        await p.locator('#sous-menu-livre.sorti [data-sous-onglet]', { hasText: nom }).tap(); await wait(800); await pose(); await wait(900)
        assert.equal(await actif(), cle)
        assert(await p.evaluate(f => { const r = GRIMOIRE_FICHES.pages()[f].getBoundingClientRect(); return r.width > 100 && r.left > -5 && r.right < innerWidth + 5 }, feuilles[0]), nom + ' : la page ouverte')
        assert.equal(await p.evaluate(() => GRIMOIRE_FICHES.herosAffiche()), 'H1')
    }

    // 2. LE MÊME ENDROIT, sans le livre.
    const memes = await p.evaluate(async () => {
        const { memeEndroit } = await import([...document.scripts].map(s => s.src).find(s => /grimoire_liens\.js/.test(s)) || './grimoire_liens.js')
        const reseau = { ames: { H1: { type: 'heros' }, H2: { type: 'heros' }, A: {}, B: {}, C: {}, D: {}, E: {}, X: {} },
            fiches: { A: { ID_Lieu: 'L1' }, B: { ID_Lieu: 'L1', ID_Batiment: 'B1' }, C: { ID_Lieu: 'L2' }, D: { Membre_Du_Clan: true }, E: { ID_Lieu: 'L1', ID_Batiment: 'B2' }, X: {} } }
        const ids = Object.keys(reseau.ames), voir = (d, camp, qui) => { const f = memeEndroit(reseau, d, camp, ''); return ids.filter(i => i !== qui && f(qui, i)).join() }
        const enRoute = { Expedition: { En_Cours: true, Membres: ['H1'], Suiveurs: ['D'] } }
        return [voir({}, true, 'H1'), voir({ ...enRoute, Lieu_Actuel: 'L1' }, false, 'H1'), voir({ ...enRoute, Lieu_Actuel: 'B1' }, false, 'H1'), voir({ ...enRoute, Lieu_Actuel: 'L1' }, false, 'H2'),
            voir(enRoute, false, 'H1'), voir({}, true, 'A'), voir({}, true, 'X')]
    })
    assert.deepEqual(memes, ['H2,D', 'A,B,D,E', 'B,D', '', 'D', 'B,E', ''], 'camp, lieu, bâtiment, resté au camp, en pleine nature, deux PNJ, endroit inconnu')

    // 3. LA FENÊTRE DES RELATIONS.
    await p.evaluate(async () => {
        const ames = { H1: { id: 'H1', nom: 'Thorin', type: 'heros' } }, liens = {}, fiches = {}
        for (let i = 0; i < 24; i++) {
            const id = 'P' + i
            ames[id] = { id, type: 'pnj', nom: 'Compagnon ' + i, statut: 'vivant' }
            fiches[id] = { Membre_Du_Clan: i < 3, ID_Lieu: 'L9' }
            liens[id] = { de: id, vers: 'H1', axes: { confiance: 70 - i * 5 }, derniers: [] }
        }
        // (v700) Ce que Thorin pense, encore dans la base : jamais montré.
        ames.H2 = { id: 'H2', nom: 'Lyra', type: 'heros', statut: 'vivant' }
        ames.H1.humeur = { emotion: 'peur', jusquA: 9, cause: 'Une peur à lui' }; ames.H1.memoire = 'Sa vieille mémoire'
        for (const [de, vers] of [['H1', 'P0'], ['H2', 'H1'], ['P0', 'P1']]) liens[de + vers] = { de, vers, axes: { confiance: 60 }, derniers: [] }
        window.__reseau = { ames, liens, fiches, etat: { tour: 2 } }
        SOCIAL.lireReseau = async () => window.__reseau
        window.PARTIE_DATA = { ...window.PARTIE_DATA, Expedition: null, Lieu_Actuel: '' }; window.CAMP.auCamp = () => true
        localStorage.setItem('ivalis_DEV_MODE', 'on')
        await GRIMOIRE_LIENS.ouvrir({ id: 'H1', exact: true })
    })
    const portraits = () => p.locator('.fi-reseau button').count()
    assert.equal(await portraits(), 3, 'ceux du camp seulement')
    await capture('relations')
    // (v700) Un héros : seulement ce que les autres pensent de lui (ni ses avis, ni ceux d'un autre héros, ni son humeur).
    assert.equal(await p.locator('.fi-regard').isVisible(), false, 'un seul regard pour un héros')
    assert.equal(await p.locator('.fi-humeur').isVisible(), false)
    assert(!/Lyra|Une peur à lui/.test(await p.locator('.fi-voile').innerText()))
    await p.evaluate(() => { document.querySelector('.fi-reseau [data-ame=P0]').click(); document.querySelector('.fi-voir').click() }); await wait(300)
    assert.equal(await p.locator('.fi-regard').isVisible(), true, 'un compagnon garde ses deux regards')
    assert.deepEqual(await p.locator('.fi-reseau button .fi-nom').allTextContents(), ['Thorin', 'Compagnon 1'], 'ses sentiments')
    await p.evaluate(() => document.querySelector('.fi-regard button:last-child').click())
    assert.equal(await portraits(), 0, 'l’avis d’un héros sur lui ne se montre pas')
    await p.evaluate(() => { document.querySelector('#menu-livre').click(); return GRIMOIRE_LIENS.ouvrir({ id: 'H1', exact: true }) })
    // (v701) « Ancienne page » : dans le bouton DEV du bandeau, par-dessus la constellation.
    await p.tap('#btn-dev')
    assert.deepEqual(await p.locator('#boutons-dev button').allInnerTexts(), ['Ouvrir l’ancienne page'])
    await capture('relations-dev')
    await p.tap('.popup-regions-fermer')
    await p.tap('.fi-toutes'); await wait(1600)
    assert.equal(await portraits(), 24, 'toutes les relations d’un coup')
    assert.equal(await p.innerText('.fi-toutes'), 'Au même endroit')
    const croises = await p.evaluate(() => {
        const b = [...document.querySelectorAll('.fi-reseau button')].map(e => e.getBoundingClientRect()), v = document.querySelector('.fi-voile').getBoundingClientRect(); let n = 0
        b.forEach((x, i) => { if (x.left < v.left || x.right > v.right || x.top < v.top || x.bottom > v.bottom) n += 100
            b.slice(i + 1).forEach(y => { if (Math.abs(x.left + x.width / 2 - y.left - y.width / 2) < (x.width + y.width) * .42 && Math.abs(x.top + x.height / 2 - y.top - y.height / 2) < (x.height + y.height) * .4) n++ }) })
        return n
    })
    if (process.env.CAPTURES) await p.screenshot({ path: process.env.CAPTURES + '/croises.png' })
    assert.equal(croises, 0, 'aucun portrait sur un autre ni dehors')
    await capture('relations-toutes')
    await p.tap('.fi-toutes'); assert.equal(await portraits(), 3)
    await p.evaluate(() => { for (const f of Object.values(window.__reseau.fiches)) f.Membre_Du_Clan = false; document.querySelector('#menu-livre').click(); return GRIMOIRE_LIENS.ouvrir({ id: 'H1', exact: true }) })
    assert.equal(await portraits(), 0)
    assert(/même endroit/.test(await p.locator('.fi-voile').innerText()), 'personne ici : c’est dit')
    await capture('relations-vide')
    await p.evaluate(() => { localStorage.removeItem('ivalis_DEV_MODE'); document.querySelector('#menu-livre').click() })
    console.log('Fiche et relations validées')

    // 4. LE COMBAT.
    await p.route('**/arene-test.jpg', r => r.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="1013"><rect width="100%" height="100%" fill="#947960"/></svg>' }))
    await p.evaluate(() => {
        const carte = (Nom, Element, nom, desc) => ({ Nom, Element, Arme: 'Magie', Initiative: 40, Fatigue: 30, Composants: { actions: [] }, Effets_Compiles: [{ nom, desc }] })
        window.CACHE_COMPETENCES_GLOBAL = { H1: { C0: carte('Brasier III', 'Feu', 'Attaque Magique', 'Inflige 16 dégâts magiques.') }, M1: { K1: { ...carte('Coup de masse', '', 'Attaque Physique', 'Inflige 22 dégâts physiques.'), Effets_Compiles: [{ nom: 'Attaque Physique', desc: 'Inflige 22 dégâts physiques.' }, { nom: 'Saignement', desc: '40% de chance de faire saigner la cible pendant 3 tours.', isMod: true }] } } }
        window.PERSOS_PARTIE = ['Léandros', 'Daphné', 'Minotaure'].map((prenom, i) => ({ idPersonnage: i < 2 ? 'H' + (i + 1) : 'M1', idJoueur: i < 2 ? 'J' + (i + 1) : null, prenom,
            camp: i < 2 ? 'Allié' : 'Ennemi', estMonstre: i === 2, statut: 'Vivant', PV_Actuels: 62, PV_Max: 80, fatigueActuelle: 40, Fatigue_Max: 100, Etats_Alteres: [], deckEquipe: i ? [] : ['C0'] }))
        window.__docs['Systeme_Parties/P1'] = window.PARTIE_DATA = { Phase_Combat: 'Resolution', Tour_Combat: 1, Ordre_Initiative: ['H1', 'H2', 'M1'],
            File_Attente_Combat: [{ idPersonnage: 'H1', idCarte: 'REPOS_LONG', initiative: 0 }, { idPersonnage: 'M1', idCarte: 'K1', initiative: 0 }, { idPersonnage: 'H2', idCarte: 'C0', initiative: 0 }] }
        window.TOKENS_VTT_DATA = { H1: { q: -3, r: 1 }, H2: { q: -4, r: 3 }, M1: { q: 2, r: -2 } }
        window.verifierChangementTour = () => {}
        // Le cerveau ne tourne pas ici : la tête de file est lue dans la partie.
        window.acteurCourantCombat = () => { const t = window.PARTIE_DATA.File_Attente_Combat[0]; return t && { idPersonnage: t.idPersonnage, idCarte: t.idCarte } }
        window.donneesCarteCombattant = (id, c) => window.CACHE_COMPETENCES_GLOBAL[id]?.[c]
        window.ouvrirCombat(); window.appliquerTerrain('https://jeu.invalid/Ivalis/arene-test.jpg', 50, .6)
        window.COMBAT_PERSOS_JOUEUR = [window.PERSOS_PARTIE[0]]
        window.__battre = () => { window.rafraichirAffichageCombat(); window.actualiserBoutonFinTour(); window.rafraichirVoileTour() }
        window.appliquerTokensVTT(window.TOKENS_VTT_DATA); window.__battre()
    })
    await wait(900)
    const hud = () => p.evaluate(() => [document.getElementById('combat-hud-bas-droite').getAttribute('aria-label'), document.querySelector('.hud-barre.fatigue b, .hud-barre.energie b')?.innerText || document.getElementById('hud-cartouche').innerText])
    const vies = () => p.evaluate(() => [...document.querySelectorAll('.arc-vie-pion')].filter(e => getComputedStyle(e).opacity > .9).length)
    const tour = () => p.evaluate(() => { window.rafraichirVoileTour(); const e = document.getElementById('voile-tour-encart'); return e.offsetWidth ? { type: e.querySelector('.etendard').dataset.type, carte: document.getElementById('voile-tour-carte').innerText, effet: document.getElementById('voile-tour-effets').innerText.replace(/\s+/g, ' ').trim(), nom: document.getElementById('voile-tour-nom').innerText, pion: !!document.getElementById('voile-tour-pion').src, bas: innerHeight - e.getBoundingClientRect().bottom, gauche: e.getBoundingClientRect().left } : null })
    // À mon tour : la vie des pions, ma jauge.
    assert.match((await hud()).join(' '), /Léandros[\s\S]*40 \/ 100/)
    assert.equal(await vies(), 3, 'à mon tour, la vie de chacun')
    // La règle du repos long, telle que le cerveau l'applique.
    const gagne = await p.evaluate(() => window.gainReposLong(window.PERSOS_PARTIE[0]))
    assert.equal(gagne, 35)
    const annonce = await tour()
    assert.equal(annonce.type, 'repos'); assert.equal(annonce.effet, '+35 Fatigue')
    // Fin de mon repos long, le monstre joue : MA fatigue est remontée et c'est toujours moi à droite.
    await p.evaluate(gain => { window.PERSOS_PARTIE[0].fatigueActuelle += gain; window.PARTIE_DATA.File_Attente_Combat.shift(); window.__battre() }, gagne)
    await wait(700)
    const apres = (await hud()).join(' ')
    assert.match(apres, /Léandros[\s\S]*75 \/ 100/)
    assert.doesNotMatch(apres, /Minotaure/)
    assert.equal(await vies(), 0, 'au tour du monstre, plus de vie affichée')
    // La bannière du monstre, en bas à gauche, sans coût de fatigue.
    const b = await tour()
    assert(b && b.pion && b.bas < 20 && b.gauche < 40, JSON.stringify(b))
    assert.match(b.carte, /Coup de masse/i); assert.match(b.effet, /^22 ↳ Saignement 40 ?%$/); assert.match(b.nom, /Minotaure/i); assert.doesNotMatch(b.effet, /fatigue|30/i)
    await capture('tour-monstre')
    // Un coup : la vie du blessé seul, puis elle s'efface.
    await p.evaluate(() => { window.PERSOS_PARTIE[0].PV_Actuels = 40; window.__battre() }); await wait(450)
    assert.equal(await vies(), 1, 'la vie du seul blessé'); await wait(2800); assert.equal(await vies(), 0)
    console.log('Avatar, repos long, vie des pions et bannière du tour validés')

    // 5. L'avatar garde sa taille quand les bannières s'ouvrent, et la carte s'arrête sous le bandeau.
    const taille = () => p.evaluate(() => { const r = document.getElementById('combat-hud-bas-droite').getBoundingClientRect(); return [r.width, r.height].map(Math.round) })
    const avant = await taille()
    await p.evaluate(() => window.INTERFACE_COMBAT.volet(true)); await wait(800)
    assert.deepEqual(await taille(), avant); await p.evaluate(() => window.INTERFACE_COMBAT.volet(false)); await wait(400)
    const [haut, bandeau, vide] = await p.evaluate(() => { window.appliquerZoomVTT(3, 400, 300); window.VTT_POS_Y = 9999; window.appliquerTransformPlateau()
        return [document.getElementById('image-map-vtt').getBoundingClientRect().top, document.getElementById('menu-livre').getBoundingClientRect().bottom, document.getElementById('combat-hud-bas-droite').getBoundingClientRect().bottom - innerHeight] })
    assert(Math.abs(haut - bandeau) <= 1, 'la carte s’arrête sous le bandeau : ' + [haut, bandeau])
    assert(vide >= -5, 'les jauges touchent le bas : ' + vide)
    console.log('Taille de l’avatar, limite du haut et bas des jauges validés')
})
