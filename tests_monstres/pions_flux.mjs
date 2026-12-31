// node tests_monstres/pions_flux.mjs avec Playwright et Chromium. Aucun appel réseau.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || "playwright");
const navigateur = await chromium.launch({ executablePath: process.env.CHROMIUM });
try {
    const page = await navigateur.newPage();
    const origine = "https://ivalis.test";
    await page.route("**/*", async r => {
        const { origin, pathname } = new URL(r.request().url());
        if (origin !== origine) return r.abort();
        if (pathname === "/") return r.fulfill({ contentType: "text/html", body: "<body></body>" });
        if (!/^\/[a-z_]+\.js$/.test(pathname)) return r.abort();
        return r.fulfill({ contentType: "text/javascript", body: await readFile(new URL(".." + pathname, import.meta.url)) });
    });
    await page.goto(origine);
    const resultat = await page.evaluate(async () => {
        const { sauverCase } = await import("/galerie_test_ia.js");
        await import("/test_ia.js");
        const dessin = document.createElement("canvas");
        dessin.width = 480; dessin.height = 840;
        const g = dessin.getContext("2d");
        // Visage décentré, buste bleu et jambes blanches. Seule la tête doit guider FLUX.
        g.fillStyle = "#0152ff"; g.fillRect(150,198,300,370);
        g.fillStyle = "white"; g.fillRect(160,568,250,250);
        g.fillStyle = "#ffd19b"; g.beginPath(); g.ellipse(310,116,68,82,0,0,Math.PI*2); g.fill();
        const blob = await new Promise(ok => dessin.toBlob(ok));
        const serie = { uuid: "v627", flux: "bfl", description: "Héros", tenue: "Lin", scene: "Port",
            etapes: ["Portrait","Pion de combat","Au camp","Nouvelle tenue","Scène du récit"].map(nom =>
                ({ nom, taille: "1024x1024", prompt: "Ancienne consigne", qualite: "medium" })) };
        for (const id of ["fast","quality","gpt"]) {
            for (let i=0;i<5;i++) await sauverCase("test",serie,id,i,{
                essai: serie.uuid, blob, extension: "png", emplacement: crypto.randomUUID(), fournisseur: "bfl"
            });
        }
        localStorage.setItem("ID_JOUEUR_COURANT","test");
        window.jetonCompteIvalis = async () => "fictif";
        window.detourerFondMagenta = async url => url;
        window.instructionStyleIvalis = async () => "gravure";
        window.promptPortraitIvalis = (d, s, race) => d + race;
        window.promptPionIvalis = () => "Pion";
        window.promptTenueDecrite = t => t;
        window.promptIllustrationRecit = (s, refs) => ({ texte: refs[0].qui });
        window.CAMP_AVATARS = { promptImageCamp: (...args) => args.join(" ") };
        window.RACES_MONDE = [{ Nom: "Humains", Descriptif_Physique: "Fiche actualisée" }];
        window.confirm = () => true;
        window.clesApiIvalis = () => ({ openai: "factice" });
        const envois = [];
        window.fetch = async (_, options) => {
            const d = JSON.parse(options.body);
            if (d.action === "suivi") return new Response(blob);
            const ref = new Image();
            ref.src = "data:image/png;base64," + d.images[0];
            await ref.decode();
            dessin.width = ref.width; dessin.height = ref.height;
            g.drawImage(ref,0,0);
            const pixel = (x,y) => Array.from(g.getImageData(x,y,1,1).data);
            envois.push({ mode: d.mode, nombre: d.images.length, prompt: d.prompt,
                taille: [ref.width,ref.height], centre: pixel(512,512), coin: pixel(0,0) });
            return Response.json({ id: "pion" });
        };
        window.ouvrirTestIA();
        const $ = sel => document.querySelector("#essai-ia "+sel);
        const attendre = async () => { while ($("#flux").disabled) await new Promise(ok => setTimeout(ok,20)); };
        await attendre();
        $("#flux").value = "factice";
        const images = () => Array.from(document.querySelectorAll("#essai-ia article img"), el => el.src);
        const modifications = [];
        for (const id of ["fast","quality"]) {
            $('[data-tab="'+id+'"]').click();
            const avant = images();
            $('[data-ia="image"][data-index="1"]').click();
            await attendre();
            modifications.push(images().map((src,i) => src !== avant[i]));
        }
        // Galerie antérieure à la v630. Chaque clic ne doit toucher qu'une seule case.
        const gpt = [], changements = [];
        const b64_json = dessin.toDataURL().split(",")[1];
        window.imageVersBlobPng = async () => blob;
        window.coutImageUSD = qualite => qualite === "low" ? .01 : .05;
        window.fetch = async (_, { body }) => {
            const form = body instanceof FormData;
            const d = form ? Object.fromEntries(body) : JSON.parse(body);
            gpt.push([d.quality, Number(d.n), !!(d.image || d["image[]"])]);
            return Response.json({ data: [{ b64_json }] });
        };
        $('[data-tab="gpt"]').click();
        for (let i=0;i<5;i++) {
            const avant = images();
            $('[data-ia="image"][data-index="'+i+'"]').click();
            await attendre();
            changements.push(images().map((src,j) => src !== avant[j]));
        }
        // (v697) L'image de référence de la race part avec son descriptif, à son rang après le portrait.
        const race = [];
        window.imageDeRace = async nom => new File([blob], nom + ".jpg");
        window.consigneImageRace = (nom, rang) => `Image ${rang} : ${nom}`;
        window.fetch = async (url, { body }) => {
            race.push([url.split("/").pop(), body.getAll("image[]").length, body.getAll("image").length, body.get("prompt").split("\n").at(-1)]);
            return Response.json({ data: [{ b64_json }] });
        };
        for (const i of [0,1]) { $('[data-ia="image"][data-index="'+i+'"]').click(); await attendre(); }
        return { envois, modifications, gpt, changements, race };
    });
    assert.deepEqual(resultat.envois.map(d=>d.mode),["fast","quality"]);
    for (const d of resultat.envois) {
        assert.match(d.prompt,/single piece of oiled walnut/);
        assert.match(d.prompt,/Fiche actualisée/);
        assert.equal(d.nombre,1);
        assert.deepEqual(d.taille,[1024,1024]);
        assert.deepEqual(d.coin,[255,0,255,255]);
        const [r,g,b] = d.centre;
        assert(r > 160 && r > g && g > b);
    }
    for (const changements of resultat.modifications) assert.deepEqual(changements,[false,true,false,false,false]);
    const indices = [0,1,2,3,4];
    assert.deepEqual(resultat.gpt, indices.map(i => ["low",1,i !== 0]));
    assert.deepEqual(resultat.changements, indices.map(i => indices.map(j => i === j)));
    assert.deepEqual(resultat.race, [["edits",1,0,"Image 1 : Humain"],["edits",2,0,"Image 2 : Humain"]]);
    console.log("OK · Pions FLUX centrés et régénération individuelle des cinq images GPT en Low");
} finally { await navigateur.close(); }
