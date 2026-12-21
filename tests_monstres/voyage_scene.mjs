import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { runInNewContext } from "node:vm";
import "../images_service.js";
import "../images_cloudinary.js";
import * as EX from "../exploration_pur.js";
import { regionEtape, preparerEtapes, boutonsEtape } from "../voyage_scene.js";
import { cycleLumiere } from "../voyage_dessin.js";
import { milieu, preparerAtmosphere, sableProche } from "../voyage_atmosphere.js";
import { progressionSable } from "../voyage_sable.js";

const etape = (Region) => ({ Depart: { Region } });

test("La frise réutilise les deux variantes de l’étape suivante à la frontière", async (t) => {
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
        const { image, nuit } = await preparerEtapes({ ...etape(id), Suite: etape(regions[i + 1] || id) });
        const nocturne = await nuit;
        assert.equal(image, images[i * 2]);
        assert.equal(nocturne, images[i * 2 + 1]);
        assert.equal(images.length, Math.min(i + 2, regions.length) * 2);
        for (const fond of [image, nocturne]) {
            assert.equal(fond.crossOrigin, "anonymous");
            const nom = fond.url.match(/\/q_auto,f_auto\/Ivalis\/Voyages\/route-([\w-]+)-\d+\.png$/)?.[1];
            assert.ok(nom && existsSync(new URL("../images/voyages/" + nom + ".webp", import.meta.url)), fond.url);
        }
        assert.equal(image.url.includes("-jour-"), [13, 14].includes(id));
        assert.equal(nocturne.url.includes("-nuit-"), ![13, 14].includes(id));
    }
    assert.equal(new Set(images.map((i) => i.url)).size, 24);
    assert.equal(regionEtape(etape(4)), 2);
    assert.equal(regionEtape(etape(9)), 10);
});

