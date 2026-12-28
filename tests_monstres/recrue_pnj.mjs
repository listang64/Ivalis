// Exécute les modules du jeu avec Firestore et les fournisseurs d’images en mémoire.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import * as CP from "../camp_pur.js";
import * as P from "../social_pur.js";

function simulation() {
    const trace = [], prompts = [];
    const docs = {
        "Systeme_Parties/p": { Camp: { Membres: {} } },
        "Monde_Races/1": { Nom: "Les Ondaris", Descriptif_Physique: "Branchies de nacre" },
        "Monde_Races/2": { Nom: "Les Vargens", Descriptif_Physique: "Fourrure blanche" }
    };
    const lire = id => ({ id: id.split("/").pop(), exists: () => !!docs[id], data: () => structuredClone(docs[id]) });
    const set = (id, d, opts) => { docs[id] = opts?.merge ? { ...docs[id], ...structuredClone(d) } : structuredClone(d); };
    const update = (id, d) => Object.assign(docs[id], structuredClone(d));
    const chemin = (_, ...ids) => ids.join("/");
    const window = {
        ID_PARTIE_COURANTE: "p", DONNEES_RACES: [{nom: "Ondari"}],
        CAMP: { lire: () => docs["Systeme_Parties/p"].Camp },
        PERSOS_JOUEURS_PARTIE: [{ idPersonnage: "A", prenom: "Lyra" }, { idPersonnage: "B", prenom: "Niko" },
            { idPersonnage: "C", prenom: "Ara", librePourTous: true }],
        IMAGES: { pret: () => true, deposerRetouchee: async () => { trace.push("depot"); return { url: "img:pnj" }; } },
        cleMistral: () => true,
        fetchMistral: async (service, corps) => {
            trace.push(service);
            if (service === "missions") prompts.push(corps);
            const text = JSON.stringify({ nom: "Neria", occupation: "marin", physique: "Fourrure blanche" });
            return Response.json({ candidates: [{content: {parts: [{text}]}}] });
        }
    };
    const ctx = {
        window, CP, P, db: {}, doc: chemin, collection: chemin, query: col => col, where() {},
        getDoc: lire, getDocs: col => Object.keys(docs).filter(k => k.startsWith(col + "/")).map(lire),
        writeBatch: () => ({ set, commit() {} }), runTransaction: (_, fn) => fn({ get: lire, set, update }),
        IMAGES: window.IMAGES, localStorage: { getItem: () => "on" },
        fetch: async (_, opts) => {
            trace.push("portrait");
            prompts.push(JSON.parse(opts.body).prompt);
            return Response.json({data:[{url:"image-test"}]});
        }
    };
    for (const fichier of ["agents_ia", "ia_master", "social", "recrutement", "objets", "loot", "objets_ia"]) {
        const code = readFileSync(new URL("../" + fichier + ".js", import.meta.url), "utf8");
        runInNewContext(code.replace(/^import .*$/gm, "").replace(/^export /gm, ""), {...ctx}, {filename:fichier});
    }
    return {window, docs, trace, prompts};
}

