// Éclair 02, depuis la roue des Paramètres, à la souris puis au toucher.
import assert from "node:assert/strict";
import { testerEnPartie } from "./partie_simulee.mjs";

await testerEnPartie(async ({ p }) => {
    p.setDefaultTimeout(20000);
    await p.evaluate(() => {
        window.verifierMdpParametres = async mot => mot === "test";
        window.initialiserPlateau();
    });
    await p.setViewportSize({ width: 1600, height: 900 });
    await p.click("#grimoire-btn-parametres");
    await p.fill("#grimoire-mdp-param", "test");
    await p.click("#grimoire-param-deverrouiller");
    await p.click("#grimoire-param-studio");
    const jouer = p.locator('[data-anim="attaque-foudre"] .studio-anim-jouer');
    const toile = p.locator('#studio-pions canvas[data-motif="chaine-ramifiee"]');
    assert.equal(await p.locator(".studio-anim-jouer", { hasText: "Chaîne ramifiée" }).count(), 1);
    assert.deepEqual(await p.evaluate(() => ["attaque-foudre", "jeu-attaque-foudre", "jeu-chaine-ramifiee"]
        .map(window.animationJeuExiste)), [false, true, false]);

    const debut = Date.now();
    await p.clock.install({ time: debut });
    await p.clock.pauseAt(debut + 1000);
    // Ramener les bords réels des pions dans le dessin et y lire les deux étoiles.
    const verifier = async (impact) => {
        const mesure = await toile.evaluate(el => {
            const { centre, axe } = window.OUTILS_ANIMATION;
            const a = centre(document.querySelector("#studio-pion-heros"), el.parentElement);
            const b = centre(document.querySelector("#studio-pion-ennemi"), el.parentElement);
            const v = axe(a, b), m = new DOMMatrix(el.style.transform).inverse();
            const ctx = el.getContext("2d");
            function contact(pion, sens) {
                const r = sens * pion.t * 0.47;
                const pt = m.transformPoint(new DOMPoint(pion.x + v.ux * r, pion.y + v.uy * r));
                const x = pt.x * el.width / parseFloat(el.style.width);
                const y = pt.y * el.height / parseFloat(el.style.height);
                const [rouge, vert, bleu, alpha] = ctx.getImageData(x, y, 1, 1).data;
                return Math.min(rouge, vert, bleu, alpha) > 200;
            }
            const pixels = ctx.getImageData(0, 0, el.width, el.height).data;
            let violet = 0, blanc = 0;
            for (let i = 0; i < pixels.length; i += 4) {
                if (pixels[i + 3] < 180) continue;
                if (pixels[i] > 110 && pixels[i + 1] < 115 && pixels[i + 2] > 220) violet++;
                if (Math.min(pixels[i], pixels[i + 1], pixels[i + 2]) > 235) blanc++;
            }
            return { depart: contact(a, 1), arrivee: contact(b, -1), blanc, violet };
        });
        assert(mesure.depart && mesure.arrivee === impact && mesure.blanc > 30 && mesure.violet > 30, JSON.stringify(mesure));
    };
    for (const [width, height, q, r] of [[1600, 900, 6, -4], [1194, 834, 1, 1], [834, 1194, 3, 2]]) {
        await p.setViewportSize({ width, height });
        if (width === 1194) await p.tap("#studio-btn-ralenti");
        const facteur = width === 1600 ? 1 : 2.5;
        await p.evaluate(() => {
            window.replacerPionsStudio();
            window.__sonsCombatDemandes = [];
        });
        if (width === 1600) await jouer.click();
        else await jouer.tap();
        await toile.waitFor();
        await p.clock.fastForward(300 * facteur);
        await verifier(false);
        await p.clock.fastForward(140 * facteur);
        await verifier(true);
        assert(await p.evaluate(([q, r]) => {
            const ok = window.deplacerPionStudio("ennemi", q, r);
            window.recentrerStudio();
            window.zoomStudio(0.7);
            return ok;
        }, [q, r]));
        await p.clock.fastForward(160 * facteur);
        await verifier(true);
        assert.equal(await p.locator("#studio-pions canvas.anim-vfx").count(), 1);
        assert.deepEqual(await p.evaluate(() => window.__sonsCombatDemandes), ["foudre"]);
        await p.clock.fastForward(600 * facteur);
        assert.equal(await toile.count(), 0);
        console.log(width, height, "départ, impact, déplacement, zoom et extinction OK");
    }
    await jouer.tap();
    await toile.waitFor();
    await p.tap(".studio-fermer");
    assert.equal(await toile.count(), 0);
});
