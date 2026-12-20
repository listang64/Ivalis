import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import * as CP from "../camp_pur.js";

function simulation() {
    const partie = {
        Camp: { Caisse: 300, Entretien: 4, Membres: {
            H: { Type: "heros", Moral: 40 }, P: { Type: "pnj", Moral: 50 },
            C: { Type: "pnj", Moral: 32, Tache: "chasser", Blessure_Chasse: { Jours: 3, Interdit: "tout" } }
        }},
        Expedition: { Numero: 1, Montee: true, Emplacements: [{ Perso: "H" }, { Perso: "P" }] }
    };
    const docs = { "Systeme_Parties/P": partie, "Date_En_Jeu/actuelle": { Jour: "355", Annee: "1" } };
    const get = k => ({ exists: () => !!docs[k], data: () => structuredClone(docs[k]) });
    const ctx = {
        window: null, IMAGES:{url:s=>s}, addDoc() {}, collection() {}, document: { readyState: "loading", addEventListener() {} }, CP,
        localStorage: { getItem: () => "J" }, ID_PARTIE_COURANTE: "P", db: {}, getDoc: get,
        doc: (_, ...ids) => ids.join("/"), deleteField: () => null, DISTANCE_JOUR: 1,
        console: { ...console, log() {} }, addEventListener() {}, setInterval() {}, setTimeout() {},
        runTransaction: (_, fn) => fn({
            get, set: (k,d) => { docs[k] = structuredClone(d); },
            update(k,d) {
                for (const [cle,val] of Object.entries(d)) {
                    const path = cle.split("."), champ = path.pop();
                    const cible = path.reduce((p,i) => p[i] ??= {}, docs[k]);
                    if (val === null) delete cible[champ];
                    else cible[champ] = structuredClone(val);
                }
            }
        })
    };
    ctx.window = ctx;
    for (const f of ["camp","voyage_groupe"]) {
        const code = readFileSync(new URL("../"+f+".js", import.meta.url), "utf8")
            .replace(/^import [^;]*;/gm,"").replace(/^export /gm,"");
        const actions = f === "camp" ? "" :
            "reglages.chancePoi=0; Object.assign(window,{champsDepart,cleAnimation,terminerEtape});";
        runInNewContext("(()=>{\n"+code+"\n"+actions+"\n})()", ctx, { filename:f });
    }
    const route = async (id, jours) => {
        partie.Voyage_Groupe = { Id:id, Etat:"vote", Type:"region", Jours:jours,
            Trace:[{x:.2,y:.5},{x:.8,y:.5}], Aspect:1, Longueur:.6, Arrivee:{Region:7,x:.8,y:.5},
            Etapes:Array.from({length:jours},(_,i)=>(i+1)/jours) };
        await ctx.transactionVoyageGroupe(d => ctx.champsDepart(d,d.Voyage_Groupe,{}));
        for (let j=1; j<=jours; j++) {
            const cle = ctx.cleAnimation(partie.Voyage_Groupe);
            assert.equal(partie.Voyage_Groupe.Jour,j);
            await ctx.terminerEtape(id,cle);
            // Un autre écran termine la même animation après le premier.
            await ctx.terminerEtape(id,cle);
        }
    };
    return { route, partie, docs, ctx };
}

test("25 jours aller et retour, changement d’année, deux écrans, aucun double débit", async () => {
    const { route, partie, docs } = simulation();
    await route("aller", 12);
    assert.equal(partie.Expedition.Jours,12);
    await route("retour",13);
    const { Camp, resume } = CP.retourExpedition(partie);
    assert.deepEqual(docs["Date_En_Jeu/actuelle"], { Jour:"15", Annee:"2" });
    assert.equal(resume.Jours,25);
    assert.equal(Camp.Jours_Ecoules,25);
    assert.deepEqual(resume.Entretien, { Jours:25, Depense:75, Impayes:0 });
    assert.equal(Camp.Membres.C.Moral,82);
    assert.equal(Camp.Membres.P.Moral,50);
    assert.equal(Camp.Membres.H.Moral,40);
    assert.equal(Camp.Membres.C.Blessure_Chasse,undefined);
    assert.match(CP.rapportDuCamp(resume).lignes.join(" "),/25 jours : 75 drachmes/);
    assert.equal(CP.rapportDuCamp(resume).lignes.filter(l=>/entretien/i.test(l)).length,1);
});

test("Trajet d’un jour et saut du calendrier, les impayés baissent le moral", async () => {
    const { partie, route, ctx } = simulation();
    partie.Camp.Caisse = 0;
    partie.Camp.Membres.C.Tache = null;
    await route("court",1);
    assert.equal(partie.Expedition.Jours,1);
    assert.equal(partie.Camp.Membres.C.Moral,29);
    const sim = await ctx.CAMP.simulerJours(partie,[{cle:"j2"},{cle:"j3"},{cle:"j3"}]);
    assert.equal(sim.maj.Camp.Membres.C.Moral,23);
    assert.equal(sim.maj.Expedition.Entretien.Impayes,3);
    assert.equal(sim.maj.Expedition.Entretien.Depense,0);
});

test("Même au pire tirage, la chasse ne blesse plus et le bilan sépare cuisine et ventes", () => {
    const camp = { Entretien:4, Caisse:10, Membres:{ C:{Tache:"chasser"}, A:{Tache:"cuisiner"} } };
    const r = CP.journeeDuCamp({camp, expedition:{En_Cours:true}},()=>0);
    assert.equal(r.camp.Membres.C.Blessure_Chasse,undefined);
    assert.equal(r.camp.Caisse,8);
    assert.equal(r.expedition.Entretien.Depense,5);
    assert.equal(CP.bilanEntretien({Jours:10}),"");
});
