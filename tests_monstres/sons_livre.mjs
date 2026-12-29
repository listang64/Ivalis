// Exerce les vrais gestes du livre et observe les départs sonores dans Chromium.
// La partie simulée coupe le réseau externe. Les fichiers son locaux sont servis par le banc.
import assert from 'node:assert/strict'
import { testerEnPartie } from './partie_simulee.mjs'

async function instrumenter(p) {
    await p.addInitScript(() => {
        const traces = window.__sonsLivre = []
        const ids = new WeakMap()
        const noter = (etape, infos = {}) => traces.push({ ms: Math.round(performance.now()), etape, ...infos })
        const debut = AudioBufferSourceNode.prototype.start
        let suivant = 0
        AudioBufferSourceNode.prototype.start = function(...args) {
            const b = this.buffer
            const retour = debut.apply(this, args)
            if (b) {
                if (!ids.has(b)) ids.set(b, ++suivant)
                noter('son', {
                    id: ids.get(b), taille: Math.round(1000 * b.duration),
                    duree: Math.round(1000 * (args[2] ?? b.duration)), debut: Math.round(1000 * (args[1] || 0)),
                    vitesse: +this.playbackRate.value.toFixed(2), contexte: this.context.state,
                    delai: Math.round(1000 * Math.max(0, (args[0] || 0) - this.context.currentTime)),
                })
            }
            return retour
        }
        // Lire le niveau sur une dérivation du signal mixé sans modifier la sortie du jeu.
        const connecter = AudioNode.prototype.connect
        let sonde
        const echantillons = new Float32Array(32768)
        window.__finMesure = () => { sonde = null }
        AudioNode.prototype.connect = function(...args) {
            const retour = connecter.apply(this, args)
            if (args[0] === this.context.destination && this.context instanceof AudioContext) {
                if (!sonde) {
                    sonde = this.context.createAnalyser()
                    sonde.fftSize = echantillons.length
                }
                connecter.call(this, sonde)
            }
            return retour
        }
        setInterval(() => {
            if (!sonde) return
            sonde.getFloatTimeDomainData(echantillons)
            let pic = 0
            for (const valeur of echantillons) pic = Math.max(pic, Math.abs(valeur))
            if (pic > .00001) noter('signal', { pic })
        }, 60)
        window.addEventListener('livre-ouvert', () => noter('ouverture'))
        window.addEventListener('pointerdown', () => {
            const jouer = window.jouerSonEvenement
            window.jouerSonEvenement = function(id, ...args) {
                noter('demande', { cle: id })
                return jouer.call(this, id, ...args)
            }
        }, { capture: true, once: true })
        for (const nom of ['pointerdown', 'pointerup']) document.addEventListener(nom, e => {
            noter(nom, { cible: e.target.id || e.target.className })
        }, true)
    })
}

