// Exercer le catalogue depuis les Paramètres puis les lectures du plateau.
import { ouvrirStudio } from "./_studio_commun.mjs";

const { p, verifier, fin } = await ouvrirStudio();
const bilan = await p.evaluate(async () => {
    const calque = document.getElementById("studio-pions");
    const lanceur = document.getElementById("studio-pion-heros");
    const cible = document.getElementById("studio-pion-ennemi");
    const ecarts = [], lectures = [], horsPerimetre = ["poussee", "traction", "confusion-fuite", "esquive"];
    const motifs = [], sillages = new Set(), armes = [];
    const obs = new MutationObserver(liste => {
        for (const m of liste) for (const el of m.addedNodes) {
            if (el.matches?.("canvas.anim-vfx")) {
                motifs.push(el.dataset.motif);
                if (["espadon", "glaive", "dague", "arc"].includes(el.dataset.motif)) armes.push(el.dataset.motif);
            }
            if (el.matches?.("canvas[class^=vol-]")) sillages.add(el.classList[0]);
            if (el.matches?.(".anim-fleche-plantee, .fleche-fut")) armes.push(el.className);
        }
    });
    obs.observe(calque, { childList: true, subtree: true });
    window.VITESSE_ANIMATIONS = 24;
    for (const { id, section } of window.ANIMATIONS_COMBAT) {
        const attendu = ![1, 7, 8].includes(section) && !horsPerimetre.includes(id);
        motifs.length = 0;
        const ok = await window.jouerAnimationStudio(id);
        if (!ok || Boolean(motifs.length) !== attendu || calque.querySelector(".anim-vfx, canvas[class^=vol-]")) ecarts.push(id);
        if (motifs.length) lectures.push(id);
        window.replacerPionsStudio();
    }
    const visibles = [...document.querySelectorAll("#studio-liste .studio-anim")].map(el => el.dataset.anim);
    const scene = { lanceur, cible, calque, cibles: [cible] };
    const sons = [], jouer = window.jouerSonCombat;
    window.jouerSonCombat = id => sons.push(id);
    const distorsions = [];
    for (const touchees of [[], [cible]]) {
        sons.length = motifs.length = 0;
        await window.jouerAnimationJeu("jeu-mots-de-pouvoir", { ...scene, touchees });
        distorsions.push([...motifs]);
        if (sons.filter(id => id === "distorsion-onde").length !== 2 ||
            sons.filter(id => id === "distorsion-contact").length !== touchees.length ||
            !sons.includes("mots")) ecarts.push(sons.join(","));
    }
    window.jouerSonCombat = jouer;
    const ratés = [];
    for (const [id, impact] of [["coup-epee", "taille"], ["attaque-distance", "choc"], ["attaque-glace", "cristaux"], ["attaque-arcane", "sceau"]]) {
        for (const touche of [true, false]) {
            motifs.length = 0;
            const ok = await window.jouerAnimationJeu("jeu-" + id, { ...scene, touchees: touche ? [cible] : [] });
            if (!ok || motifs.filter(m => m === impact).length !== Number(touche) + Number(id === "attaque-arcane")) ratés.push([id, touche, ...motifs]);
        }
    }
    window.VITESSE_ANIMATIONS = 1;
    const soin = window.jouerAnimationCombat("soin", scene);
    await new Promise(r => setTimeout(r, 300));
    const toile = calque.querySelector(".anim-vfx");
    const ctx = toile.getContext("2d");
    const alpha = ctx.getImageData(0, 0, toile.width, toile.height).data;
    const net = !alpha[(Math.floor(toile.width / 2) * (toile.width + 1)) * 4 + 3];
    const visible = alpha.some((a, i) => i % 4 === 3 && a > 200);
    window.annulerAnimationsCombat();
    const annule = !(await soin) && !calque.querySelector(".anim-vfx");
    obs.disconnect();
    return { ecarts, armes, distorsions, sillages: [...sillages], nombre: lectures.length, ratés, net, visible, annule, visibles };
});
verifier("75 techniques animées, autres lectures intactes et aucun calque oublié",
    bilan.nombre === 75 && !bilan.ecarts.length, JSON.stringify([bilan.nombre, bilan.ecarts]));
verifier("les anciennes démos disparaissent, les talents actifs et les impacts physiques restent",
    bilan.visibles.length === 157 && ["illusion-brisee", "degats-envol", "degats-illusoires", "apparition-illusion"].every(id => !bilan.visibles.includes(id))
    && ["coup-recu-physique", "pugiliste", "confusion-soi"].every(id => bilan.visibles.includes(id)));
verifier("aucune représentation d’arme", !bilan.armes.length, JSON.stringify(bilan.armes));
verifier("sillage propre à chaque élément et au tir physique",
    ["lumiere", "feu", "glace", "foudre", "magie"].every(s => bilan.sillages.includes("vol-" + s)), JSON.stringify(bilan.sillages));
verifier("Distorsion mentale relie les pions et réserve la rupture et ses ondes à la cible touchée",
    bilan.distorsions.every((motifs, touche) => ["invocation", "lien-mental"].every(m => motifs.includes(m))
        && ["refraction", "rupture-mentale"].every(m => motifs.filter(id => id === m).length === touche)),
    JSON.stringify(bilan.distorsions));
verifier("les impacts en combat suivent les touches", !bilan.ratés.length, JSON.stringify(bilan.ratés));
verifier("la couronne du soin laisse le centre du portrait dégagé", bilan.net && bilan.visible);
verifier("l'annulation du Studio retire le dessin", bilan.annule);
await fin();
