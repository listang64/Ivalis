// =========================================================================
//  IVALIS — UN MOMENT À PART : LE RP PRIVÉ AVEC UN PNJ DU CAMP (v503)
// =========================================================================
//  Nico : « quand on est en discussion privée avec un personnage au camp, un bouton en haut : L'inviter en privé. Ça
//  ouvre alors le livre avec un RP de ce personnage où vous l'invitez à part dans le camp. Ce RP n'est disponible et
//  visible que pour le joueur l'ayant initié. C'est un RP traditionnel, mais avec le PNJ à qui il parle. »
//    · une double page du livre (grimoire.js, definirPrive), chez ce joueur seulement : à gauche le PNJ, à droite le
//      récit et l'encart pour écrire ;
//    · la scène : Systeme_Parties/{p}/RP_Prives/{id} (Joueur, Heros, Pnj, Ouvert…) et ses Messages (« pj », « mj ») ;
//    · le MJ (l'IA des discussions privées) raconte et joue le PNJ (sa fiche, son âme, ses liens, ses souvenirs :
//      discussion_privee.js, connaissances) ; jamais de combat ; jamais à la place du héros ;
//    · « Revenir au camp » : la scène est close, MIA_SOCIAL la lit (les fils invisibles), la page du camp revient.
//    · (v563) Nico : « les RP privés ne se font qu'au camp ; quitter le camp lors d'un RP privé fait quitter le dialogue
//      privé » : refusé hors du camp ; le groupe parti (un voyage, une expédition, le camp en route), la scène se clôt.
// =========================================================================
import { db } from "./firebase-config.js?v=2";
import { doc, getDoc, getDocs, setDoc, updateDoc, addDoc, collection, query, where } from "https://www.gstatic.com/firebasejs/9.23.0/firebase-firestore.js";

export const MODELE = "gemini-3.8-flash", MODELE_SECOURS = "gemini-flash-lite-latest";
const PARTIES = "Systeme_Parties";
const G = () => window.GRIMOIRE;
const D = () => (window.GRIMOIRE_FICHES && window.GRIMOIRE_FICHES.dessins) || {};
const lavis = (...a) => (D().lavis ? D().lavis(...a) : "");
const cadre = (g, amp) => (D().cadre ? D().cadre(g, amp) : "");
const idPartie = () => window.ID_PARTIE_COURANTE || "";
const moi = () => { try { return localStorage.getItem("ID_JOUEUR_COURANT") || ""; } catch (e) { return ""; } };
const echapper = (t) => String(t == null ? "" : t).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const son = () => { try { if (typeof window.jouerSonClic === "function") window.jouerSonClic(); } catch (e) {} };
const nomHeros = (h) => [h && h.prenom, h && h.nom].filter(Boolean).join(" ").trim() || "?";
const dateJeu = () => { const d = window.DATE_EN_JEU_ACTUELLE || {}; return d.jour ? `Jour ${d.jour} de l'an ${d.annee || "?"}` : ""; };
const FLEURON = `<svg class="fleuron fleuron-groupe" viewBox="0 0 200 24" aria-hidden="true"><path d="M 8 12 C 40 4 70 4 92 12 M 108 12 C 130 4 160 4 192 12 M 92 12 C 96 6 104 6 108 12 C 104 18 96 18 92 12 Z"/><circle cx="100" cy="12" r="2.2"/></svg>`;
const TEINTE = { couleurs: ["#7a3b6e", "#9c5a8c", "#5e2c55"], opacite: 0.32, nom: "prive" };
const TEINTE_CAMP = { couleurs: ["#5e7f59", "#7d9c6f", "#476944"], opacite: 0.42, nom: "retour-camp" };
const colScenes = (p) => collection(db, PARTIES, p, "RP_Prives");
const colMessages = (p, id) => collection(db, PARTIES, p, "RP_Prives", id, "Messages");

