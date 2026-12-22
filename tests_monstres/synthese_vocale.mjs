// (v654) LA SYNTHÈSE VOCALE : le modificateur de voix (voix_moteur.js), puis l'outil des Paramètres (synthese_vocale.js).
// Nico : « un bouton qui permet d'enregistrer un bout de voix et l'héberger sur Cloudinary ; cet extrait en répétition,
// quand on appuie sur un bouton, avec le modificateur de voix ; deux voix féminines et deux voix masculines ; des tirettes ».
// La voix d'essai est fabriquée ; le micro, Cloudinary et la base sont simulés.
import assert from "node:assert/strict";
import fs from "node:fs";
import { VOIX, TIRETTES, MoteurVoix, convertirVoix, mesurerVoix } from "../voix_moteur.js";
import { testerEnPartie } from "./partie_simulee.mjs";

const dire = (...m) => console.log(" ", ...m);
const pres = (a, b, ecart, quoi) => assert(Math.abs(a / b - 1) <= ecart, `${quoi} : ${a} au lieu de ${b}`);

// Une voix fabriquée : des battements à `f0`, dont la hauteur ondule, dans une gorge de `gorge` cm (quatre formants), par mots de 0,45 s.
function parole(fs, duree, f0, gorge) {
    const x = new Float32Array(Math.round(fs * duree)); let phase = 0, bas = 0;
    for (let i = 0; i < x.length; i++) {
        phase += f0 * (1 + 0.1 * Math.sin(2 * Math.PI * 1.3 * i / fs)) / fs;
        if (phase >= 1) { phase -= 1; const u = phase * fs / f0; x[i] += 1 - Math.min(1, u); if (i) x[i - 1] += Math.min(1, u); }
    }
    for (let i = 0; i < x.length; i++) { bas += (1 - Math.exp(-2 * Math.PI * 700 / fs)) * (x[i] - bas); const t = i / fs % 0.55; x[i] = (bas + 0.02 * x[i]) * Math.min(1, t / 0.03, Math.max(0, (0.45 - t) / 0.05)); }
    for (const [f, l] of [[500, 70], [1500, 90], [2500, 120], [3500, 170]]) {
        const r = Math.exp(-Math.PI * l / fs), c = 2 * r * Math.cos(2 * Math.PI * f * 17.2 / gorge / fs); let y1 = 0, y2 = 0;
        for (let i = 0; i < x.length; i++) { const y = x[i] * (1 - c + r * r) + c * y1 - r * r * y2; y2 = y1; y1 = y; x[i] = y; }
    }
    let pic = 0; for (const v of x) pic = Math.max(pic, Math.abs(v)); return x.map((v) => v / pic * 0.5);
}
// L'énergie entre deux fréquences (en dB), et la hauteur instant par instant.
function bande(x, fs, bas, haut) {
    const n = 1024; let e = 0;
    for (let d = 0; d + n <= x.length; d += n) for (let k = Math.ceil(bas * n / fs); k <= haut * n / fs; k++) { let a = 0, b = 0; for (let i = 0; i < n; i++) { const v = x[d + i] * (0.5 - 0.5 * Math.cos(2 * Math.PI * i / n)), w = 2 * Math.PI * k * i / n; a += v * Math.cos(w); b += v * Math.sin(w); } e += a * a + b * b; }
    return 10 * Math.log10(e + 1e-12);
}
function hauteurs(x, fs) {
    const m = new MoteurVoix(fs), y = new Float32Array(128), f = []; let k = 0;
    for (let i = 0; i + 128 <= x.length; i += 128) { m.traiter(x.subarray(i, i + 128), y); for (; k < m.h.nf; k++) if (m.h.f0[k & 1023]) f.push(m.h.f0[k & 1023]); }
    f.sort((a, b) => a - b); return { mediane: f[f.length >> 1], etendue: 12 * Math.log2(f[Math.floor(f.length * 0.9)] / f[Math.floor(f.length * 0.1)]) };
}
// Ressemblance d'un battement avec le suivant (1 : parfaitement régulier).
function regularite(x, fs, f0) {
    const T = fs / f0; let s = 0, n = 0;
    for (let d = 0; d + 3.3 * T < x.length; d += Math.round(3 * T)) {
        let mieux = 0, e = 0; for (let i = 0; i < T; i++) e += x[d + i] ** 2; if (e / T < 1e-4) continue;
        for (let t = Math.round(0.8 * T); t < 1.25 * T; t++) { let c = 0, a = 1e-9, b = 1e-9; for (let i = 0; i < 2 * T; i++) { c += x[d + i] * x[d + i + t]; a += x[d + i] ** 2; b += x[d + i + t] ** 2; } mieux = Math.max(mieux, c / Math.sqrt(a * b)); }
        s += mieux; n++;
    }
    return s / n;
}

