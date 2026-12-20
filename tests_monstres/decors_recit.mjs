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
        console, Response, db: {}, localStorage: { getItem: () => "test", setItem() {} },
        doc: (_, col, id) => col + "/" + id,
        getDoc: async ref => ({ exists: () => !!docs[ref], data: () => docs[ref] }),
        updateDoc: async (ref, d) => Object.assign(docs[ref], d),
        setDoc: async (ref, d) => { docs[ref] = d; },
        query: col => col, collection: (_, col) => col, where() {},
        getDocs: async col => Object.entries(docs).filter(([k]) => k.startsWith(col + "/"))
            .map(([k, data]) => ({ id: k.split("/")[1], data: () => data })),
        IMAGES: { pret: () => true, deposer: async () => ({ url: "image.webp" }) },
        fetch: async (url, opts) => {
            images.push({ url, ...JSON.parse(opts.body) });
            return Response.json({ data: [{ b64_json: "YWJj" }] });
        },
        fetchMistral: async usage => {
            const avis = { illustrer: true, force: 10, description: "An empty hall", pnj_nommes: [] };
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

test("Décors sans personnage ni avatar joint, avec le style de Test IA", async () => {
    const { ctx, docs, images } = partie();
    await ctx.illustrerLeRecit({ idMessage: "M2", texteMJ: "Héra avance.", narrationsSansCroquis: 5 });
    assert.equal(docs["Messages_Chat/M2"].Illustration.Url, "scene.png");
    await ctx.genererImageLieu("Les sources");
    assert.equal(images.length, 2);
    for (const image of images) {
        assert.match(image.url, /images\/generations$/);
        assert.equal(image.quality, "low");
        assert.match(image.prompt, /STYLE_TEST/);
        assert.match(image.prompt, /ABSOLUMENT AUCUN PERSONNAGE/);
        assert.doesNotMatch(image.prompt, /Héra|attached reference/);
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
        const avis = { force, description: force >= seuil ? "Empty marble court" : "", pnj_nommes: [] };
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
    assert.equal(docs["Messages_Chat/M3"].Illustration.Consigne, "Empty marble court");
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

test("Un portrait de PNJ en échec ne réserve pas la page du décor", async () => {
    const { ctx, images, docs } = partie();
    const avis = {force:9, description:"Empty ruins", pnj_nommes:[{nom:"Varos", present:true}]};
    ctx.fetchMistral = async () => Response.json({candidates:[{content:{parts:[{text:JSON.stringify(avis)}]}}]});
    ctx.portraitPnjFaconAvatar = async () => "";
    await ctx.illustrerLeRecit({ idMessage:"M2", texteMJ:"Varos révèle les ruines.", narrationsSansCroquis:2 });
    assert.equal(docs["Messages_Chat/M2"].Illustration.Url, "scene.png");
    assert.equal(images.length, 1);
});
