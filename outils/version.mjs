// MONTER LA VERSION DU JEU (CLAUDE.md, « Livraison »). Aucune IA, aucun paquet à installer.
//   git fetch origin dev && node outils/version.mjs
//
// Compare le dossier à origin/dev, puis écrit : version.json, window.VERSION_IVALIS (trace_combat.js) et le ?v=
// de chaque fichier .js ou .css touché, partout où il est demandé (index.html, imports des modules). Un module dont
// un import change de numéro est touché à son tour. Chaque numéro vaut celui d'origin/dev + 1 : le relancer après
// d'autres changements ne compte pas deux fois. Un fichier nouveau garde le numéro qu'on lui a donné.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

process.chdir(fileURLToPath(new URL("..", import.meta.url)));
const BASE = "origin/dev";
const git = (...args) => execFileSync("git", args, { encoding: "utf8", maxBuffer: 1e8 });
const lignes = t => t.split("\n").filter(Boolean);
const lire = f => readFileSync(f, "utf8");
const ecrire = (f, avant, apres) => { if (apres !== avant) writeFileSync(f, apres); return apres !== avant; };

const version = JSON.parse(git("show", `${BASE}:version.json`)).version + 1;
writeFileSync("version.json", `{ "version": ${version} }\n`);
const trace = lire("trace_combat.js");
ecrire("trace_combat.js", trace, trace.replace(/(window\.VERSION_IVALIS = )\d+/, `$1${version}`));

// Les fichiers du jeu : à la racine.
const duJeu = f => /^[^/]+\.(js|css)$/.test(f);
const fichiers = [...new Set(lignes(git("ls-files") + git("ls-files", "--others", "--exclude-standard")))].filter(f => /^[^/]+\.(js|css|html)$/.test(f) && existsSync(f));
const aFaire = [...new Set(lignes(git("diff", "--name-only", "--diff-filter=d", BASE) + git("ls-files", "--others", "--exclude-standard")))].filter(duJeu);
const demande = f => new RegExp(`(?<![\\w-])(${f.replaceAll(".", "\\.")}\\?v=)(\\d+)`, "g");
const avant = lignes(git("grep", "-hoE", "[A-Za-z0-9_-]+\\.(js|css)\\?v=[0-9]+", BASE, "--", "*.html", "*.js", "*.css"));
const numeros = {};
for (const x of avant) { const [f, n] = x.split("?v="); numeros[f] = Math.max(numeros[f] || 0, Number(n)); }

for (const f of aFaire) {
    if (!numeros[f]) { console.log(`  ${f} : nouveau, ou jamais demandé avec un numéro`); continue; }
    for (const g of fichiers) {
        const texte = lire(g);
        if (ecrire(g, texte, texte.replace(demande(f), `$1${numeros[f] + 1}`)) && duJeu(g) && !aFaire.includes(g)) aFaire.push(g);
    }
    console.log(`  ${f} : ${numeros[f]} -> ${numeros[f] + 1}`);
}
console.log(`Version ${version}. À vérifier : node tests_monstres/versions_modules.mjs`);
