// =========================================================================
//  IVALIS — LA SYNTHÈSE VOCALE (v654), un outil de l'atelier (Paramètres)
// =========================================================================
//  Nico : « dans paramètres, tu vas me créer un nouvel outil synthèse vocale.
//  Dedans, un bouton qui permet d'enregistrer un bout de voix et l'héberger sur
//  Cloudinary. Et ensuite en dessous, cet extrait de voix en répétition, quand
//  on appuie sur un bouton avec le modificateur de voix […] deux voix féminines
//  et deux voix masculines […] et la possibilité d'affiner avec des tirettes. »
//
//  À gauche : l'enregistrement, puis les quatre voix de voix_moteur.js et « ma
//  voix ». Un appui, l'extrait tourne en boucle dans cette voix ; un autre appui
//  l'arrête. À droite : les tirettes de la voix choisie, entendues tout de suite.
//
//  Gardé pour toute la table dans Vocal_Config/synthese :
//    { Extrait: "https://…/Voix/….wav", Voix: { callisto: { hauteur: 230, … } } }
//  (seules les voix retouchées y sont). Chargé à la demande par grimoire_parametres.js.
//
//  (v655) Nico : « intègre ce module à la création de personnage : un bouton Voix ;
//  dedans, choisir sa voix d'origine ou une voix pré-enregistrée, qu'on peut modifier
//  à souhait ; et quand on enregistre, ça enregistre les paramètres de voix pour ce
//  personnage ». La même double page, ouverte par grimoire_creation.js avec `perso` :
//  elle ne touche ni à la table ni à Cloudinary, l'extrait reste sur l'appareil, et
//  la voix choisie est rendue par perso.garder(voix, nom).
// =========================================================================
import { db } from "./firebase-config.js?v=2";
import { doc, getDoc, setDoc, deleteField } from "https://www.gstatic.com/firebasejs/9.23.0/firebase-firestore.js";
import { VOIX, TIRETTES, NEUTRE, creerFiltreVoix, filtreDe, mesurerVoix, preparerSon } from "./voix_moteur.js?v=2";

const DUREE_MAX = 20;                    // secondes d'un extrait
const ref = () => doc(db, "Vocal_Config", "synthese");
const neuf = () => ({
    lu: false, adresse: "", reglages: {},   // ce qui est gardé dans la base
    extrait: null,                       // { x, fs, profil, wav } : la voix, prête à tourner
    choix: VOIX[0].cle, joue: "",        // la voix réglée à droite ; celle qu'on entend ("" : aucune, "nature" : ma voix)
    ctx: null, prise: null, lecture: null,
    note: "", alerte: false, envoi: false, aEnvoyer: false, garde: ""
});
const TABLE = neuf();
let S = TABLE;                           // (v655) la page ouverte : l'outil de la table, ou la voix d'un personnage (S.perso)
let A = null;                            // les dessins et les gestes (cadre, fleuron, geste), donnés par la page qui l'ouvre
const $ = (id) => document.getElementById(id);
const secondes = (s) => Math.round(s) + " s";
const voixDe = (cle) => VOIX.find(v => v.cle === cle);
// Une voix, retouchée par la table, puis par le personnage. « nature » (v655) : ma voix, telle que mon extrait l'a mesurée.
const reglagesDe = (cle) => ({ ...(cle === "nature" ? maVoix() : { ...voixDe(cle).reglages, ...TABLE.reglages[cle] }), ...S.reglages[cle] });
const maVoix = () => { const p = S.extrait.profil; return { ...NEUTRE, hauteur: Math.round(p.hauteur), gorge: Math.round(p.gorge * 10) / 10 }; };

