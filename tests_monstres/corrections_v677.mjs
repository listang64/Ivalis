// v677 — « COMBAT EN COURS » DANS LE RÉCIT ; LE TYPE ET LA CLASSE DES MONSTRES ; LE MODÈLE ET L'EFFORT DE CHAQUE IA.
// Lancer : node tests_monstres/corrections_v677.mjs
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { testerEnPartie } from "./partie_simulee.mjs";

const racine = new URL("../", import.meta.url);
const lire = nom => readFileSync(new URL(nom, racine), "utf8");
const ok = l => console.log("  " + l.padEnd(90) + " OK");

function client(storage = {}) {
    const window = {}, requetes = [], depenses = [], delais = [];
    runInNewContext(lire("agents_ia.js") + lire("mistral_narrateur.js"), {
        window, Response, AbortSignal: { timeout: ms => (delais.push(ms), new AbortController().signal), any: AbortSignal.any.bind(AbortSignal) },
        localStorage: { getItem: k => storage[k] ?? null, setItem: (k, v) => { storage[k] = String(v); } },
        fetch: async (url, opts) => {
            if (opts.method === "GET") return Response.json({ id: url.split("/").pop() });
            requetes.push(JSON.parse(opts.body));
            return Response.json({ choices: [{ message: { content: "Bien." }, finish_reason: "stop" }], usage: { prompt_tokens: 10, completion_tokens: 5, total_tokens: 15 } });
        }
    });
    window.DEPENSES_IA = { noterAppoint: (...a) => depenses.push(a) };
    storage.ivalis_MISTRAL_API_KEY = "test";
    return { window, IA: window.AGENTS_IA, requetes, depenses, delais, storage };
}
const corps = { contents: [{ role: "user", parts: [{ text: "Bonjour" }] }], generationConfig: { maxOutputTokens: 400, temperature: .5 } };

