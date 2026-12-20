import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { runInNewContext } from "node:vm";
import "../images_service.js";
import "../images_cloudinary.js";

function simulation() {
    const images = [];
    const camp = { Position: { Region: 1 } };
    const decor = { replaceChildren(image) { this.firstElementChild = image; } };
    const orientation = { matches: false, addEventListener(_, fn) { this.changer = fn; } };
    const ctx = {
        matchMedia: () => orientation,
        CAMP: { lire: () => camp }, ID_PARTIE_COURANTE: "test", IMAGES: globalThis.IMAGES,
        document: { getElementById: id => id === "decor-camp" ? decor : null },
        Image: class {
            constructor() { images.push(this); this.dataset = {}; this.style = {}; }
            async decode() {}
        },
        setInterval() {}, setTimeout() {}, clearTimeout() {}
    };
    ctx.window = ctx;
    const source = readFileSync(new URL("../camp_scene.js", import.meta.url), "utf8");
    runInNewContext(source.replace(/^export /gm, ""), ctx);
    return { position: camp.Position, orientation, images, decor, scene: ctx.CAMP_SCENE };
}

test("un seul panorama par région, déjà prêt à l’ouverture, avec secours local", async () => {
    const { images, position, scene, decor } = simulation();
    const urls = new Set();
    for (const id of [1, 2, 3, 5, 6, 7, 8, 10, 11, 12, 13, 14]) {
        position.Region = id;
        const chargement = scene.prechargerEnFond();
        const image = images.at(-1);
        assert.match(image.src, /\/q_auto,f_auto\/Ivalis\/Camps\/bivouac-/);
        urls.add(image.src);
        image.onerror();
        assert.ok(existsSync(new URL("../" + image.src, import.meta.url)));
        await image.onload();
        assert.ok(await chargement);
        assert.ok(await scene.precharger());
        assert.equal(decor.firstElementChild, image);
    }
    assert.equal(urls.size, 12);
    assert.equal(images.length, 12);
});

test("les anciennes cités restent en pleine nature et un décodage tardif ne remplace pas le nouveau camp", async () => {
    const { images, position, scene, decor } = simulation();
    position.Region = "4";
    const avant = scene.precharger();
    position.Region = 9;
    const apres = scene.precharger();
    assert.match(images[0].src, /soufre/);
    assert.match(images[1].src, /sentinelle/);
    await images[1].onload();
    assert.ok(await apres);
    await images[0].onload();
    assert.equal(await avant, false);
    assert.equal(decor.firstElementChild, images[1]);
});

test("rotation de la tablette sans recharger les paysages qui se recadrent directement", async () => {
    const { images, position, scene, orientation, decor } = simulation();
    for (const id of [1, 2, 10, 12, 13]) {
        position.Region = id;
        orientation.matches = false;
        const chargement = scene.precharger();
        const paysage = images.at(-1);
        await paysage.onload();
        await chargement;
        orientation.matches = true;
        orientation.changer();
        const portrait = images.at(-1);
        if (id === 1) {
            assert.equal(portrait, paysage);
            continue;
        }
        assert.equal(decor.firstElementChild, paysage);
        assert.match(portrait.src, /-portrait-645.png$/);
        portrait.onerror();
        assert.ok(existsSync(new URL("../" + portrait.src, import.meta.url)));
        await portrait.onload();
        assert.ok(await scene.precharger());
        assert.equal(decor.firstElementChild, portrait);
    }
});