// ---------------------------------------------------------------------
//  1. LE MOTEUR
// ---------------------------------------------------------------------
assert.deepEqual(VOIX.map((v) => v.genre).sort(), ["f", "f", "m", "m"]);
assert.equal(new Set(VOIX.map((v) => JSON.stringify(v.reglages) + JSON.stringify(v.timbre))).size, 4);
for (const v of VOIX) for (const t of TIRETTES) assert(v.reglages[t.cle] >= t.min && v.reglages[t.cle] <= t.max, v.nom + " " + t.cle);

const FS = 48000, homme = parole(FS, 2.2, 115, 17.2), femme = parole(FS, 2.2, 215, 14.6);
pres(mesurerVoix(homme, FS).hauteur, 115, 0.03, "voix d'homme mesurée"); pres(mesurerVoix(femme, FS).hauteur, 215, 0.03, "voix de femme mesurée");
assert.equal(mesurerVoix(new Float32Array(FS), FS), null);
for (const [qui, x] of [["homme", homme], ["femme", femme]]) for (const v of VOIX) {
    const { y, moteur } = convertirVoix(x, FS, v), h = hauteurs(y, FS).mediane;
    pres(h, v.reglages.hauteur, 0.05, `${v.nom} depuis une voix d'${qui}`); assert.equal(moteur.tard, 0);
    const direct = convertirVoix(x, FS, v, { profil: null }).y;                    // sans mesure d'avance : le futur vocal
    pres(hauteurs(direct.subarray(FS), FS).mediane, v.reglages.hauteur, 0.08, `${v.nom} en direct depuis une voix d'${qui}`);
}
dire("les quatre voix arrivent à leur hauteur, depuis un homme comme depuis une femme, mesurées d'avance ou suivies en direct");
// En direct, un sifflement faible avant la parole ne fausse pas les premiers mots (il décalait la voix pendant plusieurs secondes).
{
    const n = Math.round(0.45 * FS), premierMot = (fort) => {
        const x = new Float32Array(n + homme.length); for (let i = 0; i < n; i++) x[i] = fort * Math.sin(2 * Math.PI * 465 * i / FS); x.set(homme, n);
        return hauteurs(convertirVoix(x, FS, VOIX[2], { profil: null }).y.subarray(n, n + 0.45 * FS), FS).mediane;
    };
    pres(premierMot(0.005), premierMot(0), 0.05, "le premier mot, après un sifflement");
}

// « Ma voix » : la voix d'entrée, telle quelle, 60 ms plus tard.
const pareil = convertirVoix(homme, FS, { nature: true }), m0 = pareil.moteur; assert.equal(m0.D, 0.06 * FS);
{ let a = 0, b = 0, c = 0; homme.forEach((v, i) => { a += v * v; b += pareil.y[i] ** 2; c += v * pareil.y[i]; }); const r = c / Math.sqrt(a * b); assert(r > 0.97, "ma voix sans filtre : " + r); }   // (seuls les grondements sous 45 Hz partent)

