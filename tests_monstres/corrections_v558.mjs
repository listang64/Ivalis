// LES CORRECTIONS DE LA v558.
//
// Nico : « technique dégâts+soin : le soin doit se faire automatiquemet sur le
// lanceur et uniquement sur le lanceur si dans l'attaque il y a une source de
// soin et une de dégâts. »
//
// Joué ici sur le moteur pur (resoudreCarte), qui fait foi pour tout le monde :
// héros, créatures, alliés. Le ciblage côté joueur (plus de seconde phase pour
// le soin, la carte envoyée avec le soin sur le lanceur) est joué dans
// ciblage_soutien_bond.mjs, sur le vrai moteur_effets.js.
import * as MP from '../moteur_pur.js';
import { construireEtatCombat } from '../combat_etat.js';

let echecs = 0;
const verifier = (l, c, d = "") => { if (!c) echecs++; console.log(`  ${l.padEnd(70)} ${c ? "OK" : "ÉCHEC"} ${d}`); };

const fiche = (id, camp, extra = {}) => ({
    idPersonnage: id, camp, prenom: id, PV_Max: 100, PV_Actuels: 100, Fatigue_Max: 100, Fatigue_Actuelle: 100,
    Esquive: 0, Parade: 0, Critique: 0, Def_Physique: 0, Def_Magique: 0, Bouclier_Actuel: 0, Bouclier_Max: 0,
    Etats_Alteres: [], statut: "Vivant", ...extra
});
const monde = () => {
    const e = construireEtatCombat({ idPartie: "P", cerveau: "P", graine: 5,
        combattants: [fiche("H1", "Allié", { idJoueur: "P" }), fiche("H2", "Allié", { idJoueur: "Q" }),
                      fiche("M1", "Ennemi", { estMonstre: true, Palier: "Normal" })],
        positions: { H1: { q: 0, r: 0 }, H2: { q: 0, r: 1 }, M1: { q: 1, r: 0 } },
        partie: { Phase_Combat: "Resolution", Tour_Combat: 1, Ordre_Initiative: ["H1", "H2", "M1"] } });
    for (const id of ["H1", "H2", "M1"]) e.combattants[id].pv = 50;
    return e;
};
const jouer = (attaques) => {
    const e = monde();
    const parCible = { H1: { esquive: false, etats: {} }, H2: { esquive: false, etats: {} }, M1: { esquive: false, etats: {} } };
    const r = MP.resoudreCarte(e, { type: "carte", idLanceur: "H1", idCarte: "C", critique: false, attaques, alterations: [],
                                   jets: { attaqueRatee: false, parCible } });
    const pv = (id) => r.etat.combattants[id].pv;
    const bouclier = (id) => Number(r.etat.combattants[id].bouclier) || 0;
    return { H1: pv("H1"), H2: pv("H2"), M1: pv("M1"), bH1: bouclier("H1"), bH2: bouclier("H2") };
};
const COUP = { valeurBrute: 10, typeRes: "Physique", isHeal: false, cibles: ["M1"] };
const SOIN = (cibles) => ({ valeurBrute: 8, typeRes: "Magique", isHeal: true, cibles });

console.log("\n=========================================================");
console.log("  LES CORRECTIONS DE LA v558 : DÉGÂTS + SOIN, LE SOIN AU LANCEUR");
console.log("=========================================================");

console.log("\n1. UNE CARTE QUI FRAPPE ET SOIGNE");
{
    const surEnnemi = jouer([COUP, SOIN(["M1"])]);
    verifier("soin visé sur l'ennemi : l'ennemi prend le coup, sans être soigné", surEnnemi.M1 === 40, JSON.stringify(surEnnemi));
    verifier("…et le soin revient au lanceur (50 → 58)", surEnnemi.H1 === 58, JSON.stringify(surEnnemi));

    const surAllie = jouer([COUP, SOIN(["H2"])]);
    verifier("soin visé sur un allié : l'allié n'est pas soigné", surAllie.H2 === 50, JSON.stringify(surAllie));
    verifier("…le lanceur, oui", surAllie.H1 === 58, JSON.stringify(surAllie));

    const zone = jouer([{ ...COUP, cibles: ["M1", "H2"] }, SOIN(["H1", "H2", "M1"])]);
    verifier("soin de zone : le lanceur seul est soigné", zone.H1 === 58 && zone.H2 === 40 && zone.M1 === 40,
             JSON.stringify(zone));

    const ordre = jouer([SOIN(["H2"]), COUP]);
    verifier("le soin posé AVANT l'attaque revient aussi au lanceur", ordre.H1 === 58 && ordre.H2 === 50,
             JSON.stringify(ordre));
}

console.log("\n2. CE QUI NE CHANGE PAS");
{
    const soinSeul = jouer([SOIN(["H2"])]);
    verifier("un soin seul garde sa cible (l'allié)", soinSeul.H2 === 58 && soinSeul.H1 === 50, JSON.stringify(soinSeul));

    const bouclier = MP.ciblesSurSoi({ attaques: [COUP, { valeurBrute: 8, isHeal: true, isShield: true, cibles: ["H2"] }] }, "H1");
    verifier("un bouclier sur une carte qui frappe revient au lanceur", JSON.stringify(bouclier.attaques[1].cibles) === '["H1"]',
             JSON.stringify(bouclier.attaques[1].cibles));

    const purif = MP.ciblesSurSoi({ attaques: [COUP, { valeurBrute: 0, isHeal: true, purifChance: 100, cibles: ["H2"] }] }, "H1");
    verifier("une purification aussi", JSON.stringify(purif.attaques[1].cibles) === '["H1"]', JSON.stringify(purif.attaques[1].cibles));

    const contre = MP.ciblesSurSoi({ attaques: [], alterations: [{ nom: "Soin", cibles: ["H2"] }, { nom: "Contre", cibles: ["H2"] }] }, "H1");
    verifier("Soin + Contre (v255) : le soin garde son allié, le Contre au lanceur",
             JSON.stringify(contre.alterations.map(a => a.cibles[0])) === '["H2","H1"]', JSON.stringify(contre.alterations));

    const brut = { attaques: [COUP, SOIN(["M1"])] };
    MP.ciblesSurSoi(brut, "H1");
    verifier("ciblesSurSoi ne touche pas à l'action reçue (pur)", JSON.stringify(brut.attaques[1].cibles) === '["M1"]');
}

console.log(echecs ? `\n${echecs} CONTRÔLE(S) EN ÉCHEC` : "\nTOUS LES CONTRÔLES PASSENT");
process.exit(echecs ? 1 : 0);
