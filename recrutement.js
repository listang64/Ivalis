// =========================================================================
//  IVALIS — LE RECRUTEMENT DU CLAN (v488)
// =========================================================================
//  Le document « Ivalis — Le clan nomade » (CLAN_NOMADE.md, étape 12) :
//    · « On reprend le système de recrutement actuel, mais au lieu de devenir
//      des suiveurs du groupe, les PNJ qui acceptent rejoignent directement le
//      camp » (invités en RP : moral 60).
//    · « Les mercenaires, et tous ceux qui demandent de l'argent en RP, doivent
//      être payés, puis rejoignent le camp » (30 drachmes à l'embauche, moral 40).
//      (v561) Nico : « pas de soldes : un paiement unique avec l'argent du joueur
//      qui s'engage, validé par un post-it qui sort du livre comme pour les dés ;
//      ensuite il est payé via l'entretien du camp ».
//    · « Une recrue arrive au niveau 1, avec des caracs aléatoires, cohérentes
//      avec son background, qui suivent les mêmes règles que les autres
//      personnages ; la classe est donnée par les joueurs. »
//    · « Un personnage créé de toutes pièces coûte 300 drachmes : acheté par un
//      joueur avec sa bourse (moral 100, à lui seul), ou recruté pour le groupe
//      par une tâche votée au conseil, avec la caisse (créé par le premier joueur
//      qui clique sur « Créer », jouable par tous). »
//    · « Dans les fils invisibles d'un PNJ, un bouton DEV rouge pour forcer son
//      recrutement dans le camp, comme s'il avait été recruté naturellement. »
//  Les règles : camp_pur.js.
// =========================================================================
import { db } from "./firebase-config.js?v=2";
import { doc, getDoc, getDocs, setDoc, updateDoc, runTransaction, deleteField, collection, query, where, writeBatch } from "https://www.gstatic.com/firebasejs/9.23.0/firebase-firestore.js";
import * as CP from "./camp_pur.js?v=36";

const PARTIES = "Systeme_Parties";
const idPartie = () => window.ID_PARTIE_COURANTE || "";
const refPartie = () => doc(db, PARTIES, idPartie());
const moi = () => { try { return localStorage.getItem("ID_JOUEUR_COURANT") || ""; } catch (e) { return ""; } };
const camp = () => (window.CAMP && window.CAMP.lire ? window.CAMP.lire() : null);
export const avecCamp = () => !!(idPartie() && camp());
const estDev = () => { try { return localStorage.getItem("ivalis_DEV_MODE") === "on"; } catch (e) { return false; } };
const dateJeu = () => { const d = window.DATE_EN_JEU_ACTUELLE || {}; return d.jour ? `Jour ${d.jour} de l'an ${d.annee || "?"}` : ""; };

