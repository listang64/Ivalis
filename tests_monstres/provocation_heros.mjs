// v675 — LA PROVOCATION D'UN HÉROS. Nico : « il ne peut viser que celui qui l'a provoqué avec ses attaques (sans zone).
// Fais une cible rouge autour de celui qui l'a provoqué. Pour lancer une attaque de zone, l'ennemi qui a provoqué le joueur
// doit se trouver dans la zone. Mettre un message pour expliquer au joueur en rouge. Un joueur ne peut pas être provoqué par
// plusieurs ennemis à la fois, une provocation en écrase une autre et c'est pareil pour les monstres. »
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { validerIntention } from '../cerveau_combat.js'
import { construireEtatCombat, creerDes } from '../combat_etat.js'
import { resoudreCarte } from '../moteur_pur.js'
import { choisirZone } from '../ia_pure.js'

// 1. LE CERVEAU.
const fiche = (idPersonnage, camp, plus = {}) => ({ idPersonnage, camp, prenom: idPersonnage, PV_Max: 60, PV_Actuels: 60, Fatigue_Max: 100, Fatigue_Actuelle: 100,
    Esquive: 0, Parade: 0, Critique: 0, Def_Physique: 0, Def_Magique: 0, Bouclier_Actuel: 0, Bouclier_Max: 0, Etats_Alteres: [], statut: 'Vivant', ...plus })
const provoquePar = id => ({ Etats_Alteres: [{ nom: 'Provocation', duree: 2, idProvocateur: id }] })
const monde = (heros = {}, m1 = {}) => {
    const e = construireEtatCombat({ idPartie: 'P', cerveau: 'P_01', graine: 7, partie: { Tour_Combat: 1 },
        combattants: [fiche('J1', 'Allié', heros), fiche('J2', 'Allié'), fiche('M1', 'Ennemi', { estMonstre: true, ...m1 }), fiche('M2', 'Ennemi', { estMonstre: true })],
        positions: { J1: { q: 0, r: 0 }, J2: { q: 0, r: 1 }, M1: { q: 1, r: 0 }, M2: { q: -1, r: 0 } } })
    e.file = [{ id: 'J1', carte: 'C' }]
    return e
}
const carte = (cibles, plus = {}) => ({ id: 'i', type: 'carte', acteur: 'J1', idCarte: 'C', attaques: [{ nom: 'Coup', cibles }], alterations: [], coutFatigue: 10, ...plus })
const zone = cibles => carte(cibles, { zoneVisee: [{ q: 1, r: 0 }] })
const soin = { attaques: [{ nom: 'Soin', isHeal: true, cibles: ['J2'] }] }
const provoque = monde(provoquePar('M1'))
const ok = (etat, intention) => validerIntention(etat, intention).ok
assert.equal(ok(provoque, carte(['M1'])), true, 'son provocateur')
assert.equal(ok(provoque, carte(['M2'])), false, 'un autre ennemi')
assert.match(validerIntention(provoque, carte(['M2'])).raison, /provoqué par M1/)
assert.equal(ok(provoque, carte(['M1'], { alterations: [{ nom: 'Traction', cibles: ['M2'] }] })), false, 'une traction répartie sur un autre')
assert.equal(ok(provoque, carte(['MUR_1'])), false, 'un mur de terre')
assert.equal(ok(provoque, carte([], soin)), true, 'un soin reste libre')
assert.equal(ok(provoque, zone(['M1', 'M2', 'J2'])), true, 'la zone qui le touche')
assert.equal(ok(provoque, zone(['M2'])), false, 'la zone à côté')
assert.equal(ok(provoque, zone([])), false, 'la zone vide')
assert.equal(ok(provoque, carte([], { ...soin, zoneVisee: [{ q: 0, r: 1 }] })), true, 'une zone de soin reste libre')
assert.equal(ok(monde(), carte(['M2'])), true, 'sans provocation, rien ne change')
assert.equal(ok(monde(provoquePar('M1'), { PV_Actuels: 0, statut: 'Mort' }), carte(['M2'])), true, 'le provocateur tombé : libre')

// UNE SEULE PROVOCATION À LA FOIS, héros comme monstre : la dernière écrase l'autre.
const provoquer = (etat, qui, sur) => resoudreCarte(etat, { type: 'carte', idLanceur: qui, idCarte: 'P', attaques: [], alterations: [{ nom: 'Provocation', duree: 2, chance: 100, cibles: [sur], idProvocateur: qui }],
    jets: { parCible: { [sur]: { etats: { Provocation: true } } } } }).etat
