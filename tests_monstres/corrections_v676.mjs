// v676 — UNE ZONE AU CONTACT PART DÈS QU'ELLE TOUCHE UN HÉROS. Vu en faisant jouer les 767 techniques du vrai Grimoire par
// une créature : elle se plaçait là où sa zone prenait deux héros, puis renonçait (« hors de portée ») parce que sa cible
// attitrée n'était pas collée à elle. Provoquée, elle ne lance sa zone que si celui qui l'a provoquée est dedans (v675).
//
// Le vrai noyau (combat_etat, ia_pure, cerveau_combat), sans navigateur.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { SRC_STATS_COMMUNES } from './stats_communes.mjs'
import { construireEtatCombat, plateauDeCombat } from '../combat_etat.js'
import { jouerCreature } from '../cerveau_combat.js'

const w = {}
new Function('window', fs.readFileSync(new URL('../experience.js', import.meta.url), 'utf8'))(w)
new Function('window', SRC_STATS_COMMUNES)(w)
const REGLES = { pvMax: w.pvMaxCombattant, fatigueMax: w.fatigueMaxCombattant, esquive: w.esquiveCombattant, parade: w.paradeCombattant, defPhysique: w.defPhysiqueCombattant,
    defMagique: w.defMagiqueCombattant, critique: w.critiqueCombattant, atouts: w.atoutRace, bonusEquip: w.bonusEquip }
const fiche = (id, plus = {}) => ({ idPersonnage: id, prenom: id, race: 'Humain', classe: '', camp: id[0] === 'M' ? 'Ennemi' : 'Allié', estMonstre: id[0] === 'M', joueur: '', xp: 0,
    PV_Max: 100, PV_Actuels: 100, Fatigue_Max: 110, Fatigue_Actuelle: 110, Esquive: 0, Parade: 0, Critique: 0, Def_Physique: 0, Def_Magique: 0, Bouclier_Actuel: 0, Bouclier_Max: 0,
    Etats_Alteres: [], statut: 'Vivant', ...plus })
const jouer = (graine, zoneHexes, positions, plus) => {
    const etat = construireEtatCombat({ idPartie: 'P', cerveau: 'P', graine: graine * 7919, combattants: ['H1', 'H2', 'M1'].map(id => fiche(id, id === 'M1' ? plus : {})), positions, partie: { Tour_Combat: 1 }, regles: REGLES })
    etat.ordre = ['M1', 'H1', 'H2']; etat.phase = 'Resolution'
    etat.file = [{ id: 'M1', carte: 'Z', initiative: 50, pas: 0 }, { id: 'H1', carte: 'X', initiative: 1, pas: 0 }]
    const carte = { idCarte: 'Z', infos: { portee: 1, fatigue: 58, estZone: true, zoneEstADistance: false, zonePortee: 1, zoneHexes, degats: 8 }, isZone: true, zoneHexesBase: zoneHexes,
        attaques: [{ nom: 'Attaque Magique', valeurBrute: 8, typeRes: 'Magique' }], alterations: [] }
    const { etat: apres, entree } = jouerCreature(etat, 'M1', carte, plateauDeCombat(null, etat))
    return { lancee: entree.etapes.some(e => e.type === 'carte'), raison: entree.etapes.find(e => e.type === 'renonce')?.raison, touches: ['H1', 'H2'].filter(id => apres.combattants[id].pv < 100) }
}
const GRAINES = Array.from({ length: 60 }, (_, i) => i + 1)

// Les emprises du Grimoire où la créature renonçait : Terrain foudroyé I, Présence givrante III et IV, Mur de flammes VIII.
const EMPRISES = [[[1, -1], [1, -2], [2, -1], [2, -2]], [[0, -1], [1, 0], [2, 0], [0, -2]], [[0, -1], [1, 0], [2, 0], [0, -2]], [[1, -1], [0, -1], [2, -1], [-1, -1], [0, -2], [1, -2], [2, -2]]]
    .map(l => l.map(([q, r]) => ({ q, r })))
for (const [i, emprise] of EMPRISES.entries()) for (const g of GRAINES) {
    const t = jouer(g, emprise, { H1: { q: 0, r: 0 }, H2: { q: 0, r: 1 }, M1: { q: 4, r: 0 } })
    assert(t.lancee && t.touches.length, `emprise ${i + 1}, graine ${g} : ${JSON.stringify(t)}`)
}

// Vraiment trop loin : elle ne lance toujours rien.
for (const g of GRAINES) assert.deepEqual(jouer(g, EMPRISES[0], { H1: { q: 0, r: 0 }, H2: { q: 0, r: 1 }, M1: { q: 14, r: 0 } }), { lancee: false, raison: 'hors de portée', touches: [] })

// PROVOQUÉE par H1, resté loin ; H2 est à côté d'elle : pas de zone sur H2 seul. H1 à portée : la zone le touche toujours.
const provoquee = { Etats_Alteres: [{ nom: 'Provocation', idProvocateur: 'H1', toursRestants: 2 }] }
for (const g of GRAINES) {
    const loin = jouer(g, EMPRISES[0], { H1: { q: 0, r: 0 }, H2: { q: 11, r: 0 }, M1: { q: 12, r: 0 } }, provoquee)
    assert(!loin.lancee, `provoquée de loin, graine ${g} : ${JSON.stringify(loin)}`)
    const pres = jouer(g, EMPRISES[0], { H1: { q: 0, r: 0 }, H2: { q: 0, r: 1 }, M1: { q: 4, r: 0 } }, provoquee)
    assert(pres.lancee && pres.touches.includes('H1'), `provoquée de près, graine ${g} : ${JSON.stringify(pres)}`)
}
console.log('✅ v676 : une zone au contact part dès qu’elle touche un héros')
