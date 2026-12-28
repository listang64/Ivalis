// =========================================================================
//  IVALIS — LES FICHES DES MONSTRES, EN COMBAT (v517)
// =========================================================================
//  Nico : « en combat, dans le menu paramètres, un bouton qui ouvre une popup
//  à l'écran ; dessus, un onglet par monstre généré. Sur chaque fiche : les
//  attaques du monstre avec le détail précis de leurs dégâts ou effets, avec
//  tous les chiffres et pourcentages ; ses points de vie, sa fatigue, sa
//  régénération et toutes ses résistances. »
//
//  Le bouton est dans le menu de l'engrenage (index.html, #menu-dev-combat).
//  Les chiffres viennent du moteur du combat : les mêmes encarts que les
//  bannières (combat.js : ligneEffetsCarte, coutFatigueCarte, distanceEncartCarte),
//  les stats du combattant (app.js : pvMaxCombattant, fatigueMaxCombattant…).
// =========================================================================
const echapper = (t) => String(t == null ? "" : t).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const nombre = (v) => { const n = Number(String(v == null ? "" : v).replace(",", ".")); return Number.isFinite(n) ? n : 0; };
const appel = (nom, ...a) => { try { return typeof window[nom] === "function" ? window[nom](...a) : undefined; } catch (e) { return undefined; } };
const RESISTANCE_PCT = 25;   // moteur_pur.js, RESISTANCE_ETAT_PCT : 25 % de chance en moins d'attraper l'état