// ---------------------------------------------------------------------
//  LA BASE
// ---------------------------------------------------------------------
// Relue à chaque ouverture : l'extrait a pu être enregistré, ou une voix retouchée, sur un autre appareil.
export async function charger() {
    if (TABLE.envoi) return;
    try {
        const s = await getDoc(ref()), d = (s.exists() && s.data()) || {}, adresse = typeof d.Extrait === "string" ? d.Extrait : "";
        if (adresse !== TABLE.adresse && !TABLE.aEnvoyer) TABLE.extrait = null;
        TABLE.adresse = adresse; TABLE.reglages = {};
        for (const v of VOIX) {
            const r = d.Voix && d.Voix[v.cle]; if (!r) continue;
            TABLE.reglages[v.cle] = Object.fromEntries(TIRETTES.map(t => [t.cle, Number.isFinite(r[t.cle]) ? Math.min(t.max, Math.max(t.min, r[t.cle])) : v.reglages[t.cle]]));
        }
        TABLE.lu = true;
    } catch (e) { console.error("Synthèse vocale : la lecture", e); }
}
async function garder(maj) {
    try { await setDoc(ref(), maj, { merge: true }); return true; }
    catch (e) { console.error("Synthèse vocale : l'enregistrement", e); return false; }
}

// ---------------------------------------------------------------------
//  LES PAGES
// ---------------------------------------------------------------------
// (v655) `perso` : { garder }, un objet par personnage en création ; l'outil y range où il en est, d'une ouverture à l'autre.
export function html(aide, perso) {
    A = aide;
    S = perso ? (perso.etat = perso.etat || Object.assign(neuf(), { perso, choix: "nature" })) : TABLE;
    S.ctx = TABLE.ctx;                                                     // (iPad) un seul son ouvert pour les deux
    return [
        `<div class="contenu-page page-parametres-g page-synthese">
           <div class="sur-titre-parametres">${perso ? "Le nouvel aventurier" : "L'atelier"}</div>
           <div class="titre-page-fiche titre-parametres">${perso ? "Sa voix" : "Synthèse vocale"}</div>
           ${A.fleuron}
           <div id="synthese-prise"></div>
           <div id="synthese-voix"></div>
           ${perso ? `<button type="button" class="lien-fiche revenir-parametres" ${A.geste("revenir")}>‹ Revenir aux champs</button>`
                : `<button type="button" class="lien-fiche revenir-parametres" data-action="param-menu">← Retour aux paramètres</button>`}
         </div>`,
        `<div class="contenu-page page-parametres-d page-synthese defile-fiche"><div id="synthese-tirettes"></div></div>`
    ];
}
export function rempli() {
    if (S === TABLE && !S.lu) { S.note = "L'extrait et les réglages gardés n'ont pas pu être lus (connexion ?)."; S.alerte = true; }
    dessinerPrise(); dessinerVoix(); dessinerTirettes();
}
function noter(texte, alerte = false, s = S) {
    s.note = texte; s.alerte = alerte; if (s !== S) return;
    const p = $("synthese-note"); if (p) { p.textContent = texte; p.classList.toggle("alerte-export", alerte); p.classList.toggle("discret", !alerte); }
}
const bouton = (id, texte, geste) => `<button type="button" class="bouton-grimoire" id="${id}" ${A.geste(geste)}>${A.cadre(id, 1.6)}<span>${texte}</span></button>`;
// L'enregistrement : le bouton, l'onde de l'extrait, où il en est.
function dessinerPrise() {
    const z = $("synthese-prise"); if (!z) return;
    const p = S.prise;
    z.innerHTML = `${p ? bouton("synthese-arreter", `<i class="point-prise"></i>Arrêter <b id="synthese-temps">${secondes(p.duree)}</b>`, "arreter")
            : bouton("synthese-enregistrer", S.extrait || S.adresse ? "Enregistrer un autre extrait" : "Enregistrer un extrait", "enregistrer")}
        <canvas class="onde-synthese" id="synthese-onde" width="900" height="120" aria-hidden="true"></canvas>
        <p class="texte-parametres ${S.alerte ? "alerte-export" : "discret"}" id="synthese-note" aria-live="polite"></p>
        ${S.aEnvoyer && !S.envoi && !p ? `<button type="button" class="lien-fiche lien-synthese" ${A.geste("envoyer")}>Réessayer l'envoi</button>` : ""}`;
    if (S.envoi) $("synthese-enregistrer").disabled = true;
    if (!S.note && !p) noter(S.extrait || S.adresse ? "Appuie sur une voix : ton extrait tourne en boucle."
        : `${S.perso ? "Parle, et entends-toi dans chaque voix." : "Parle normalement, comme à la table."} ${DUREE_MAX} secondes au plus.`);
    else noter(S.note, S.alerte);
    peindreOnde();
}
// Les quatre voix, et la mienne pour comparer.
function dessinerVoix() {
    const z = $("synthese-voix"); if (!z) return;
    const carte = (cle, nom, dit, genre) => {
        const joue = S.joue === cle, choisie = cle === S.choix;
        return `<button type="button" class="entree-parametre carte-voix${joue ? " joue" : ""}${choisie ? " choisie" : ""}" id="synthese-voix-${cle}" ${A.geste("voix")} data-cle="${cle}" aria-pressed="${joue}">
            ${A.cadre("synthese-" + cle, 1.1)}<span class="nom-carte-voix"><i class="signe-voix">${joue ? "■" : "▶"}</i>${nom}${genre ? ` <em>${genre === "f" ? "♀" : "♂"}</em>` : ""}</span><span class="dit-carte-voix">${dit}</span></button>`;
    };
    z.innerHTML = `<div class="titre-encart-parametres">${S.perso ? "Choisis sa voix" : "L'extrait en boucle"}</div>
        <div class="grille-voix">${VOIX.map(v => carte(v.cle, v.nom, v.dit, v.genre)).join("")}</div>
        ${S.perso ? carte("nature", "Ma voix d'origine", "telle quelle, ou retouchée à ton goût", "") : carte("nature", "Ma voix", "sans filtre, pour comparer", "")}`;
}
const dire = (t, v) => `${t.signe && v > 0 ? "+" : ""}${String(v).replace(".", ",").replace("-", "−")}${t.unite ? " " + t.unite : ""}`;
const pct = (t, v) => ((v - t.min) / (t.max - t.min) * 100).toFixed(1) + "%";
function dessinerTirettes() {
    const z = $("synthese-tirettes"); if (!z) return;
    const v = voixDe(S.choix), r = v || S.extrait ? reglagesDe(S.choix) : null, retouchee = !!S.reglages[S.choix];   // (v655) sans extrait à moi, ma voix n'a pas de mesures à retoucher
    z.innerHTML = `<div class="titre-encart-parametres">Affiner ${v ? v.nom : "ta voix"}</div>
        <p class="texte-parametres discret">${v ? `Voix ${v.genre === "f" ? "féminine" : "masculine"}, ${v.dit}.` : r ? "Ta voix d'origine, telle que ton extrait l'a gardée." : "Ta voix d'origine, telle quelle. Pour la retoucher, enregistre d'abord un extrait."}</p>
        <div class="tirettes-synthese">${(r ? TIRETTES : []).map(t => `<label class="ligne-tirette"><span class="nom-tirette">${t.nom}</span>
            <input type="range" class="tirette-synthese" id="synthese-tirette-${t.cle}" data-cle="${t.cle}" min="${t.min}" max="${t.max}" step="${t.pas}" value="${r[t.cle]}" style="--pct:${pct(t, r[t.cle])}">
            <output>${dire(t, r[t.cle])}</output><span class="bouts-tirette"><i>${t.bas}</i><i>${t.haut}</i></span></label>`).join("")}</div>
        <p class="texte-parametres discret" id="synthese-garde" aria-live="polite">${S.garde}</p>
        <button type="button" class="lien-fiche lien-synthese" id="synthese-origine" ${A.geste("origine")}${retouchee ? "" : " disabled"}>Revenir aux réglages d'origine</button>
        ${S.perso ? bouton("synthese-garder", "Donner cette voix à ce héros", "garder") : ""}`;
    const boite = z.querySelector(".tirettes-synthese");
    boite.addEventListener("input", (ev) => {
        const t = TIRETTES.find(x => x.cle === ev.target.dataset.cle); if (!t) return;
        const n = Number(ev.target.value);
        S.reglages[S.choix] = { ...reglagesDe(S.choix), [t.cle]: n };
        ev.target.style.setProperty("--pct", pct(t, n)); ev.target.nextElementSibling.textContent = dire(t, n);
        $("synthese-origine").disabled = false;
        if (S.joue === S.choix) reglerFiltre();
    });
    boite.addEventListener("change", () => garderReglages({ [S.choix]: S.reglages[S.choix] }));
}
function noterGarde(texte) { S.garde = texte; const p = $("synthese-garde"); if (p) p.textContent = texte; }
async function garderReglages(voix) {
    if (S.perso) return;                                                   // (v655) un personnage : rien pour la table
    noterGarde(await garder({ Voix: voix }) ? "✔️ Gardé pour toute la table." : "⚠️ Non gardé (connexion ?).");
}