// UN PNJ REJOINT LE CAMP. `o` : { type: "invite" | "mercenaire", prix, bourse (le joueur qui paie le mercenaire), par }.
// Rend "" ou la raison du refus.
export async function rejoindreLeCamp(id, o = {}) {
    if (!avecCamp()) return "Le clan n'a pas de camp.";
    const sf = await getDoc(doc(db, "Monde_PNJ", id));
    const f = sf.exists() ? sf.data() : null;
    if (!f) return "Ce personnage est introuvable.";
    if (f.Statut === "Mort") return "Ce personnage est mort.";
    const type = o.type === "mercenaire" ? "mercenaire" : "invite";
    const prix = type === "mercenaire" ? Math.max(0, Math.round(Number(o.prix ?? CP.PRIX_MERCENAIRE))) : 0;
    let refus = "";
    await runTransaction(db, async (tx) => {
        const s = await tx.get(refPartie());
        const c = (s.exists() ? s.data() : {}).Camp;
        if (!c) { refus = "Le clan n'a pas de camp."; return; }
        if ((c.Membres || {})[id]) { refus = `${f.Nom_PNJ || "Ce personnage"} est déjà du clan.`; return; }
        // (v561) Le prix du mercenaire sort de la bourse du joueur qui l'engage (une fois ; plus de solde).
        const bourses = (s.exists() ? s.data() : {}).Bourses_Joueurs || {}, payeur = o.bourse || "";
        if (prix) { refus = payeur ? CP.peutPayerMercenaire(bourses, payeur, prix) : "Personne ne paie ce mercenaire."; if (refus) return; }
        const maj = { ["Camp.Membres." + id]: CP.membreRecrue(type, f.Nom_PNJ, { maintenant: Date.now(), par: o.par || "" }) };
        if (prix) maj["Bourses_Joueurs." + payeur] = (Number(bourses[payeur]) || 0) - prix;
        tx.update(refPartie(), maj);
    });
    if (refus) return refus;
    // Sa fiche : membre du clan, niveau 1. (v529) Nico : « quand un PNJ est créé, ou qu'on l'envoie au camp via le bouton
    // DEV forcé, qu'il ne crée pas automatiquement ses caracs : c'est aux joueurs de le faire ». Pas de caracs tirées ici :
    // sa fiche d'aventurier naît sans, et la feuille « Une nouvelle recrue ! » les fait répartir (grimoire_fiches.js).
    const fiche = { Membre_Du_Clan: true, ...(f.Niveau ? {} : { Niveau: 1, XP: 0 }) };
    try { await setDoc(doc(db, "Monde_PNJ", id), fiche, { merge: true }); } catch (e) { console.warn("[Recrutement] La fiche :", e); }
    // (v503) Nico : « j'ai recruté un PNJ dans le camp, il n'a pas eu de fiche de personnage ». Sa fiche d'aventurier,
    // libre pour tous (comme quand on l'incarne, sans joueur) : son nom l'ouvre.
    try { await assurerFiche(id, { ...f, ...fiche }); } catch (e) { console.warn("[Recrutement] La fiche d'aventurier :", e); }
    // Son souvenir : il sait qu'il vit au camp.
    if (window.SOCIAL && window.SOCIAL.noterSouvenir) {
        try { await window.SOCIAL.noterSouvenir(idPartie(), id, type === "mercenaire" ? `J'ai été engagé par ${o.par || "le clan nomade"} (${prix} drachmes, une fois pour toutes) : je vis désormais au camp, nourri par le clan.` : "J'ai rejoint le clan nomade : je vis désormais au camp, avec eux.", { cle: "clan", importance: 3, dateJeu: dateJeu() }); }
        catch (e) {}
    }
    console.log(`⛺ [Recrutement] ${f.Nom_PNJ} rejoint le camp (${CP.TYPES_RECRUE[type]}${prix ? `, ${prix} drachmes` : ""}).`);
    return "";
}
export const engager = (id, prix, par, bourse = moi()) => rejoindreLeCamp(id, { type: "mercenaire", prix, par, bourse });
// (v561) LE POST-IT DU MERCENAIRE (grimoire_recit.js) : le joueur du héros qui l'engage paie de sa bourse, ou refuse.
// La réponse s'écrit sur le message de l'Arbitre (Paiement_Reponse : "paye" | "refuse") ; le Narrateur la lit
// (groupe.js). Rend "" ou la raison du refus (pas assez dans la bourse : le post-it reste, on peut refuser).
export async function repondreMercenaire(idMessage, payer) {
    const ref = doc(db, "Messages_Chat", idMessage || "-");
    const s = await getDoc(ref), m = s.exists() ? s.data() : null, d = m && m.Paiement_Demande;
    if (!d) return "Cette demande est introuvable.";
    if (m.Paiement_Reponse) return "";
    if (d.joueur && d.joueur !== moi()) return "C'est à son joueur de décider.";
    if (payer) {
        const refus = await rejoindreLeCamp(d.idPnj, { type: "mercenaire", prix: d.prix, par: d.heros, bourse: moi() });
        if (refus) return refus;
    }
    await updateDoc(ref, { Paiement_Reponse: payer ? "paye" : "refuse", Paiement_Le: Date.now() });
    return "";
}