for (const [premier, second, sur] of [['M1', 'M2', 'J1'], ['J1', 'J2', 'M1']]) {
    const etats = provoquer(provoquer(monde(), premier, sur), second, sur).combattants[sur].etats.filter(e => e.nom === 'Provocation')
    assert.deepEqual(etats.map(e => e.idProvocateur), [second])
}

// UN MONSTRE PROVOQUÉ pose sa zone sur celui qui l'a provoqué, même si deux autres sont plus tentants.
{
    const e = construireEtatCombat({ idPartie: 'P', cerveau: 'P_01', graine: 7, partie: { Tour_Combat: 1 },
        combattants: [fiche('M1', 'Ennemi', { estMonstre: true, ...provoquePar('J1') }), fiche('J1', 'Allié'), fiche('J2', 'Allié', { PV_Actuels: 5 }), fiche('J3', 'Allié', { PV_Actuels: 5 })],
        positions: { M1: { q: 0, r: 0 }, J1: { q: 1, r: 0 }, J2: { q: -1, r: 0 }, J3: { q: -1, r: 1 } } })
    const infos = { estZone: true, portee: 1, zoneHexes: [{ q: 1, r: 0 }, { q: 1, r: -1 }] }
    for (let g = 1; g < 20; g++) assert(choisirZone(e, 'M1', infos, null, creerDes(g)).cibles.includes('J1'))
    e.combattants.M1.etats = []
    assert.deepEqual(choisirZone(e, 'M1', infos, null, creerDes(1)).cibles.sort(), ['J2', 'J3'])
}