// ---------------------------------------------------------------------
//  L'ONDE DE L'EXTRAIT (et le niveau du micro pendant la prise)
// ---------------------------------------------------------------------
const BARRES = 90;
let image = 0;
function peindreOnde() {
    cancelAnimationFrame(image);
    const c = $("synthese-onde"); if (!c) return;
    const g = c.getContext("2d"), l = c.width / BARRES, m = c.height / 2;
    const peindre = (hauteurs, lu) => {
        g.clearRect(0, 0, c.width, c.height);
        for (let i = 0; i < BARRES; i++) { const h = Math.max(1.5, (hauteurs[i] || 0) * (m - 4)); g.fillStyle = i < lu ? "#8f2a17" : "rgba(43, 26, 14, 0.55)"; g.fillRect(i * l + l * 0.2, m - h, l * 0.6, h * 2); }
    };
    if (S.prise) {
        const tour = () => { if (!S.prise) return; peindre(S.prise.niveaux, BARRES); const t = $("synthese-temps"); if (t) t.textContent = secondes(S.prise.duree); image = requestAnimationFrame(tour); };
        tour(); return;
    }
    const ex = S.extrait || (S.lecture && TABLE.extrait), x = ex && ex.x, hauteurs = [];
    if (x) { const n = x.length / BARRES; let max = 0.05; for (let i = 0; i < BARRES; i++) { let v = 0; for (let j = Math.floor(i * n); j < (i + 1) * n; j++) v = Math.max(v, Math.abs(x[j] || 0)); hauteurs.push(v); max = Math.max(max, v); } hauteurs.forEach((v, i) => { hauteurs[i] = v / max; }); }
    const tour = () => { const k = S.lecture; peindre(hauteurs, k ? ((S.ctx.currentTime - k.debut + k.duree) % k.duree) / k.duree * BARRES : 0); if (k) image = requestAnimationFrame(tour); };
    tour();
}

