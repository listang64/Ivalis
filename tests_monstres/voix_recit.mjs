// (v655) LA VOIX DU PERSONNAGE, EN DIRECT DANS LE VOCAL. Nico : « en RP oral, quand on clique pour enregistrer ce que dit le
// personnage (pas ce qu'il fait), ça change en direct la voix du joueur pour prendre celle de son personnage, pour que les
// autres joueurs entendent la voix du personnage parler. » Les autres joueurs sont de vraies connexions WebRTC : le banc
// mesure ce qu'elles reçoivent. Le micro (une voix à 120 Hz), la reconnaissance vocale et la base sont simulés.
import assert from "node:assert/strict";
import fs from "node:fs";
import { VOIX, convertirVoix, mesurerVoix } from "../voix_moteur.js";
import { testerEnPartie } from "./partie_simulee.mjs";
import { microEssai, parole } from "./voix_essai.mjs";

const dire = (...m) => console.log(" ", ...m);
const pres = (a, b, ecart, quoi) => assert(Math.abs(a / b - 1) <= ecart, `${quoi} : ${a} au lieu de ${b}`);
const MOTEUR = fs.readFileSync(new URL("../vocal.js", import.meta.url), "utf8").match(/\.\/voix_moteur\.js\?v=\d+/)[0];
const CALLISTO = { base: "callisto", reglages: VOIX[0].reglages, origine: { hauteur: 122, gorge: 17.2 } }, CHARON = { base: "charon", reglages: { ...VOIX[3].reglages, hauteur: 75 } };

// Sans extrait du joueur, le filtre suit sa voix en direct : juste dès le premier quart de seconde, qu'elle soit grave ou aiguë.
for (const [f0, gorge] of [[95, 17.6], [120, 17.2], [215, 14.6], [250, 14.2]]) {
    const { y } = convertirVoix(parole(48000, 0.6, f0, gorge), 48000, VOIX[0], { profil: null }), h = Math.round(mesurerVoix(y.subarray(0, 12000), 48000).hauteur);
    dire(`une voix à ${f0} Hz, son premier quart de seconde en Callisto :`, h); pres(h, 226, 0.08, `le premier mot d'une voix à ${f0} Hz`);
}