let scene = null;          // { id, p, idPnj, nomPnj, fiche, heros, k, messages: [{ qui, texte, le }], attente }
let pages = null;

// ---------------------------------------------------------------------
//  LE MJ : il raconte, et joue le PNJ
// ---------------------------------------------------------------------
// (v537) Nico : « dans un moment à part, le narrateur qui répond n'a pas l'air de savoir qui se trouve là et qu'on est dans
// le camp ». Qui est là (le héros : son genre pour l'accorder, son peuple, sa classe, son caractère ; le PNJ) et où : le
// camp du clan, en sécurité, les autres membres au loin ; la fin du récit n'est qu'un souvenir de ce qui s'est passé.
function quiEtOu(s) {
    const h = s.heros || {}, f = s.fiche || {};
    const fem = typeof window.estGenreFeminin === "function" ? window.estGenreFeminin(h.genre) : /^f/i.test(String(h.genre || ""));
    const classe = h.classe ? (typeof window.nomClasseGenre === "function" ? window.nomClasseGenre(h.classe, h.genre) : h.classe) : "";
    const psy = window.SOCIAL && typeof window.SOCIAL.psychologieDuHeros === "function" ? window.SOCIAL.psychologieDuHeros(h) : "";
    const campLu = window.CAMP && window.CAMP.lire ? window.CAMP.lire() : null;
    const num = campLu && campLu.Position ? campLu.Position.Region : null;
    const region = num ? (((window.CARTES_REGIONALES || {})[num] || (window.CARTES_REGIONALES_DEFAUT || {})[num] || {}).nom || "") : "";
    const autour = window.CAMP && typeof window.CAMP.habitantsDuCamp === "function" ? String(window.CAMP.habitantsDuCamp() || "").replace(/^\n/, "") : "";
    return `QUI EST LÀ : SEULEMENT DEUX PERSONNES, à l'écart des autres.
- ${nomHeros(h)} : ${h.genre ? (fem ? "une femme (accorde au féminin : elle)" : "un homme (il)") : "genre non précisé"}${h.race ? `, ${h.race}` : ""}${classe ? `, ${classe}` : ""} — un héros du clan, joué par le joueur.${psy ? ` ${psy}.` : ""}
- ${s.nomPnj}${f.Occupation ? `, ${f.Occupation}` : ""}${f.Race ? ` (${f.Race})` : ""} — un membre du clan, que tu joues.
OÙ : DANS LE CAMP DU CLAN NOMADE${region ? ` (${region})` : ""}, EN SÉCURITÉ, à l'écart des tentes (au bord du camp, près d'un feu à part, sous un arbre, au bord de l'eau…). Le reste du clan vaque à ses occupations au loin ; personne ne vient les déranger, aucun danger.${autour ? `\n(Pour mémoire, ${autour.replace(/^LES MEMBRES DU CLAN AU CAMP \([^)]*\) :\n?/, "les membres du clan au camp : ").replace(/\n/g, " ")})` : ""}
CE QUI S'EST PASSÉ AVANT (la fin du récit, plus bas) est du passé : maintenant, ils sont au camp.`;
}
export function promptMJ(s, k) {
    const h = s.heros, f = s.fiche || {};
    const pnj = window.DISCUSSION && window.DISCUSSION.promptPnj ? String(window.DISCUSSION.promptPnj({ ...s, lignes: [] }, k || {})).replace(/\n\nRéponds en JSON seul[\s\S]*$/, "") : "";
    return `Tu es le Maître du Jeu d'Ivalis (un jeu de rôle antique fantastique). Tu mènes une scène PRIVÉE : ${nomHeros(h)} a invité ${s.nomPnj}${f.Occupation ? `, ${f.Occupation}` : ""}, à l'écart, quelque part dans le camp du clan nomade (au bord du camp, près d'un feu à part, sous un arbre, au bord de l'eau…). Personne d'autre n'est là.
${quiEtOu(s)}
COMMENT TU ÉCRIS :
- Un RP traditionnel : tu racontes la scène et tu fais parler et agir ${s.nomPnj} (ses répliques entre guillemets « »), en prose, au présent, 1 à 3 courts paragraphes.
- Tu ne décides JAMAIS à la place de ${nomHeros(h)} : ni ses paroles, ni ses gestes, ni ce qu'il ressent ; tu t'arrêtes quand c'est à lui d'agir.
- Pas de combat, pas d'ennemi, pas de danger : c'est un moment à part, au camp.
- ${s.nomPnj} reste lui-même (ce qui suit) : il peut s'ouvrir, se confier, refuser, se fâcher, partir, selon son caractère et ce qu'il pense de ${h.prenom || nomHeros(h)}.
- (v537) PAS D'ESCALADE DE VIOLENCE : ${s.nomPnj} ne répond jamais par la violence ; si ${h.prenom || nomHeros(h)} devient violent, il recule, désamorce ou met en garde, et si ça continue il s'enfuit plutôt que de laisser la scène dégénérer.
- Si ${s.nomPnj} s'en va (il part, il fuit, tout est dit), raconte son départ et termine ton texte par [FIN] : la scène s'arrête là.
${window.CAMP && window.CAMP.regleClanLoyal ? `- ${window.CAMP.regleClanLoyal()}` : ""}
${window.REGLE_MAGIE_IVALIS ? `- ${window.REGLE_MAGIE_IVALIS}` : ""}

CE QUI DÉFINIT ${String(s.nomPnj).toUpperCase()} (sa fiche, son caractère, ses liens, ses souvenirs) :
${pnj}`;
}
const transcription = (s) => s.messages.map(m => m.qui === "pj" ? `${nomHeros(s.heros)} : ${m.texte}` : `[MJ] ${m.texte}`).join("\n\n");
async function appelMJ(s, consigne) {
    if (typeof window.fetchGemini !== "function") throw new Error("Pas d'IA.");
    const k = await s.k;
    const appel = (modele) => {
        const generationConfig = { temperature: 0.95, maxOutputTokens: 1500, ...(modele === MODELE ? { thinkingConfig: { thinkingLevel: "low" } } : {}) };
        return window.fetchGemini("discussion", JSON.stringify({ systemInstruction: { parts: [{ text: promptMJ(s, k) }] },
            contents: [{ role: "user", parts: [{ text: `--- LA SCÈNE JUSQU'ICI ---\n${transcription(s) || "(elle commence)"}\n\n${consigne}` }] }], generationConfig }), { modele });
    };
    let rep = await appel(MODELE);
    if (rep && !rep.ok && [400, 403, 404, 429].includes(rep.status)) rep = await appel(MODELE_SECOURS);
    const j = await rep.json();
    const t = (((j.candidates || [])[0] || {}).content || {}).parts?.filter(x => !x.thought).map(x => x.text || "").join("") || "";
    return String(t).trim();
}
async function ecrire(s, qui, texte) {
    const m = { qui, texte: String(texte || "").slice(0, 4000), le: Date.now() };
    s.messages.push(m);
    try { await addDoc(colMessages(s.p, s.id), { Qui: qui, Texte: m.texte, Timestamp: m.le }); } catch (e) { console.warn("[Moment à part] L'écriture :", e); }
    maj();
}