// ---------------------------------------------------------------------
//  ENREGISTRER, PUIS HÉBERGER
// ---------------------------------------------------------------------
// (iPad) le son ne s'ouvre que dans le geste du joueur : avant tout « await ».
function ouvrirSon() {
    if (!S.ctx || S.ctx.state === "closed") TABLE.ctx = S.ctx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: "playback" });
    if (S.ctx.state !== "running") S.ctx.resume().catch(() => {});
    return S.ctx;
}
// La musique du jeu se tait pendant la prise et pendant l'écoute (« muted » : sur iPad le volume ne se règle pas).
function taireMusique(oui) { const m = $("musique-ambiance"); if (m) m.muted = oui; }

async function enregistrer() {
    if (S.prise || S.envoi) return;
    arreterLecture();
    const ctx = ouvrirSon(), prise = S.prise = { morceaux: [], duree: 0, niveaux: [], flux: null, noeud: null };
    noter("J'ouvre le micro…"); taireMusique(true); dessinerPrise(); dessinerVoix();
    try {
        // Le micro déjà ouvert du vocal est copié : une seconde ouverture le couperait sur iPad (plume_recit.js).
        const flux = (window.GRIMOIRE_VOCAL && window.GRIMOIRE_VOCAL.copierMicroPourRecit && window.GRIMOIRE_VOCAL.copierMicroPourRecit())
            || await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }, video: false });
        prise.flux = flux; ouvrirSon(); await preparerSon(ctx);              // (iPad) l'ouverture du micro a pu suspendre le son
        if (S.prise !== prise) { flux.getTracks().forEach(t => t.stop()); return; }        // arrêté avant d'avoir commencé
        prise.noeud = new AudioWorkletNode(ctx, "ivalis-prise", { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [1] });
        prise.noeud.port.onmessage = ({ data }) => recevoir(prise, data);
        prise.source = ctx.createMediaStreamSource(flux);
        prise.source.connect(prise.noeud).connect(ctx.destination);        // (il ne sort que du silence)
        noter("J'écoute…");
    } catch (e) {
        console.error("Synthèse vocale : le micro", e);
        if (S.prise !== prise) return;
        fermerPrise(prise);
        noter(e && e.name === "NotAllowedError" ? "Micro refusé : autorise-le dans le navigateur, puis recommence." : "Le micro ne s'est pas ouvert sur cet appareil.", true);
        dessinerPrise();
    }
}
function recevoir(prise, { t, fin }) {
    prise.morceaux.push(t); prise.duree += t.length / S.ctx.sampleRate;
    let v = 0; for (const n of t) v = Math.max(v, Math.abs(n));
    prise.niveaux.push(Math.min(1, v * 1.4)); if (prise.niveaux.length > BARRES) prise.niveaux.shift();
    if (fin) terminer(prise); else if (prise.duree >= DUREE_MAX) arreterPrise();
}
function arreterPrise() {
    const p = S.prise; if (!p || p.fin) return;
    if (p.source) { p.fin = true; p.noeud.port.postMessage("fin"); setTimeout(() => { if (S.prise === p) terminer(p); }, 600); }   // (son suspendu : on garde ce qui est arrivé)
    else { fermerPrise(p); noter(""); dessinerPrise(); }                   // le micro n'était pas encore ouvert
}
function fermerPrise(prise) {
    if (prise.flux) prise.flux.getTracks().forEach(t => t.stop());
    if (prise.source) prise.source.disconnect(); if (prise.noeud) prise.noeud.disconnect();
    if (S.prise === prise) S.prise = null;
    taireMusique(false);
    if (window.GRIMOIRE_VOCAL && window.GRIMOIRE_VOCAL.relancerSon) window.GRIMOIRE_VOCAL.relancerSon();   // (iPad) la prise a pu suspendre le vocal
}
function terminer(prise) {
    if (S.prise !== prise) return;                                         // déjà finie, ou la page a été quittée
    fermerPrise(prise);
    const x = new Float32Array(prise.morceaux.reduce((n, m) => n + m.length, 0)); let i = 0;
    prise.morceaux.forEach(m => { x.set(m, i); i += m.length; });
    const fs = S.ctx.sampleRate, propre = preparer(x, fs), profil = propre && mesurerVoix(propre, fs);
    if (!profil) { noter("Je n'ai pas entendu de voix. Parle plus près du micro, puis recommence.", true); dessinerPrise(); return; }
    S.extrait = { x: propre, fs, profil, wav: S.perso ? null : enWav(propre, fs) };
    if (S.perso) { noter(""); dessinerPrise(); dessinerVoix(); dessinerTirettes(); return; }   // (v655) il reste sur l'appareil
    S.aEnvoyer = true; dessinerPrise(); dessinerVoix(); envoyer();
}
// Le silence des bouts part, le niveau est ramené au même pour tous les extraits (−20 dB en parlant, sans saturer).
function preparer(x, fs) {
    const pas = Math.round(fs * 0.02), niv = []; let max = 0;
    for (let i = 0; i + pas <= x.length; i += pas) { let e = 0; for (let j = i; j < i + pas; j++) e += x[j] * x[j]; niv.push(Math.sqrt(e / pas)); max = Math.max(max, niv[niv.length - 1]); }
    const seuil = Math.max(0.001, max * 0.05), a = niv.findIndex(n => n > seuil); if (a < 0) return null;
    const b = niv.length - 1 - [...niv].reverse().findIndex(n => n > seuil), y = x.slice(Math.max(0, a - 8) * pas, Math.min(niv.length, b + 13) * pas);
    const parle = niv.filter(n => n > max * 0.1), rms = Math.sqrt(parle.reduce((s, n) => s + n * n, 0) / parle.length); let pic = 0; for (const v of y) pic = Math.max(pic, Math.abs(v));
    const gain = Math.min(0.1 / rms, 0.9 / pic), bord = Math.round(fs * 0.01);
    return y.map((v, i) => v * gain * Math.min(1, i / bord, (y.length - 1 - i) / bord));
}
// WAV 16 bits mono : lu par tous les navigateurs, sans perte pour le filtre.
function enWav(x, fs) {
    const v = new DataView(new ArrayBuffer(44 + x.length * 2)), mot = (o, t) => [...t].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
    mot(0, "RIFF"); v.setUint32(4, 36 + x.length * 2, true); mot(8, "WAVEfmt "); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
    v.setUint32(24, fs, true); v.setUint32(28, fs * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); mot(36, "data"); v.setUint32(40, x.length * 2, true);
    x.forEach((n, i) => v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, n)) * 32767, true));
    return new Blob([v], { type: "audio/wav" });
}
async function envoyer() {
    const ex = S.extrait; if (!ex || !ex.wav || S.envoi) return;
    const duree = secondes(ex.x.length / ex.fs);
    if (!window.IMAGES.pret()) { noter(`Extrait de ${duree}, gardé seulement sur cette page : les clés Cloudinary manquent sur cet appareil (Paramètres › Clés API).`, true); dessinerPrise(); return; }
    TABLE.envoi = true; noter(`Extrait de ${duree}. Envoi vers Cloudinary…`); dessinerPrise();
    try {
        const { original } = await window.IMAGES.deposer(ex.wav, { dossier: "Voix", espace: "son" }), ancien = TABLE.adresse;
        if (!await garder({ Extrait: original })) { window.IMAGES.supprimer(original); throw new Error("son adresse n'a pas pu être gardée."); }
        TABLE.adresse = original; TABLE.aEnvoyer = false;
        if (ancien) window.IMAGES.supprimer(ancien);                               // un seul extrait hébergé à la fois
        noter(`Extrait de ${duree}, hébergé sur Cloudinary.`, false, TABLE);
    } catch (e) {
        console.error("Synthèse vocale : l'envoi", e);
        noter(`Extrait de ${duree}, gardé seulement sur cette page. L'envoi a échoué : ${e.message}`, true, TABLE);
    }
    TABLE.envoi = false; if (S === TABLE) dessinerPrise();
}

