// v675 — LES TECHNIQUES DES MONSTRES SE PIOCHENT DANS LE GRIMOIRE. Nico : « créer un algo qui pioche dans les compétences du
// grimoire en suivant les règles que je vais te donner. Le tableau que je te joins définit le coût en fatigue des différentes
// compétences des monstres. […] Modifier la MIA pour qu'une fois que l'algo a fini de donner les compétences aux monstres, elle
// modifie les noms de leurs techniques (en une fois si possible). Pour rappel les monstres n'ont pas Surpuissance. »
//
// La vraie page (index.html) dans Chromium, une base Firestore en mémoire, un faux grimoire. Nouveau tirage à chaque passage.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import http from 'node:http'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const RACINE = fileURLToPath(new URL('..', import.meta.url))
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json' }
const serveur = http.createServer((req, res) => {
    const f = path.join(RACINE, decodeURIComponent(req.url.split('?')[0]))
    if (!f.startsWith(RACINE) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end() }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'text/plain' }); res.end(fs.readFileSync(f))
})
await new Promise(r => serveur.listen(0, '127.0.0.1', r))
const base = `http://127.0.0.1:${serveur.address().port}`
const FIRESTORE = `
  const docs = () => (window.__docs = window.__docs || {}), copie = d => JSON.parse(JSON.stringify(d));
  const vue = c => ({ id: c.split("/").pop(), exists: () => !!docs()[c], data: () => docs()[c] && copie(docs()[c]) });
  const poser = (c, d) => { docs()[c] = copie(d); }, modifier = (c, d) => { if (!docs()[c]) throw new Error("absent : " + c); Object.assign(docs()[c], copie(d)); };
  export const initializeFirestore = () => ({}), getFirestore = () => ({}), doc = (_d, ...s) => ({ chemin: s.join("/"), id: s.at(-1) }), collection = (_d, ...c) => ({ col: c.join("/") });
  export const getDoc = async r => vue(r.chemin);
  export const getDocs = async q => { const l = Object.keys(docs()).filter(c => q.col && c.startsWith(q.col + "/") && !c.slice(q.col.length + 1).includes("/")).map(vue); return { docs: l, empty: !l.length, size: l.length, forEach: f => l.forEach(f) }; };
  export const setDoc = async (r, d) => poser(r.chemin, d), updateDoc = async (r, d) => modifier(r.chemin, d), deleteDoc = async r => { delete docs()[r.chemin]; }, addDoc = async () => ({ id: "n" });
  export const deleteField = () => "x", arrayUnion = (...v) => v, arrayRemove = (...v) => v, increment = n => n, serverTimestamp = () => Date.now(), onSnapshot = () => () => {};
  export class FieldPath {} export const Timestamp = { now: () => Date.now() };
  export const query = (...a) => ({ a, col: a[0] && a[0].col }), where = () => ({}), orderBy = () => ({}), limit = () => ({}), startAfter = () => ({}), documentId = () => "__id__";
  export const writeBatch = () => { const f = []; return { set: (r, d) => f.push(() => poser(r.chemin, d)), update: (r, d) => f.push(() => modifier(r.chemin, d)), delete: r => f.push(() => { delete docs()[r.chemin]; }), commit: async () => f.forEach(x => x()) }; };
  export const runTransaction = async () => {};`
const AUTH = ['signOut', 'signInWithEmailAndPassword', 'createUserWithEmailAndPassword', 'sendPasswordResetEmail', 'setPersistence', 'signInWithPopup', 'sendEmailVerification']
    .map(n => `export const ${n} = async () => ({});`).join('') + 'export const getAuth = () => ({}); export const onAuthStateChanged = () => () => {}; export const browserLocalPersistence = {}; export const GoogleAuthProvider = class {};'