await testerEnPartie(async ({ p, wait, select }) => {
    p.setDefaultTimeout(6000);
    await p.context().grantPermissions(["microphone"]); await microEssai(p, 120);
    await p.evaluate(async ({ MOTEUR, voix }) => {
        const { preparerSon, mesurerVoix } = await import(MOTEUR), ctx = new AudioContext(); await preparerSon(ctx);
        window.SpeechRecognition = class { start(piste) { window.__reco = piste; } stop() { this.onend(); } abort() {} };
        window.PERSOS_JOUEURS_PARTIE[0].voix = voix;
        // La base du vocal : les joueurs présents, et leurs signaux.
        const ecoutes = {}, presents = {}, autres = window.__autres = {}, V = window.GRIMOIRE_VOCAL; let n = 0;
        window.__ecouter = (ref, f) => { ecoutes[ref.col] = f; return () => { delete ecoutes[ref.col]; }; };
        window.__ajouter = (col, s) => { if (col === "Vocal/P1/Signaux") autres[s.A].recevoir(s); };
        V.sortir(); V.entrer("P1");
        // Un autre joueur arrive dans le vocal. Le plus petit identifiant appelle : J0 appelle J1, J1 appelle J2 et J3.
        window.__arrive = (id) => {
            const pc = new RTCPeerConnection(), session = "S" + id; let appel = "A" + id, file = Promise.resolve();
            const envoyer = (Type, donnees) => ecoutes["Vocal/P1/Signaux"]({ docChanges: () => [{ type: "added", doc: { id: "s" + n++, data: () => ({ De: id, A: "J1", DeSession: session, ASession: V.etat().session, Type, Donnees: JSON.stringify(donnees), Quand: Date.now(), Appel: appel }) } }] });
            const autre = autres[id] = { pc, recevoir: (s) => { file = file.then(async () => {
                const d = JSON.parse(s.Donnees); appel = s.Appel;
                if (s.Type === "ice") return pc.addIceCandidate(d);
                await pc.setRemoteDescription(d); if (s.Type === "offre") { await pc.setLocalDescription(await pc.createAnswer()); envoyer("reponse", pc.localDescription); }
            }); } };
            pc.onicecandidate = (e) => { if (e.candidate) envoyer("ice", e.candidate); };
            pc.ontrack = ({ track }) => {
                const flux = new MediaStream([track]), a = new Audio(); a.muted = true; a.srcObject = flux; a.play(); autre.audio = a;      // (Chrome ne lit une piste distante que si une balise la joue)
                autre.prise = new AudioWorkletNode(ctx, "ivalis-prise"); ctx.createMediaStreamSource(flux).connect(autre.prise).connect(ctx.destination); autre.prise.port.onmessage = (e) => { if (autre.x) autre.x.push(...e.data.t); };
            };
            presents[id] = { Nom: id, Etat: "ok", Vu: Date.now() + 1e6, Session: session };
            ecoutes["Vocal/P1/Presents"]({ forEach: (f) => Object.keys(presents).forEach((k) => f({ id: k, data: () => presents[k] })) });
            if (id < "J1") { pc.addTransceiver("audio", { direction: "recvonly" }); pc.setLocalDescription().then(() => envoyer("offre", pc.localDescription)); }
        };
        // Ce que ce joueur entend pendant `ms` : la hauteur de la voix, et son volume.
        window.__entend = async (id, ms) => {
            const o = autres[id]; o.x = []; await new Promise((ok) => setTimeout(ok, ms)); const x = Float32Array.from(o.x); o.x = null;
            return { hauteur: Math.round(mesurerVoix(x, ctx.sampleRate)?.hauteur || 0), pic: +Math.max(0, ...x.map(Math.abs)).toFixed(3) };
        };
        window.__piste = async (piste, ms) => { const n = new AudioWorkletNode(ctx, "ivalis-prise"), t = []; n.port.onmessage = (e) => t.push(...e.data.t); const s = ctx.createMediaStreamSource(new MediaStream([piste])); s.connect(n).connect(ctx.destination); await new Promise((ok) => setTimeout(ok, ms)); s.disconnect(); n.disconnect(); return Math.round(mesurerVoix(Float32Array.from(t), ctx.sampleRate)?.hauteur || 0); };
        await V.rejoindre(); window.__arrive("J2");
    }, { MOTEUR, voix: CALLISTO });
    const relie = (id) => p.waitForFunction((id) => window.__autres[id].pc.connectionState === "connected" && window.__autres[id].prise, id), entend = (id = "J2", ms = 1600) => p.evaluate(({ id, ms }) => window.__entend(id, ms), { id, ms });
    const vocal = () => p.evaluate(() => window.GRIMOIRE_VOCAL.etat());
    await relie("J2");

    // La page du récit, en mode oral : les vrais boutons.
    await select("recit"); await wait(2000);
    await p.evaluate(() => {
        const d = window.PARTIE_DATA; d.Lieu_Actuel = "B-1"; d.Position_Groupe = { Region: 2, x: .4, y: .3 }; window.appliquerVoyageDeLaPartie(d); window.livreRecitPartie(d);
        window.livreRecitMessages([{ id: "a", idDoc: "a", Auteur_ID: "Narrateur", Est_Narration_IA: true, Texte: "Les braises rougeoient dans la forge.", Timestamp: 1 }], { initial: true }); window.GRIMOIRE_RECIT.allerAuRecit();
    });
    await wait(1800); await p.click(".mode-rp");
    const tenir = async (type) => { const z = await p.locator(`.plume-rp [data-type=${type}]`).boundingBox(); await p.mouse.move(z.x + z.width / 2, z.y + z.height / 2); await p.mouse.down(); await p.waitForSelector(`[data-type=${type}].ecoute`); }, lacher = async () => { await p.mouse.up(); await wait(600); };
    let e = await entend(); dire("il parle à la table :", e); pres(e.hauteur, 120, 0.07, "sa voix"); assert(e.pic > 0.1);

    // « Paroles » tenu : les autres entendent le personnage, dès le premier mot ; la reconnaissance vocale, elle, écoute le joueur.
    await p.waitForFunction(() => window.GRIMOIRE_VOCAL.etat().masque === "pret");                       // (préparé d'avance : un de ses héros a une voix)
    await tenir("Dire"); await wait(250); e = await entend("J2", 700); dire("« Paroles », le premier mot :", e); pres(e.hauteur, 226, 0.1, "Callisto, dès le premier mot"); assert(e.pic > 0.1);
    const [suite, reco] = await Promise.all([entend(), p.evaluate(() => window.__piste(window.__reco, 1600))]); dire("puis :", suite, "; la reconnaissance entend", reco); pres(suite.hauteur, 226, 0.07, "Callisto"); pres(reco, 120, 0.07, "la dictée");
    // Deux joueurs arrivent pendant qu'il parle : l'un est appelé, l'autre appelle. Eux aussi entendent le personnage.
    await p.evaluate(() => { window.__arrive("J3"); window.__arrive("J0"); }); await Promise.all([relie("J3"), relie("J0")]); await wait(300);
    for (const x of await Promise.all([entend("J3"), entend("J0")])) pres(x.hauteur, 226, 0.07, "un joueur arrivé pendant ses paroles");
    // Relâché : sa voix revient, pour tous.
    await lacher(); const tous = () => Promise.all(["J2", "J3", "J0"].map((id) => entend(id))); let t = await tous(); dire("relâché :", ...t.map((x) => x.hauteur)); for (const x of t) pres(x.hauteur, 120, 0.07, "relâché");
    // « Actions » : ce que le personnage fait se dit avec la voix du joueur.
    await tenir("Faire"); await wait(300); e = await entend(); dire("« Actions » :", e); pres(e.hauteur, 120, 0.07, "ses actions"); assert.equal((await vocal()).masque, "pret"); await lacher();
    // Le micro coupé : un silence, même en tenant « Paroles ».
    await p.evaluate(() => window.GRIMOIRE_VOCAL.couperMicro()); await tenir("Dire"); await wait(500); e = await entend(); dire("micro coupé :", e); assert(e.pic < 0.002); await lacher(); await p.evaluate(() => window.GRIMOIRE_VOCAL.couperMicro());
    // L'appareil suspend le son pendant ses paroles : sa vraie voix passe (pas de silence), puis celle du personnage quand le son revient.
    await tenir("Dire"); await p.evaluate(() => { const c = window.GRIMOIRE_VOCAL.ctx(); c.resume = async () => {}; return c.suspend(); }); await wait(300); e = await entend(); dire("son suspendu :", e); pres(e.hauteur, 120, 0.07, "son suspendu"); assert(e.pic > 0.1);
    await p.evaluate(() => { const c = window.GRIMOIRE_VOCAL.ctx(); delete c.resume; return c.resume(); }); await wait(500); e = await entend(); dire("son revenu :", e); pres(e.hauteur, 226, 0.07, "son revenu"); await lacher();

    // Un autre héros : Charon, sans extrait du joueur (sa voix est suivie en direct). Un héros sans voix : celle du joueur.
    await p.evaluate((voix) => { window.PERSOS_JOUEURS_PARTIE[0].voix = voix; }, CHARON); await tenir("Dire"); await wait(1000); e = await entend(); dire("Charon à 75 Hz :", e); pres(e.hauteur, 75, 0.08, "Charon"); await lacher();
    await p.evaluate(() => { window.PERSOS_JOUEURS_PARTIE[0].voix = null; }); await tenir("Dire"); await wait(300); e = await entend(); dire("un héros sans voix à lui :", e); pres(e.hauteur, 120, 0.07, "sans voix"); await lacher();
    // Le vocal quitté : plus de filtre. Rejoint : il se prépare à nouveau.
    await p.evaluate(() => window.GRIMOIRE_VOCAL.quitter()); assert.deepEqual([(await vocal()).masque, (await vocal()).micro], ["", "aucun"]);
    await p.evaluate((voix) => { window.PERSOS_JOUEURS_PARTIE[0].voix = voix; return window.GRIMOIRE_VOCAL.rejoindre(); }, CHARON); await p.waitForFunction(() => window.GRIMOIRE_VOCAL.etat().masque === "pret");
});
console.log("La voix du personnage, dans le récit : OK");
