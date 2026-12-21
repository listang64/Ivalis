import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { runInNewContext } from "node:vm";
import "../images_service.js";
import "../images_cloudinary.js";
import * as EX from "../exploration_pur.js";
import { regionEtape, preparerEtapes, boutonsEtape } from "../voyage_scene.js";

const etape = (Region) => ({ Depart: { Region } });

test("La frise charge le paysage courant et le suivant, puis réutilise la seconde image à la frontière", async (t) => {
    const images = [];
    globalThis.Image = class {
        constructor() {
            images.push(this);
        }
        async decode() {}
        set src(url) {
            this.url = url;
            queueMicrotask(() => this.onload());
        }
    };
    t.after(() => {
        delete globalThis.Image;
    });
    const regions = [1, 2, 3, 5, 6, 7, 8, 10, 11, 12, 13, 14];
    for (const [i, id] of regions.entries()) {
        const { image } = await preparerEtapes({ ...etape(id), Suite: etape(regions[i + 1] || id) });
        assert.equal(image, images[i]);
        assert.equal(images.length, Math.min(i + 2, regions.length));
        assert.equal(image.crossOrigin, "anonymous");
        const nom = image.url.match(/\/q_auto,f_auto\/Ivalis\/Voyages\/route-(\w+)-\d+\.png$/)?.[1];
        assert.ok(nom && existsSync(new URL("../images/voyages/" + nom + ".webp", import.meta.url)), image.url);
    }
    assert.equal(new Set(images.map((i) => i.url)).size, 12);
    assert.equal(regionEtape(etape(4)), 2);
    assert.equal(regionEtape(etape(9)), 10);
});

test("Au vote, seuls les votants décident, l'exploration ne compte pas les votes extérieurs", () => {
    const voyage = { Votants: [{ id: "A" }, { id: "B" }], Etat: "poi", Poi: { Votes: { A: "oui", C: "oui" } } };
    assert.deepEqual(boutonsEtape(voyage, "C"), []);
    const [passer, explorer] = boutonsEtape(voyage, "A");
    assert.equal(passer.action, "passer");
    assert.equal(explorer.inactif, true);
    assert.match(explorer.nom, /1\/2$/);
    assert.equal(boutonsEtape(voyage, "B")[1].inactif, false);
    voyage.Etat = "detour";
    assert.deepEqual(boutonsEtape(voyage, "A"), []);
    voyage.RP = { Mode: "camp" };
    voyage.Etat = "marche";
    assert.equal(boutonsEtape(voyage, "A")[0].action, "arreter");
});

function simuler() {
    const etats = [],
        classes = new Set();
    const el = {
        setAttribute() {},
        querySelector: () => ({}),
        classList: {
            add: (...noms) => noms.forEach((n) => classes.add(n)),
            remove: (...noms) => noms.forEach((n) => classes.delete(n)),
            toggle: (nom, oui) => (oui ? classes.add(nom) : classes.delete(nom)),
        },
    };
    const window = {
        ID_PARTIE_COURANTE: "P1",
        PARTIE_DATA: {},
        addEventListener() {},
        joursTotalVoyage: (v) => v.Jours + (v.Suite?.Jours || 0) + (v.RP.Jours_Avant || 0),
        progressionVoyageGroupe: () => ({ f: 0.5 }),
    };
    let ms = 0;
    const ctx = {
        window,
        EX,
        setInterval() {},
        document: { getElementById: (n) => (n === "voile-voyage-rp" ? el : null) },
        localStorage: { getItem: () => "A" },
        performance: { now: () => ms },
        regionEtape,
        boutonsEtape,
        creerFrise: () => ({ suivre: (_, etat) => etats.push(etat), fermer() {} }),
    };
    const js = readFileSync(new URL("../voyage_rp.js", import.meta.url), "utf8");
    runInNewContext(js.replace(/^import .*$/gm, "").replace(/^export /gm, ""), ctx);
    return {
        classes,
        afficher(v, fin, duree = 0) {
            ms += duree;
            window.PARTIE_DATA = { Voyage_Groupe: v, Voyage_Termine: fin };
            window.VOYAGE_RP.rendreFenetre();
            return etats.at(-1);
        },
    };
}
const aller = { ...etape(11), Id: "X", Etat: "marche", Jours: 1, RP: { Depart: "Camp", Nom: "Arcaï", Mode: "aller" } };

test("Le changement de région conserve les bornes et la progression. La rencontre n'apparaît qu'à l'arrêt", () => {
    const { afficher, classes } = simuler();
    const debut = afficher({ ...aller, Suite: { ...etape(10), Jours: 1 } });
    assert.equal(debut.region, 11);
    assert.equal(debut.part, 0.25);
    const suite = afficher({
        ...aller,
        ...etape(10),
        Id: "Xb",
        RP: { ...aller.RP, Jours_Avant: 1 },
        Poi_Prevu: { Rencontre: {} },
    });
    assert.equal(suite.region, 10);
    assert.equal(suite.part, 0.75);
    assert.equal(suite.depart, "Camp");
    assert.equal(suite.arrivee, "Arcaï");
    assert.equal(suite.signe, "");
    const fin = { Id: "Xb", Rencontre: { nom: "Marchands" } };
    assert.equal(afficher(null, fin).signe, "?");
    assert.ok(classes.has("visible"));
    afficher(null, fin, 2200);
    assert.ok(!classes.has("visible"));
});

test("Le vote ne lance pas le sable. Refuser relance la marche, accepter maintient l'effet jusqu'au lieu ou à l'échec", () => {
    const { afficher, classes } = simuler();
    const vote = { ...aller, Etat: "poi", Poi: { f: 0.4 } };
    assert.equal(afficher(vote).signe, "!");
    assert.equal(afficher(vote).sable, false);
    assert.equal(afficher(aller).marche, true);
    const detour = { ...vote, Etat: "detour", Poi: { f: 0.4, Createur: "B" } };
    assert.ok(afficher(detour).sable);
    const halte = { ...detour, Etat: "halte" };
    assert.ok(afficher(halte, null, 60000).sable);
    afficher({ ...halte, Poi: { Echec: "Indisponible" } });
    assert.ok(classes.has("dialogue-route"));
    assert.ok(afficher(halte).sable);
    assert.ok(!classes.has("dialogue-route"));
    assert.ok(afficher(null, { Id: "X", Poi: { Lieu: "L1" } }).termine);
});