// ---------------------------------------------------------------------
//  L'EXTRAIT EN BOUCLE, DANS UNE VOIX
// ---------------------------------------------------------------------
async function chargerExtrait(ctx) {
    if (S.extrait || TABLE.extrait) return S.extrait || TABLE.extrait;     // (v655) tant qu'un joueur ne s'est pas enregistré, l'extrait de la table fait entendre les voix
    if (!TABLE.adresse) return null;
    const rep = await fetch(window.IMAGES.original(TABLE.adresse)); if (!rep.ok) throw new Error("HTTP " + rep.status);
    const son = await ctx.decodeAudioData(await rep.arrayBuffer()), x = son.getChannelData(0).slice();
    return (TABLE.extrait = { x, fs: son.sampleRate, profil: mesurerVoix(x, son.sampleRate) || { hauteur: 120 }, wav: null });
}
function reglerFiltre() {
    const f = S.lecture && S.lecture.filtre; if (!f) return;
    if (S.joue === "nature" && !S.reglages.nature) f.regler({ nature: true });
    else f.regler(filtreDe({ base: S.joue, reglages: reglagesDe(S.joue) }));
}
async function ecouter(cle) {
    if (S.prise) return;
    if ((S.perso || cle !== "nature") && cle !== S.choix) { S.choix = cle; S.garde = ""; dessinerTirettes(); }
    const absente = S.perso && cle === "nature" && !S.extrait;                // (v655) ma voix, c'est la mienne : pas l'extrait de la table
    if (S.joue === cle || absente) { arreterLecture(); dessinerVoix(); peindreOnde(); if (absente) noter("Enregistre un extrait pour t'entendre."); return; }
    const dejaEnBoucle = !!S.lecture; S.joue = cle;
    if (dejaEnBoucle) { reglerFiltre(); dessinerVoix(); return; }              // la voix change sans couper la boucle
    const ctx = ouvrirSon(); dessinerVoix();
    try {
        const ex = await chargerExtrait(ctx);
        if (!ex) { S.joue = ""; noter(S.perso ? "Enregistre un extrait pour l'entendre." : "Enregistre d'abord un extrait.", !S.perso); dessinerVoix(); return; }
        const filtre = await creerFiltreVoix(ctx);
        if (!S.joue || S.lecture) { filtre.fermer(); return; }                  // arrêté (ou relancé) pendant le chargement
        const n = ex.x.length, son = ctx.createBuffer(1, n + Math.round(ex.fs * 0.5), ex.fs); son.copyToChannel(ex.x, 0);   // une demi-seconde de souffle entre deux tours
        const source = ctx.createBufferSource(), sortie = ctx.createGain();
        source.buffer = son; source.loop = true; source.connect(filtre.noeud).connect(sortie).connect(ctx.destination);
        S.lecture = { filtre, source, sortie, debut: ctx.currentTime + 0.1, duree: son.duration };
        filtre.profiler(ex.profil); reglerFiltre(); taireMusique(true); source.start(ctx.currentTime + 0.05);
        if (S.alerte && !S.aEnvoyer) noter("");                                 // (un envoi raté reste affiché)
        dessinerPrise();
    } catch (e) {
        console.error("Synthèse vocale : l'écoute", e);
        arreterLecture(); noter("L'extrait n'a pas pu être lu (connexion ?).", true); dessinerVoix();
    }
}
function arreterLecture() {
    const l = S.lecture; S.lecture = null; S.joue = "";
    if (!l) return;
    l.sortie.gain.setTargetAtTime(0, S.ctx.currentTime, 0.015);
    setTimeout(() => { try { l.source.stop(); } catch (e) {} l.filtre.fermer(); l.sortie.disconnect(); }, 90);
    taireMusique(false);
}