// --- 1. Chaque appel du jeu passe par un agent réglable, et chaque agent réglable est utilisé.
{
    const { IA } = client();
    const agents = IA.GROUPES.flatMap(g => g.agents.map(a => ({ id: a[0], type: g.type })));
    assert.equal(new Set(agents.map(a => a.id)).size, agents.length);
    // (test_ia*.js : le comparateur de modèles de l'atelier, qui a son propre choix ; synthese_vocale.js n'appelle aucune IA)
    const fichiers = readdirSync(racine).filter(f => f.endsWith(".js") && !/^test_ia/.test(f) && f !== "agents_ia.js");
    const code = Object.fromEntries(fichiers.map(f => [f, lire(f)]));
    const tout = Object.values(code).join("\n");
    // Un agent est branché s'il est nommé dans un appel, ou donné en dernier à l'une des trois fonctions qui le relaient.
    for (const { id } of agents) assert.match(tout, new RegExp(`agent: "${id}"|AGENTS_IA\\.lire\\("${id}"\\)|(?:appelerMistral|appelJson|appelLite)\\([\\s\\S]{0,6000}?"${id}"(?:, \\d+)?\\)`), `l'agent ${id} n'est branché nulle part`);
    const connus = new Set(agents.map(a => a.id));
    for (const [f, s] of Object.entries(code)) {
        for (const [, id] of s.matchAll(/\bagent: "([^"]+)"/g)) assert(connus.has(id), `${f} : agent inconnu ${id}`);
        for (const [, id] of s.matchAll(/AGENTS_IA\.(?:lire|modelesImage)\("([^"]+)"\)/g)) assert(connus.has(id), `${f} : agent inconnu ${id}`);
        // Chaque appel de texte nomme son agent (directement, ou reçu de l'appelant).
        for (const m of s.matchAll(/window\.fetchMistral\(\s*"/g)) {
            let i = m.index + "window.fetchMistral".length, niveau = 0, fin = i;
            for (; fin < s.length; fin++) { if (s[fin] === "(") niveau++; else if (s[fin] === ")" && !--niveau) break; }
            assert.match(s.slice(i, fin), /\bagent\b/, `${f} : un appel sans agent, ${s.slice(m.index, m.index + 80)}`);
        }
        // Aucun modèle ni aucune qualité écrits en dur à côté d'un appel.
        if (f !== "depenses_ia.js") assert.doesNotMatch(s, /model(e)?: "(mistral|gpt-image)|"model", "|quality: "|"quality", "|thinkingConfig/, f);
        if (s.includes("api.openai.com/v1/images")) assert.match(s, /AGENTS_IA/, f);
    }
    assert.equal((tout.match(/api\.openai\.com\/v1\/images/g) || []).length > 0, true);
    ok(`${agents.length} IA réglables, chacune branchée ; aucun appel sans agent`);
}

// --- 2. Le modèle et l'effort choisis partent vraiment, pour cette IA seulement.
{
    const c = client();
    const textes = c.IA.GROUPES.filter(g => g.type === "texte").flatMap(g => g.agents.map(a => a[0]));
    for (const id of textes) assert.deepEqual({ ...c.IA.lire(id) }, { modele: "mistral-5-flash", effort: "low" }, id);
    ok("sans réglage : comme avant la v677 (Mistral 5 Flash, effort bas)");
    for (const id of textes) {
        const { IA, window, requetes, depenses } = client();
        IA.regler(id, { modele: "mistral-5-nano" }); IA.regler(id, { effort: "max" });
        for (const x of textes) {
            if (x === "plume") await window.MISTRAL_NARRATEUR.recrire("s", "p");
            else await window.fetchMistral("test", corps, { agent: x });
            const r = requetes.at(-1);
            assert.deepEqual([r.model, r.reasoning_effort], x === id ? ["mistral-5-nano", "max"] : ["mistral-5-flash", "low"], `${id} réglé, ${x} appelé`);
            assert.equal(depenses.at(-1)[1], r.model);
        }
    }
    ok("régler une IA change la sienne et aucune autre ; la dépense porte son modèle");
}
{
    const { IA, window, requetes, delais } = client();
    await window.fetchMistral("t", corps, { agent: "arbitre", delai: 20000 });
    assert.deepEqual([requetes[0].max_tokens, delais.at(-1)], [400, 20000]);
    IA.regler("arbitre", { effort: "high" });
    await window.fetchMistral("t", corps, { agent: "arbitre", delai: 20000 });
    assert.equal(requetes[1].max_tokens, undefined);
    assert(delais.at(-1) > 20000);
    ok("un effort élevé n'est coupé ni par le plafond de sortie, ni par le délai court");
}
{
    const { IA } = client({ ivalis_MJ_REFLEXION_MISTRAL: "high" });
    assert.deepEqual(["narrateur", "plume", "annonces", "combat-terrain", "arbitre"].map(id => IA.lire(id).effort), ["high", "high", "high", "high", "low"]);
    IA.regler("narrateur", { effort: "low" });
    assert.deepEqual([IA.lire("narrateur").effort, IA.lire("plume").effort], ["low", "high"]);
    assert.equal(client({ ivalis_MJ_REFLEXION_MISTRAL: "high", ivalis_PLUME_REFLEXION_MISTRAL: "max" }).IA.lire("plume").effort, "max");
    assert.deepEqual({ ...client({ ivalis_AGENTS_IA: '{"narrateur":{"modele":"inconnu","effort":"énorme"}}' }).IA.lire("narrateur") }, { modele: "mistral-5-flash", effort: "low" });
    ok("les anciens réglages du narrateur et de la plume sont repris ; un réglage inconnu est ignoré");
}
{
    const { IA } = client();
    assert.equal(IA.lire("image-carte").effort, "medium");
    assert.deepEqual(Array.from(IA.modelesImage("image-heros"), m => m.model), ["gpt-image-2", "gpt-image-1.5", "gpt-image-1"]);
    IA.regler("image-recit", { modele: "gpt-image-1.5", effort: "high" });
    assert.deepEqual(Array.from(IA.modelesImage("image-recit"), m => m.model), ["gpt-image-1.5", "gpt-image-2", "gpt-image-1"]);
    assert.deepEqual([IA.lire("image-recit").effort, IA.lire("image-pnj").effort], ["high", "low"]);
    assert.deepEqual([IA.tailleImage("gpt-image-2", "1024x1792"), IA.tailleImage("gpt-image-1", "1024x1792")], ["1024x1792", "1024x1536"]);
    ok("images : le modèle choisi d'abord, sa qualité, un format qu'il connaît");
}
{
    const window = { fetch() {}, addEventListener() {} };
    runInNewContext(lire("depenses_ia.js"), { window, localStorage: { getItem: () => null, setItem() {} }, document: { addEventListener() {}, getElementById: () => null }, console, setTimeout, clearTimeout, setInterval() {}, fetch: async () => { throw 0; } });
    const cout = m => window.coutGeminiUSD(m, { envoyes: 1e6, recus: 1e6, cache: 0, reflexion: 0 }, new Date());
    assert(Math.abs(cout("mistral-5-nano") - .405) < 1e-9 && Math.abs(cout("mistral-5-flash") - .81) < 1e-9);
    ok("les dépenses connaissent le tarif de Mistral 5 Nano");
}

// --- Le Narrateur (en flux, avec sa reprise) et l'arbitre des dés, tels qu'ils sont dans ia_master.js.
{
    const ia = lire("ia_master.js"), entre = (a, b) => ia.slice(ia.indexOf(a), ia.indexOf(b, ia.indexOf(a)));
    const source = (entre("const sansAccentPNJ =", "\n") + "\n" + entre("const CARACTERES_NARRATEUR_DEFAUT", "function formaterTexteMJ") + entre("const CARACS_ARBITRE = [", "// LE FILET DES MOTS")).replace(/^export /gm, "")
        + "\nwindow.essai = { genererReponseNarrateur, demanderArbitreDes };";
    const requetes = [], notes = [], window = { DEPENSES_IA: { noterNarrateur: (_, m) => notes.push(m) } };
    const storage = { ivalis_MISTRAL_API_KEY: "test", ivalis_AGENTS_IA: JSON.stringify({ narrateur: { modele: "mistral-5-nano", effort: "high" }, arbitre: { effort: "max" } }) };
    runInNewContext(lire("agents_ia.js") + lire("mistral_narrateur.js") + source, {
        window, console: { ...console, log() {}, warn() {} }, Response, AbortSignal, TextDecoder, db: {}, doc() {}, getDoc: async () => ({ exists: () => false }),
        PROMPT_NARRATEUR_LIVRE: "Le livre", CONSIGNES_NARRATEUR_TOUJOURS: "Toujours", sansBalises: t => t, setTimeout, clearTimeout,
        localStorage: { getItem: k => storage[k] ?? null, setItem() {} },
        fetch: async (_, opts) => {
            const c = JSON.parse(opts.body); requetes.push(c);
            if (!c.stream) return Response.json({ choices: [{ message: { tool_calls: [{ function: { name: "deciderJets", arguments: '{"jets":[{"heros":"Lyra","caracteristique":"FORCE","difficulte":"difficile","action":"soulever la herse"}]}' } }] } }] });
            const suite = requetes.length > 1;
            const d = [{ choices: [{ delta: { content: suite ? "du temple." : "Une flamme vacille près" }, finish_reason: suite ? "stop" : "length" }] }, { choices: [], usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 } }];
            return new Response(d.map(x => "data: " + JSON.stringify(x) + "\n\n").join("") + "data: [DONE]\n\n", { headers: { "content-type": "text/event-stream" } });
        }
    });
    const vus = [];
    assert.match(await window.essai.genererReponseNarrateur("contexte", "historique", 1, t => vus.push(t)), /^Une flamme vacille près ?du temple\.$/);
    assert.deepEqual(requetes.map(r => [r.model, r.reasoning_effort, r.stream]), Array(2).fill(["mistral-5-nano", "high", true]));
    assert(vus.length >= 2); assert.deepEqual(notes, ["mistral-5-nano", "mistral-5-nano"]);
    ok("le Narrateur écrit en flux, et reprend, avec le modèle et l'effort choisis");
    const jets = await window.essai.demanderArbitreDes({ narration: null, demandes: [], actions: [{ Auteur_ID: "H1", Auteur_Nom: "Lyra", Texte: "Je soulève la herse." }] }, [{ idPersonnage: "H1", prenom: "Lyra" }]);
    assert.deepEqual([jets.length, jets[0].caracteristique, jets[0].difficulte, requetes[2].model, requetes[2].reasoning_effort], [1, "FORCE", "difficile", "mistral-5-flash", "max"]);
    ok("l'arbitre des dés décide avec son propre réglage");
}

// --- 3. En jeu.
await testerEnPartie(async ({ p, wait, select }) => {
    p.setDefaultTimeout(6000);
    await p.evaluate(() => { localStorage.setItem("ID_JOUEUR_COURANT", "J1"); window.GRIMOIRE_MEMBRES.maj(); });
    await p.mouse.move(900, 10);
    await select("recit"); await wait(2500);
    await p.evaluate(() => {
        const d = window.PARTIE_DATA; d.Lieu_Actuel = "B-1"; d.Position_Groupe = { Region: 2, x: .4, y: .3 };
        window.appliquerVoyageDeLaPartie(d); window.livreRecitPartie(d);
        window.DECOUVERTES.appliquer([{ id: "L-V", data: { Etat: "visite", Region: 2, Nom_Connu: "Volcanisse", Batiments_Connus: [{ Id: "B-1", Nom: "La forge" }] } }]);
        window.livreRecitMessages([{ id: "a", Auteur_ID: "Narrateur", Est_Narration_IA: true, Texte: "Les braises rougeoient.", Timestamp: 1 }], { initial: true });
        window.GRIMOIRE_RECIT.allerAuRecit();
        window.__combat = 0; window.rejoindreCombatRP = () => { window.__combat++; };
    });
    await wait(1500);
    const premier = p.locator('#sous-menu-livre[data-section="recit"] .piste-frise button').first();
    const lieu = await premier.innerText();
    assert.match(lieu, /Volcanisse/i);
    for (const Etat of ["preparation", "en_cours"]) {
        await p.evaluate(Etat => window.livreRecitPartie({ ...window.PARTIE_DATA, Combat_RP: { Etat } }), Etat);
        await wait(300);
        assert.match(await premier.innerText(), /Combat en cours/i);
        assert.equal(await p.locator(".piste-frise").getByText("Volcanisse").count(), 0);
        assert.equal(await p.locator('.piste-frise [data-cle="combat"]').count(), 1);
        const [r, v, b] = (await premier.evaluate(e => getComputedStyle(e).color)).match(/\d+/g).map(Number);
        assert(r > 200 && v < 140 && b < 140, `rouge : ${r},${v},${b}`);
    }
    if (process.env.V677_CAPTURES) await p.screenshot({ path: process.env.V677_CAPTURES + "/recit.png" });
    await premier.click();
    assert.equal(await p.evaluate(() => window.__combat), 1);
    ok("récit : « Combat en cours », en rouge, à la place du lieu ; un clic y mène");
    await p.evaluate(() => window.livreRecitPartie({ ...window.PARTIE_DATA, Combat_RP: { Etat: "narration" } }));
    await wait(300);
    assert.equal(await premier.innerText(), lieu);
    ok("le combat terminé, le lieu revient");

    const fiches = await p.evaluate(() => {
        const m = { idPersonnage: "M1", prenom: "Gobelin", estMonstre: true, PV_Max: 30, PV_Actuels: 25, Fatigue_Max: 80 };
        window.PERSOS_PARTIE = [{ ...m, Palier: "Normal", Archetype: "DPS CAC" }, { ...m, idPersonnage: "M2", prenom: "Ogre", Palier: "Boss", Archetype: "TANK" }];
        window.FICHES_MONSTRES.ouvrir();
        const lire = () => document.querySelector(".corps-fiches-monstres").textContent.replace(/\s+/g, " ");
        const a = lire(); document.querySelector('[data-monstre="M2"]').click(); const b = lire();
        return [a, b];
    });
    assert.match(fiches[0], /Type ?Normal .*Classe ?DPS CAC/); assert.match(fiches[1], /Type ?Boss .*Classe ?TANK/);
    if (process.env.V677_CAPTURES) await p.screenshot({ path: process.env.V677_CAPTURES + "/fiche.png" });
    await p.evaluate(() => window.FICHES_MONSTRES.fermer());
    ok("fiche d'un monstre : son type et sa classe");

    // La fenêtre des réglages : chaque IA a sa ligne ; un choix s'enregistre et revient au rechargement de la fenêtre.
    const lignes = await p.evaluate(() => {
        const attendu = window.AGENTS_IA.GROUPES.flatMap(g => g.agents.map(a => a[0])), vus = [...document.querySelectorAll("#etape-ia-parametre [data-agent]")];
        const l = document.querySelector('[data-agent="rencontres"]'), [modele, effort] = l.querySelectorAll("select");
        modele.value = "mistral-5-nano"; modele.dispatchEvent(new Event("change", { bubbles: true }));
        effort.value = "high"; effort.dispatchEvent(new Event("change", { bubbles: true }));
        const apres = window.AGENTS_IA.lire("rencontres"), voisin = window.AGENTS_IA.lire("titres");
        window.AGENTS_IA.rendre();
        return { tous: vus.map(x => x.dataset.agent).join() === attendu.join() && vus.every(x => x.querySelectorAll("select").length === 2), apres, voisin,
                 revu: [...document.querySelectorAll('[data-agent="rencontres"] select')].map(s => s.value) };
    });
    assert(lignes.tous);
    assert.deepEqual(lignes.apres, { modele: "mistral-5-nano", effort: "high" });
    assert.deepEqual(lignes.voisin, { modele: "mistral-5-flash", effort: "low" });
    assert.deepEqual(lignes.revu, ["mistral-5-nano", "high"]);
    ok("la fenêtre : une ligne par IA, un modèle, un effort, enregistrés aussitôt");
});
console.log("\nTOUS LES CONTRÔLES PASSENT");