// Chaque tirette fait ce qu'elle dit.
const neutre = { hauteur: 115, gorge: 17.2, bouche: 0, rauque: 0, souffle: 0, melodie: 100, chaleur: 0, eclat: 0 };
const avec = (r) => convertirVoix(homme, FS, { reglages: { ...neutre, ...r }, timbre: [], gain: 0 }).y;
const [plat, bouts] = [avec({}), {}]; for (const t of TIRETTES) bouts[t.cle] = [avec({ [t.cle]: t.min }), avec({ [t.cle]: t.max })];
const deux = (cle, f) => bouts[cle].map(f), relatif = (a, b) => (y) => bande(y, FS, a, b) - bande(y, FS, 100, 8000);
{
    const h = deux("hauteur", (y) => hauteurs(y, FS).mediane); assert(h[0] < 72 && h[1] > 300, "hauteur " + h);
    // la deuxième voyelle (1500 Hz ici) monte avec une gorge courte ou une bouche souriante
    const forme = (y) => bande(y, FS, 1560, 1800) - bande(y, FS, 1200, 1440), g = deux("gorge", (y) => bande(y, FS, 1900, 2200) - bande(y, FS, 1150, 1450)), b = deux("bouche", forme);
    assert(g[0] - g[1] > 12, "gorge " + g); assert(b[1] - b[0] > 6, "bouche " + b);
    const r = deux("rauque", (y) => regularite(y, FS, 115)); assert(r[0] - r[1] > 0.02, "rauque " + r);
    const s = deux("souffle", relatif(4500, 8000)); assert(s[1] - s[0] > 5, "souffle " + s);
    const m = deux("melodie", (y) => hauteurs(y, FS).etendue); assert(m[1] > 2.5 * m[0], "mélodie " + m);
    const c = deux("chaleur", relatif(90, 140)); assert(c[1] - c[0] > 6, "chaleur " + c);
    const e = deux("eclat", relatif(5000, 8000)); assert(e[1] - e[0] > 12, "éclat " + e);
    assert(Math.abs(bande(plat, FS, 100, 8000) - bande(homme, FS, 100, 8000)) < 2, "au neutre, le volume ne bouge pas");
}
dire("chaque tirette fait ce qu'elle dit");

// Rien ne le casse : silence, bruit, saturation, échantillons invalides, à toutes les fréquences des appareils.
for (const f of [16000, 24000, 44100, 48000, 96000]) {
    const voix = parole(f, 0.8, 130, 17.2); let g = 1; const bruit = voix.map(() => { g = (g * 1103515245 + 12345) & 0x7fffffff; return g / 0x3fffffff - 1; });
    const sons = { voix, sature: voix.map((v) => Math.max(-1, Math.min(1, v * 30))), bruit, silence: new Float32Array(voix.length), invalide: voix.map((v, i) => i > 4000 && i < 4010 ? NaN : v) };
    for (const [nom, x] of Object.entries(sons)) {
        const { y, moteur } = convertirVoix(x, f, VOIX[nom.length % 4], { profil: null }); let pic = 0, fin = 0;
        y.forEach((v, i) => { assert(Number.isFinite(v), `${nom} à ${f} Hz : échantillon invalide`); pic = Math.max(pic, Math.abs(v)); if (i > y.length / 2) fin = Math.max(fin, Math.abs(v)); });
        assert(pic < 0.981 && moteur.tard === 0, `${nom} à ${f} Hz : pic ${pic}, en retard ${moteur.tard}`); assert(nom === "silence" ? pic === 0 : fin > 0.02, `${nom} à ${f} Hz : ${fin}`);
    }
}
dire("silence, bruit, saturation, échantillons invalides, de 16 à 96 kHz : la voix tient, sans dépasser");

