// v679 — L'IA « SCÈNE D'UNE TECHNIQUE » EST RETIRÉE. Le dessin d'une technique, s'il est demandé, part sans elle.
// Lancer : node tests_monstres/corrections_v679.mjs
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const lire = nom => readFileSync(new URL("../" + nom, import.meta.url), "utf8");
const ok = l => console.log("  " + l.padEnd(90) + " OK");

assert.doesNotMatch(lire("agents_ia.js"), /competence-scene/);
ok("elle n'est plus dans les réglages des IA");

const docs = {
    "Personnages/P1": { race: "Elfe", genre: "Femme" },
    "Personnages/P1/Competences/C1": { Nom: "Fendoir", Arme: "Magie", Effets_Compiles: [{ nom: "Attaque lourde", desc: "" }], Recit_RP: "Je fends le sol" }
};
const memoire = { ivalis_illustrations_en_attente: JSON.stringify([{ idPerso: "P1", idComp: "C1", nom: "Fendoir" }]) };
const envois = [], textes = [];
const window = {
    illustrationCartesActive: () => true, clesApiIvalis: () => ({ openai: "o", mistral: "m" }),
    persoDocVersFront: (id, d) => d, objetsEquipes: () => [], instructionStyleIvalis: async () => "STYLE-TEST",
    fetchMistral: (...a) => { textes.push(a); throw new Error("aucune IA de texte"); },
    AGENTS_IA: { lire: () => ({ effort: "low" }), modelesImage: () => [{ model: "image" }] }
};
const source = lire("illustration_competence.js").replace(/^import .*$/gm, "");
new Function("window", "globalThis", "localStorage", "setTimeout", "fetch", "db", "doc", "getDoc", "updateDoc", "console", source)(
    window, { IMAGES: { pret: () => true } },
    { getItem: k => memoire[k] ?? null, setItem: (k, v) => { memoire[k] = v; }, removeItem: k => { delete memoire[k]; } },
    () => 0, async (url, o) => { envois.push(JSON.parse(o.body)); return new Response("refus", { status: 400 }); },
    {}, (_, ...c) => c.join("/"), async c => ({ exists: () => !!docs[c], data: () => docs[c] }), async () => {},
    { ...console, log() {}, error() {} });
window.illustrationCartesActive = () => true;
await window.ILLUSTRATION.traiterFile();
assert.equal(textes.length, 0);
assert.equal(envois.length, 1);
for (const attendu of [/STYLE-TEST/, /"Fendoir"/, /Elfe Femme/, /Attaque lourde/, /Je fends le sol/]) assert.match(envois[0].prompt, attendu);
ok("le dessin part sans IA de texte : technique, effets, récit, héros et style du jeu");
