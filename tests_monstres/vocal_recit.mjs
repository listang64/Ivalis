// On mesure le son sur la piste envoyée par WebRTC. Le matériel,
// le service de reconnaissance et le serveur de partie sont simulés.
import assert from "node:assert/strict";
import { testerEnPartie } from "./partie_simulee.mjs";

await testerEnPartie(async ({ p }) => {
    const resultat = await p.evaluate(async () => {
        const { dicter } = await import("./plume_recit.js");
        const vocal = window.GRIMOIRE_VOCAL;
        const attendre = ms => new Promise(resolve => setTimeout(resolve, ms));
        const contexte = new AudioContext();
        await contexte.resume();
        const source = contexte.createOscillator();
        const sortie = contexte.createMediaStreamDestination();
        source.connect(sortie);
        source.start();
        let ouvertures = 0, reco;
        window.SpeechRecognition = class {
            start(piste) { this.piste = piste; reco = this; }
            stop() { this.onend(); }
            abort() {}
        };
        let original;
        navigator.mediaDevices.getUserMedia = async () => {
            ouvertures++;
            const flux = sortie.stream.clone();
            original = flux.getAudioTracks()[0];
            return flux;
        };
        const connexion = new RTCPeerConnection();
        const bouton = document.createElement("button");
        bouton.innerHTML = '<span class="niveau-rp"><i></i></span>';
        const parler = () => dicter(bouton, () => {}, () => {});
        try {
            await vocal.rejoindre();
            const piste = original;
            const envoi = connexion.addTrack(piste);
            const analyse = contexte.createAnalyser();
            contexte.createMediaStreamSource(new MediaStream([envoi.track])).connect(analyse);
            const signal = new Float32Array(analyse.fftSize);
            const energie = () => {
                if (envoi.track !== piste || piste.readyState !== "live" || !piste.enabled) return 0;
                analyse.getFloatTimeDomainData(signal);
                return signal.reduce((s, n) => s + n * n, 0) / signal.length;
            };
            for (let n = 0; n < 60 && !energie(); n++) await attendre(100);
            const avant = energie();
            const parole = parler();
            const copie = reco.piste;
            await attendre(600);
            const pendant = energie();
            const actif = vocal.etat();
            parole.relacher();
            await attendre(400);
            const apres = energie();
            vocal.couperMicro();
            await attendre(350);
            const debutSilence = energie();
            const action = parler();
            const muet = !piste.enabled && vocal.etat().coupe;
            await attendre(550);
            const finSilence = energie();
            action.annuler();
            const conserve = !piste.enabled && vocal.etat().coupe && original === piste;
            vocal.couperMicro();
            const nombre = ouvertures;
            window.dispatchEvent(new CustomEvent("ivalis-dictee", { detail: { active: true } }));
            const prive = vocal.etat().dictee && piste.readyState === "ended";
            window.dispatchEvent(new CustomEvent("ivalis-dictee", { detail: { active: false } }));
            await attendre(100);
            return { avant, pendant, apres, muet, conserve, debutSilence, finSilence, prive, nombre,
                actif: actif.micro === "ok" && !actif.dictee, copieFermee: copie !== piste && copie?.readyState === "ended",
                reprise: vocal.etat().micro === "ok" };
        } finally {
            connexion.close(); vocal.quitter(); source.stop(); await contexte.close();
        }
    });
    console.log(resultat);
    assert(Math.min(resultat.avant, resultat.pendant, resultat.apres) > .1);
    assert(resultat.actif && resultat.copieFermee && resultat.nombre === 1);
    assert(resultat.muet && resultat.conserve && resultat.finSilence === 0 && resultat.debutSilence === 0);
    assert(resultat.prive && resultat.reprise);
});