// ---------------------------------------------------------------------
//  2. L'OUTIL, DANS LE LIVRE
// ---------------------------------------------------------------------
const lire = (f) => fs.readFileSync(new URL("../" + f, import.meta.url), "utf8");
const OUTIL = lire("grimoire_parametres.js").match(/\.\/synthese_vocale\.js\?v=\d+/)[0], MOTEUR = lire("synthese_vocale.js").match(/\.\/voix_moteur\.js\?v=\d+/)[0];
function wav(x, f) { const b = Buffer.alloc(44 + x.length * 2); b.write("RIFF", 0); b.writeUInt32LE(36 + x.length * 2, 4); b.write("WAVEfmt ", 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(f, 24); b.writeUInt32LE(f * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write("data", 36); b.writeUInt32LE(x.length * 2, 40); x.forEach((v, i) => b.writeInt16LE(Math.round(v * 32767), 44 + i * 2)); return b; }
const [ANCIEN, NOUVEAU, AUTRE] = ["v5/Voix/ancien", "v9/Voix/nouveau", "v11/Voix/autre"].map((c) => `https://res.cloudinary.com/essai/video/upload/${c}.wav`);

const extrait = femme.slice(0, FS);          // une seconde, puis la demi-seconde de silence : un tour de boucle fait 1,5 s
await testerEnPartie(async ({ p, wait }) => {
    p.setDefaultTimeout(6000);
    const envois = [], lus = []; let refuser = true; const permis = { "Access-Control-Allow-Origin": "*" };
    await p.route("https://res.cloudinary.com/essai/**", (r) => { lus.push(r.request().url()); return r.fulfill({ contentType: "audio/wav", headers: permis, body: wav(extrait, FS) }); });
    await p.route("https://api.cloudinary.com/**", (r) => {
        const q = r.request(), corps = q.postDataBuffer(), champ = (c) => (corps.toString("latin1").match(new RegExp(`name="${c}"\\r\\n\\r\\n([^\\r]+)`)) || [])[1];
        const envoi = { geste: q.url().split("/essai/")[1], dossier: champ("folder"), cle: champ("public_id"), wav: corps.includes("WAVEfmt ") }; envois.push(envoi);
        if (envoi.geste === "video/upload" && refuser) return r.fulfill({ status: 503, headers: permis, body: "{}" });
        return r.fulfill({ contentType: "application/json", headers: permis, body: JSON.stringify({ secure_url: NOUVEAU, public_id: "Voix/nouveau" }) });
    });
    await p.evaluate(async ({ source, ANCIEN }) => {
        for (const [k, v] of [["CLOUD_NAME", "essai"], ["API_KEY", "cle"], ["API_SECRET", "secret"]]) localStorage.setItem("ivalis_CLOUDINARY_" + k, v);
        window.verifierMdpParametres = async () => true;
        window.__docs["Vocal_Config/synthese"] = { Extrait: ANCIEN, Voix: { charon: { hauteur: 95, gorge: 18.9, bouche: -65, rauque: 0, souffle: 14, melodie: 86, chaleur: 3, eclat: 999 } } };
        // (le faux réseau du banc n'atteint pas le fil audio : le module y passe par un Blob)
        const vrai = AudioWorklet.prototype.addModule;
        AudioWorklet.prototype.addModule = async function (u) { const t = await (await fetch(u)).text(); return vrai.call(this, URL.createObjectURL(new Blob([t], { type: "text/javascript" }))); };
        const parole = new Function("return " + source)(), ctx = new AudioContext(), x = parole(ctx.sampleRate, 6, 120, 17.2);
        window.__micros = []; window.__voix = "parle";
        window.__fluxMicro = () => { const d = ctx.createMediaStreamDestination(), s = ctx.createBufferSource(), b = ctx.createBuffer(1, x.length, ctx.sampleRate); if (window.__voix === "parle") b.copyToChannel(x, 0); s.buffer = b; s.loop = true; s.connect(d); s.start(); return d.stream; };
        navigator.mediaDevices.getUserMedia = async (c) => { if (window.__voix === "refuse") throw new DOMException("non", "NotAllowedError"); const f = window.__fluxMicro(); window.__micros.push({ c, f }); return f; };
        window.GRIMOIRE_PARAMETRES.ouvrir();
    }, { source: parole.toString(), ANCIEN });
    await wait(1800); await p.fill("#grimoire-mdp-param", "x"); await p.click("#grimoire-param-deverrouiller"); await wait(900);
    const ouvrir = async () => { await p.evaluate(() => document.querySelector("#grimoire-param-synthese").click()); await p.waitForSelector("#synthese-voix-callisto"); await wait(300); };
    await ouvrir();
    assert.deepEqual(await p.evaluate(() => [document.querySelectorAll(".grille-voix .carte-voix").length, document.querySelectorAll(".tirette-synthese").length]), [4, 8]);

    // Ce qui sort vraiment du filtre, sur un tour de boucle entier (la voix d'essai ondule) : sa hauteur, son volume.
    const sort = (ms = 1500) => p.evaluate(async ({ ms, OUTIL, MOTEUR }) => {
        const S = (await import(OUTIL)).etat(), { mesurerVoix } = await import(MOTEUR), l = S.lecture; if (!l) return { boucle: false, musique: document.getElementById("musique-ambiance").muted, micro: !!S.prise };
        const n = new AudioWorkletNode(S.ctx, "ivalis-prise"), t = []; n.port.onmessage = (e) => t.push(...e.data.t); l.sortie.connect(n).connect(S.ctx.destination);
        await new Promise((ok) => setTimeout(ok, ms)); n.disconnect(); window.__boucles = (window.__boucles || new Set()).add(l.source);
        const x = Float32Array.from(t); return { boucle: true, hauteur: Math.round(mesurerVoix(x, S.ctx.sampleRate)?.hauteur || 0), fort: Math.max(...x.slice(0, 48000)) > 0.05, musique: document.getElementById("musique-ambiance").muted, boucles: window.__boucles.size };
    }, { ms, OUTIL, MOTEUR });
    const note = () => p.textContent("#synthese-note"), valeur = (c) => p.inputValue("#synthese-tirette-" + c), ecrits = () => p.evaluate(() => window.__ecrits.filter((e) => e.chemin === "Vocal_Config/synthese").map((e) => e.data));

    // L'extrait déjà hébergé, dans une voix déjà réglée par la table (une valeur hors bornes est ramenée au bout).
    await p.click("#synthese-voix-charon"); await wait(900);
    let s = await sort(); dire("Charon, réglé à 95 Hz par la table :", s); assert(s.boucle && s.fort && s.musique); pres(s.hauteur, 95, 0.07, "Charon");
    assert.deepEqual([await valeur("hauteur"), await valeur("eclat"), await p.textContent("#synthese-tirettes .titre-encart-parametres")], ["95", "10", "Affiner Charon"]);
    if (process.env.CAPTURES) await p.screenshot({ path: process.env.CAPTURES + "/synthese-charon.png" });
    // Une autre voix : la même boucle, sans coupure. Puis une tirette, entendue tout de suite et gardée pour tous.
    await p.click("#synthese-voix-callisto"); await wait(500); s = await sort(); dire("Callisto :", s); pres(s.hauteur, 226, 0.07, "Callisto");
    await p.locator("#synthese-tirette-hauteur").fill("290"); await wait(500); s = await sort(); dire("Callisto poussée à 290 Hz :", s); pres(s.hauteur, 290, 0.07, "la tirette"); assert.equal(s.boucles, 1);
    let e = await ecrits(); assert.deepEqual(e.at(-1), { Voix: { callisto: { ...VOIX[0].reglages, hauteur: 290 } } }); assert.match(await p.textContent("#synthese-garde"), /Gardé/);
    await p.click("#synthese-origine"); await wait(500); assert.equal(await valeur("hauteur"), "226"); e = await ecrits(); assert.deepEqual(e.at(-1), { Voix: { callisto: "x" } });
    s = await sort(); pres(s.hauteur, 226, 0.07, "Callisto d'origine"); assert(await p.isDisabled("#synthese-origine"));
    // Ma voix, pour comparer ; un second appui arrête tout.
    await p.click("#synthese-voix-nature"); await wait(400); s = await sort(); dire("Ma voix :", s); pres(s.hauteur, mesurerVoix(extrait, FS).hauteur, 0.03, "ma voix");
    await p.click("#synthese-voix-nature"); await wait(200); assert.deepEqual(await sort(), { boucle: false, musique: false, micro: false });

    // Enregistrer : le micro, l'arrêt, l'envoi (Cloudinary d'abord saturé), l'ancien extrait effacé une fois le nouveau gardé.
    await p.click("#synthese-enregistrer"); await wait(2600); if (process.env.CAPTURES) await p.screenshot({ path: process.env.CAPTURES + "/synthese-prise.png" });
    assert.match(await p.textContent("#synthese-arreter"), /Arrêter\s+[23] s/); await p.click("#synthese-arreter"); await wait(700);
    assert.match(await note(), /échoué : Cloudinary saturé/); assert.equal((await ecrits()).length, 2); refuser = false;
    const reessayer = async () => { await p.click('[data-action="param-synthese-envoyer"]'); await wait(600); };
    await p.click("#synthese-voix-medee"); await wait(500); assert.match(await note(), /échoué/); await p.click("#synthese-voix-medee");   // écouter ne cache pas l'échec
    // …une adresse que la base refuse : le fichier déposé est retiré, l'ancien extrait reste, on peut encore réessayer.
    await p.evaluate(() => { window.__gardes = window.__ecrits; window.__ecrits = { push() { throw new Error("refusé"); } }; }); await reessayer();
    await p.evaluate(() => { window.__ecrits = window.__gardes; }); assert.match(await note(), /échoué : son adresse n'a pas pu être gardée/);
    await reessayer(); assert.match(await note(), /hébergé sur Cloudinary/);
    const depot = { geste: "video/upload", dossier: "Voix", cle: undefined, wav: true }, retrait = (cle) => ({ geste: "video/destroy", dossier: undefined, cle, wav: false });
    assert.deepEqual(envois, [depot, depot, retrait("Voix/nouveau"), depot, retrait("Voix/ancien")]);
    assert.deepEqual((await ecrits()).at(-1), { Extrait: NOUVEAU });
    const micro = await p.evaluate(() => window.__micros.map((m) => ({ audio: m.c.audio, video: m.c.video, ferme: m.f.getTracks().every((t) => t.readyState === "ended") })));
    assert.deepEqual(micro, [{ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }, video: false, ferme: true }]);
    await p.click("#synthese-voix-medee"); await wait(500); s = await sort(3300); dire("Le nouvel extrait dans la voix de Médée :", s); pres(s.hauteur, 178, 0.07, "Médée"); assert.equal(s.boucles, 2);

    // Quitter la page : plus de boucle, plus de micro, la musique revient.
    await p.click('#grimoire-page-3 [data-action="param-menu"]'); await wait(500); assert.deepEqual(await sort(), { boucle: false, musique: false, micro: false });
    // Rouverte : ce qu'un autre appareil a gardé entre-temps (un autre extrait, une voix retouchée).
    await p.evaluate((d) => { window.__docs["Vocal_Config/synthese"] = d; }, { Extrait: AUTRE, Voix: { lysandre: { ...VOIX[2].reglages, hauteur: 150 } } }); lus.length = 0;
    await ouvrir(); await p.click("#synthese-voix-lysandre"); await wait(700); pres((await sort()).hauteur, 150, 0.07, "Lysandre, réglé ailleurs"); assert.deepEqual(lus, [AUTRE]);
    await p.evaluate(() => window.GRIMOIRE.allerALaPage ? window.GRIMOIRE.allerALaPage(1) : document.querySelector("[data-onglet]").click()); await wait(2500); assert.deepEqual(await sort(), { boucle: false, musique: false, micro: false });

    // Le micro du vocal déjà ouvert sert de copie ; le silence et le refus se disent.
    await p.evaluate(() => window.GRIMOIRE_PARAMETRES.ouvrir()); await wait(1800); await p.fill("#grimoire-mdp-param", "x"); await p.click("#grimoire-param-deverrouiller"); await wait(900); await ouvrir();
    await p.evaluate(() => { window.__vraieCopie = window.GRIMOIRE_VOCAL.copierMicroPourRecit; window.GRIMOIRE_VOCAL.copierMicroPourRecit = () => window.__fluxMicro(); });
    await p.click("#synthese-enregistrer"); await wait(1500); assert.equal(await p.evaluate(() => window.__micros.length), 1); await p.click('#grimoire-page-3 [data-action="param-menu"]'); await wait(400);
    assert.deepEqual(await sort(), { boucle: false, musique: false, micro: false }); assert.equal(envois.length, 5);
    await p.evaluate(() => { window.GRIMOIRE_VOCAL.copierMicroPourRecit = window.__vraieCopie; window.__voix = "muet"; }); await ouvrir();
    await p.click("#synthese-enregistrer"); await wait(900); await p.click("#synthese-arreter"); await wait(400); assert.match(await note(), /pas entendu de voix/); assert.equal(envois.length, 5);
    await p.evaluate(() => { window.__voix = "refuse"; }); await p.click("#synthese-enregistrer"); await wait(300); assert.match(await note(), /Micro refusé/); assert(await p.isVisible("#synthese-enregistrer"));
    // Le son suspendu par l'appareil (un appel) : l'arrêt garde ce qui a déjà été entendu.
    await p.evaluate(() => { window.__voix = "parle"; }); await p.click("#synthese-enregistrer"); await wait(1800);
    await p.evaluate(async (O) => { (await import(O)).etat().prise.noeud.port.postMessage = () => {}; }, OUTIL); await p.click("#synthese-arreter"); await wait(1300);
    assert.match(await note(), /hébergé sur Cloudinary/); assert.deepEqual(envois.slice(5), [depot, retrait("Voix/autre")]);
    dire("enregistrer, héberger, écouter en boucle, affiner, quitter : tout y est");
});
console.log("Synthèse vocale : OK");