// UN PERSONNAGE CRÉÉ DE TOUTES PIÈCES (300 drachmes) : acheté avec sa bourse, ou recruté pour le groupe avec la caisse.
function lancerCreation() {
    try { if (window.GRIMOIRE_CREATION && window.GRIMOIRE_CREATION.commencer()) return true; } catch (e) {}
    if (typeof window.ouvrirCreationHero === "function") { window.ouvrirCreationHero(); return true; }
    return false;
}
export async function acheterPersonnage() {
    const j = moi();
    let refus = "";
    await runTransaction(db, async (tx) => {
        const s = await tx.get(refPartie());
        const d = s.exists() ? s.data() : {};
        if (!d.Camp) { refus = "Le clan n'a pas de camp."; return; }
        refus = CP.peutAcheter(d.Bourses_Joueurs, j);
        if (refus) return;
        tx.update(refPartie(), { ["Bourses_Joueurs." + j]: (Number((d.Bourses_Joueurs || {})[j]) || 0) - CP.PRIX_PERSONNAGE, ["Camp.Achats_En_Attente." + j]: { Le: Date.now() } });
    });
    if (!refus) lancerCreation();
    return refus;
}
export async function recruterPourLeGroupe() {
    const j = moi();
    let refus = "";
    await runTransaction(db, async (tx) => {
        const s = await tx.get(refPartie());
        const c = (s.exists() ? s.data() : {}).Camp;
        refus = CP.peutRecruterPourLeGroupe(c);
        if (refus) return;
        tx.update(refPartie(), { "Camp.Caisse": (Number(c.Caisse) || 0) - CP.PRIX_PERSONNAGE, "Camp.Recrutement_Vote": deleteField(), "Camp.Recrutement_En_Cours": { Par: j, Le: Date.now() } });
    });
    if (!refus) lancerCreation();
    return refus;
}
// LA CLASSE d'une recrue : « donnée par n'importe quel joueur ».
export async function choisirClasse(id, classe) {
    if (!avecCamp() || !((camp().Membres || {})[id])) return "Ce personnage n'est pas au camp.";
    try {
        await setDoc(doc(db, "Monde_PNJ", id), { Classe: String(classe || "") }, { merge: true });
        // (v503) Sa fiche d'aventurier suit (elle existe depuis son entrée au camp).
        const ref = doc(db, "Personnages", id), s = await getDoc(ref);
        if (s.exists()) await setDoc(ref, { Classe: String(classe || "") }, { merge: true });
        const h = (window.PERSOS_JOUEURS_PARTIE || []).find(x => x && x.idPersonnage === id);
        if (h) h.classe = String(classe || "");
        return "";
    } catch (e) { return "La base n'a pas répondu."; }
}
// (v503) LA FICHE D'AVENTURIER D'UN PNJ DU CAMP (Personnages, le même identifiant que sa fiche de PNJ), sans joueur, libre
// pour tous ; créée une fois. Rend "" ou la raison.
export async function assurerFiche(id, fichePnj) {
    if (!avecCamp()) return "Le clan n'a pas de camp.";
    const ref = doc(db, "Personnages", id);
    const s = await getDoc(ref);
    if (!s.exists()) {
        const f = fichePnj || (await getDoc(doc(db, "Monde_PNJ", id))).data();
        if (!f) return "Ce personnage est introuvable.";
        if (f.Narrateur || CP.estThemes(id, (camp().Membres || {})[id])) return "Thémès n'a pas de fiche d'aventurier.";
        // (v529) Ses caracs : celles qu'il avait déjà, sinon aucune (les joueurs les répartissent).
        const caracs = f.Caracs && Object.keys(f.Caracs).length ? f.Caracs : null;
        const lot = writeBatch(db);
        lot.set(ref, CP.ficheIncarnee(id, f, { partie: idPartie(), joueur: "", caracs: caracs || {}, maintenant: Date.now() }));
        if (caracs) lot.set(doc(db, "Caracteristiques", id), caracs);
        await lot.commit();
        if (caracs && window.CARACS_PARTIE) window.CARACS_PARTIE[id] = caracs;
        console.log(`⛺ [Recrutement] ${f.Nom_PNJ || id} reçoit sa fiche d'aventurier.`);
    }
    // La liste de la partie le sait tout de suite (sa fiche s'ouvre sans attendre l'écoute de la base).
    const liste = window.PERSOS_JOUEURS_PARTIE || (window.PERSOS_JOUEURS_PARTIE = []);
    if (!liste.some(x => x && x.idPersonnage === id) && typeof window.persoDocVersFront === "function") {
        const d = (await getDoc(ref)).data();
        if (d) liste.push(window.persoDocVersFront(id, d));
    }
    return "";
}
// (v522) DEV : UNE RECRUE DE TOUTES PIÈCES. Nico : « sous Créer un personnage, un bouton DEV pour recruter un PNJ : ça tire
// une race au hasard parmi celles qui existent et crée un PNJ qui sera dans le camp. Comme un PNJ fraîchement recruté dans
// le RP, cliquer sur son nom ouvre sa fiche, avec une feuille de parchemin par-dessus pour que le premier joueur qui
// l'ouvre installe ses caractéristiques et choisisse sa classe. » Sa fiche d'aventurier naît donc sans caractéristiques
// ni classe (grimoire_fiches.js, htmlRecrueAInstaller). Rend { id, nom, race } ou { refus }.
const SYLLABES = ["ar", "be", "ka", "lo", "mi", "ne", "or", "pha", "ri", "sa", "te", "ul", "va", "xe", "zo", "dre", "is", "ly", "mae", "thos"];
function nomAuHasard(alea) {
    const n = 2 + Math.floor(alea() * 2);
    let nom = "";
    for (let i = 0; i < n; i++) nom += SYLLABES[Math.floor(alea() * SYLLABES.length)];
    return nom.charAt(0).toUpperCase() + nom.slice(1);
}
async function inventerRecrue(race, alea) {
    const repli = { nom: nomAuHasard(alea), genre: alea() < 0.5 ? "Homme" : "Femme", occupation: "recrue du clan", physique: "", style: "" };
    if (typeof window.fetchMistral !== "function" || !window.cleMistral || !window.cleMistral("missions")) return repli;
    const consigne = `Tu inventes une recrue pour un clan nomade, dans un jeu de rôle d'Antiquité fantastique. Son peuple : ${race}.
Réponds en JSON seul : { "nom": "un prénom (un seul mot, pas un nom connu)", "genre": "Homme ou Femme", "occupation": "son métier d'avant, en quelques mots", "physique": "une phrase sur son allure", "style": "sa façon de parler, en quelques mots" }`;
    try {
        const rep = await window.fetchMistral("missions", JSON.stringify({ contents: [{ role: "user", parts: [{ text: consigne }] }], generationConfig: { temperature: 1, responseMimeType: "application/json" } }));
        const j = await rep.json();
        const o = JSON.parse(j.candidates[0].content.parts[0].text) || {};
        const nom = String(o.nom || "").trim().split(/\s+/)[0];
        return { nom: nom || repli.nom, genre: /^f/i.test(o.genre || "") ? "Femme" : (o.genre ? "Homme" : repli.genre), occupation: String(o.occupation || repli.occupation), physique: String(o.physique || ""), style: String(o.style || "") };
    } catch (e) { return repli; }
}
export async function recruterPnjDev(alea = Math.random) {
    if (!estDev()) return { refus: "Réservé au mode DEV." };
    if (!avecCamp()) return { refus: "Le clan n'a pas de camp." };
    const races = (window.DONNEES_RACES || []).map(r => r && r.nom).filter(Boolean);
    const race = races.length ? races[Math.min(races.length - 1, Math.floor(alea() * races.length))] : "Humain";
    const r = await inventerRecrue(race, alea);
    const id = `PNJ_${String(Math.floor(alea() * 10000)).padStart(4, "0")}_${r.nom.normalize("NFD").replace(/[^a-zA-Z0-9]/g, "_")}`;
    const maintenant = Date.now();
    // (v559) Nico : « le bouton dev pour créer pnj, il ne crée pas l'avatar du pnj, mais celui du camp qui se base sur je ne
    // sais quoi ». Son portrait d'abord (celui d'un PNJ né dans le récit : ia_master.js, portraitPnjFaconAvatar), AVANT qu'il
    // entre au camp : ses images du camp (camp_avatars.js) le prennent alors pour référence, au lieu d'un dessin sans modèle.
    let portrait = "";
    if (typeof window.portraitPnjFaconAvatar === "function") {
        const description = [r.genre === "Femme" ? "Une femme" : "Un homme", r.occupation, r.physique].filter(Boolean).join(". ");
        portrait = await Promise.resolve(window.portraitPnjFaconAvatar(description, race, null)).catch(e => { console.warn("[Recrutement] (DEV) Le portrait :", e); return ""; }) || "";
    }
    const f = { Nom_PNJ: r.nom, Race: race, Genre: r.genre, Occupation: r.occupation, Description_Physique: r.physique, Style_De_Parole: r.style, Secret_Mental: "",
                Statut: "Vivant", URL_Cloudinary: portrait, ID_Lieu: "", ID_Batiment: "", ID_Partie: idPartie(), Membre_Du_Clan: true, Niveau: 1, XP: 0, Classe: "",
                Version_Creation: Number(window.VERSION_IVALIS) || 0 };
    await setDoc(doc(db, "Monde_PNJ", id), f);
    let refus = "";
    await runTransaction(db, async (tx) => {
        const s = await tx.get(refPartie());
        const c = (s.exists() ? s.data() : {}).Camp;
        if (!c) { refus = "Le clan n'a pas de camp."; return; }
        tx.update(refPartie(), { ["Camp.Membres." + id]: CP.membreRecrue("invite", r.nom, { maintenant, par: moi() }) });
    });
    if (refus) return { refus };
    // Sa fiche d'aventurier, libre pour tous, SANS caractéristiques (le premier joueur les répartit) ni classe.
    const ref = doc(db, "Personnages", id);
    await setDoc(ref, CP.ficheIncarnee(id, f, { partie: idPartie(), joueur: "", caracs: {}, maintenant }));
    const liste = window.PERSOS_JOUEURS_PARTIE || (window.PERSOS_JOUEURS_PARTIE = []);
    if (!liste.some(x => x && x.idPersonnage === id) && typeof window.persoDocVersFront === "function") {
        const d = (await getDoc(ref)).data();
        if (d) liste.push(window.persoDocVersFront(id, d));
    }
    // Son âme (sa personnalité, ses liens), comme un PNJ né dans le récit.
    if (window.SOCIAL && typeof window.SOCIAL.naissancePnj === "function") {
        try { await window.SOCIAL.naissancePnj(idPartie(), id, { nom: r.nom, race, occupation: r.occupation, physique: r.physique, style_parole: r.style }, {}); } catch (e) {}
    }
    // (v562) Nico : « le bouton DEV créer un PNJ génère le portrait du PNJ, et ceux du camp » : ses images du camp partent
    // tout de suite (camp_avatars.js, la veille limitée à lui), sur ce portrait.
    dessinerSesImagesDuCamp(id);
    console.log(`⛺ [Recrutement] (DEV) ${r.nom}, ${race}, rejoint le camp, à installer.`);
    return { id, nom: r.nom, race };
}
// La veille des images du camp est peut-être occupée par un autre membre : on la relance pour lui (12 fois, toutes les
// 5 s) jusqu'à ce qu'elle le prenne. Sans réponse, la veille ordinaire (toutes les 20 s) finira par le dessiner.
function dessinerSesImagesDuCamp(id, essais = 12) {
    const A = window.CAMP_AVATARS;
    if (!A || typeof A.veiller !== "function") return;
    if (typeof A.oublierPnj === "function") A.oublierPnj(id);
    Promise.resolve(A.veiller(id)).then(fait => { if (!fait && essais > 1) setTimeout(() => dessinerSesImagesDuCamp(id, essais - 1), 5000); }).catch(() => {});
}
// DEV : de quoi acheter un personnage.
export async function remplirBourseDev() {
    if (!estDev() || !idPartie()) return "";
    const s = await getDoc(refPartie());
    const b = Number(((s.exists() ? s.data() : {}).Bourses_Joueurs || {})[moi()]) || 0;
    await updateDoc(refPartie(), { ["Bourses_Joueurs." + moi()]: b + CP.PRIX_PERSONNAGE });
    return "";
}

// (v494) DEV : les PNJ de la partie qui ne sont pas (encore) au camp, vivants, par nom.
export async function pnjsHorsDuCamp() {
    if (!avecCamp()) return [];
    const membres = camp().Membres || {};
    const s = await getDocs(query(collection(db, "Monde_PNJ"), where("ID_Partie", "==", idPartie())));
    const out = [];
    s.forEach(d => { const f = d.data() || {}; if (!membres[d.id] && f.Statut !== "Mort" && f.Nom_PNJ && !f.Narrateur) out.push({ id: d.id, nom: f.Nom_PNJ }); });
    return out.sort((a, b) => a.nom.localeCompare(b.nom, "fr"));
}

window.RECRUTEMENT = { recruterPnjDev, assurerFiche, pnjsHorsDuCamp, avecCamp, rejoindreLeCamp, engager, repondreMercenaire, acheterPersonnage, recruterPourLeGroupe, choisirClasse, remplirBourseDev, regles: CP };