const { chromium } = await import(process.env.PLAYWRIGHT || '/opt/node22/lib/node_modules/playwright/index.mjs')
const b = await chromium.launch({ executablePath: process.env.CHROMIUM })
try {
    const p = await b.newPage({ viewport: { width: 1194, height: 834 } })
    const js = body => r => r.fulfill({ contentType: 'text/javascript', headers: { 'Access-Control-Allow-Origin': '*' }, body })
    await p.route('**', r => r.request().url().startsWith(base) ? r.continue() : r.abort())
    await p.route('**/firebase-app.js', js('export const initializeApp = () => ({}); export const getApp = () => ({});'))
    await p.route('**/firebase-firestore.js', js(FIRESTORE))
    await p.route('**/firebase-auth.js', js(AUTH))
    await p.goto(base + '/index.html'); await p.waitForFunction(() => window.tirerTechniquesMonstre && window.outilsForge && window.demarrerCiblage)

    await p.evaluate(() => {
        const effet = (Nom, plus = {}) => ({ Nom, Cout_PT: '1', Type_Mecanique: 'Action/Global', Valeur: 0, Pourcent_Base: 0, Pourcent_Max: 0, Tours: 0, Effet_Base: Nom, ...plus })
        window.EFFETS_BDD_CACHE = { LEG: effet('Attaque légère', { Valeur: 3 }), LOU: effet('Attaque lourde', { Valeur: 3 }), MAG: effet('Attaque Magique', { Valeur: 3 }), DIS: effet('Distorsion mentale', { Valeur: 3 }),
            SOIN: effet('Soin', { Valeur: 3 }), ABS: effet('Absorption', { Pourcent_Base: 25 }), BOU: effet('Bouclier magique', { Valeur: 5 }), PUR: effet('Purification', { Valeur: 1 }),
            ZONE: effet('Zone'), DIST: effet('Distance', { Valeur: 1 }), INI: effet('Initiative +', { Valeur: 5 }), DOT: effet('Durée étalement dégâts', { Tours: 2 }), PERS: effet('Persistance terrain', { Tours: 2 }),
            PEUR: effet('Peur', { Pourcent_Base: 10, Pourcent_Max: 50, Tours: 2 }), CONF: effet('Confusion', { Pourcent_Base: 5, Pourcent_Max: 50, Tours: 2 }),
            PROV: effet('Provocation', { Pourcent_Base: 30, Pourcent_Max: 90, Tours: 2 }), TRAC: effet('Traction magique', { Valeur: 3, Pourcent_Base: 15 }), TEN: effet('Ténèbres', { Valeur: 3, Classe: 'Nécromancien' }) }
        // Le tableau des monstres (Paramètres › Monstres), une fatigue par palier.
        window.GABARITS_MONSTRES = window.ARCHETYPES_MONSTRES.flatMap(a => [['Petit', 60], ['Normal', 85], ['Boss', 120]].map(([p, f]) => ({ ...window.gabaritMonstre(a, p), Archetype: a, Palier: p, Fatigue_Max: f })))
        window.gabaritMonstre = (a, p) => window.GABARITS_MONSTRES.find(g => g.Archetype === a && g.Palier === p)

        // UN GRIMOIRE COMPLET : chaque sorte de technique, à tous les coûts de 20 à 105.
        let n = 0
        window.fiche = (Nom, Arme, actions, Fatigue, plus = {}) => ({ id: 'T' + ++n, Nom, Arme, Fatigue, Initiative: 40, Onglet: 'joueurs', Element: actions[0].element || 'Aucun', Fatigue_Surpuissance: 90,
            Effets_Compiles: actions.map(a => ({ nom: EFFETS_BDD_CACHE[a.baseEffetId]?.Nom || '?', desc: 'Inflige <b>3</b> dégâts' })), Composants: { actions: actions.map((a, i) => ({ idInst: 'A' + i, count: 2, mods: {}, zoneHexes: [], modsDuree: {}, ...a })) }, ...plus })
        const Z = { zoneHexes: [{ q: 1, r: 0 }, { q: 1, r: -1 }] }
        const formes = [['Coup', {}], ['Coup vif', { mods: { INI: 1 } }], ['Large', { ...Z, mods: { ZONE: 2 } }], ['Large de peur', { ...Z, mods: { ZONE: 2, PEUR: 1 } }], ['Peur', { mods: { PEUR: 2 } }], ['Doute', { mods: { CONF: 1 } }], ['Plaie', { mods: { DOT: 1 } }]]
        const NIVEAUX = ['I', 'II', 'IIa', 'IIb', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII', 'XIII', 'XIV', 'XV']
        window.COMPLET = []
        const serie = (nom, arme, actions) => { for (let i = 0; i < 17; i++) COMPLET.push(fiche(`${nom} ${NIVEAUX[i]}`, arme, actions, 21 + i * 5)) }
        for (const [nom, plus] of formes) {
            for (const [arme, att] of [['Arme polyvalente', 'LOU'], ['Arme lourde CAC', 'LOU'], ['Arme légère CAC', 'LEG'], ['Arme légère Distance', 'LEG']]) serie(`${nom} ${arme}`, arme, [{ baseEffetId: att, ...plus }])
            for (const loin of [false, true]) {
                const mods = { ...plus.mods, ...(loin ? { DIST: 3 } : {}) }
                for (const element of ['Feu', 'Glace', 'Foudre', 'Arcane']) serie(`${nom} ${element} ${loin ? 'au loin' : ''}`, 'Magie', [{ baseEffetId: 'MAG', element, ...plus, mods }])
                serie(`${nom} mental ${loin ? 'au loin' : ''}`, 'Magie', [{ baseEffetId: 'DIS', ...plus, mods }])
            }
        }
        serie('Défi', 'Arme lourde CAC', [{ baseEffetId: 'PROV' }])
        serie('Bravade', 'Arme légère CAC', [{ baseEffetId: 'PROV' }])
        for (const nom of ['Main douce', 'Source', 'Onction']) serie(nom, 'Magie', [{ baseEffetId: 'SOIN' }])
        for (const [nom, e] of [['Absorption', 'ABS'], ['Bouclier', 'BOU'], ['Purification', 'PUR'], ['Grande absorption', 'ABS'], ['Carapace', 'BOU']]) serie(nom, 'Magie', [{ baseEffetId: e }])
        // Jamais pour eux : la magie d'une classe, un effet disparu, une technique de l'onglet Créatures, une Traction au contact.
        for (let i = 0; i < 40; i++) COMPLET.push(fiche('Ombre', 'Magie', [{ baseEffetId: 'TEN', element: 'Arcane' }], 25 + i), fiche('Perdue', 'Arme polyvalente', [{ baseEffetId: 'RIEN' }], 25 + i, { Effets_Compiles: [] }), fiche('Crochet', 'Arme polyvalente', [{ baseEffetId: 'LOU', mods: { TRAC: 1 } }], 25 + i), fiche('Harpon', 'Arme légère Distance', [{ baseEffetId: 'LEG', mods: { TRAC: 1 } }], 25 + i), fiche('Bête', 'Arme polyvalente', [{ baseEffetId: 'LOU' }], 25 + i, { Onglet: 'creatures' }))

        window.VIVIER = vivierDesMonstres(COMPLET)
        // Ce qu'est une carte tirée, relu ici sans passer par le tirage.
        window.lire = t => {
            const a = t.Composants.actions[0], m = Object.keys(a.mods), att = ['LEG', 'LOU', 'MAG', 'DIS'].includes(a.baseEffetId)
            const effets = [...(att ? [] : [a.baseEffetId]), ...m.filter(x => !['ZONE', 'DIST', 'INI'].includes(x))]
            return { nom: t.Nom, id: t.id, f: t.Fatigue, serie: t.Nom.replace(/ [IVX]+[ab]?$/, ''), zone: a.zoneHexes.length > 0, loin: m.includes('DIST'), att, base: a.baseEffetId, effets,
                petit: att && (effets.length === 0 || (String(effets) === 'CONF' && (a.baseEffetId === 'DIS' || a.element === 'Arcane'))),
                famille: a.element ? 'elementaire' : a.baseEffetId === 'DIS' ? 'distorsion' : ({ 'Arme polyvalente': 'polyvalente', 'Arme lourde CAC': 'lourde', 'Arme légère CAC': 'legere', 'Arme légère Distance': 'distance' })[t.Arme] || 'soutien' }
        }
        console.warn = () => {}
    })

    // 1. LE TABLEAU ET LES RÈGLES DE CHAQUE TYPE, sur un grimoire complet.
    const TABLEAU = { Petit: [[20, 23], [20, 25], [25, 35], [35, 40], [40, 45], [45, 50]], Normal: [[20, 30], [30, 40], [40, 50], [50, 60], [60, 70], [70, 75]], Boss: [[30, 35], [35, 45], [45, 55], [50, 65], [65, 90], [90, 105]] }
    const tirer = (archetype, palier, combien) => p.evaluate(([archetype, palier, combien]) => Array.from({ length: combien }, () => tirerTechniquesMonstre({ archetype, palier }, VIVIER).map(lire)), [archetype, palier, combien])
    const nb = (main, f) => main.filter(f).length
    const nue = c => c.att && !c.effets.length
    const REGLES = {
        'DPS CAC': [{ polyvalente: 70, legere: 30 }, m => nb(m, c => nue(c) && !c.zone) >= 1 && nb(m, c => c.zone) >= 2],
        'TANK CAC': [{ lourde: 75, legere: 12.5, elementaire: 12.5 }, m => nb(m, c => c.base === 'PROV' && c.famille === 'lourde') >= 1],   // la Provocation toujours lourde, 70/15/15 sur les cinq autres
        'DPS DISTANCE': [{ distance: 85, legere: 15 }, m => nb(m, nue) >= 2],
        'DPS MAGE CAC': [{ elementaire: 65, distorsion: 35 }, m => nb(m, c => c.petit && !c.zone) >= 1 && nb(m, c => c.zone) >= 2, 20],
        'DPS MAGE DISTANCE': [{ elementaire: 65, distorsion: 35 }, m => nb(m, c => c.petit) >= 2, 85],
        'SOUTIEN': [{ soutien: 66.67, distorsion: 23.33, elementaire: 6.67, legere: 3.33 }, m => nb(m, c => c.base === 'SOIN') === 3 && nb(m, c => c.att) === 2
            && nb(m, c => ['Absorption', 'Bouclier', 'Purification', 'Grande absorption'].includes(c.serie)) === 1]
    }
    for (const [type, [parts, regle, loin]] of Object.entries(REGLES)) {
        const mains = (await Promise.all(Object.keys(TABLEAU).map(async palier => {
            const m = await tirer(type, palier, 700)
            for (const main of m) {
                assert.equal(main.length, 6, `${type} ${palier}`)
                main.forEach((c, i) => assert(c.f >= TABLEAU[palier][i][0] && c.f <= TABLEAU[palier][i][1], `${type} ${palier} : technique ${i + 1} à ${c.f}`))
            }
            return m
        }))).flat()
        for (const main of mains) {
            assert(regle(main), `${type} : ${JSON.stringify(main)}`)
            assert.equal(new Set(main.map(c => c.id)).size, 6, 'jamais deux fois la même')
            assert.equal(new Set(main.map(c => c.serie)).size, 6, 'ni deux niveaux de la même série')
        }
        const toutes = mains.flat()
        for (const [f, attendu] of Object.entries(parts)) {
            const part = nb(toutes, c => c.famille === f) / toutes.length * 100
            assert(Math.abs(part - attendu) < 2.5, `${type} : ${f} ${part.toFixed(1)} % au lieu de ${attendu}`)
        }
        assert(toutes.every(c => c.famille in parts), `${type} : rien d’une autre famille`)
        if (loin) { const part = nb(toutes, c => c.loin) / toutes.length * 100; assert(Math.abs(part - loin) < 2.5, `${type} : Distance ${part.toFixed(1)} % au lieu de ${loin}`) }
        assert(!toutes.some(c => /Ombre|Perdue|Bête|Crochet/.test(c.nom)))
        // Les techniques imposées tombent au hasard dans les six colonnes ; variantes et étalement sont permis.
        if (type === 'TANK CAC') for (let i = 0; i < 6; i++) assert(mains.some(m => m[i].base === 'PROV'), `Provocation en colonne ${i + 1}`)
        if (type === 'DPS DISTANCE') assert(toutes.some(c => c.nom === 'Harpon'), 'de loin, la Traction reste permise')
        if (type === 'DPS CAC') assert(toutes.some(c => /II[ab]$/.test(c.nom)) && toutes.some(c => c.effets.includes('DOT')))
    }

    // 2. UN TROU DANS LE GRIMOIRE : le type demandé, au coût le plus proche ; rien au-dessus de sa fatigue max.
    const troue = await p.evaluate(() => {
        const lourdes = [22, 27, 33, 38, 44, 48].map(f => fiche('Masse ' + f, 'Arme lourde CAC', [{ baseEffetId: 'LOU' }], f))
        const defi = f => fiche('Défi', 'Arme lourde CAC', [{ baseEffetId: 'PROV' }], f)
        const mains = d => Array.from({ length: 60 }, () => tirerTechniquesMonstre({ archetype: 'TANK CAC', palier: 'Petit' }, vivierDesMonstres([...lourdes, ...d])).map(t => [t.Nom, t.Fatigue]))
        return { proche: mains([defi(56), defi(59)]), tropChere: mains([defi(61)]) }
    })
    assert(troue.proche.every(m => m.length === 6 && m.some(([n, f]) => n === 'Défi' && f === 56)))
    assert(troue.tropChere.every(m => m.length === 6 && !m.some(([n]) => n === 'Défi')))

    // 3. LA RENCONTRE : les techniques écrites tout de suite, puis UN SEUL appel à l'IA pour tous leurs noms.
    const rencontre = (reponse) => p.evaluate(async reponse => {
        window.__docs = Object.fromEntries(COMPLET.map(t => [`Grimoire_Techniques/${t.id}`, t]))
        const monstres = [['M1', 'TANK CAC', 'Ourse de Thrène'], ['M2', 'SOUTIEN', 'Joueuse de cor'], ['M3', 'DPS DISTANCE', 'Frondeur gob']]
            .map(([id, archetype, nom]) => { __docs['Monstres/' + id] = { Prenom_Personnage: nom }; return { id, archetype, palier: 'Normal', nom, description: `Portrait de ${nom}` } })
        const cartes = id => __docs['Monstres/' + id].Deck_Equipe.map(c => __docs[`Monstres/${id}/Competences/${c}`])
        const appels = []; let avant
        window.cleMistral = () => 'cle-de-banc'
        window.fetchMistral = async (usage, corps) => {
            appels.push(JSON.parse(corps)); avant = monstres.map(m => cartes(m.id).map(c => c.Nom))
            if (!reponse) throw new Error('hors ligne')
            const mains = JSON.parse(corps).contents[0].parts[0].text.split('CRÉATURE ').slice(1).map(t => t.match(/^\d+ : (.+?) \(/)[1])
            // Dans le désordre ; la dernière créature oublie un nom et en répète un.
            const creatures = mains.map((nom, i) => ({ numero: i + 1, noms: i === 2 ? ['Aa', 'aa', '', 'Dd', 'Ee', 'Ff'] : [1, 2, 3, 4, 5, 6].map(k => `${nom} ${'abcdef'[k - 1]}`) })).reverse()
            return { json: async () => ({ candidates: [{ content: { parts: [{ functionCall: { name: 'nommerLesTechniques', args: { creatures } } }] } }] }) }
        }
        const mains = await equiperCompetencesRencontre(monstres)
        return { appels: appels.map(a => a.contents[0].parts[0].text), avant, ordre: mains.map(m => m.monstre.id), cartes: Object.fromEntries(monstres.map(m => [m.id, cartes(m.id)])), noms: Object.fromEntries(monstres.map(m => [m.id, m.nom])),
            grimoire: Object.fromEntries(COMPLET.map(t => [t.id, t.Nom])) }
    }, reponse)
    const nommee = await rencontre(true)
    assert.equal(nommee.appels.length, 1, 'un seul appel pour la rencontre')
    assert.match(nommee.appels[0], /Ourse de Thrène \(TANK CAC, palier Normal\)\nPortrait : Portrait de Ourse de Thrène/)
    assert(!/<b>/.test(nommee.appels[0]))
    assert(nommee.avant.every(m => m.length === 6), 'les techniques sont déjà en base quand l’IA est appelée')
    nommee.ordre.forEach((id, i) => {
        const cartes = nommee.cartes[id], duGrimoire = cartes.map(c => nommee.grimoire[c.ID_Grimoire])
        assert.deepEqual(cartes.map(c => c.Nom), i === 2 ? ['Aa', duGrimoire[1], duGrimoire[2], 'Dd', 'Ee', 'Ff'] : [...'abcdef'].map(l => `${nommee.noms[id]} ${l}`))
        assert(cartes.every(c => c.Composants.actions.length && c.Fatigue && !('Fatigue_Surpuissance' in c) && !('Onglet' in c)))
    })
    const sansIA = await rencontre(false)
    for (const cartes of Object.values(sansIA.cartes)) assert(cartes.every(c => c.Nom === sansIA.grimoire[c.ID_Grimoire]), 'sans l’IA, le nom du grimoire')

    // 4. AU COMBAT : la Provocation d'un monstre porte son auteur ; la portée que lit son IA est celle du moteur ; pas de Surpuissance sur sa carte.
    const combat = await p.evaluate(async () => {
        const monstre = { idPersonnage: 'M9', prenom: 'Colosse', camp: 'Ennemi', estMonstre: true, PV_Max: 50, PV_Actuels: 50 }, heros = { idPersonnage: 'H9', prenom: 'Cybile', camp: 'Allié', PV_Max: 50, PV_Actuels: 50 }
        window.PERSOS_PARTIE = [monstre, heros]; window.TOKENS_VTT_DATA = { M9: { q: 0, r: 0 }, H9: { q: 1, r: 0 } }
        const cartes = { D: fiche('Défi', 'Arme lourde CAC', [{ baseEffetId: 'PROV' }], 75), A: fiche('Tir', 'Arme légère Distance', [{ baseEffetId: 'LEG' }], 75),
            B: fiche('Tir loin', 'Arme légère Distance', [{ baseEffetId: 'LEG', mods: { DIST: 2 } }], 75), C: fiche('Coup', 'Arme polyvalente', [{ baseEffetId: 'LOU' }], 75), E: fiche('Sort', 'Magie', [{ baseEffetId: 'MAG', element: 'Feu', mods: { DIST: 3 } }], 75) }
        window.CACHE_COMPETENCES_GLOBAL = { M9: cartes, H9: cartes }; window.COMPETENCES_CACHE = cartes
        const defi = await demarrerCiblage('D', { extraire: true, idLanceur: 'M9' })
        const portees = ['A', 'B', 'C', 'E'].map(id => [analyserCarteMonstre(cartes[id]).portee, porteeReelleCarte(cartes[id], monstre).portee])
        const zone = analyserCarteMonstre(fiche('Volée', 'Arme légère Distance', [{ baseEffetId: 'LEG', mods: { ZONE: 2, DIST: 1 }, zoneHexes: [{ q: 0, r: 0 }] }], 40))
        const affichee = qui => { window.porteurPourApercu = () => qui; afficherApercuCarteHD('C'); return document.getElementById('apercu-carte-hd-competence').innerText }
        return { alterations: defi.alterations, portees, zone: [zone.zoneEstADistance, zone.zonePortee], monstre: affichee(monstre), heros: affichee(heros) }
    })
    assert.deepEqual(combat.alterations.map(a => [a.nom, a.idProvocateur]), [['Provocation', 'M9']])
    assert.deepEqual(combat.portees, [[2, 2], [4, 4], [1, 1], [4, 4]])
    assert.deepEqual(combat.zone, [true, 3])
    assert.doesNotMatch(combat.monstre, /surpuissance/i)
    assert.match(combat.heros, /surpuissance/i)
} finally { await b.close(); serveur.close() }
console.log('✅ v675 : les techniques des monstres, du grimoire au combat')