// ---------------------------------------------------------------------
//  COMMENCER, REPRENDRE, FINIR
// ---------------------------------------------------------------------
// `o` : { idPnj, nomPnj, fiche, heros, lignes } (la discussion privée qui l'a ouverte).
export async function commencer(o) {
    const p = idPartie();
    if (!p || !o || !o.idPnj || !o.heros) return "Pas de partie.";
    if (!estAuCamp()) return "Un moment à part ne se vit qu'au camp.";
    const j = moi();
    let id = null, messages = [], analyseJusqua = 0;
    // Une scène encore ouverte avec lui : on la reprend.
    try {
        const snap = await getDocs(query(colScenes(p), where("Joueur", "==", j)));
        snap.forEach(d => { const x = d.data(); if (x.Ouvert && x.Pnj === o.idPnj && x.Heros === o.heros.idPersonnage) { id = d.id; analyseJusqua = Number(x.Analyse_Jusqua) || 0; } });
        if (id) { const ms = await getDocs(colMessages(p, id)); ms.forEach(d => { const x = d.data(); messages.push({ qui: x.Qui, texte: x.Texte, le: x.Timestamp }); }); messages.sort((a, b) => a.le - b.le); }
    } catch (e) {}
    if (!id) {
        id = `${Date.now().toString(36)}_${o.idPnj}`;
        try { await setDoc(doc(db, PARTIES, p, "RP_Prives", id), { Joueur: j, Heros: o.heros.idPersonnage, Pnj: o.idPnj, Nom_Pnj: o.nomPnj, Ouvert: true, Debut: Date.now(), Date_Jeu: dateJeu() }); }
        catch (e) { console.warn("[Moment à part] La scène :", e); }
    }
    scene = { id, p, idPnj: o.idPnj, nomPnj: o.nomPnj, fiche: o.fiche || {}, heros: o.heros, messages, attente: false, avant: (o.lignes || []).slice(-6), analyseJusqua, violences: 0, fini: false };
    clorePerdues(p, j, id);   // (v537) les autres scènes de ce joueur restées ouvertes : lues et closes
    scene.k = window.DISCUSSION && window.DISCUSSION.connaissances ? window.DISCUSSION.connaissances({ p, idPnj: o.idPnj, heros: o.heros }).catch(() => ({})) : Promise.resolve({});
    // Le livre : la page du camp se ferme, la double page s'ouvre.
    const montrer = () => ouvrirPages();
    if (window.CAMP_SCENE && window.CAMP_SCENE.ouvert && window.CAMP_SCENE.ouvert()) window.CAMP_SCENE.fermer(montrer); else montrer();
    if (!messages.length) {
        const s = scene;
        s.attente = true; maj();
        const avant = s.avant.length ? `\n(Juste avant, ils parlaient : ${s.avant.map(l => `${l.qui === "pj" ? nomHeros(s.heros) : s.nomPnj} : ${l.texte}`).join(" / ")})` : "";
        try { const t = await appelMJ(s, `Ouvre la scène : ${nomHeros(s.heros)} vient d'inviter ${s.nomPnj} à l'écart, dans le camp. Décris l'endroit où ils s'isolent et la réaction de ${s.nomPnj}, puis laisse la main au joueur.${avant}`); if (t && scene === s) await ecrire(s, "mj", t); }
        catch (e) { console.warn("[Moment à part] Le MJ :", e); if (scene === s) await ecrire(s, "mj", `${s.nomPnj} te suit à l'écart du camp, là où le bruit des tentes s'estompe.`); }
        if (scene === s) { s.attente = false; maj(); }
    }
    return "";
}
// (v537) La violence du héros : à la première, le PNJ recule et met en garde ; à la deuxième, il s'enfuit et la scène se
// ferme (le texte du MJ finit par [FIN], ou le jeu la ferme de lui-même).
const D_ = () => window.DISCUSSION || {};
const violent = (t) => (typeof D_().estViolent === "function" ? D_().estViolent(t) : false);
export async function envoyer(texte) {
    const s = scene, t = String(texte || "").replace(/\s+/g, " ").trim();
    if (!s || s.attente || s.fini || !t) return "";
    if (window.DICTEE_PLUME) window.DICTEE_PLUME.arreter();
    await ecrire(s, "pj", t);
    s.attente = true; maj();
    if (violent(t)) s.violences = (s.violences || 0) + 1;
    const fuite = violent(t) && s.violences >= 2;
    const consigne = fuite ? `${nomHeros(s.heros)} devient violent une fois de plus : ${s.nomPnj} refuse d'aller plus loin et s'enfuit, sans se battre. Raconte sa fuite en un court paragraphe et termine par [FIN].`
        : violent(t) ? `${nomHeros(s.heros)} devient violent : ${s.nomPnj} ne répond pas par la violence ; il recule, désamorce ou le met en garde. Raconte la suite.`
        : `À toi, Maître du Jeu : raconte la suite, ${s.nomPnj} réagit à ce que ${nomHeros(s.heros)} vient de faire ou de dire.`;
    try {
        const r = await appelMJ(s, consigne);
        if (r && scene === s) {
            const fin = /\[FIN\]/i.test(r) || fuite;
            await ecrire(s, "mj", r.replace(/\s*\[FIN\]\s*/gi, " ").trim());
            if (fin) s.fini = true;
        }
    }
    catch (e) { console.warn("[Moment à part] Le MJ :", e); if (scene === s) await ecrire(s, "mj", "(Le MJ n'a pas répondu : réessaie.)"); }
    if (scene === s) { s.attente = false; maj(); analyserEnRoute(s); }
    return "";
}
// (v537) Nico : « à la fin d'un moment à part, veille bien à faire évoluer les fils invisibles et les souvenirs du PNJ ».
// MIA_SOCIAL lit la scène par morceaux, pendant (toutes les 6 répliques du héros) et à la fin (le reste) : rien ne se
// perd si la page est quittée sans « Revenir au camp » ; une scène restée ouverte est lue et close à la prochaine.
const PAS_ANALYSE = 6;
function analyserMorceau(s, jusqua) {
    const debut = s.analyseJusqua || 0, morceau = s.messages.slice(debut, jusqua);
    if (!morceau.some(m => m.qui === "pj") || !D_().analyser) return Promise.resolve(null);
    s.analyseJusqua = jusqua;
    try { updateDoc(doc(db, PARTIES, s.p, "RP_Prives", s.id), { Analyse_Jusqua: jusqua }).catch(() => {}); } catch (e) {}
    return Promise.resolve(D_().analyser(s.p, `prive_${s.id}_${jusqua}`, { idPnj: s.idPnj, nomPnj: s.nomPnj, idHeros: s.heros.idPersonnage, nomHeros: s.heros.prenom || nomHeros(s.heros),
        lignes: morceau.map(m => ({ qui: m.qui === "pj" ? "pj" : "pnj", texte: m.texte })), dateJeu: dateJeu(), fiche: s.fiche })).catch(e => { console.warn("[Moment à part] Les fils invisibles :", e); return null; });
}
function analyserEnRoute(s) {
    const pj = s.messages.slice(s.analyseJusqua || 0).filter(m => m.qui === "pj").length;
    if (pj >= PAS_ANALYSE) analyserMorceau(s, s.messages.length);
}
async function clorePerdues(p, j, sauf) {
    try {
        const snap = await getDocs(query(colScenes(p), where("Joueur", "==", j)));
        const vieilles = []; snap.forEach(d => { const x = d.data(); if (x.Ouvert && d.id !== sauf) vieilles.push([d.id, x]); });
        for (const [id, x] of vieilles) {
            const ms = []; (await getDocs(colMessages(p, id))).forEach(d => { const m = d.data(); ms.push({ qui: m.Qui, texte: m.Texte, le: m.Timestamp }); });
            ms.sort((a, b) => a.le - b.le);
            const heros = ((window.PERSOS_JOUEURS_PARTIE || []).find(h => h && h.idPersonnage === x.Heros)) || { idPersonnage: x.Heros, prenom: "" };
            await analyserMorceau({ id, p, idPnj: x.Pnj, nomPnj: x.Nom_Pnj || "", heros, fiche: {}, messages: ms, analyseJusqua: Number(x.Analyse_Jusqua) || 0 }, ms.length);
            await updateDoc(doc(db, PARTIES, p, "RP_Prives", id), { Ouvert: false, Fin: Date.now(), Fin_Par: "reprise" }).catch(() => {});
        }
    } catch (e) { console.warn("[Moment à part] Les scènes restées ouvertes :", e); }
}
// (v563) `o.horsCamp` : le groupe a quitté le camp (la page du camp ne revient pas).
export async function finir(o = {}) {
    const s = scene;
    if (!s) return;
    scene = null;
    try { await updateDoc(doc(db, PARTIES, s.p, "RP_Prives", s.id), { Ouvert: false, Fin: Date.now() }); } catch (e) {}
    if (window.DICTEE_PLUME) window.DICTEE_PLUME.arreter();
    // Les fils invisibles : MIA_SOCIAL lit ce qui ne l'a pas encore été (comme une discussion privée).
    if (s.messages.length > 1) analyserMorceau(s, s.messages.length);
    const g = G();
    if (g && g.definirPrive) g.definirPrive([]);
    pages = null;
    if (o.horsCamp) { console.log("[Moment à part] Le groupe a quitté le camp : le moment à part se termine."); return; }
    if (window.CAMP_SCENE && window.CAMP_SCENE.ouvrir) window.CAMP_SCENE.ouvrir();
}
// (v563) Au camp ? (camp.js : le groupe sur le camp, sans expédition en cours ni camp sur la route.)
const estAuCamp = () => !(window.CAMP && typeof window.CAMP.auCamp === "function") || !!window.CAMP.auCamp();
// La veille : le groupe a quitté le camp deux fois de suite (pas un instant de flottement) : la scène se clôt.
let horsDuCamp = 0;
setInterval(() => {
    if (!scene) { horsDuCamp = 0; return; }
    horsDuCamp = estAuCamp() ? 0 : horsDuCamp + 1;
    if (horsDuCamp >= 2) { horsDuCamp = 0; finir({ horsCamp: true }); }
}, 1500);