await testerEnPartie(async ({ p, wait, select }) => {
    const repos = (page = null) => p.waitForFunction(n => {
        const g = window.GRIMOIRE
        return (!n || g.page() === n) && g.etat() === 'read' && !g.defileEnCours()
    }, page, { timeout: 8000 })
    const page = () => p.evaluate(() => window.GRIMOIRE.page())
    const relever = async (nom, ouverture = false) => {
        const tout = await p.evaluate(() => { window.__finMesure(); return window.__sonsLivre.splice(0) })
        const clic = tout.find(t => t.cible === 'grimoire-attrape')
        const traces = ouverture ? tout.filter(t => t.ms >= clic.ms && t.ms < clic.ms + 1400) : tout
        const sources = traces.filter(t => t.etape === 'son')
        const demandes = traces.filter(t => t.etape === 'demande').map(t => t.cle)
        const pic = Math.max(0, ...traces.map(t => t.pic || 0))
        console.log(nom, '· page', await page(), '·', demandes.join(', '), '·', sources.map(t => ('#' + t.id) + '@' + t.debut + '+' + t.duree + 'ms').join(' '), '· pic', pic.toFixed(3))
        if (process.env.TRACES) console.log(traces.filter(t => t.etape !== 'signal'))
        return { traces, sources, demandes, pic }
    }
    const audible = ({sources, pic, demandes}, attendus) => {
        if (attendus) assert.deepEqual(demandes, attendus, 'Déclenchement sonore incorrect')
        assert.equal(sources.length, demandes.length, 'Un seul extrait par événement')
        assert.ok(sources.length, 'Aucun départ Web Audio')
        assert.ok(pic > 0 && pic < 1, 'Signal mixé silencieux ou saturé')
    }

    const ouverture = await relever('Ouverture', true)
    assert.ok(ouverture.traces.some(t => t.etape === 'ouverture'))
    audible(ouverture, ['livre-ouverture'])
    await p.evaluate(() => {
        window.GRIMOIRE_PAGEFLIP.on('changeState', ({data}) =>
            window.__sonsLivre.push({ms: Math.round(performance.now()), etape: 'état', etat: data}))
        window.GRIMOIRE.allerALaPage(1)
    })
    await repos(1)
    await wait(450)
    const retour = await relever('Retour')
    audible(retour, ['pages-defilent'])
    const livre = await p.evaluate(() => window.GRIMOIRE.livre().getBoundingClientRect().toJSON())
    const cdp = await p.context().newCDPSession(p)
    const toucher = (type, x, y) => cdp.send('Input.dispatchTouchEvent', {
        type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }],
    })
    const geste = async (action, tactile = false) => {
        const depart = await page()
        const aller = depart === 1
        const x = livre.left + livre.width * (aller ? .97 : .03)
        const y = livre.top + livre.height * .93
        const bouger = (x, y) => tactile ? toucher('touchMove', x, y) : p.mouse.move(x, y)
        if (tactile) await toucher('touchStart', x, y)
        else { await p.mouse.move(x, y); await p.mouse.down() }
        if (action !== 'Toucher') {
            await bouger(x + (aller ? -35 : 35), y - 12)
            await p.waitForFunction(() => window.GRIMOIRE.etat() === 'user_fold', null, { timeout: 1500 })
            await wait(120)
            if (action === 'Tourner') {
                for (let i = 1; i <= 5; i++) await bouger(x + (aller ? -1 : 1) * .84 * livre.width * i / 5, y - .045 * livre.height * i / 5)
            }
        }
        if (tactile) await toucher('touchEnd')
        else await p.mouse.up()
        await repos(action === 'Tourner' ? (aller ? 3 : 1) : depart)
        await wait(625)
        return relever(action + (tactile ? ' au doigt' : ' à la souris'))
    }
    try {
        assert.equal((await geste('Toucher')).sources.length, 0)
        const annulation = await geste('Annuler')
        audible(annulation)
        assert.equal(annulation.demandes[0], 'page-prise')
        assert.ok(!annulation.demandes.includes('page-tourne'), 'La page annulée ne doit pas retomber sur la pile opposée')
        const tours = []
        for (const tactile of [false, true, true, false]) {
            const tour = await geste('Tourner', tactile)
            audible(tour, ['page-prise', 'page-pli', 'page-tourne'])
            assert.ok(tour.traces.some(t => t.etat === 'user_fold'))
            tours.push(tour)
        }
        for (const [action, numero] of [['flipNext', 3], ['flipPrev', 1]]) {
            await p.evaluate(a => window.GRIMOIRE_PAGEFLIP[a]('bottom'), action)
            await repos(numero)
            await wait(625)
            audible(await relever('Page automatique'), ['page-prise', 'page-pli', 'page-tourne'])
        }
        for (const canal of ['interface', 'general']) {
            const volume = await p.evaluate(c => {
                const avant = window.PARAMETRES_AUDIO[c]
                window.PARAMETRES_AUDIO[c] = 0
                return avant
            }, canal)
            const muet = await geste('Tourner')
            assert.equal(muet.sources.length, 0, 'Canal muet ' + canal)
            assert.equal(muet.pic, 0, 'Sortie audio encore active ' + canal)
            await p.evaluate(([c, v]) => window.PARAMETRES_AUDIO[c] = v, [canal, volume])
        }
        await select('personnages')
        await p.waitForFunction(() => window.GRIMOIRE.page() > 3, null, { timeout: 8000 })
        await repos()
        await wait(625)
        const rapide = await relever('Feuilletage')
        audible(rapide, ['pages-defilent'])
        assert.ok(rapide.traces.filter(t => t.etat === 'flipping').length > 1)
        const extraits = [ouverture, retour, annulation, ...tours, rapide].flatMap(t => t.sources)
        for (const son of extraits) {
            assert.equal(son.id, ouverture.sources[0].id, 'Le fichier de bruitages doit être partagé')
            assert.ok(son.debut >= 0 && son.duree > 0 && son.debut + son.duree <= son.taille + 2, 'Extrait hors du fichier')
        }
        for (const [i, nom] of tours[0].demandes.entries()) {
            const debuts = tours.map(t => t.sources[i].debut)
            assert.ok(new Set(debuts).size > 1, 'Une seule variante pour ' + nom)
            assert.ok(!debuts.includes(ouverture.sources[0].debut), 'La couverture doit avoir son propre extrait')
        }
        // Trois séries complètes, jointures comprises, avec les vrais
        // extraits décodés. Inspecter le son de chaque prise hors ligne.
        const series = await p.evaluate(async () => {
            const resultats = {}
            const nombres = { 'page-prise': 6, 'page-pli': 6, 'page-tourne': 6, 'pages-defilent': 3, 'livre-ouverture': 2 }
            for (const [id, nombre] of Object.entries(nombres)) {
                const ctx = new OfflineAudioContext(1, 1, 48000)
                const rendu = window.SONS_EVENEMENTS[id]
                for (let i = 0; i < 3 * nombre; i++) rendu(ctx, ctx.destination)
                const source = window.ECHANTILLONS_FABRIQUE[id]
                const traces = window.__sonsLivre.slice(-3 * nombre)
                const departs = traces.map(t => t.debut)
                const pics = traces.map(t => {
                    let pic = 0
                    const data = source.getChannelData(0)
                    const fin = Math.floor((t.debut + t.duree) * source.sampleRate / 1000)
                    for (let i = Math.floor(t.debut * source.sampleRate / 1000); i < fin; i++) pic = Math.max(pic, Math.abs(data[i]))
                    return pic
                })
                resultats[id] = { departs, nombre, pics }
            }
            return resultats
        })
        for (const [id, {departs, nombre, pics}] of Object.entries(series)) {
            assert.equal(new Set(departs).size, nombre, id)
            assert.ok(departs.every((debut, i) => !i || debut !== departs[i - 1]), 'Reprise immédiate de ' + id)
            assert.ok(pics.every(pic => pic > .01 && pic < 1), 'Extrait silencieux ou saturé pour ' + id)
        }
    } catch (e) {
        await relever('Échec')
        throw e
    }
}, { avantOuverture: instrumenter, sons: true })
