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
    runInNewContext(lire("agents_ia.js") + lire("mistral_narrateur.js"), {
        window, fetch, Response, AbortSignal, localStorage: { getItem: k => k === "ivalis_MISTRAL_API_KEY" ? "test" : null }
    });
    const res = await window.fetchMistral("arbitre", {
        contents: [{ parts: [{ text: "Examiner" }, { inline_data: { mime_type: "image/png", data: "YWJj" } }] }],
        tools: [{ functionDeclarations: [{ name: "deciderJets", parameters: { type: "OBJECT", properties: {
            jets: { type: "ARRAY", items: { type: "STRING" } }
        } } }] }],
        toolConfig: { functionCallingConfig: { mode: "ANY" } }
    }, { agent: "arbitre" });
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

function partie(reponse = { action: "aucun" }) {
    const data = {}, appels = [], voyages = [];
    const window = {
        ID_PARTIE_COURANTE: "P1", PARTIE_DATA: data, addEventListener() {},
        votantsVoyageGroupe: () => [{ id: "A" }, { id: "B" }],
        positionGroupe: () => ({ Region: 2, x: .4, y: .3 }),
        genererCheminVoyage: (_, a, b) => ({ trace: [a,b], aspect: 1.6, longueur: .30 }),
        joursDeMarcheVoyage: () => 5,
        fetchMistral: async (_, corps) => {
            appels.push(JSON.parse(corps));
            if (reponse instanceof Error) throw reponse;
            if (typeof reponse === "function") reponse = reponse(data);
            return Response.json({ candidates: [{ content: { parts: [{ text: JSON.stringify(reponse) }] } }] });
        },
        proposerVoyageGroupe: async v => {
            assert.equal(v.accord, data.Depart_Recit.Id);
            voyages.push(v);
            delete data.Depart_Recit;
            return {demarre:true};
        }
    };
    const ctx = {
        window, crypto, console, EX, AbortSignal, setInterval() {}, db: {}, doc() {}, deleteField: () => null,
        localStorage: { getItem: () => ctx.joueur },
        runTransaction: async (_, agir) => agir({
            get: () => ({ data: () => structuredClone(data) }), update: (_, d) => Object.assign(data, d)
        })
    };
    runInNewContext(lire("voyage_rp.js").replace(/^import .*$/gm,"").replace(/^export /gm,""),ctx);
    return { data, appels, voyages, voter: (joueur, messages, id, destination) => {
        ctx.joueur = joueur;
        return window.VOYAGE_RP.voterDepart(messages, destination, id);
    }};
}

test("Le dernier accord suffit pour partir vers l’est, même si le narrateur a répondu", async () => {
    const {data, appels, voyages, voter} = partie({ action: "aller", direction: "est" });
    const messages = [{ Auteur_ID: "A", Texte: "Nous partons vers l’est." },
        { Est_Narration_IA: true, Texte: "Le soleil se couche à l’ouest." }];
    assert.ok((await voter("A", messages)).vote);
    const id = data.Depart_Recit.Id;
    await voter("A", messages, id);
    assert.equal(appels.length, 0);
    assert.ok((await voter("B", messages, id)).demarre);
    await voter("B", messages, id);
    assert.equal(appels.length, 1);
    const extrait = JSON.parse(appels[0].contents[0].parts[0].text);
    assert.match(extrait.suiteDuNarrateur, /ouest/);
    assert.match(extrait.joueurs[0].rp, /vers l’est/);
    assert.equal(voyages.length, 1);
    assert.ok(voyages[0].arrivee.x > voyages[0].depart.x);
});

test("Sans destination, le vote se libère et aucun trajet ne démarre", async () => {
    const {data, voyages, voter} = partie();
    await voter("A", []);
    assert.ok((await voter("B", [], data.Depart_Recit.Id)).refus);
    assert.equal(data.Depart_Recit, null);
    assert.ok(data.Depart_Refuse);
    assert.equal(voyages.length, 0);
});

