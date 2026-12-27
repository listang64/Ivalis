import assert from "node:assert/strict";
import { testerEnPartie } from "./partie_simulee.mjs";

await testerEnPartie(async ({p, wait}) => {
    p.setDefaultTimeout(5000);
    const niveaux = "I II III IV V VI VII VIII IX X XI XII XIII XIV XV".split(" ");
    await p.evaluate(niveaux => {
        window.EFFETS_BDD_CACHE = {
            feu:{Nom:"Attaque Magique",Valeur:4}, soin:{Nom:"Soin",Valeur:3},
            brule:{Nom:"Brûlé",Pourcent_Base:10}, zone:{Nom:"Zone"}, portee:{Nom:"Distance"}
        };
        function creer(Nom, Fatigue, soin = false) {
            const action = soin ? {baseEffetId:"soin", count:2} :
                {baseEffetId:"feu", element:"Feu", count:Fatigue, mods:{brule:2,zone:1,portee:2}};
            __docs["Grimoire_Techniques/"+Nom] = {
                Nom, Arme:"Magie", Fatigue, Initiative:100-Fatigue,
                Composants:{actions:[action]},
                Effets_Compiles:soin ? [{nom:"Soin",desc:"Soigne 6 PV."}] : [
                    {nom:"Attaque Magique", desc:"Inflige <b>"+Fatigue*4+"</b> dégâts magiques. · 🔥 Feu"},
                    {nom:"Brûlé",isMod:true,desc:"20% de chance de brûler (max 60%)"},
                    {nom:"Zone",isMod:true,desc:"3 hexagones"},
                    {nom:"Distance",isMod:true,desc:"2 cases"}
                ]
            };
        }
        niveaux.forEach((n,i)=>creer("Brasier "+n,i===1?2:i===9?32:i+5));
        for(const suffixe of ["IIa","II b","III-c","IV (d)","Xe","XVf"]) creer("Brasier "+suffixe,7);
        creer("Brasier", 9);
        creer("Souffle de vie",8,true);
        creer("Souffle de vie I",10,true);
        creer("Souffle de vie II",17,true);
        creer("Tempête de flammes I",4);
        creer("Tempête de flammes XV",22);
        __docs["Grimoire_Techniques/Saut"] = {Nom:"Saut",Arme:"Arme légère CAC",Fatigue:8,Initiative:92,
            Effets_Compiles:["Poussée","Bond","Durée étalement dégâts","Persistance terrain","Initiative +","Aveuglement"].map(nom=>({nom,desc:nom==="Initiative +"?"+16 en initiative":""}))};
        for (const [Nom,Fatigue] of [["Entaille I",6],["Entaille III",12],["Unique IV",10]]) {
            __docs["Grimoire_Techniques/"+Nom] = {
                Nom, Arme:"Arme lourde CAC", Fatigue, Initiative:100-Fatigue,
                Effets_Compiles:[{nom:"Attaque lourde",desc:"Inflige 10 dégâts."},
                    ...["Peur","Absorption","Glacé","Aveuglement","Saignement","Provocations","Étourdit"]
                        .map(nom=>({nom,isMod:true,desc:"20% de chance"}))]
            };
        }
        GRIMOIRE_TECHNIQUES.ouvrir();
    },niveaux);
    const zone=p.locator("#modale-grimoire-techniques"), cartes=zone.locator(".gt-serie");
    const choix=n=>zone.locator('[data-cle="'+n+'"]');
    const capture=async nom=>{if(process.env.CAPTURES)await p.screenshot({path:process.env.CAPTURES+'/'+nom+'.jpg'})};
    await cartes.first().waitFor();
    assert.equal(await cartes.count(),4);
    assert.equal(await zone.locator(".gt-compteur").innerText(),"31 Compétences");
    assert.equal(await cartes.locator(".gt-croix svg").count(),2);
    assert.match(await cartes.filter({hasText:"Entaille"}).innerText(),/🪓 10 dégâts/);
    const fiche=nom=>zone.locator('article.gt-technique[data-id="'+nom+'"]');
    for (const nom of ["Brasier","Souffle de vie","Saut","Unique IV"])
        assert(await fiche(nom).locator(".gt-effets").isVisible());
    const ordre=["Étourdit","Provocations","Saignement","Aveuglement","Glacé","Absorption","Peur"];
    assert.deepEqual(await fiche("Unique IV").locator(".gt-sous-effet b").allTextContents(),ordre);
    const entaille=cartes.filter({hasText:"Entaille"});
    assert.deepEqual(await entaille.locator(".gt-extremite").first().locator(".gt-etat b").allTextContents(),ordre);
    const couleurs={"Saignement":"#c62828","Provocation":"#f58220","Absorption":"#1e88e5"};
    for (const [nom,couleur] of Object.entries(couleurs)) {
        const filtre=choix("effet:"+(nom==="Provocation"?"Provocations":nom));
        assert.equal(await filtre.locator(".gt-orbe").evaluate(el=>el.style.getPropertyValue("--orbe")),couleur);
        assert(await p.evaluate(({nom,couleur})=>{
            const [point]=construireIndicateursEtatsToken([{nom,duree:2}],55);
            const test=document.createElement("span");
            test.style.color=couleur;
            return point.dataset.etat===nom && point.style.background.includes(test.style.color);
        },{nom,couleur}));
    }
    for(const width of [1194,1024,390]){
        await p.setViewportSize({width,height:834});
        await wait(120);
        assert(await zone.locator(".gt-corps").evaluate(el=>el.scrollWidth<=el.clientWidth+1));
        assert(await cartes.locator(".gt-types span").evaluateAll(items=>items.every(el=>{
            const bloc=el.parentElement.getBoundingClientRect(), ligne=el.getBoundingClientRect();
            return ligne.height>0 && ligne.bottom<=bloc.bottom+1;
        })));
        await capture('groupes-'+width);
    }
    await p.setViewportSize({width:1194,height:834});
    const niveauxUI=zone.locator('.gt-niveaux summary');
    assert.equal(await zone.locator('.gt-niveau-actuel').innerText(),"");
    await niveauxUI.click();
    assert.deepEqual(await zone.locator(".gt-choix-niveau [data-cle]").allTextContents(),[...niveaux,"⊘"]);
    await choix('niveau:sans').click();
    assert.equal(await cartes.count(),0);
    assert.equal(await zone.locator(".gt-technique .gt-effets").count(),3);
    assert.equal(await zone.locator(".gt-mode").getAttribute("aria-pressed"),"false");
    await niveauxUI.click();
    await choix('niveau:XV').click();
    assert.equal(await cartes.count(),0);
    assert.equal(await zone.locator(".gt-technique .gt-effets").count(),3);
    assert(await zone.locator('.gt-technique[data-id="Brasier XV"] [data-gt=modifier]').isVisible());
    await capture("niveau-XV");
    await niveauxUI.click();
    await choix('niveau:XV').click();
    assert.equal(await zone.locator('.gt-niveau-actuel').innerText(),"");
    const groupes=zone.locator(".gt-filtres-groupe");
    assert.deepEqual(await groupes.locator(".gt-filtres-titre").allTextContents(),["Arme","Magie","Type","Effet"]);
    assert.deepEqual(await groupes.nth(2).locator("button").allTextContents(),["Distance","Zone","Initiative +","Persistance terrain","Durée étalement des dégâts"]);
    assert.deepEqual(await groupes.nth(3).locator("button").allTextContents(),["Étourdit","Poussée","Provocations","Saignement","Bond","Aveuglement","Glacé","Brûlé","Absorption","Peur"]);
    assert.equal(await choix('effet:Brûlé').locator('.gt-orbe').evaluate(el=>el.style.getPropertyValue('--orbe')===COULEUR_ETAT['Brûlé']),true);
    assert.match(await fiche("Saut").innerText(),/Initiative \+ — \+16/);
    await choix("effet:Saignement").click();
    await zone.locator('[data-borne=fatigueMax]').fill('8');
    assert.equal(await cartes.count(),0);
    assert(await fiche("Entaille I").locator(".gt-effets").isVisible());
    await zone.locator('[data-gt=effacer-filtres]').click();
    await choix("type:Initiative +").click();
    await choix("effet:Bond").click();
    assert.equal(await cartes.count(),0);
    assert(await fiche("Saut").isVisible());
    await zone.locator('[data-gt=effacer-filtres]').click();
    const brasier=cartes.filter({hasText:"Brasier"});
    assert.deepEqual(await brasier.locator(".gt-technique-nom").allTextContents(),["Brasier II","Brasier X"]);
    assert.equal(await brasier.locator('.gt-fleche').count(),1);
    assert.doesNotMatch(await brasier.innerText(),/Attaque Magique|brûler|max 60/);
    assert.match(await brasier.locator('strong').first().innerText(),/🔥 Inflige 8 dégâts/);
    assert.match(await brasier.innerText(),/20 %/);
    assert.equal(await brasier.locator(".gt-orbe").count(),2);
    assert.deepEqual(await brasier.locator(".gt-types").first().locator("span").allTextContents(),["Distance 2 hexagones","Zone 3 hexagones"]);
    assert.equal(await brasier.locator(".gt-etat").first().evaluate(e=>getComputedStyle(e).whiteSpace),"nowrap");
    await choix("type:Zone").click();
    await choix("type:Distance").click();
    await choix("element:Feu").click();
    await choix("effet:Brûlé").click();
    await zone.locator('[data-borne=fatigueMax]').fill('9');
    assert.deepEqual(await brasier.locator(".gt-technique-nom").allTextContents(),["Brasier II","Brasier V"]);
    assert.deepEqual(await brasier.locator(".gt-types").first().locator("b").allTextContents(),["Distance","Zone"]);
    await brasier.click();
    const variantes=["IIa","II b","III-c","IV (d)","Xe","XVf"];
    const attendus=niveaux.flatMap(n=>[n,...variantes.filter(v=>v.match(/^[IVX]+/)[0]===n)]);
    assert.deepEqual(await zone.locator(".gt-technique-nom").allTextContents(),attendus.map(n=>"Brasier "+n));
    await capture("niveaux");
    await zone.locator('[data-gt=retour]').click();
    assert.equal(await zone.locator('[data-borne=fatigueMax]').inputValue(),'9');
    await zone.locator('[data-gt=effacer-filtres]').click();
    await niveauxUI.click();   // (v669) le classement par nom est dans le choix du niveau
    await zone.locator('[data-gt=mode]').click();
    assert.equal(await zone.locator(".gt-technique").count(),31);
    assert.equal(await zone.locator('.gt-technique[data-id="Brasier IIa"] [data-gt=modifier]').count(),1);
    // Rendre deux variantes extrêmes et vérifier toutes les vues accessibles depuis la Forge.
    await p.evaluate(async ()=>{
        __docs["Grimoire_Techniques/Brasier IIa"].Fatigue=1;
        __docs["Grimoire_Techniques/Brasier XVf"].Fatigue=99;
        for (const [suffixe,prix] of [["I",2],["II",6],["IIIg",80]]) {
            const Nom="Mirage "+suffixe;
            __docs["Grimoire_Techniques/"+Nom]={Nom,Fatigue:prix,Initiative:80,Arme:"Magie",
                Effets_Compiles:[{nom:"Distorsion mentale",desc:prix+" dégât brut mental : ni armure, ni esquive, ni parade"},
                ...["Initiative +","Persistance terrain","Durée étalement dégâts"].map(nom=>({nom,isMod:true,desc:"4"}))]};
        }
        window.outilsForge.typesArmesEquipeesPourForge=()=>null;
        window.techniquePourLaForge=t=>({ok:true,fatigue:t.Fatigue,initiative:t.Initiative});
        await ouvrirGrimoireForge();
    });
    assert.equal(await zone.locator(".gt-compteur").innerText(),"27 Compétences");
    assert.deepEqual(await brasier.locator(".gt-technique-nom").allTextContents(),["Brasier II","Brasier X"]);
    const mirage=cartes.filter({hasText:"Mirage"});
    assert.equal(await mirage.locator(".gt-mental svg").count(),2);
    assert.deepEqual((await mirage.locator(".gt-impact strong").allInnerTexts()).map(s=>s.trim()),["2 dégât brut","6 dégât brut"]);
    assert.doesNotMatch(await mirage.innerText(),/armure|esquive|parade/);
    assert.deepEqual(await mirage.locator(".gt-types").first().locator("b").allTextContents(),["Initiative","Persistance terrain","Durée étalement des dégâts"]);
    await mirage.scrollIntoViewIfNeeded();
    await capture("joueur");
    await brasier.click();
    assert.deepEqual(await zone.locator(".gt-technique-nom").allTextContents(),niveaux.map(n=>"Brasier "+n));
    await zone.locator('[data-gt=retour]').click();
    await niveauxUI.click();
    await choix('niveau:II').click();
    assert.equal(await zone.locator(".gt-technique-nom").filter({hasText:"Brasier"}).count(),1);
    await zone.locator('[data-gt=effacer-filtres]').click();
    await niveauxUI.click();   // (v669) le classement par nom est dans le choix du niveau
    await zone.locator('[data-gt=mode]').click();
    assert.equal(await zone.locator(".gt-technique").count(),27);
    assert.equal(await fiche("Brasier IIa").count(),0);
    await p.evaluate(()=>GRIMOIRE_TECHNIQUES.ouvrir());
    assert.equal(await zone.locator(".gt-compteur").innerText(),"34 Compétences");
    assert.deepEqual(await brasier.locator(".gt-technique-nom").allTextContents(),["Brasier IIa","Brasier XVf"]);
    console.log("Niveaux, effets, seuils, variantes et retour vérifiés.");
});
