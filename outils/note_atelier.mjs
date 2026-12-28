// PUBLIER LA NOTE DE VERSION DANS IVALIS ATELIER (AGENTS.md, « Patch note »). Aucune IA, aucun paquet à installer.
//   node outils/note_atelier.mjs note.json            { "title": "…", "changes": ["…"] }
//   node outils/note_atelier.mjs note.json --essai    montre la note sans la publier
//
// La version vient de version.json, la date est celle du jour. Une note publiée ne se corrige plus : la relire avant.
// La clé n'est jamais ici : le proxy de l'environnement l'ajoute à la requête.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

const MCP = "https://ivalis-atelier-mcp.listang8864.workers.dev/api/mcp";
const arreter = message => { console.error(message); process.exit(1); };
function appeler(name, args) {
    const corps = JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } });
    const brut = execFileSync("curl", ["-sS", "-m", "30", "-X", "POST", "-H", "content-type: application/json",
        "-H", "accept: application/json, text/event-stream", "--data-binary", "@-", MCP], { input: corps, encoding: "utf8" });
    let r;
    try { r = JSON.parse(brut); } catch { arreter(`${name} : réponse illisible.\n${brut.slice(0, 400)}`); }
    if (r.error || r.result.isError) arreter(`${name} : ${JSON.stringify(r.error || r.result.content).slice(0, 400)}`);
    return r.result.structuredContent;
}

const { title, changes } = JSON.parse(readFileSync(process.argv[2], "utf8"));
if (!title || !Array.isArray(changes) || !changes.length || !changes.every(c => typeof c === "string" && c)) arreter("Il faut un titre et une liste de phrases.");
const { version } = JSON.parse(readFileSync(new URL("../version.json", import.meta.url), "utf8"));
const note = { version, date: new Date().toISOString().slice(0, 10), title, changes };
const publiee = () => appeler("list_patch_notes", {}).items.filter(n => n.version === version);

if (publiee().length) arreter(`La note ${version} existe déjà : rien n'est publié.`);
if (process.argv.includes("--essai")) { console.log(JSON.stringify(note, null, 2)); process.exit(0); }
for (const branche of ["dev", "main"]) {
    execFileSync("git", ["fetch", "-q", "origin", branche]);
    const enLigne = JSON.parse(execFileSync("git", ["show", "FETCH_HEAD:version.json"], { encoding: "utf8" })).version;
    if (enLigne !== version) arreter(`${branche} est en version ${enLigne}, pas ${version} : livrer d'abord.`);
}
appeler("publish_patch_note", note);
const relue = publiee();
if (relue.length !== 1 || relue[0].title !== title) arreter(`Relecture inattendue : ${JSON.stringify(relue)}`);
console.log(`Note ${version} publiée et relue : ${title}`);
