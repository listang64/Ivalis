// Les sept onglets partagent un brouillon. Une transaction enregistre la fiche
// à la fermeture ou à la demande, sans écraser un changement sur un autre poste.
import { db } from "./firebase-config.js?v=2";
import { doc, runTransaction } from "https://www.gstatic.com/firebasejs/9.23.0/firebase-firestore.js";

const $ = (id) => document.getElementById(id);
const estDev = () => { try { return localStorage.getItem("ivalis_DEV_MODE") === "on"; } catch (e) { return false; } };
const clic = () => { if (typeof window.jouerSonClic === "function") window.jouerSonClic(); };

let actif = false;
const fenetre = { numero: null, zone: null, modifie: false };

window.modeDescriptifRegions = () => actif && estDev();

// --- LE MODE ET SON CADRE ROUGE ------------------------------------------------
function cadre() {
    let el = $("cadre-mode-descriptifs");
    if (!el) {
        el = document.createElement("div");
        el.id = "cadre-mode-descriptifs";
        el.className = "cadre-mode-descriptifs";
        el.innerHTML = `<span class="cadre-mode-descriptifs-etiquette">Descriptifs des régions</span>`;
        document.body.appendChild(el);
    }
    return el;
}
function actualiser() {
    const on = window.modeDescriptifRegions();
    // (v339) Le bouton des pages des régions dans le livre (grimoire_regions.js) : DEV seulement.
    if (document.body) document.body.classList.toggle("dev-descriptifs-regions", estDev());
    cadre().style.display = on ? "block" : "none";
    const bouton = $("btn-mode-descriptifs");
    if (bouton) {
        bouton.classList.toggle("actif", on);
        bouton.setAttribute("aria-pressed", on ? "true" : "false");
        bouton.textContent = on ? "✎ Quitter les descriptifs" : "✎ Éditer les descriptifs de région";
    }
    if (typeof window.dessinerRegions === "function") window.dessinerRegions();
    if (typeof window.actualiserPopupRegions === "function") window.actualiserPopupRegions();
}
window.basculerModeDescriptifRegions = function(oui) {
    const voulu = (typeof oui === "boolean" ? oui : !actif) && estDev();
    if (voulu === actif) { actualiser(); return actif; }
    actif = voulu;
    // Un seul mode DEV à la fois : les boîtes repassent en jeu.
    if (actif && typeof window.afficherRegionsDev === "function") window.afficherRegionsDev(false);
    if (!actif && fenetre.numero !== null) window.fermerDescriptifRegion();
    actualiser();
    return actif;
};

// --- LA FENÊTRE PLEINE PAGE ------------------------------------------------------
function construire() {
    let el = $("fenetre-descriptif-region");
    if (el) return el;
    el = document.createElement("div");
    el.id = "fenetre-descriptif-region";
    el.className = "fenetre-descriptif-region";
    el.setAttribute("role", "dialog");
    el.setAttribute("aria-modal", "true");
    el.setAttribute("aria-labelledby","descriptif-region-titre");
    el.style.display = "none";
    el.innerHTML = `
        <div class="descriptif-region-tete">
          <h1 id="descriptif-region-titre" class="descriptif-region-titre"></h1>
          <button type="button" id="btn-fermer-descriptif" class="descriptif-region-fermer" title="Fermer" aria-label="Fermer">✕</button>
        </div>
        <div id="descriptif-region-zone" class="descriptif-region-zone" style="display: none;">
          <span id="descriptif-region-zone-numero"></span>
          <label>Région de cette boîte <select id="descriptif-region-choix"></select></label>
          <button type="button" class="descriptif-region-bouton" id="region-renommer">Renommer</button>
          <button type="button" class="descriptif-region-bouton" id="region-creer">＋ Nouvelle région</button>
        </div>
        <nav id="region-onglets" aria-label="Outils régionaux"></nav>
        <section id="region-contenu"></section>
        <div class="descriptif-region-pied">
          <span id="descriptif-region-etat" role="status" class="descriptif-region-etat"></span>
          <button type="button" id="region-annuler">Annuler</button>
          <button type="button" id="region-sauver">Enregistrer</button>
          <button type="button" id="btn-fermer-descriptif-bas">Fermer</button>
        </div>`;
    document.body.appendChild(el);
    for (const [k,nom] of Object.entries(onglets)) {
        const b = bouton(nom, () => { actifOnglet=k; afficherOnglet(); });
        b.dataset.tab=k;
        $("region-onglets").append(b);
    }
    $("descriptif-region-choix").onchange = e => changerRegionDeLaZone(+e.target.value);
    $("region-creer").onclick = () => modifierRegion(0);
    $("region-renommer").onclick = () => modifierRegion(fenetre.numero);
    $("btn-fermer-descriptif").onclick = $("btn-fermer-descriptif-bas").onclick = () => window.fermerDescriptifRegion();
    $("region-sauver").onclick = enregistrer;
    $("region-annuler").onclick = () => {
        if (!enCours && (!fenetre.modifie || confirm("Abandonner les modifications de cette région ?"))) {
            fenetre.modifie = false;
            window.fermerDescriptifRegion();
        }
    };
    el.onkeydown = e => { if (e.key === "Escape") { e.preventDefault(); window.fermerDescriptifRegion(); } };
    return el;
}
const onglets = { lieux:"Lieux · POI", rencontres:"Types de rencontres", description:"Descriptif", culture:"Culture locale",
    architecture:"Architecture régionale", races:"Races", design:"Design de race" };
