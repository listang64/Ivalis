import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import * as CP from "../camp_pur.js";

function partie() {
    const d = {
        Expedition: { Numero: 3, En_Cours: true, Membres: ["H1"], Jours: 5, Provisions: 7, Chariot: 2 },
        Camp: { Position: { Region: 2, x: .3, y: .2 }, Provisions: 10 },
        Position_Groupe: { Region: 1, x: .7, y: .9 }, Lieu_Actuel: "B-1",
        Voyage_A_Reprendre: {}, Voyage_Groupe: { Id: "V" }, Depart_Recit: {}, Depart_Refuse: "ancien"
    };
    const archives = [], retours = [];
    const window = {
        ID_PARTIE_COURANTE: "P", PARTIE_DATA: d, CAMP: { estDev: () => true, lire: () => d.Camp },
        nettoyerChatVoyage: o => archives.push(o.expedition),
        dispatchEvent: ev => { if (ev.type === "ivalis-retour-expedition") retours.push(ev.detail.Numero); }
    };
    const supprime = Symbol();
    const code = readFileSync(new URL("../expedition.js", import.meta.url), "utf8")
        .replace(/^import .*$/gm, "").replace(/^export /gm, "");
    runInNewContext(code, {
        db: {}, setInterval() {}, window, CP, console, CustomEvent, crypto, doc: () => "P", deleteField: () => supprime,
        getDoc: async () => ({ exists: () => false }),
        runTransaction: (_, fn) => fn({
            get: () => ({ exists: () => true, data: () => structuredClone(d) }),
            update: (_, patch) => {
                for (const [k,v] of Object.entries(patch)) {
                    if (v === supprime) delete d[k];
                    else d[k] = structuredClone(v);
                }
            }
        })
    });
    return { d, window, archives, retours, forcer: window.EXPEDITION.forcerRetourCampDev };
}

test("Le retour DEV solde l’expédition une seule fois, à la position du camp", async () => {
    const { d, archives, retours, forcer } = partie();
    const [r, double] = await Promise.all([forcer(), forcer()]);
    assert.equal(r.retour.Numero, 3);
    assert.ok(double.refus);
    assert.ok((await forcer()).refus);
    assert.deepEqual(d.Position_Groupe, d.Camp.Position);
    assert.equal(d.Camp.Provisions, 19);
    assert.equal(d.Camp.Expeditions_Passees.length, 1);
    assert.equal(d.Camp.Dernier_Retour.Jours, 5);
    assert.equal(d.Voyage_Termine.Id, "V");
    assert.equal(d.Lieu_Actuel, "");
    for (const champ of ["Expedition", "Voyage_Groupe", "Voyage_A_Reprendre", "Depart_Recit", "Depart_Refuse"])
        assert.equal(d[champ], undefined);
    assert.deepEqual(archives, [3]);
    assert.deepEqual(retours, [3]);
});

test("Le retour DEV ne modifie rien sans mode DEV ou sans position valide", async () => {
    const { d, window, forcer, archives } = partie();
    window.CAMP.estDev = () => false;
    assert.ok((await forcer()).refus);
    window.CAMP.estDev = () => true;
    delete d.Camp.Position;
    assert.ok((await forcer()).refus);
    assert.equal(d.Camp.Provisions, 10);
    assert.equal(d.Expedition.Numero, 3);
    assert.equal(archives.length, 0);
});
