import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";

const attendre = () => new Promise(resolve => setImmediate(resolve));

function partie() {
    const docs = {
        "Systeme_Parties/P": {},
        "Messages_Chat/M": { Portraits_PNJ: [{ Nom: "Varos" }] },
        "Messages_Chat/M2": {}, "Messages_Chat/M3": {}
    };
    const images = [];
    const ctx = {
        console, Response, FormData, db: {}, localStorage: { getItem: () => "test", setItem() {} },
        doc: (_, col, id) => col + "/" + id,
        getDoc: async ref => ({ exists: () => !!docs[ref], data: () => docs[ref] }),
        updateDoc: async (ref, d) => Object.assign(docs[ref], d),
        setDoc: async (ref, d) => { docs[ref] = d; },
        query: col => col, collection: (_, col) => col, where() {},
        getDocs: async col => Object.entries(docs).filter(([k]) => k.startsWith(col + "/"))
            .map(([k, data]) => ({ id: k.split("/")[1], data: () => data })),
        IMAGES: { pret: () => true, deposer: async () => ({ url: "image.webp" }) },
        fetch: async (url, opts) => {
            const body = opts.body;
            images.push(body instanceof FormData ? { url, ...Object.fromEntries(body), refs:body.getAll("image[]") }
                : { url, ...JSON.parse(body) });
            return Response.json({ data: [{ b64_json: "YWJj" }] });
        },
        fetchMistral: async usage => {
            const avis = ctx.avis || { force: 10, description: "A messenger runs through the hall", acteurs: [{type:"autre", nom:"a messenger"}], pnj_nommes: [] };
            const part = usage === "illustrateur" ? { text: JSON.stringify(avis) } : { functionCall: { args: ctx.action } };
            return Response.json({ candidates: [{ content: { parts: [part] } }] });
        }
    };
    ctx.window = ctx;
    for (const nom of ["ia_master.js", "illustrations_recit.js", "poi_creation.js"]) {
        const code = readFileSync(new URL("../" + nom, import.meta.url), "utf8").replace(/^export /gm, "").replace(/^import .*$/gm, "");
        runInNewContext("(() => {\n" + code + "\n})()", ctx, { filename: nom });
    }
    ctx.instructionStyleIvalis = async () => "STYLE_TEST";
    ctx.clesApiIvalis = () => ({ openai: "test" });
    ctx.televerserImageDetoureeIvalis = async () => "scene.png";
    return { ctx, docs, images };
}

test("Le bâtiment illustré tardivement rejoint le bon passage, même avec un portrait et une autre entrée", async () => {
    const { ctx, docs, images } = partie();
    let terminer;
    ctx.IMAGES.deposer = () => new Promise(resolve => { terminer = resolve; });
    ctx.action = { action: "nouveau", nouveau_nom: "La forge", prompt_image: "A glowing furnace" };
    const entrer = message => ctx.analyserDeplacementBatiment("P", "L-1", "Le groupe entre.", message);
    const id = await entrer("M");
    assert.match(id, /^B-/);
    await ctx.illustrerLeRecit({ idMessage: "M", texteMJ: "Le groupe entre.", entreeBatiment: true, narrationsSansCroquis: 5 });
    ctx.action = { action: "existant", id_existant: id };
    await entrer("M2");
    await attendre();
    assert.equal(docs["Messages_Chat/M"].Illustration, undefined);
    terminer({ url: "forge.webp" });
    await attendre();
    assert.equal(docs["Monde_Batiment/" + id].URL_Cloudinary, "forge.webp");
    assert.equal(docs["Messages_Chat/M"].Portraits_PNJ[0].Nom, "Varos");
    assert.equal(docs["Messages_Chat/M2"].Illustration.Batiment, id);
    await ctx.analyserDeplacementBatiment("P", id, "Ils restent.", "M3");
    assert.equal(docs["Messages_Chat/M3"].Illustration, undefined);
    await entrer("M3");
    for (const message of ["M", "M2", "M3"]) {
        const ill = docs["Messages_Chat/" + message].Illustration;
        assert.equal(ill.Url, "forge.webp");
        assert.equal(ill.Format, "double-page");
    }
    assert.equal(images.length, 1);
    assert.match(images[0].prompt, /A glowing furnace/);
    assert.match(images[0].prompt, /STYLE_TEST/);
    assert.match(images[0].prompt, /ABSOLUMENT AUCUN PERSONNAGE/);
});