// ---------------------------------------------------------------------
//  LES GESTES (grimoire_parametres.js, « param-synthese-… » ; grimoire_creation.js, « voix-… »)
// ---------------------------------------------------------------------
export function agir(geste, cible) {
    if (geste === "enregistrer") enregistrer();
    else if (geste === "arreter") arreterPrise();
    else if (geste === "envoyer") envoyer();
    else if (geste === "voix") ecouter(cible.dataset.cle);
    else if (geste === "origine") {
        delete S.reglages[S.choix]; S.garde = ""; dessinerTirettes();
        if (S.joue === S.choix) reglerFiltre();
        garderReglages({ [S.choix]: deleteField() });
    }
    else if (geste === "garder") garderPourLeHeros();
}
// (v655) La voix du personnage : null (la voix d'origine, telle quelle), ou { base, reglages, origine }. `origine` : ma voix, mesurée
// dans tout mon extrait ; sans elle, le filtre la suit en direct.
function garderPourLeHeros() {
    const v = voixDe(S.choix), retouchee = !!S.reglages[S.choix], p = S.extrait && S.extrait.profil;
    const voix = v || retouchee ? { base: S.choix, reglages: reglagesDe(S.choix), ...(p && { origine: { hauteur: p.hauteur, gorge: p.gorge } }) } : null;
    S.perso.garder(voix, (v ? v.nom : "Ta voix") + (retouchee ? ", retouchée" : v ? `, ${v.dit}` : " d'origine"));
}
/** La page est quittée : plus de micro, plus de boucle. */
export function arreter() {
    if (S.prise) fermerPrise(S.prise);
    arreterLecture(); cancelAnimationFrame(image); S.note = ""; S.alerte = false; S.garde = "";
    if (S.ctx) setTimeout(() => { if (!S.lecture && !S.prise) S.ctx.suspend().catch(() => {}); }, 200);
}
/** (bancs) où en est l'outil. */
export const etat = () => S;
