import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { runInNewContext } from "node:vm";
import * as EX from "../exploration_pur.js";

const racine = new URL("../", import.meta.url);
const lire = nom => readFileSync(new URL(nom, racine), "utf8");

test("Les scripts du jeu ne contactent plus Gemini", () => {
    for (const nom of readdirSync(racine).filter(f => /\.(js|html)$/.test(f)))
        assert.doesNotMatch(lire(nom), /generativelanguage\.googleapis|fetchGemini|GEMINI_API_KEY/, nom);
});

test("Mistral reçoit le texte, la référence et les paramètres des outils", async () => {
    const window = {}, appels = [];
    const fetch = async (url, opts) => {
        appels.push({url, opts});
        return Response.json({ choices: [{ message: { content: null, tool_calls: [
            { function: { name: "deciderJets", arguments: '{"jets":["force"]}' } }
        ] } }] });
    };
    runInNewContext(lire("mistral_narrateur.js"), {
        window, fetch, Response, AbortSignal, localStorage: { getItem: k => k === "ivalis_MISTRAL_API_KEY" ? "test" : null }
    });
    const res = await window.fetchMistral("arbitre", {
        contents: [{ parts: [{ text: "Examiner" }, { inline_data: { mime_type: "image/png", data: "YWJj" } }] }],
        tools: [{ functionDeclarations: [{ name: "deciderJets", parameters: { type: "OBJECT", properties: {
            jets: { type: "ARRAY", items: { type: "STRING" } }
        } } }] }],
        toolConfig: { functionCallingConfig: { mode: "ANY" } }
    });
    assert.equal(appels.length, 1);
    const {url, opts} = appels[0], corps = JSON.parse(opts.body);
    assert.equal(url, "https://api.mistral.ai/v1/chat/completions");
    assert.equal(opts.headers.Authorization, "Bearer test");
    assert.equal(corps.model, "mistral-5-flash");
    assert.equal(corps.messages[0].content[1].image_url, "data:image/png;base64,YWJj");
    assert.equal(corps.tools[0].function.parameters.properties.jets.items.type, "string");
    assert.equal(corps.tool_choice, "any");
    assert.deepEqual((await res.json()).candidates[0].content.parts[0].functionCall.args, { jets: ["force"] });
});

function partie() {
    const data = {}, appels = [], voyages = [];
    const window = {
        ID_PARTIE_COURANTE: "P1", PARTIE_DATA: data, addEventListener() {},
        votantsVoyageGroupe: () => [{ id: "A" }, { id: "B" }],
        positionGroupe: () => ({ Region: 2, x: .4, y: .3 }),
        genererCheminVoyage: (_, a, b) => ({ trace: [a,b], aspect: 1.6, longueur: .30 }),
        joursDeMarcheVoyage: () => 5,
        fetchMistral: async (_, corps) => {
            appels.push(JSON.parse(corps));
            return Response.json({ candidates: [{ content: { parts: [{ text: '{"action":"aucun"}' }] } }] });
        },
        proposerVoyageGroupe: async v => {
            assert.equal(v.accord, data.Depart_Recit.Id);
            voyages.push(v);
            delete data.Depart_Recit;
            return {demarre:true};
        }
    };
    const ctx = {
        window, crypto, console, EX, setInterval() {}, db: {}, doc() {}, deleteField: () => null,
        localStorage: { getItem: () => ctx.joueur },
        runTransaction: async (_, agir) => agir({
            get: () => ({ data: () => structuredClone(data) }), update: (_, d) => Object.assign(data, d)
        })
    };
    runInNewContext(lire("voyage_rp.js").replace(/^import .*$/gm,"").replace(/^export /gm,""),ctx);
    return { data, appels, voyages, voter: (joueur, messages, id) => {
        ctx.joueur = joueur;
        return window.VOYAGE_RP.voterDepart(messages, null, id);
    }};
}

test("Le dernier accord suffit pour partir vers l’est, même si le narrateur a répondu", async () => {
    const {data, appels, voyages, voter} = partie();
    const messages = [{ Auteur_ID: "A", Texte: "Nous partons vers l’est." },
        { Est_Narration_IA: true, Texte: "Le soleil se couche à l’ouest." }];
    assert.ok((await voter("A", messages)).vote);
    const id = data.Depart_Recit.Id;
    await voter("A", messages, id);
    assert.equal(appels.length, 0);
    assert.ok((await voter("B", messages, id)).demarre);
    await voter("B", messages, id);
    assert.equal(appels.length, 1);
    assert.doesNotMatch(appels[0].contents[0].parts[0].text, /ouest/);
    assert.equal(voyages.length, 1);
    assert.ok(voyages[0].arrivee.x > voyages[0].depart.x);
});

test("Sans destination, le vote se libère et aucun trajet ne démarre", async () => {
    const {data, voyages, voter} = partie();
    await voter("A", []);
    assert.ok((await voter("B", [], data.Depart_Recit.Id)).refus);
    assert.equal(data.Depart_Recit, null);
    assert.equal(voyages.length, 0);
});