const aides = {
    lieux:"Un type de lieu, puis une variante. Un maximum vide signifie illimité. À la limite, le tirage se répartit entre les autres lieux. Sans ligne, le catalogue habituel s’applique.",
    rencontres:"La rencontre interrompt la marche et ouvre le récit sans créer de lieu. Sans ligne, aucune rencontre régionale n’est tirée.",
    description:"Histoire, paysages, tensions et repères transmis au narrateur et à la création des lieux.",
    culture:"Mentalité, croyances et usages des habitants, transmis au narrateur et à la réécriture des actions et des paroles.",
    architecture:"Matériaux, silhouette des villes et styles des bâtiments, transmis au narrateur et à la création des décors.",
    races:"Un tirage indépendant pour chaque nouveau PNJ du récit. Un total nul conserve le choix habituel.",
    design:"Précise les traits locaux. Ils priment sur les traits généraux incompatibles. Un champ vide conserve le modèle habituel."
};
const R=window.REGLES_REGIONS;
let d, initial, actifOnglet, revision, enCours=false;
const etat = message => $("descriptif-region-etat").textContent = message;
function modifier() {
    fenetre.modifie=true;
    etat("Modifications en attente");
}
function element(tag,...contenu) {
    const e=document.createElement(tag);
    e.append(...contenu);
    return e;
}
function bouton(nom,agir) {
    const b=element("button",nom);
    b.type="button";
    b.onclick=agir;
    return b;
}
function champ(obj,k,nom,suite) {
    const nombre=["max","pct","partRencontres"].includes(k);
    const c=element(nombre || k==="nom" ? "input" : "textarea");
    if (k==="nom") c.type="text";
    if (nombre) {
        c.type="number";
        c.min=0;
        if (k==="max") { c.step=1; c.placeholder="∞"; }
        else { c.step=".01"; c.max=100; }
    }
    c.setAttribute("aria-label",nom);
    c.value=obj[k] ?? "";
    c.oninput=()=>{
        obj[k]=nombre ? (c.value==="" && k==="max" && !c.validity.badInput ? null : c.valueAsNumber) : c.value;
        modifier();
        suite?.();
    };
    return c;
}
function tableau(liste,sous=false) {
    const races=actifOnglet==="races", max=!sous && !races;
    const nom=sous ? "Variante" : races ? "Race" : actifOnglet==="lieux" ? "Lieu" : "Rencontre";
    const table=element("table"), total=element("b"), pied=element("footer");
    const bloc=element("div",table,pied);
    bloc.className="table-region";
    function compter() {
        const somme=R.total(liste);
        total.textContent=liste.length ? "Total · "+(Number.isFinite(somme)?somme:"—")+" %" : "";
        total.classList.toggle("invalide", liste.length>0 && somme!==100 && !(races && somme===0));
        if (sous && bloc.parentElement) bloc.parentElement.querySelector("summary").textContent="Variantes · "+liste.length;
    }
    const titres=[nom,"Chance (%)",...(max?["Maximum"]:[]),...(races?[]:[""])];
    table.append(element("thead",element("tr",...titres.map(t=>element("th",t)))));
    const corps=element("tbody");
    table.append(corps);
    function ajouter(l) {
        const nomChamp=races ? l.nom : champ(l,"nom",nom);
        const tr=element("tr",element("td",nomChamp),element("td",champ(l,"pct","Chance en %",compter)));
        const variantes=element("tr");
        if (max) {
            tr.append(element("td",champ(l,"max","Maximum")));
            const detail=element("details",element("summary","Variantes · "+l.variantes.length),tableau(l.variantes,true));
            const td=element("td",detail);
            td.colSpan=4;
            variantes.append(td);
        }
        if (!races) tr.append(element("td",bouton("Retirer",()=>{
            if (l.variantes?.length && !confirm("Supprimer cette ligne et ses variantes ?")) return;
            liste.splice(liste.indexOf(l),1);
            tr.remove();
            variantes.remove();
            modifier();
            compter();
        })));
        corps.append(tr);
        if (max) corps.append(variantes);
        return nomChamp;
    }
    liste.forEach(ajouter);
    if (!races) pied.append(bouton(sous?"＋ Variante":"＋ Ajouter une ligne",()=>{
        const l={nom:"",pct:liste.length ? 0 : 100,...(max?{variantes:[],max:null}:{})};
        liste.push(l);
        ajouter(l).focus();
        modifier();
        compter();
    }));
    pied.append(total);
    compter();
    return bloc;
}
function afficherOnglet() {
    const k=actifOnglet, panneau=$("region-contenu");
    for (const b of $("region-onglets").children) b.setAttribute("aria-pressed",b.dataset.tab===k);
    panneau.replaceChildren(element("p",aides[k]));
    if (k==="design") {
        for (const l of d.races) panneau.append(element("label",l.nom,champ(l,"design",l.nom)));
    } else if (Array.isArray(d[k])) {
        if (k==="rencontres") {
            const part=element("label","Part des événements réservée aux rencontres ",champ(d,"partRencontres","Part des rencontres")," %");
            part.className="part-region";
            panneau.append(part);
        }
        if (k!=="races") panneau.append(element("p","Chaque tableau rempli doit totaliser 100 %."));
        panneau.append(tableau(d[k]));
    } else {
        const c=champ(d,k,onglets[k]);
        c.id="descriptif-region-texte";
        c.placeholder=onglets[k]+"…";
        panneau.append(c);
    }
    panneau.scrollTop=0;
}
function remplir(n, onglet = n ? "lieux" : "description") {
    fenetre.numero=n;
    fenetre.modifie=false;
    const c=window.CARTES_REGIONALES?.[n], r=c?.regles || {};
    d=structuredClone({lieux:[],rencontres:[],partRencontres:50,culture:"",architecture:"",...r,races:R.avecRaces(r),description:c?.description || ""});
    initial=d.description;
    revision=r.revision || 0;
    actifOnglet=onglet;
    $("descriptif-region-titre").textContent=n ? c?.nom || "Région "+n : "Boîte sans région";
    $("descriptif-region-zone").style.display=fenetre.zone?"flex":"none";
    $("descriptif-region-zone-numero").textContent="Boîte n° "+fenetre.zone;
    if (fenetre.zone) actualiserChoix();
    $("region-onglets").hidden=$("region-contenu").hidden=$("region-sauver").hidden=!n;
    if (n) afficherOnglet();
    etat(n?"Paramètres partagés entre les parties":"Choisis ou crée la région de cette boîte.");
}
async function enregistrer() {
    const n=fenetre.numero;
    if (enCours || !n || !fenetre.modifie || !estDev()) return;
    const el=$("fenetre-descriptif-region");
    try {
        R.verifier(d);
        enCours=true;
        el.inert=true;
        etat("Enregistrement…");
        const {description, ...regles}=structuredClone(d);
        regles.revision=revision+1;
        const champs={Description:description,Regles:regles};
        await runTransaction(db,async tx => {
            const ref=doc(db,"Cartes_Regionales",String(n));
            const actuel=(await tx.get(ref)).data() || {};
            if ((actuel.Regles?.revision || 0)!==revision || (actuel.Description || "")!==initial)
                throw Error("Fiche modifiée ailleurs. Copie tes changements puis rouvre-la.");
            tx.set(ref,{Numero:n,...champs},{merge:true});
        });
        revision=regles.revision;
        initial=description;
        window.majFicheRegionaleLocale(n,champs);
        fenetre.modifie=false;
        etat("Enregistré");
    } catch (e) { etat(e.code ? "Échec de l’enregistrement. Réessaie." : e.message); }
    finally { enCours=false; el.inert=false; }
}
async function modifierRegion(numero) {
    const zone = fenetre.zone;
    if (!estDev() || !zone) return;
    await enregistrer();
    if (fenetre.zone !== zone || fenetre.modifie) return;
    const id = await window.GRIMOIRE_CARTE.gererRegions(zone, numero);
    if (id && fenetre.zone === zone) {
        remplir(id);
        etat(numero ? "Région renommée" : "Nouvelle région associée à cette boîte");
    }
}
function actualiserChoix() {
    const n = fenetre.numero;
    $("region-renommer").disabled = !window.CARTES_REGIONALES?.[n];
    const choix = $("descriptif-region-choix");
    const cartes = Object.values(window.CARTES_REGIONALES || {}).sort((a, b) => a.numero - b.numero);
    choix.innerHTML = `<option value="0">— aucune —</option>` + cartes.map(c =>
        `<option value="${Number(c.numero)}">${Number(c.numero)} · ${String(c.nom || "").replace(/&/g, "&amp;").replace(/</g, "&lt;")}</option>`).join("");
    choix.value = String(n > 0 ? n : 0);
}
// (v564) La boîte change de région : le texte en cours part avec l'ancienne, la nouvelle s'ouvre.
async function changerRegionDeLaZone(n) {
    const zone = fenetre.zone;
    if (!zone) return false;
    const choix = $("descriptif-region-choix");
    const boutons = [choix, $("region-creer"), $("region-renommer")];
    boutons.forEach(b => b.disabled = true);
    try {
        await enregistrer();
        if (fenetre.zone !== zone || fenetre.modifie) return false;
        const ok = await window.GRIMOIRE_CARTE.lierRegion(zone, n);
        if (fenetre.zone !== zone) return false;
        if (ok) remplir(n);
        else etat("Association non enregistrée. Réessaie.");
        return ok;
    } finally {
        boutons.forEach(b => b.disabled = false);
        if (fenetre.zone) actualiserChoix();
    }
}
window.ouvrirDescriptifRegion = function(numero, options) {
    // (v339) Depuis la page d'une région du livre (`direct`), le DEV suffit : plus
    // besoin du mode de la carte du monde.
    const direct = !!(options && options.direct) && estDev();
    if (!window.modeDescriptifRegions() && !direct) return false;
    const n = Number(numero) || 0;
    // (v564) Depuis une boîte de la carte du monde : la boîte, même sans région.
    const zone = Number(options && options.zone) || null;
    if ((!(n > 0) && !zone) || typeof window.descriptifRegion !== "function") return false;
    const el = construire();
    if (fenetre.numero !== null) return false;
    fenetre.zone = zone;
    remplir(n, zone ? "lieux" : "description");
    el.style.display = "flex";
    clic();
    if (!window.RACES_MONDE?.length) window.chargerRacesDuMonde?.().then(() => {
        if (!fenetre.numero || enCours) return;
        const liste=R.avecRaces(d);
        if (d.races.length===liste.length) return;
        d.races=liste;
        if (["races","design"].includes(actifOnglet)) afficherOnglet();
    });
    return true;
};
window.fermerDescriptifRegion = async function() {
    const el = $("fenetre-descriptif-region");
    if (!el || fenetre.numero === null) return false;
    await enregistrer();
    if (enCours || fenetre.modifie) return false;
    fenetre.numero = null;
    fenetre.zone = null;
    el.style.display = "none";
    if (typeof window.masquerTooltipLieu === "function") window.masquerTooltipLieu();
    return true;
};
window.descriptifRegionOuvert = () => fenetre.numero;
// (v339) Le bouton « ✎ Descriptif pour le MJ » des pages des régions (grimoire_regions.js).
window.editerDescriptifRegion = (numero) => window.ouvrirDescriptifRegion(numero, { direct: true });

// --- AU CHARGEMENT ---------------------------------------------------------------
(function demarrer() {
    // Un autre poste a changé le descriptif ouvert : on le reprend, sauf si on
    // est en train d'y écrire.
    window.addEventListener("cartes-regionales-maj", () => {
        if (fenetre.zone) actualiserChoix();
        if (!(fenetre.numero > 0) || fenetre.modifie) return;
        const c = window.CARTES_REGIONALES[fenetre.numero];
        if (!c) return;
        if ((c.regles?.revision || 0)!==revision || c.description!==initial) remplir(fenetre.numero,actifOnglet);
        $("descriptif-region-titre").textContent=c.nom;
    });
    // Le DEV s'éteint : le mode s'arrête avec lui.
    const lancer = () => {
        const avant = window.actualiserRegionsDev;
        if (typeof avant === "function" && !avant.__descriptifs) {
            const enveloppe = function() {
                const r = avant.apply(this, arguments);
                if (actif && !estDev()) window.basculerModeDescriptifRegions(false);
                else actualiser();
                return r;
            };
            enveloppe.__descriptifs = true;
            window.actualiserRegionsDev = enveloppe;
        }
        actualiser();
    };
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", lancer);
    else lancer();
})();
