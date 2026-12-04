// =========================================================================
//  IVALIS — L'EXPORT ANONYMISÉ DE LA BASE, DEPUIS LE JEU (v540)
// =========================================================================
//  Nico : « fais-moi cet export directement dans mon jeu, dans paramètres,
//  que je n'aie rien à installer ».
//
//  Paramètres › L'atelier › « Exporter la base (anonymisée) » : chargé à la
//  demande (grimoire_parametres.js), jamais pendant une partie normale. Lit
//  les collections du monde avec la connexion du joueur (un admin : il faut
//  pouvoir lire Comptes pour bien anonymiser) et télécharge un ZIP : un JSON
//  par collection, SCHEMA_FIRESTORE.md, STATISTIQUES_FIRESTORE.json.
//
//  LECTURE SEULE : ce fichier n'importe du SDK que des fonctions de lecture ;
//  le travail est fait par outils/export-firestore/lib/navigateur.mjs (le même
//  code que l'outil Windows).
// =========================================================================
import { db } from "./firebase-config.js?v=2";
import { collection, query, orderBy, limit, startAfter, getDocs, documentId }
    from "https://www.gstatic.com/firebasejs/9.23.0/firebase-firestore.js";
import { exporterDepuisLeJeu } from "./outils/export-firestore/lib/navigateur.mjs?v=1";

// Le code du jeu (les scripts de la page et ce qu'ils importent), pour repérer les
// champs que plus rien ne lit.
async function codeDuJeu() {
    const vus = new Set(), lus = [];
    const ajouter = (src, base) => {
        try {
            const u = new URL(src, base);
            if (u.origin !== location.origin || !/\.js$/.test(u.pathname)) return null;
            const cle = u.pathname;
            if (vus.has(cle)) return null;
            vus.add(cle);
            return u.href;
        } catch (e) { return null; }
    };
    let file = [...document.querySelectorAll("script[src]")].map(s => ajouter(s.getAttribute("src"), location.href)).filter(Boolean);
    while (file.length) {
        const lot = await Promise.all(file.map(async (u) => {
            try { const r = await fetch(u, { cache: "force-cache" }); return r.ok ? { u, texte: await r.text() } : null; }
            catch (e) { return null; }
        }));
        file = [];
        for (const f of lot.filter(Boolean)) {
            lus.push({ nom: new URL(f.u).pathname.split("/").pop(), texte: f.texte });
            for (const m of f.texte.matchAll(/(?:from\s*|import\s*\(\s*)["'](\.{1,2}\/[^"']+)["']/g)) {
                const u = ajouter(m[1], f.u);
                if (u) file.push(u);
            }
        }
    }
    return lus;
}

function telecharger(octets, nom) {
    const url = URL.createObjectURL(new Blob([octets], { type: "application/zip" }));
    const a = document.createElement("a");
    a.href = url; a.download = nom; a.style.display = "none";
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { a.remove(); URL.revokeObjectURL(url); }, 60000);
}

// Les noms des joueurs d'avant les comptes (comptes.js), à masquer partout. Importé à
// l'adresse exacte de la page : le module déjà chargé, sans le relancer.
async function nomsDesJoueurs() {
    try {
        const s = document.querySelector('script[src^="comptes.js"]');
        const m = s ? await import(new URL(s.getAttribute("src"), location.href).href) : null;
        return m && m.ANCIENS_JOUEURS ? Object.values(m.ANCIENS_JOUEURS).map(j => j.nom) : [];
    } catch (e) { return []; }
}

// `limite` : au plus ce nombre de documents par collection (null : tout).
// `journal(texte)` : où raconter l'avancée. Rend { stats, nom, octets, telecharger() }.
export async function lancer({ limite = null, journal = () => {} } = {}) {
    journal("Lecture du code du jeu…");
    const fichiersCode = await codeDuJeu();
    const r = await exporterDepuisLeJeu({
        db, F: { collection, query, orderBy, limit, startAfter, getDocs, documentId },
        projet: (db.app && db.app.options && db.app.options.projectId) || "",
        limite, nomsEnPlus: await nomsDesJoueurs(), fichiersCode, journal
    });
    telecharger(r.zip, r.nom);
    journal(`Prêt : ${r.nom} (${Math.ceil(r.zip.length / 1024)} Ko).`);
    // (Sur iPad, un téléchargement lancé sans geste peut être retenu : la page offre un bouton.)
    return { stats: r.stats, nom: r.nom, octets: r.zip.length, telecharger: () => telecharger(r.zip, r.nom) };
}