// Les monstres de la partie (pas les compagnons du Pisteur, ni les illusions), dans l'ordre de la piste.
export function monstres() {
    return (window.PERSOS_PARTIE || []).filter(p => p && p.estMonstre && !p.compagnonDe && !p.estIllusion);
}
const nomDe = (m) => [m.prenom, m.nom].filter(Boolean).join(" ").trim() || m.Nom || m.idPersonnage;
// Les chiffres du combattant, comme le combat les lit.
export function stats(m) {
    const pvMax = appel("pvMaxCombattant", m) ?? (nombre(m.PV_Max) + nombre(m.Dev_Mod_PV));
    const fatigueMax = appel("fatigueMaxCombattant", m) ?? (nombre(m.Fatigue_Max) + nombre(m.Dev_Mod_Fatigue));
    const resistances = Array.isArray(m.resistancesEtats) ? m.resistancesEtats : Array.isArray(m.resistancesElementaires) ? m.resistancesElementaires : [];
    return {
        pv: nombre(m.PV_Actuels), pvMax,
        fatigue: m.fatigueActuelle !== undefined ? nombre(m.fatigueActuelle) : fatigueMax, fatigueMax,
        regen: nombre(m.Regeneration) + nombre(m.Dev_Mod_Regen),
        defPhys: appel("defPhysiqueCombattant", m) ?? (nombre(m.Def_Physique) + nombre(m.Dev_Mod_DefPhys)),
        defMag: appel("defMagiqueCombattant", m) ?? (nombre(m.Def_Magique) + nombre(m.Dev_Mod_DefMag)),
        esquive: appel("esquiveCombattant", m) ?? nombre(m.Esquive), parade: appel("paradeCombattant", m) ?? nombre(m.Parade),
        critique: appel("critiqueCombattant", m) ?? nombre(m.Critique),
        resistances, actions: nombre(m.Nombre_Actions) || 1, alea: nombre(m.aleaDegats)
    };
}
// Ses techniques (Monstres/{id}/Competences, monstres_competences.js) : le cache du combat.
export function techniques(m) {
    const cache = ((window.CACHE_COMPETENCES_GLOBAL || {})[m.idPersonnage]) || {};
    const deck = Array.isArray(m.deckEquipe) ? m.deckEquipe : Array.isArray(m.Deck_Equipe) ? m.Deck_Equipe : null;
    const ids = deck && deck.length ? deck.filter(id => cache[id]) : Object.keys(cache);
    return ids.map(id => ({ id, data: cache[id] }));
}
function htmlTechnique(t, m) {
    const d = t.data || {};
    const fatigue = appel("coutFatigueCarte", d, m) ?? nombre(d.Fatigue);
    const distance = appel("distanceEncartCarte", d, m);
    const effets = appel("ligneEffetsCarte", d, m, { pourcentages: true });
    // Le détail écrit à la Forge (Effets_Compiles { nom, desc }), chiffres et pourcentages compris, sans ses balises de couleur.
    const liste = (d.Effets_Compiles || []).map(e => `<li><b>${echapper(e.nom || e.Nom || "")}</b> — ${echapper(String(e.desc || e.Effet_Base || "").replace(/<[^>]*>/g, ""))}</li>`).join("");
    return `<div class="technique-monstre">
        <div class="tete-technique-monstre"><b>${echapper(d.Nom || "Technique")}</b>
          <span>Initiative ${echapper(d.Initiative || 0)} · ⚡ ${echapper(fatigue)} de fatigue${distance && distance.portee ? ` · portée ${echapper(distance.portee)}` : ""}</span></div>
        ${effets ? `<div class="effets-technique-monstre">${effets}</div>` : ""}
        ${liste ? `<ul class="detail-technique-monstre">${liste}</ul>` : ""}
      </div>`;
}
export function htmlFiche(m) {
    const s = stats(m), t = techniques(m);
    const ligne = (k, v) => `<div class="stat-monstre"><span>${k}</span><b>${v}</b></div>`;
    return `<div class="fiche-monstre-combat">
        <div class="stats-monstres">
          ${ligne("Type", echapper(m.palier || m.Palier || "?"))}
          ${ligne("Classe", echapper(m.archetype || m.Archetype || "?"))}
          ${ligne("Points de vie", `${s.pv} / ${s.pvMax}`)}
          ${ligne("Fatigue", `${s.fatigue} / ${s.fatigueMax}`)}
          ${ligne("Régénération", `${s.regen}`)}
          ${ligne("Défense physique", `${s.defPhys}`)}
          ${ligne("Défense magique", `${s.defMag}`)}
          ${ligne("Esquive", `${s.esquive} %`)}
          ${ligne("Parade", `${s.parade} %`)}
          ${ligne("Critique", `${s.critique} %`)}
          ${ligne("Actions par tour", `${s.actions}`)}
          ${s.alea ? ligne("Dégâts aléatoires", `± ${s.alea} %`) : ""}
        </div>
        <div class="titre-section-monstre">Résistances</div>
        <p class="resistances-monstre">${s.resistances.length ? s.resistances.map(r => `${echapper(r)} (−${RESISTANCE_PCT} % de chance de l'attraper)`).join(" · ") : "Aucune résistance aux états."}</p>
        <div class="titre-section-monstre">Ses attaques</div>
        ${t.length ? t.map(x => htmlTechnique(x, m)).join("") : `<p class="resistances-monstre">Ses techniques ne sont pas encore forgées.</p>`}
      </div>`;
}

let el = null, actif = null;
function rendre() {
    if (!el) return;
    const liste = monstres();
    if (!liste.some(m => m.idPersonnage === actif)) actif = liste[0] ? liste[0].idPersonnage : null;
    const m = liste.find(x => x.idPersonnage === actif);
    el.querySelector(".onglets-monstres").innerHTML = liste.map(x => `<button type="button" class="onglet-monstre${x.idPersonnage === actif ? " actif" : ""}" data-monstre="${echapper(x.idPersonnage)}">${echapper(nomDe(x))}</button>`).join("")
        || `<span class="aucun-monstre">Aucun monstre dans ce combat.</span>`;
    el.querySelector(".corps-fiches-monstres").innerHTML = m ? htmlFiche(m) : "";
}
export function ouvrir() {
    if (typeof window.fermerMenusCoulissantsCombat === "function") window.fermerMenusCoulissantsCombat();
    if (!el) {
        el = document.createElement("div");
        el.id = "fiches-monstres";
        el.className = "fiches-monstres";
        el.innerHTML = `<div class="voile-fiches-monstres" data-fm="fermer"></div>
            <div class="boite-fiches-monstres" role="dialog" aria-label="Les fiches des monstres">
              <button type="button" class="fermer-fiches-monstres" data-fm="fermer" aria-label="Fermer">✕</button>
              <div class="onglets-monstres"></div><div class="corps-fiches-monstres"></div></div>`;
        el.addEventListener("click", (ev) => {
            if (ev.target.closest("[data-fm=fermer]")) { fermer(); return; }
            const o = ev.target.closest("[data-monstre]");
            if (o) { actif = o.dataset.monstre; rendre(); }
        });
        document.body.appendChild(el);
    }
    if (typeof window.jouerSonClic === "function") window.jouerSonClic();
    rendre();
    el.classList.add("ouverte");
    return true;
}
export function fermer() { if (el) el.classList.remove("ouverte"); }

window.FICHES_MONSTRES = { ouvrir, fermer, monstres, stats, techniques, htmlFiche };