test("La recrue reprend une seule race et rencontre les héros après le dépôt du portrait", async () => {
    const {window, docs, trace, prompts} = simulation();
    const {id} = await window.RECRUTEMENT.recruterPnjDev(() => .1);
    assert.deepEqual(trace, ["missions","portrait","depot","social"]);
    for (const texte of prompts) {
        assert.match(texte, /Branchies de nacre/);
        assert.doesNotMatch(texte, /Fourrure blanche|PRIORITAIRE SUR L'ANATOMIE/);
    }
    assert.equal(docs["Monde_PNJ/"+id].Anatomie_Race, "Branchies de nacre");
    assert.equal(docs["Systeme_Parties/p/Ames/"+id].type, "pnj");
    for (const hero of ["A","B"]) {
        for (const [de, vers] of [[id,hero],[hero,id]]) {
            const lien = docs["Systeme_Parties/p/Liens/"+P.cleLien(de,vers)];
            assert.equal(lien.de, de);
            assert.equal(lien.vers, vers);
        }
    }
    assert.ok(!docs["Systeme_Parties/p/Ames/C"]);
});

test("Un échec du portrait ne laisse pas de PNJ incomplet dans le camp", async () => {
    const {window, docs, trace} = simulation();
    window.portraitPnjFaconAvatar = async () => "";
    const r = await window.RECRUTEMENT.recruterPnjDev();
    assert.ok(r.refus);
    assert.deepEqual(trace, ["missions"]);
    assert.equal(Object.keys(docs).length,3);
});

for (const arme of ["Arc court","Bagues Soins","Dague","Bouclier lourd"]) {
    test("Équipement initial unique, sans image – " + arme, async () => {
        const {window, docs, trace} = simulation();
        const id = "PNJ_1";
        const d = docs["Personnages/"+id] = CP.ficheIncarnee(id,{Nom_PNJ:"Neria"},{partie:"p"});
        const depart = window.equipementDeDepart(arme,"Armure lourde");
        assert.equal(await window.RECRUTEMENT.equiperRecrue(id, depart),"");
        assert.equal(d.Equip_Armure.type, "Armure lourde");
        assert.equal(d.Equip_Armure.prerequis, 0);
        const mains = [d.Equip_Main_Droite, d.Equip_Main_Gauche];
        assert.equal(mains[arme==="Bagues Soins" ? 1 : 0].uid, depart.arme.uid);
        if (arme === "Arc court") assert.equal(mains[1].uid, mains[0].uid);
        if (arme === "Bouclier lourd") assert.equal(mains[1].uid, depart.bouclier.uid);
        const pieces = [...mains, d.Equip_Armure].filter(Boolean);
        assert.ok(pieces.every(o => o.sansIllustration && !o.image && o.bonus));
        assert.equal(await window.illustrerLesObjets(pieces),0);
        assert.ok(await window.RECRUTEMENT.equiperRecrue(id, depart));
        assert.deepEqual(trace,[]);
    });
}

test("La première classe d’une recrue est définitive pour tous les joueurs", async () => {
    const {window, docs} = simulation();
    docs["Systeme_Parties/p"].Camp.Membres.C = {Type:"invite", Nom:"Ara"};
    docs["Monde_PNJ/C"] = {Nom_PNJ:"Ara", Classe:""};
    docs["Personnages/C"] = CP.ficheIncarnee("C", docs["Monde_PNJ/C"], {partie:"p", joueur:"J1"});
    const choisir = window.RECRUTEMENT.choisirClasse;
    assert.equal(await choisir("C", "Oracle"), "");
    assert.match(await choisir("C", "Pisteur"), /déjà définie/);
    assert.ok(await choisir("C", ""));
    assert.equal(docs["Personnages/C"].Classe, "Oracle");
    assert.equal(docs["Monde_PNJ/C"].Classe, "Oracle");
    assert.equal(docs["Personnages/C"].ID_Joueur, "J1");
    assert.equal(docs["Monde_PNJ/C"].Nom_PNJ, "Ara");
    assert.equal(window.PERSOS_JOUEURS_PARTIE.find(h => h.idPersonnage === "C").classe, "Oracle");
});

test("Une fiche encore vide ne permet pas de remplacer la classe enregistrée sur le PNJ", async () => {
    const {window, docs} = simulation();
    docs["Systeme_Parties/p"].Camp.Membres.C = {Type:"invite", Nom:"Ara"};
    docs["Monde_PNJ/C"] = {Nom_PNJ:"Ara", Classe:"Oracle"};
    docs["Personnages/C"] = CP.ficheIncarnee("C", {}, {partie:"p"});
    assert.match(await window.RECRUTEMENT.choisirClasse("C", "Pisteur"), /déjà définie/);
    assert.equal(docs["Monde_PNJ/C"].Classe, "Oracle");
    assert.equal(docs["Personnages/C"].Classe, "");
});