test("Jour et nuit se superposent aux deux extrémités, sans saut à la reprise", () => {
    for (const [t, dx, nuit] of [
        [0, 0, 0], [3.2, 105, 0], [6.4, 210, 0], [7.2, 210, 0.5], [8, 210, 1],
        [11.2, 105, 1], [14.4, 0, 1], [15.2, 0, 0.5], [16, 0, 0],
    ]) {
        for (const temps of [t, t + 16, t + 160]) {
            const etat = cycleLumiere(temps);
            assert.ok(Math.abs(etat.dx - dx) < 1e-8);
            assert.ok(Math.abs(etat.nuit - nuit) < 1e-8);
        }
    }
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
    let ms = 0, sable = true;
    const ctx = {
        window,
        EX,
        setInterval() {},
        document: { getElementById: (n) => (n === "voile-voyage-rp" ? el : null) },
        localStorage: { getItem: () => "A" },
        performance: { now: () => ms },
        regionEtape,
        boutonsEtape,
        creerFrise: () => ({ suivre: (_, etat) => etats.push(etat), fermer() {}, sableEnCours: () => sable }),
    };
    const js = readFileSync(new URL("../voyage_rp.js", import.meta.url), "utf8");
    runInNewContext(js.replace(/^import .*$/gm, "").replace(/^export /gm, ""), ctx);
    return {
        classes,
        finirSable() { sable = false; },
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

test("Si le lieu est prêt, la dispersion reste régulière jusqu'au dernier quart inclus", () => {
    for (const pretA of [0, 1, 2.6, 4.2]) {
        for (let i = 0; i <= 336; i++) {
            const { front } = progressionSable(i / 60, pretA);
            assert.ok(Math.abs(front - i / 336) < 1e-10);
        }
        assert.deepEqual(progressionSable(6, pretA), { front: 1, souffle: 0 });
    }
});

test("Une réponse tardive prolonge exactement le rythme ralenti, sans saut ni accélération", () => {
    for (const pretA of [4.3, 5.6, 7.5, 15]) {
        const front = (t) => progressionSable(t, pretA).front;
        const pas = 1 / 60;
        let vitesse = 1 / 5.6;
        for (let t = pas; t < pretA + 2; t += pas) {
            const v = (front(t) - front(t - pas)) / pas;
            assert.ok(v >= -1e-10 && v <= vitesse + 1e-10);
            vitesse = v;
        }
        const avant = (front(pretA) - front(pretA - 0.0001)) / 0.0001;
        const apres = (front(pretA + 0.5) - front(pretA)) / 0.5;
        assert.ok(apres > 0 && Math.abs(avant - apres) < 0.00001);
        assert.deepEqual(progressionSable(pretA + 1.5, pretA), { front: 1, souffle: 0 });
    }
    assert.equal(progressionSable(90).souffle, 1);
});

test("Seule la fin effective des grains ferme le voile, même si le résultat du voyage est déjà effacé", () => {
    const { afficher, classes, finirSable } = simuler();
    const v = { ...aller, Etat: "detour", Poi: { Createur: "B", f: 0.5 } };
    assert.equal(afficher(v).lieuPret, false);
    assert.equal(afficher({ ...v, Poi: { ...v.Poi, Lieu: "L1" } }).lieuPret, true);
    afficher(null, { Id: "X", Poi: { Lieu: "L1" } });
    afficher(null, null, 3000);
    assert.ok(classes.has("visible"));
    finirSable();
    afficher(null, null, 200);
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

function simulerTextures(t) {
    let textures = 0;
    globalThis.document = {
        createElement() {
            textures++;
            return { getContext: () => ({
                createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }),
                putImageData({ data }) { assert.ok(data.some((x, i) => i % 4 === 3 && x > 0 && x < 255)); },
            }) };
        },
    };
    t.after(() => { delete globalThis.document; });
    return () => textures;
}

test("Les effets suivent le panorama, épargnent les autres régions et réutilisent leurs textures", async (t) => {
    const calcul = preparerAtmosphere(5);
    assert.equal(preparerAtmosphere(2), calcul);
    assert.equal(preparerAtmosphere(6), calcul);
    assert.equal(preparerAtmosphere(1), calcul);
    assert.equal(preparerAtmosphere(3), undefined);
    await calcul;
    const textures = simulerTextures(t);
    function dessiner(id, temps, nuit) {
        const pile = [], positions = [], traits = [];
        const c = {
            globalAlpha: 0.6,
            save() { pile.push(this.globalAlpha); },
            restore() { this.globalAlpha = pile.pop(); },
            translate(x, y) { positions.push([x, y]); },
            scale() {}, rotate() {}, fillRect() {}, beginPath() {}, stroke() {}, moveTo() {},
            lineTo(x, y) { traits.push([x, y]); },
            createRadialGradient: () => ({ addColorStop() {} }),
            drawImage() { assert.ok(this.globalAlpha >= 0 && this.globalAlpha <= 0.6); },
        };
        milieu(c, id, temps, nuit, 210, 14);
        if (id === 5) sableProche(c, temps, 120, nuit);
        assert.equal(c.globalAlpha, 0.6);
        assert.equal(pile.length, 0);
        return { positions, traits };
    }
    assert.deepEqual(dessiner(3, 0, 0), { positions: [], traits: [] });
    assert.equal(textures(), 0);
    const sable = dessiner(5, 0, 0);
    assert.deepEqual(sable.positions[0], [-210, -14]);
    assert.notDeepEqual(sable.positions, dessiner(5, 0.2, 0).positions);
    assert.equal(textures(), 1);
    dessiner(5, 5, 1);
    assert.equal(textures(), 2);
    assert.equal(dessiner(2, 0, 0).traits.length, 0);
    assert.ok(dessiner(2, 1.32, 0).traits.length > 0);
    assert.ok(dessiner(2, 5.04, 1).traits.length > 0);
    const eau = dessiner(6, 1, 0);
    assert.ok(eau.traits.length > 0);
    assert.notDeepEqual(eau.traits, dessiner(6, 1.1, 0).traits);
    assert.deepEqual(eau, dessiner(6, 1, 0));
    const foret = dessiner(1, 1, 0);
    assert.ok(foret.traits.length > 0);
    assert.ok(foret.traits.every(([x, y]) => x >= 710 && x <= 877 && y >= 121 && y <= 205));
    assert.deepEqual(foret.traits, dessiner(1, 1, 1).traits);
    assert.notDeepEqual(foret.traits, dessiner(1, 1.1, 1).traits);
});

test("À Étheria le vent soulève peu les grains et les ramène doucement au sol", (t) => {
    simulerTextures(t);
    const grains = t => {
        const points = [];
        sableProche({ globalAlpha: 1, fillRect(x, y) { points.push([x, y]); },
            save() {}, restore() {}, translate() {}, scale() {}, rotate() {}, drawImage() {} }, t, 0, 0);
        return points;
    };
    const avant = grains(0);
    assert.ok(avant.length > 0);
    for (const [i, [x, y]] of grains(0.1).entries()) {
        const dx = (avant[i][0] - x + 1120) % 1120;
        assert.ok(dx > 0 && dx < 11);
        assert.ok(y >= 287 && y <= 322);
    }
});