test("Ni une direction ni un autre poste ne peuvent contourner le refus du départ", async () => {
    const { data, voyages, voter, appels } = partie();
    const messages = [
        { Est_Narration_IA: true, Texte: "Vous êtes prisonniers." },
        { Auteur_ID: "A", Texte: "Nous partons vers l’est." },
        { Est_Narration_IA: true, Texte: "Les gardes vous bloquent le passage." }
    ];
    await voter("A", messages);
    const id = data.Depart_Recit.Id;
    const r = await voter("B", messages, id);
    assert.equal(r.refus, "Vous ne pouvez pas partir pour le moment.");
    const extrait = JSON.parse(appels[0].contents[0].parts[0].text);
    assert.match(extrait.contexte[0], /prisonniers/);
    assert.match(extrait.suiteDuNarrateur, /gardes/);
    assert.equal(data.Depart_Refuse, id);
    assert.equal((await voter("A", messages)).refus, r.refus);
    assert.equal((await voter("B", [], null, {mode:"aller", nom:"Arcaï"})).refus, r.refus);
    assert.equal(appels.length, 1);
    assert.equal(voyages.length, 0);
});

test("Une ancienne intention et le seul récit du narrateur ne suffisent pas", async () => {
    const { data, voter, appels } = partie({ action: "aller", direction: "est" });
    const scene = [{ Auteur_ID: "A", Texte: "Nous partons au nord." },
        { Est_Narration_IA: true, Texte: "Vous arrivez." },
        { Est_Narration_IA: true, Texte: "Une route s’ouvre à l’est." },
        { Auteur_ID: "A", Texte: "🎲 Jet de force" }];
    await voter("A", scene);
    await voter("B", scene, data.Depart_Recit.Id);
    assert.ok(data.Depart_Refuse);
    assert.equal(appels.length, 0);
});

test("Une erreur technique rend le vote disponible pour réessayer", async () => {
    const { data, voter } = partie(new Error("réseau indisponible"));
    const scene = [{ Auteur_ID: "A", Texte: "Nous partons au nord." }];
    await voter("A", scene);
    const r = await voter("B", scene, data.Depart_Recit.Id);
    assert.match(r.refus, /réessaie/);
    assert.equal(data.Depart_Refuse, undefined);
    assert.ok((await voter("A", scene)).vote);
});

function plume(repondre, niveau = "high") {
    const requetes = [], tokens = [], depenses = [];
    const window = {
        ajouterTokens: n => tokens.push(n),
        DEPENSES_IA: { noterAppoint: (...args) => depenses.push(args) }
    };
    const storage = { ivalis_MISTRAL_API_KEY: "test" };
    runInNewContext(lire("agents_ia.js") + lire("mistral_narrateur.js"), {
        window, document: { getElementById: () => null }, Response, AbortSignal, localStorage: { getItem: nom => storage[nom], setItem: (nom,v) => { storage[nom] = v; } },
        fetch: async (_, opts) => {
            requetes.push(JSON.parse(opts.body));
            return repondre(requetes.length);
        }
    });
    window.AGENTS_IA.appliquer({ Agents: { plume: { effort: niveau } } });
    const ecrire = signal => window.MISTRAL_NARRATEUR.recrire("Le livre", "Dire bonjour", signal);
    return { requetes, tokens, depenses, ecrire, ia: window.AGENTS_IA };
}

const prose = () => Response.json({
    choices: [{ message: { content: [{ type: "thinking", thinking: "privé" }, { type: "text", text: "Elle salue." }] }, finish_reason: "stop" }],
    usage: { total_tokens: 100 }
});

test("Dire seul utilise le niveau choisi sans imposer de température ou de plafond", async () => {
    for (const niveau of ["low", "high", "max"]) {
        const { ecrire, requetes } = plume(prose, niveau);
        assert.equal(await ecrire(), "Elle salue.");
        assert.deepEqual(requetes, [{
            model: "mistral-5-flash", reasoning_effort: niveau,
            messages: [{ role: "system", content: "Le livre" }, { role: "user", content: "Dire bonjour" }]
        }]);
    }
});