test("Le lieu reste vide et la scène RP utilise l’avatar équipé en plan dynamique", async () => {
    const { ctx, docs, images } = partie();
    ctx.avis = {force:9, description:"Héra leaps forward.", mise_en_scene:"Ground-level view through the sparks",
        acteurs:[{type:"heros", id:"H1", nom:"Héra", action:"leaping forward"}]};
    ctx.imageVersBlobPng = async url => new Blob([url], {type:"image/png"});
    const herosDuGroupe = [{prenom:"Héra",urlCloudinary:"tenue.png",urlPortraitReference:"ancienne.png"}];
    await ctx.illustrerLeRecit({idMessage:"M2",texteMJ:"Héra bondit.",herosDuGroupe,narrationsSansCroquis:5});
    assert.equal(docs["Messages_Chat/M2"].Illustration.Sujet, "personnage");
    await ctx.genererImageLieu("Les sources");
    assert.equal(images.length, 2);
    const [rp, lieu] = images;
    assert.match(rp.url, /images\/edits$/);
    assert.deepEqual(await Promise.all(rp.refs.map(b=>b.text())),["tenue.png"]);
    assert.match(rp.prompt, /EXACTLY 1 figure in the whole drawing: Héra/);
    assert.match(rp.prompt, /Ground-level view through the sparks/);
    assert.match(rp.prompt, /leaping forward/);
    assert.doesNotMatch(rp.prompt, /ABSOLUMENT AUCUN PERSONNAGE/);
    assert.match(lieu.url, /images\/generations$/);
    assert.match(lieu.prompt, /ABSOLUMENT AUCUN PERSONNAGE/);
    assert.doesNotMatch(lieu.prompt, /Héra|attached reference/);
    for (const image of images) {
        assert.equal(image.quality, "low");
        assert.match(image.prompt, /STYLE_TEST/);
    }
    const essai = ctx.promptIllustrationRecit("Une place", [{ nom: "Héra" }], "STYLE_TEST", "scene");
    assert.match(essai.texte, /Héra/);
    assert.doesNotMatch(essai.texte, /ABSOLUMENT AUCUN PERSONNAGE/);
});

test("Un POI produit uniquement son illustration, y compris en régénération", async () => {
    const { ctx, images, docs } = partie();
    ctx.ID_PARTIE_COURANTE = "P";
    ctx.tirerGrainePoi = () => ({ typeNom: "Temple" });
    ctx.motsTerrainPoi = () => [];
    let calques = 0;
    ctx.fabriquerCalqueLieu = async () => { calques++; };
    ctx.fetchMistral = async (_, corps) => {
        assert.doesNotMatch(corps, /visuel_carte/);
        return Response.json({ candidates: [{ content: { parts: [{ text: '{"nom":"Eos","prompt_image":"Empty temple"}' }] } }] });
    };
    const lieu = await ctx.creerLieuPoi({ region: 2, x: .3, y: .4 });
    assert.equal((await lieu.images).URL_Cloudinary, "image.webp");
    assert.equal(images.length, 1);
    assert.equal(docs["Monde_Lieux/" + lieu.id].Position_Region.x, .3);
    assert.equal(lieu.fiche.URL_Calque_Region, undefined);
    ctx.document = { getElementById: () => null };
    docs["Systeme_Parties/P"].Lieu_Actuel = lieu.id;
    await ctx.regenererImagesLieuActuel();
    assert.equal(images.length, 2);
    assert.equal(docs["Monde_Lieux/" + lieu.id].URL_Icone_Carte, undefined);
    const repere = await ctx.creerLieuPoi({ region: 2, x: .2, y: .2, sansImages: true });
    await repere.images;
    assert.equal(images.length, 2);
    assert.equal(calques, 0);
});

test("Première scène forte, écart partagé et découverte après trois réponses sans image", async () => {
    const { ctx, images, docs } = partie();
    let force = 9;
    ctx.fetchMistral = async (_, corps) => {
        const { contents, systemInstruction } = JSON.parse(corps);
        assert.match(contents[0].parts[0].text, /Temple de marbre/);
        const seuil = Number(systemInstruction.parts[0].text.match(/À partir de (\d+)\/10/)[1]);
        const avis = { force, acteurs:[{type:"autre",nom:"a guard"}], description: force >= seuil ? "A guard in the marble court" : "", pnj_nommes: [] };
        return Response.json({ candidates: [{ content: { parts: [{ text: JSON.stringify(avis) }] } }] });
    };
    const tour = (n, opts) => ctx.illustrerLeRecit({ idMessage:"M2", texteMJ:"La voûte s'effondre.",
        decorActuel:"Temple de marbre", narrationsSansCroquis:n, ...opts });
    await tour(0, { premiereImage:true });
    assert.equal(docs["Messages_Chat/M2"].Illustration.Format, "double-page");
    await tour(0);
    await tour(5, { portraitsPoses:[{ Nom:"Koré", Url:"k.png" }] });
    force = 3;
    await tour(10);
    force = 7;
    await tour(2);
    assert.equal(images.length, 1);
    await tour(3, { idMessage:"M3" });
    assert.equal(images.length, 2);
    assert.match(docs["Messages_Chat/M3"].Illustration.Consigne, /A guard in the marble court/);
});