// 2. L'ÉCRAN : le vrai ciblage, dans un navigateur.
const src = fs.readFileSync(new URL('../moteur_effets.js', import.meta.url), 'utf8').replace(/^import[\s\S]*?from\s+"[^"]+";/gm, '')
const { chromium } = await import(process.env.PLAYWRIGHT || '/opt/node22/lib/node_modules/playwright/index.mjs')
const b = await chromium.launch({ executablePath: process.env.CHROMIUM })
try {
    const p = await b.newPage({ viewport: { width: 700, height: 500 } })
    await p.setContent('<body style="margin:0;background:#565b45"><div id="conteneur-plateau-vtt" style="position:relative;width:700px;height:500px;overflow:hidden"><div id="transform-plateau"></div></div></body>')
    await p.evaluate(src => {
        const dist = (a, b) => (Math.abs(a.q - b.q) + Math.abs(a.q + a.r - b.q - b.r) + Math.abs(a.r - b.r)) / 2
        window.PLATEAU_VTT = { hexSize: 45, hexToPixel: (q, r) => ({ x: 340 + q * 95, y: 220 + r * 95 + q * 45 }), getCaseState: () => ({}),
            getHexesInRadius: (q, r, n) => { const h = []; for (let a = -n; a <= n; a++) for (let c = -n; c <= n; c++) if (dist({ q: 0, r: 0 }, { q: a, r: c }) <= n) h.push({ q: q + a, r: r + c }); return h } }
        Object.assign(window, { VTT_POS_X: 0, VTT_POS_Y: 0, VTT_SCALE: 1, bonusEquip: () => 0, bonusPorteeMagique: () => 0, estUneCreature: x => !!x.estMonstre, critiqueCombattant: () => 0,
            IMAGES: { url: id => id }, estCombattantMort: () => false, dires: [], envois: [], afficherMessageFlottantHex: (q, r, texte, couleur) => dires.push([texte, couleur]),
            EFFETS_BDD_CACHE: { ATT: { Nom: 'Attaque légère', Valeur: 6 }, SOIN: { Nom: 'Soin', Valeur: 5 } } })
        new Function('window', 'db', 'doc', 'updateDoc', 'setDoc', 'deleteDoc', 'deleteField', src)(window, {}, () => ({}), async () => {}, async () => {}, async () => {}, () => ({}))
        window.regimeDemande = { actif: () => true, carte: async (id, c) => envois.push(JSON.parse(JSON.stringify(c))) }
        const heros = { idPersonnage: 'J1', prenom: 'Cybile', camp: 'Allié', statut: 'Vivant', Etats_Alteres: [{ nom: 'Provocation', duree: 2, idProvocateur: 'M1' }] }
        window.PERSOS_PARTIE = [heros, { idPersonnage: 'J2', prenom: 'Pliors', camp: 'Allié' }, { idPersonnage: 'M1', prenom: 'Orsène la Garde', camp: 'Ennemi', PV_Max: 60, PV_Actuels: 40 }, { idPersonnage: 'M2', prenom: 'Spectre', camp: 'Ennemi', PV_Max: 60 }]
        window.TOKENS_VTT_DATA = { J1: { q: 0, r: 0 }, J2: { q: 0, r: 1 }, M1: { q: 1, r: 0 }, M2: { q: -1, r: 0 } }
        window.COMBAT_PERSOS_JOUEUR = [heros]; window.COMBAT_INDEX_PERSO = 0
        for (const id in TOKENS_VTT_DATA) {
            const px = PLATEAU_VTT.hexToPixel(TOKENS_VTT_DATA[id].q, TOKENS_VTT_DATA[id].r)
            document.getElementById('conteneur-plateau-vtt').insertAdjacentHTML('beforeend', `<div class="token-vtt" id="token-${id}" style="position:absolute;left:${px.x - 30}px;top:${px.y - 30}px;width:60px;height:60px;border-radius:50%;background:${id[0] === 'J' ? '#8fa3b8' : '#6b3b33'}"></div>`)
        }
        window.ouvrir = async actions => { dires.length = envois.length = 0; COMPETENCES_CACHE = window.COMPETENCES_CACHE = { C: { Nom: 'Banc', Fatigue: 10, Arme: 'Magie', Composants: { actions } } }; await demarrerCiblage('C', { idLanceur: 'J1' }) }
        window.anneaux = () => [...document.querySelectorAll('.anneau-ciblage')].map(a => a.closest('.token-vtt').id)
        window.explication = () => document.getElementById('msg-provocation')?.innerText
    }, src)
    const capture = async nom => { if (process.env.CAPTURES) await p.screenshot({ path: process.env.CAPTURES + '/' + nom + '.png' }) }

    await p.evaluate(() => ouvrir([{ baseEffetId: 'ATT', mods: {} }]))
    assert.deepEqual(await p.evaluate(() => anneaux()), ['token-M1'], 'lui seul se vise')
    assert.deepEqual(await p.evaluate(() => [...document.querySelectorAll('.cible-provocation')].map(c => c.closest('.token-vtt').id)), ['token-M1'], 'la cible rouge')
    assert.equal(await p.evaluate(() => explication()), 'Provoqué par Orsène la Garde : tu ne peux attaquer que lui.')
    assert.equal(await p.locator('#msg-provocation').evaluate(e => getComputedStyle(e).color), 'rgb(255, 76, 76)')
    await p.evaluate(() => ajouterCibleCiblage('M2'))
    assert.deepEqual(await p.evaluate(() => [ETAT_CIBLAGE.cibleUnique, dires]), [null, [['Provoqué : tu ne peux viser que Orsène la Garde !', '#ff4c4c']]])
    await capture('provocation-cible')
    await p.evaluate(async () => { ajouterCibleCiblage('M1'); await declencherResolutionAvecBondEventuel() })
    assert.deepEqual(await p.evaluate(() => envois[0].attaques[0].cibles), ['M1'])
    assert.equal(await p.evaluate(() => explication()), undefined, 'l’explication s’en va avec le ciblage')

    // LA ZONE : à côté, elle ne part pas ; tournée vers lui, elle part.
    await p.evaluate(() => ouvrir([{ baseEffetId: 'ATT', mods: {}, zoneHexes: [{ q: -1, r: 0 }] }]))
    assert.equal(await p.evaluate(() => explication()), 'Provoqué par Orsène la Garde : ta zone doit le toucher.')
    await p.evaluate(() => validerZoneAoE())
    assert.deepEqual(await p.evaluate(() => [envois.length, ETAT_CIBLAGE.actif, dires]), [0, true, [['Provoqué : Orsène la Garde doit être dans la zone !', '#ff4c4c']]])
    await capture('provocation-zone')
    await p.evaluate(async () => { ETAT_CIBLAGE.zoneRotationStep = 3; validerZoneAoE(); await new Promise(r => setTimeout(r, 50)) })
    assert.deepEqual(await p.evaluate(() => envois[0].attaques[0].cibles), ['M1'])

    // UN SOIN reste libre ; la provocation finie, tout redevient normal.
    await p.evaluate(() => ouvrir([{ baseEffetId: 'SOIN', mods: {} }]))
    assert.deepEqual(await p.evaluate(() => [anneaux().sort(), explication()]), [['token-J1', 'token-J2'], undefined])
    await p.evaluate(async () => { nettoyerCiblage(); PERSOS_PARTIE[0].Etats_Alteres = []; await ouvrir([{ baseEffetId: 'ATT', mods: {} }]) })
    assert.deepEqual(await p.evaluate(() => [anneaux().sort(), document.querySelectorAll('.cible-provocation').length, explication()]), [['token-M1', 'token-M2'], 0, undefined])
} finally { await b.close() }
console.log('✅ v675 : la Provocation d’un héros, au cerveau et à l’écran')