test("Un refus 400 autorise une seule reprise de la plume, avec un seul décompte", async () => {
    const { ecrire, requetes, tokens, depenses } = plume(n => n === 1 ? new Response("", {status:400}) : prose());
    assert.equal(await ecrire(), "Elle salue.");
    assert.equal(requetes.length, 2);
    assert.deepEqual(requetes[1], { model: requetes[0].model, messages: requetes[0].messages });
    assert.deepEqual(tokens, [100]);
    assert.equal(depenses.length, 1);
    assert.equal(depenses[0][0], "plume");
    const refus = plume(() => Response.json({message:"Invalid request"}, {status:400}));
    await assert.rejects(refus.ecrire(), /400.*brouillon/);
    assert.equal(refus.requetes.length, 2);
});

test("La plume ne rejoue ni un refus de contenu, ni une erreur réseau ou de clé, ni une annulation", async () => {
    for (const [reponse, attendu] of [
        [() => Response.json({message:"context_length_exceeded: privé"}, {status:400}), /trop longs/],
        [() => Response.json({message:"content_policy: privé"}, {status:400}), /contenu refusé/],
        [() => new Response("", {status:401}), /401/],
        [() => new Response("", {status:429}), /429/],
        [() => { throw Error("privé"); }, /Connexion/]
    ]) {
        const { ecrire, requetes } = plume(reponse);
        await assert.rejects(ecrire(), e => attendu.test(e.message) && !e.message.includes("privé"));
        assert.equal(requetes.length, 1);
    }
    const controle = new AbortController();
    const annulee = plume(() => {
        controle.abort();
        return new Response("", {status:400});
    });
    await assert.rejects(annulee.ecrire(controle.signal), { name:"AbortError" });
    assert.equal(annulee.requetes.length, 1);
});

test("Les paroles et actions ont leur propre niveau de réflexion", async () => {
    const { ia, ecrire, requetes } = plume(prose, "high");
    assert.deepEqual([ia.lire("plume").effort, ia.lire("narrateur").effort], ["high", "low"]);
    ia.appliquer({ Agents: { plume: { effort: "max" } } });
    await ecrire();
    assert.equal(requetes[0].reasoning_effort, "max");
    assert.equal(ia.lire("narrateur").effort, "low");
});

const destination = { source: "lieux", mode: "aller", nom: "Arcaï", cibleId: "L-ARCAI" };
test("Y aller vérifie la liberté du groupe avant tout vote et partage le refus", async () => {
    const { data, voter, appels, voyages } = partie({ libre: false });
    const scene = [{ Est_Narration_IA: true, Texte: "Vous êtes retenus dans le cachot." }];
    const r = await voter("A", scene, null, destination);
    assert.equal(r.refus, "Vous ne pouvez pas partir pour le moment.");
    assert.ok(data.Depart_Refuse);
    assert.equal(data.Depart_Recit, undefined);
    assert.equal((await voter("B", scene, null, destination)).refus, r.refus);
    assert.equal(appels.length, 1);
    assert.match(appels[0].contents[0].parts[0].text, /cachot/);
    assert.equal(voyages.length, 0);
});

test("Y aller ouvre le vote sans exiger d'intention écrite", async () => {
    const { data, voter, appels } = partie({ libre: true });
    const r = await voter("A", [], null, destination);
    assert.ok(r.vote);
    assert.equal(data.Depart_Recit.Destination.cibleId, destination.cibleId);
    assert.equal(appels.length, 1);
});

test("Y aller ne verrouille rien sur panne, verdict invalide ou tour remplacé", async () => {
    for (const reponse of [new Error("hors ligne"), { libre: "false" },
        data => { data.Dernier_Tour_Recit = "autre"; return { libre: false }; }]) {
        const { data, voter } = partie(reponse);
        assert.ok((await voter("A", [], null, destination)).refus);
        assert.equal(data.Depart_Recit, undefined);
        assert.equal(data.Depart_Refuse, undefined);
    }
});

test("Y aller vers le camp demande la même vérification avant le vote", async () => {
    const retour = { source: "lieux", mode: "retour_camp", nom: "le camp" };
    for (const libre of [true, false]) {
        const { data, voter, appels, voyages } = partie({ libre });
        const r = await voter("A", [], null, retour);
        assert.equal(appels.length, 1);
        assert.equal(!!r.vote, libre);
        assert.equal(!!data.Depart_Refuse, !libre);
        assert.equal(data.Depart_Recit?.Destination.mode, libre ? "retour_camp" : undefined);
        assert.equal(voyages.length, 0);
    }
});
