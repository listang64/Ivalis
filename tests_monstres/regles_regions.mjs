import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";

function simulation() {
    const regles = {
        lieux:[{nom:"Temple",pct:75,max:1,variantes:[{nom:"Inondé",pct:30},{nom:"En ruine",pct:70}]},{nom:"Port",pct:25}],
        rencontres:[{nom:"Marchands",pct:100,max:1,variantes:[{nom:"Convoi",pct:100}]}],
        partRencontres:50, culture:"Ils saluent en silence", architecture:"Briques de sel",
        races:[{nom:"Vargen",pct:75,design:"Pelage bleu"},{nom:"Humain",pct:25}]
    };
    const docs = {"Systeme_Parties/P":{Position_Groupe:{Region:7}}}, messages=[];
    const get = id=>({exists:()=>!!docs[id],data:()=>structuredClone(docs[id])});
    const tx={get,set:(id,d)=>{docs[id]=structuredClone(d);},update:(id,d)=>{
        for (const [k,v] of Object.entries(d)) {
            const path=k.split("."), fin=path.pop();
            const parent=path.reduce((a,b)=>a[b]??={},docs[id]);
            if (v===null) delete parent[fin];
            else parent[fin]=structuredClone(v);
        }
    }};
    const ctx = { db:{}, ID_PARTIE_COURANTE:"P", PARTIE_DATA:docs["Systeme_Parties/P"], CARTES_REGIONALES:{7:{nom:"Rivage",regles}},
        VILLAGES_REGIONAUX:{}, RACES_MONDE:[{Nom:"Les Vargens"}], DONNEES_RACES:[{nom:"Vargen"},{nom:"Humain"}],
        doc:(_, ...ids)=>ids.join("/"), collection:(_,id)=>id, query:x=>x, where(){}, getDoc:get, setDoc:tx.set, updateDoc:tx.update,
        getDocs:async col=>Object.entries(docs).filter(([id])=>id.startsWith(col+"/")).map(([id,f])=>({id,data:()=>structuredClone(f)})),
        runTransaction:(_,fn)=>fn(tx),deleteField:()=>null,addDoc:(_,m)=>messages.push(m),
        document:{readyState:"loading",addEventListener(){}}, addEventListener(){}, localStorage:{getItem:()=>"J"},
        setTimeout:fn=>fn(),setInterval(){},IMAGES:{url:s=>s},console, DISTANCE_JOUR:1, Response };
    ctx.window=ctx;
    for (const [f,expose] of [["regles_regions",""],["voyage_groupe","Object.assign(window,{lancerJournee,terminerEtape,cleAnimation,reglages});"],
        ["poi_creation",""],["ia_master","Object.assign(window,{preparerNouveauxPNJ,analyserNouveauxPNJ});"]]) {
        const code=readFileSync(new URL("../"+f+".js",import.meta.url),"utf8").replace(/^import [^;]*;/gm,"").replace(/^export /gm,"");
        runInNewContext("(()=>{\n"+code+"\n"+expose+"\n})()",ctx,{filename:f});
    }
    ctx.declencherTourIA=()=>{ctx.appels=(ctx.appels || 0)+1;};
    const v={Id:"T1",Type:"region",Jour:1,Jours:1,Etapes:[1],Aspect:1,Trace:[{x:.2,y:.5},{x:.8,y:.5}],Longueur:.6,
        Arrivee:{Region:7,x:.8,y:.5,Lieu:"L1"},RP:{Mode:"aller",Cible:"L1",Region:7,Nom:"Eos"}};
    ctx.reglages.chancePoi=1;
    return {ctx,r:ctx.REGLES_REGIONS,v,regles,docs,messages};
}
test("Tables, variantes, plafonds par partie, répartition et régions intactes",()=>{
    const {ctx,r,regles}=simulation();
    r.verifier(regles);
    assert.equal(r.evenement(8),null);
    assert.equal(r.evenement(7,()=>.1).Rencontre.variante,"Convoi");
    regles.partRencontres=0;
    assert.equal(r.evenement(7,()=>.1).LieuRegional.variante,"Inondé");
    assert.equal(r.evenement(7,()=>.4).LieuRegional.variante,"En ruine");
    assert.equal(r.evenement(7,()=>.8).LieuRegional.nom,"Port");
    ctx.VILLAGES_REGIONAUX.a={numero:7,partie:"Q",type:"Temple"};
    assert.equal(r.evenement(7,()=>.1).LieuRegional.nom,"Temple");
    ctx.VILLAGES_REGIONAUX.a.partie="P";
    assert.equal(r.evenement(7,()=>.1).LieuRegional.nom,"Port");
    regles.lieux[1].max=0;
    assert.equal(r.evenement(7),false);
    regles.lieux[0].variantes[0].pct=25;
    assert.throws(()=>r.verifier(regles),/100 %/);
});
test("Rencontre sur la route, une annonce, une reprise, aucun lieu",async()=>{
    const {ctx,v,regles,messages,r}=simulation();
    regles.partRencontres=100;
    const p=ctx.PARTIE_DATA;
    p.Voyage_Groupe={...v,...ctx.lancerJournee(v,1)};
    const cle=ctx.cleAnimation(p.Voyage_Groupe);
    assert.equal(p.Voyage_Groupe.Poi_Prevu.Rencontre.nom,"Marchands");
    await ctx.terminerEtape(v.Id,cle);
    await ctx.terminerEtape(v.Id,cle);
    assert.equal(messages.length,1);
    assert.equal(ctx.appels,1);
    assert.match(messages[0].Texte,/Marchands — Convoi/);
    assert.equal(p.Lieu_Actuel,"");
    assert.equal(p.Voyage_A_Reprendre.Cible,"L1");
    assert.equal(r.sceneRoute(p),"Route_T1");
    assert.equal(r.evenement(7,()=>.1,p),false);
    assert.equal(ctx.lancerJournee({...v,RP:{Mode:"chercher"}},1).Poi_Prevu,null);
});
test("Un détour conserve son tirage jusque dans MIA_POI et la fiche",async()=>{
    const {ctx,v,regles}=simulation();
    regles.partRencontres=0;
    regles.lieux[0].pct=100;
    regles.lieux[1].pct=0;
    const prevu=ctx.lancerJournee(v,1).Poi_Prevu;
    assert.equal(prevu.LieuRegional.nom,"Temple");
    const p=ctx.PARTIE_DATA;
    p.Voyage_Groupe={...v,Etat:"marche",Poi_Prevu:prevu};
    await ctx.terminerEtape(v.Id,ctx.cleAnimation(p.Voyage_Groupe));
    const poi=p.Voyage_Groupe.Poi;
    poi.Createur="J";
    ctx.fetchMistral=async (_,corps)=>{
        assert.ok(corps.includes(prevu.LieuRegional.variante));
        assert.match(corps,/Briques de sel/);
        return Response.json({candidates:[{content:{parts:[{text:'{"nom":"Eos","type_lieu":"autre"}'}]}}]});
    };
    const lieu=await ctx.creerLieuPoi({region:7,x:poi.x,y:poi.y,regional:poi.LieuRegional,evenement:poi.Id,sansImages:true});
    assert.equal(lieu.type,"Temple");
    assert.equal(lieu.fiche.Graine_POI.variante,prevu.LieuRegional.variante);
});
test("Un seul peuple par entrée, traits locaux prioritaires et consignes de narration",async()=>{
    const {ctx,r}=simulation();
    assert.equal(r.avecRaces({}).length,2);
    const valeurs=[.01,.99];
    assert.equal(r.distribution(7,2,()=>valeurs.shift()).join(","),"Vargen,Humain");
    assert.match(await ctx.descriptifRacePNJ("Les Vargens"),/Pelage bleu/);
    assert.doesNotMatch(await ctx.descriptifRacePNJ("Humain"),/Pelage bleu/);
    assert.match(r.contexte(7,true),/saluent en silence/);
    assert.doesNotMatch(r.contexte(7,true),/Briques de sel/);
    assert.match(r.contexte(7),/Briques de sel/);
});
test("Casting et rattrapage respectent les tirages, même avec des réponses en désordre",async()=>{
    const {ctx,docs}=simulation();
    const prompts=[];
    ctx.PORTRAITS_PNJ_EN_PAUSE=true;
    const reponses=[
        {name:"preparerPNJ",args:{pnjs:[{nom:"Aster",race:"Humain"}]}},
        {name:"signalerNoms",args:{noms:["Thalia","Maël"]}},
        {name:"creerNouveauxPNJ",args:{pnjs:[{nom:"Thalia",race:"Vargen"},{nom:"Maël",race:"Humain"}]}}
    ];
    ctx.fetchMistral=async (_,corps)=>{
        prompts.push(JSON.parse(corps).systemInstruction.parts[0].text);
        return Response.json({candidates:[{content:{parts:[{functionCall:reponses.shift()}]}}]});
    };
    const f=await ctx.preparerNouveauxPNJ("Rivage","",[],[],["Vargen"]);
    assert.equal(f[0].race,"Vargen");
    assert.match(prompts[0],/Fiche 1 — Vargen/);
    const recit="Maël arrive. Thalia lui répond.";
    await ctx.analyserNouveauxPNJ("Route_T1",[],[],recit,{tirages:["Vargen","Humain"],region:7});
    assert.match(prompts[2],/Maël — Vargen/);
    assert.match(prompts[2],/Pelage bleu/);
    const fiches=Object.values(docs).filter(f=>f.Nom_PNJ);
    assert.equal(fiches.length,2);
    assert.equal(fiches.find(f=>f.Nom_PNJ==="Maël").Race,"Vargen");
    assert.equal(fiches.find(f=>f.Nom_PNJ==="Thalia").Race,"Humain");
    assert.equal((await ctx.pnjExistantIvalis("Maël")).Race,"Vargen");
    assert.equal(fiches[0].ID_Lieu,"Route_T1");
});