test("Un refus des paramètres JSON est repris sans doubler la génération", async () => {
    const { ctx, images } = partie();
    const repondre = ctx.fetchMistral;
    const formats = [];
    ctx.fetchMistral = async (usage, corps) => {
        formats.push(JSON.parse(corps).generationConfig.responseMimeType);
        return formats.length === 1 ? new Response("", {status:400}) : repondre(usage);
    };
    await ctx.illustrerLeRecit({ idMessage:"M2", texteMJ:"La digue cède.", narrationsSansCroquis:2 });
    assert.deepEqual(formats, ["application/json", undefined]);
    assert.equal(images.length, 1);
    ctx.fetchMistral = async () => new Response("", {status:401});
    await ctx.illustrerLeRecit({ idMessage:"M3", texteMJ:"Le pont s’écroule.", narrationsSansCroquis:5 });
    assert.equal(images.length, 1);
});

test("Un portrait de PNJ en échec ne réserve pas la page de la scène RP", async () => {
    const { ctx, images, docs } = partie();
    const avis = {force:9, description:"Varos points to the ruins", acteurs:[{type:"pnj",nom:"Varos"}], pnj_nommes:[{nom:"Varos", present:true}]};
    ctx.fetchMistral = async () => Response.json({candidates:[{content:{parts:[{text:JSON.stringify(avis)}]}}]});
    ctx.portraitPnjFaconAvatar = async () => "";
    await ctx.illustrerLeRecit({ idMessage:"M2", texteMJ:"Varos révèle les ruines.", narrationsSansCroquis:2 });
    assert.equal(docs["Messages_Chat/M2"].Illustration.Url, "scene.png");
    assert.equal(images.length, 1);
});

test("Deux acteurs maximum, portraits avant l’arme et aucune troisième figure dans le prompt", async () => {
    const {ctx, docs, images} = partie();
    ctx.avis = {force:9, description:"Héra fights Varos as Lyra looks on", mise_en_scene:"Lyra in the distance",
        acteurs:[{id:"H1", type:"heros", nom:"Héra", action:"parrying"}, {type:"pnj", nom:"Varos", action:"attacking"}, {id:"H2", type:"heros", nom:"Lyra"}]};
    ctx.imageVersBlobPng = async url => new Blob([url], {type:"image/png"});
    const herosDuGroupe = [{prenom:"Héra", urlCloudinary:"hera.png", equipMainDroite:{nom:"Lance",image:"lance.png"}},
        {prenom:"Lyra", urlCloudinary:"lyra.png"}];
    const pnjConnus = {Varos:{Nom_PNJ:"Varos",URL_Cloudinary:"varos.png"}};
    await ctx.illustrerLeRecit({idMessage:"M2",texteMJ:"Héra pare le coup de Varos.",herosDuGroupe,pnjConnus,narrationsSansCroquis:5});
    assert.equal(images.length, 1);
    const [rp] = images;
    assert.deepEqual(await Promise.all(rp.refs.map(b=>b.text())),["hera.png","varos.png","lance.png"]);
    assert.match(rp.prompt, /EXACTLY 2 figures in the whole drawing: Héra and Varos/);
    assert.match(rp.prompt, /Dynamic close cinematic action shot/);
    assert.match(rp.prompt, /image 3 is Héra's weapon/);
    assert.doesNotMatch(rp.prompt, /Lyra|ABSOLUMENT AUCUN PERSONNAGE/);
    assert.equal(docs["Messages_Chat/M2"].Illustration.Sujet,"scene");
});

test("Une réponse sans liste d’acteurs retrouve le héros cité sans ajouter son compagnon", async () => {
    const {ctx, images} = partie();
    ctx.avis = {force:9, description:"Héra leaps over the chasm."};
    ctx.imageVersBlobPng = async url => new Blob([url], {type:"image/png"});
    const herosDuGroupe = [{prenom:"Lyra",urlCloudinary:"lyra.png"},{prenom:"Héra",urlCloudinary:"hera.png"}];
    await ctx.illustrerLeRecit({idMessage:"M2",texteMJ:"Héra saute.",herosDuGroupe,narrationsSansCroquis:2});
    assert.equal(images.length,1);
    assert.deepEqual(await Promise.all(images[0].refs.map(b=>b.text())),["hera.png"]);
    assert.match(images[0].prompt,/EXACTLY 1 figure/);
    assert.doesNotMatch(images[0].prompt,/Lyra/);
});