// ---------------------------------------------------------------------
//  LA DOUBLE PAGE
// ---------------------------------------------------------------------
function creer() {
    if (pages) return pages;
    const page = (cote) => { const el = document.createElement("div"); el.className = `page-grimoire page-papier ${cote} page-fiches page-prive`; el.id = "grimoire-prive-" + cote[0]; return el; };
    pages = { g: page("gauche"), d: page("droite") };
    pages.d.addEventListener("submit", (e) => { if (!e.target.closest(".saisie-prive")) return; e.preventDefault(); const t = pages.d.querySelector(".texte-prive"); const v = t.value; t.value = ""; son(); envoyer(v); });
    pages.d.addEventListener("keydown", (e) => { if (e.target.classList.contains("texte-prive") && e.key === "Enter" && !e.shiftKey) { e.preventDefault(); e.target.form.requestSubmit(); } });
    [pages.g, pages.d].forEach(pg => pg.addEventListener("click", (e) => { if (e.target.closest("[data-prive='camp']")) { son(); finir(); } }));
    // (v537) Nico : « un bouton pour parler et dicter le RP du joueur dans son encart ».
    pages.d.addEventListener("click", (e) => { const b = e.target.closest(".dicter-prive"); if (!b || b.disabled) return; e.preventDefault(); if (window.DICTEE_PLUME) window.DICTEE_PLUME.basculer(pages.d.querySelector(".texte-prive"), b); });
    return pages;
}
function ouvrirPages() {
    const g = G();
    if (!g || !g.definirPrive || !scene) return false;
    const { g: pg, d: pd } = creer();
    g.definirPrive([pg, pd]);
    maj(true);
    const aller = (essai) => { const i = g.indexDe(pg); if (i < 0) { if (essai < 30) setTimeout(() => aller(essai + 1), 100); return; } g.allerALaPage(i); };
    aller(0);
    return true;
}
const htmlTexte = (t) => echapper(t).replace(/\*([^*]+)\*/g, "<i>$1</i>").split(/\n{2,}/).map(x => `<p>${x.replace(/\n/g, "<br>")}</p>`).join("");
let signature = "";
function maj(force) {
    if (!pages || !scene) return;
    const s = scene, sig = JSON.stringify([s.id, s.messages.length, s.attente, s.fini]);
    if (!force && sig === signature) return;
    signature = sig;
    const url = (s.fiche || {}).URL_Cloudinary || "";
    pages.g.innerHTML = `<div class="contenu-page page-prive-gauche">
        <div class="entete-groupe">${lavis(TEINTE, "prive-titre")}<span class="titre-page-fiche">Un moment à part</span></div>${FLEURON}
        <div class="portrait-prive">${url ? `<img src="${echapper(globalThis.IMAGES.url(url))}" alt="" draggable="false">` : `<span>${echapper(String(s.nomPnj).slice(0, 1).toUpperCase())}</span>`}</div>
        <div class="nom-prive">${echapper(s.nomPnj)}</div>
        <p class="avec-prive">avec ${echapper(nomHeros(s.heros))}, à l'écart du camp</p>
        <p class="discret-prive">Ce moment n'appartient qu'à toi : les autres joueurs ne le voient pas.</p>
        <button type="button" class="bouton-aquarelle-camp" data-prive="camp">${lavis(TEINTE_CAMP, "prive-camp")}${cadre("prive-camp", 1.4)}<span>⛺ Revenir au camp</span></button>
      </div>`;
    const actif = document.activeElement, enCours = actif && actif.classList && actif.classList.contains("texte-prive") ? actif.value : null;
    pages.d.innerHTML = `<div class="contenu-page page-prive-droite">
        <div class="recit-prive defile-fiche">${s.messages.map(m => `<div class="ligne-prive ${m.qui}">${m.qui === "pj" ? `<b>${echapper(s.heros.prenom || nomHeros(s.heros))}</b> ` : ""}${htmlTexte(m.texte)}</div>`).join("")}
          ${s.attente ? `<div class="ligne-prive mj attente-prive"><span></span><span></span><span></span></div>` : ""}</div>
        ${s.fini ? `<p class="fin-prive">${echapper(s.nomPnj)} est parti. Le moment est terminé : reviens au camp.</p>` : ""}
        <form class="saisie-prive" autocomplete="off">
          <textarea class="texte-prive" rows="3" maxlength="1500" placeholder="${s.fini ? "Le moment est terminé." : `Ce que fait et dit ${echapper(s.heros.prenom || nomHeros(s.heros))}…`}"${s.attente || s.fini ? " disabled" : ""}></textarea>
          <button type="button" class="dicter-prive" title="Parler (dicter à voix haute)" aria-label="Parler"${s.attente || s.fini ? " disabled" : ""}>${(window.DICTEE_PLUME && window.DICTEE_PLUME.SVG_DICTEE) || "🎙"}</button>
          <button type="submit" class="ecrire-prive"${s.attente || s.fini ? " disabled" : ""}>Écrire</button>
        </form>
      </div>`;
    const r = pages.d.querySelector(".recit-prive");
    if (r) r.scrollTop = r.scrollHeight;
    if (enCours !== null) { const t = pages.d.querySelector(".texte-prive"); if (t) { t.value = enCours; try { t.focus(); } catch (e) {} } }
    // (v537) La dictée en cours continue dans le champ redessiné.
    if (window.DICTEE_PLUME && window.DICTEE_PLUME.enCours()) window.DICTEE_PLUME.suivre(pages.d.querySelector(".texte-prive"), pages.d.querySelector(".dicter-prive"));
}

window.RP_PRIVE = { commencer, envoyer, finir, promptMJ, quiEtOu, scene: () => (scene ? { ...scene, messages: scene.messages.slice() } : null), pages: () => (pages ? [pages.g, pages.d] : []) };
