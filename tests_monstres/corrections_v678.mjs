// v678 — LES RÉGLAGES DES IA, COMMUNS À TOUS LES JOUEURS ET À TOUTES LES PARTIES (Reglages_IA/commun).
// Lancer : node tests_monstres/corrections_v678.mjs   (la règle de sécurité elle-même : _comptes_emulateur.mjs)
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { testerEnPartie } from "./partie_simulee.mjs";

const lire = nom => readFileSync(new URL("../" + nom, import.meta.url), "utf8");
const ok = l => console.log("  " + l.padEnd(90) + " OK");

{
    const regles = lire("firestore.rules");
    assert.match(regles, /match \/Reglages_IA\/\{id\} \{\s*allow read: if valide\(\);\s*allow write: if admin\(\);\s*\}/);
    assert.match(regles, /!\(collection in \[[^\]]*"Reglages_IA"\]\)/);
    ok("les règles : lus par tous les comptes validés, changés par les admins seulement");
}

await testerEnPartie(async ({ p, wait }) => {
    // La base : un document, écouté ; elle rend à tous ce qui y est écrit (fusion en profondeur).
    await p.evaluate(() => {
        window.__commun = null; window.__lectures = 0;
        window.__ecouter = (ref, cb) => {
            if (ref.chemin !== "Reglages_IA/commun") return;
            window.__lectures++;
            window.__rendre = () => cb({ exists: () => !!window.__commun, data: () => structuredClone(window.__commun) });
            window.__rendre();
        };
        const fusion = (a, b) => { for (const [k, v] of Object.entries(b)) a[k] = v && typeof v === "object" ? fusion(a[k] || {}, v) : v; return a; };
        window.__base = () => { window.__ecrits.filter(e => e.chemin === "Reglages_IA/commun").forEach(e => { window.__commun = fusion(window.__commun || {}, e.data); }); window.__ecrits = []; window.__rendre(); };
        window.__ecrits = [];
        localStorage.setItem("ivalis_AGENTS_IA", JSON.stringify({ quetes: { modele: "mistral-5-nano" }, narrateur: { effort: "low" } }));
        localStorage.setItem("ivalis_MJ_REFLEXION_MISTRAL", "high");
        localStorage.setItem("ivalis_MJ_CARACTERES", "2100"); localStorage.setItem("ivalis_IA_TEMPERATURE", "0.7");
        window.PorteJoueur.ouvrir();
    });
    const etat = () => p.evaluate(() => ({
        figes: [...document.querySelectorAll("#etape-ia-parametre select, #etape-ia-parametre input")].map(e => e.disabled).filter((v, i, t) => t.indexOf(v) === i),
        note: document.getElementById("note-agents-ia").textContent, ecrits: window.__ecrits.length,
        quetes: window.AGENTS_IA.lire("quetes"), plume: window.AGENTS_IA.lire("plume"), narrateur: window.reglagesNarrateur(), temperature: window.AGENTS_IA.narrateur().temperature,
        jauges: ["mj-caracteres-range", "mj-caracteres-input", "temp-range", "temp-input"].map(id => document.getElementById(id).value)
    }));
    const ouvrir = () => p.evaluate(() => window.AGENTS_IA.reprendre());

    // Un joueur : les réglages d'origine, malgré ce que garde son navigateur ; rien à changer.
    await ouvrir();
    let e = await etat();
    assert.equal(await p.evaluate(() => window.__lectures), 1);
    assert.deepEqual([e.figes, e.ecrits, e.quetes.modele, e.plume.effort, e.narrateur.caracteres, e.temperature], [[true], 0, "mistral-5-flash", "low", 1700, 1]);
    assert.match(e.note, /seuls Nico, Ben et Adrien/);
    ok("un joueur : un seul document écouté ; les réglages communs, qu'il ne peut pas changer");

    // Un admin, la première fois : les choix de son navigateur deviennent ceux de tous.
    await p.evaluate(() => { window.COMPTE_JOUEUR.admin = true; window.AGENTS_IA.rendre(); });
    await ouvrir(); await p.evaluate(() => window.__base());
    e = await etat();
    assert.deepEqual([e.figes, e.quetes, e.plume.effort, e.narrateur.reflexion, e.narrateur.caracteres, e.temperature, e.jauges],
        [[false], { modele: "mistral-5-nano", effort: "low" }, "high", "low", 2100, .7, ["2100", "2100", "0.7", "0.7"]]);
    await ouvrir();
    assert.equal((await etat()).ecrits, 0);
    ok("un admin, la première fois : ses choix d'avant deviennent ceux de tous, une seule fois");

    // Il change un réglage : seul ce réglage part ; le reste est gardé.
    const ecrit = await p.evaluate(() => {
        const l = document.querySelector('[data-agent="quetes"] [data-champ="effort"]');
        l.value = "max"; l.dispatchEvent(new Event("change", { bubbles: true }));
        const j = document.getElementById("mj-caracteres-range");
        j.value = "3000"; j.dispatchEvent(new Event("input", { bubbles: true })); j.dispatchEvent(new Event("change", { bubbles: true }));
        return window.__ecrits;
    });
    assert.deepEqual(ecrit, [{ chemin: "Reglages_IA/commun", data: { Agents: { quetes: { effort: "max" } } } }, { chemin: "Reglages_IA/commun", data: { Caracteres: 3000 } }]);
    await p.evaluate(() => window.__base());
    e = await etat();
    assert.deepEqual([e.quetes, e.plume.effort, e.narrateur.caracteres, e.jauges.slice(0, 2)], [{ modele: "mistral-5-nano", effort: "max" }, "high", 3000, ["3000", "3000"]]);
    ok("un choix s'enregistre aussitôt, sans toucher aux autres");

    // Un autre admin change un réglage : il arrive ici, sans recharger ; la fenêtre le montre.
    const recu = await p.evaluate(() => {
        window.__commun.Agents.recrue = { modele: "mistral-5-nano" }; window.__rendre();
        return [window.AGENTS_IA.lire("recrue").modele, document.querySelector('[data-agent="recrue"] [data-champ="modele"]').value];
    });
    assert.deepEqual(recu, ["mistral-5-nano", "mistral-5-nano"]);
    ok("un réglage changé ailleurs arrive en direct chez tout le monde");
    await wait(50);
});
console.log("\nTOUS LES CONTRÔLES PASSENT");
