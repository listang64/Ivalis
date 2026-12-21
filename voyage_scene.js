// La frise ne pilote ni la durée du voyage ni les votes. Le récit lui transmet
// les étapes validées et le groupe fournit la fraction réellement parcourue.
import { dessinateur, DUREE_PANORAMIQUE, VITESSE_ROUTE } from "./voyage_dessin.js?v=3";
import { preparerAtmosphere } from "./voyage_atmosphere.js?v=1";
import { disperser } from "./voyage_sable.js?v=2";

const PAYSAGES = {
    1: "murmures",
    2: "soufre",
    3: "pletia",
    5: "etheria",
    6: "enclave",
    7: "marches",
    8: "atrium",
    10: "sentinelle",
    11: "aurelya",
    12: "pendu",
    13: "maudits",
    14: "givrees",
};
export function regionEtape(v) {
    const n = Number(v.Depart?.Region || v.Arrivee?.Region);
    return { 4: 2, 9: 10 }[n] || (PAYSAGES[n] ? n : 1);
}

export const regionsVoyage = Object.keys(PAYSAGES).map(Number);
export const contenuFrise = `<canvas width="1152" height="680" aria-hidden="true"></canvas>
    <canvas class="vrp-sable" width="0" height="0" aria-hidden="true"></canvas>
    <div class="vrp-resume" role="status"></div>
    <div class="vrp-commandes"></div>`;

function chargerImage(id, nuit) {
    // Ces deux panoramas de la v646 étaient déjà nocturnes.
    const original = nuit === (id === 13 || id === 14);
    const nom = PAYSAGES[id] + (original ? "" : nuit ? "-nuit" : "-jour");
    const reference = `img:Ivalis/Voyages/route-${nom}-${original ? 646 : 648}.png`;
    return new Promise((resolve) => {
        const image = new Image();
        image.decoding = "async";
        image.crossOrigin = "anonymous";
        if (nuit) image.fetchPriority = "low";
        function secours() {
            clearTimeout(delai);
            image.onerror = () => resolve(null);
            image.src = "images/voyages/" + nom + ".webp";
        }
        const delai = setTimeout(secours, 3500);
        image.onload = async () => {
            clearTimeout(delai);
            try {
                await image.decode();
            } catch {
                /* déjà chargée */
            }
            resolve(image);
        };
        image.onerror = secours;
        image.src = globalThis.IMAGES.url(reference);
    });
}

// Ne jamais retarder le premier dessin pour attendre la variante nocturne.
const paysages = new Map();
function charger(id) {
    if (!paysages.has(id)) {
        const jour = chargerImage(id, false);
        const nuit = chargerImage(id, true);
        preparerAtmosphere(id);
        const chargement = jour.then(async image => {
            const fond = image || await nuit;
            if (!fond && paysages.get(id) === chargement) paysages.delete(id);
            return fond ? { image: fond, nuit, id } : null;
        });
        paysages.set(id, chargement);
    }
    return paysages.get(id);
}

export function preparerEtapes(v) {
    const id = regionEtape(v);
    const suite = v.Suite && regionEtape(v.Suite);
    // Garder uniquement les deux étapes utiles sur tablette.
    for (const n of paysages.keys()) if (n !== id && n !== suite) paysages.delete(n);
    const pret = charger(id);
    if (suite) charger(suite);
    return pret;
}

export function boutonsEtape(v, moi) {
    const joueurs = Array.isArray(v.Votants) ? v.Votants : [];
    if (!joueurs.some((j) => j.id === moi)) return [];
    if (v.Etat === "poi" && v.Poi) {
        const votes = v.Poi.Votes || {};
        const nb = joueurs.filter((j) => votes[j.id] === "oui").length;
        return [
            { action: "passer", nom: "Continuer la route", x: 398, w: 276 },
            {
                action: "explorer",
                nom: "Explorer · " + nb + "/" + joueurs.length,
                x: 702,
                w: 276,
                principal: true,
                inactif: votes[moi] === "oui",
            },
        ];
    }
    if (v.Etat === "marche" && v.RP.Mode === "camp") {
        return [{ action: "arreter", nom: "Arrêter le convoi ici", x: 550, w: 312 }];
    }
    return [];
}

const borne = (x) => Math.max(0, Math.min(1, x));
const douceur = (x) => x * x * (3 - 2 * x);
export function creerFrise(el, { simulation, apresSable } = {}) {
    const cadre = el.querySelector(".vrp-frise");
    const toile = cadre.querySelector("canvas");
    const vent = cadre.querySelector(".vrp-sable");
    const controles = cadre.querySelector(".vrp-commandes");
    const resume = cadre.querySelector(".vrp-resume");
    const attente = el.querySelector(".vrp-attente");
    const dessiner = dessinateur(toile.getContext("2d"));
    const sobre = window.matchMedia("(prefers-reduced-motion: reduce)");
    const reduire = () => !simulation && sobre.matches;
    let info, numero, actuel, avant, transition, raf, dernier, disperse, debutSable, cleBoutons;
    let sableFini = false;
    let t = 0,
        route = 0,
        vitesse = 0,
        part = 0,
        apparition = 0;
    function actions(boutons) {
        const cle = JSON.stringify(boutons);
        if (cle === cleBoutons) return;
        cleBoutons = cle;
        controles.replaceChildren(
            ...boutons.map((b) => {
                const btn = document.createElement("button");
                btn.type = "button";
                btn.textContent = b.nom;
                btn.dataset.vrp = b.action;
                btn.style.left = (26 + b.x - b.w / 2) / 11.52 + "%";
                btn.style.width = b.w / 11.52 + "%";
                btn.disabled = !!b.inactif;
                return btn;
            }),
        );
    }
    function afficher(now) {
        if (!info) return;
        raf = requestAnimationFrame(afficher);
        if (now - dernier < (reduire() ? 95 : 15)) return;
        const dt = Math.min(0.09, (now - dernier) / 1000);
        dernier = now;
        t += dt;
        if (disperse) {
            if (sableFini) return;
            const { voile, fini } = disperse(t - debutSable, info.lieuPret || info.termine);
            sableFini = fini;
            el.style.setProperty("--voile-route", String(voile));
            el.classList.toggle("lieu-en-cours", !info.termine && !info.lieuPret && t - debutSable > 2.8);
            if (fini) apresSable?.();
            return;
        }
        const fondu = actuel ? douceur(borne((t - transition) / (reduire() ? 0.16 : 1.24))) : 0;
        if (fondu === 1) avant = null;
        vitesse += (Number(info.marche) - vitesse) * borne(6 * dt);
        route += vitesse * dt * VITESSE_ROUTE;
        if (simulation && info.marche) {
            simulation(info, dt);
            if (part > info.part) part = info.part;
        }
        part += (info.part - part) * borne(dt * 9);
        const survol = controles.querySelector("button:hover,button:focus-visible")?.dataset.vrp;
        dessiner({
            info,
            t: reduire() ? 0 : t,
            route: reduire() ? 0 : route,
            vitesse: reduire() ? 0 : vitesse,
            part,
            avant,
            actuel,
            fondu,
            bulle: info.signe ? douceur(borne((t - apparition) * 3.3)) : 0,
            survol,
        });
    }
    function nettoyerSable() {
        disperse = null;
        sableFini = false;
        el.style.removeProperty("--voile-route");
        el.classList.remove("dispersion", "lieu-en-cours");
        vent.width = vent.height = 0;
    }
    function suivre(v, etat) {
        const depart = !info;
        if (depart) {
            el.classList.remove("dissous");
            part = etat.part;
            dernier = performance.now() - 34;
        }
        if (info?.signe !== etat.signe) apparition = t;
        if (numero !== etat.region) {
            numero = etat.region;
            preparerEtapes(v).then((couche) => {
                if (!couche || couche.id !== numero || couche.image === actuel?.image) return;
                avant = actuel;
                const nouvelle = { id: couche.id, image: couche.image, depart: route };
                actuel = nouvelle;
                couche.nuit.then((nuit) => {
                    // En cas de chargement lent, ne jamais sauter au milieu du fondu.
                    if (actuel !== nouvelle || !nuit) return;
                    nouvelle.imageNuit = nuit;
                    nouvelle.depart = Math.max(nouvelle.depart, route - DUREE_PANORAMIQUE * VITESSE_ROUTE);
                });
                transition = avant ? t : t - 1.24;
            });
        }
        if (etat.sable && !disperse && !reduire()) {
            // Sur un rechargement en pleine génération il n'y a pas de
            // fenêtre précédente à désagréger. Attendre le premier dessin.
            if (depart) dessiner({ info: etat, t, route, vitesse: 0, part, actuel, fondu: 1, bulle: 0 });
            vent.width = 1536;
            vent.height = 896;
            disperse = disperser(toile, vent);
            debutSable = t;
            disperse(0, etat.lieuPret);
            el.classList.add("dispersion");
        } else if ((!etat.sable || reduire()) && disperse) nettoyerSable();
        el.classList.toggle("dispersion-sobre", etat.sable && reduire());
        info = etat;
        actions(etat.boutons);
        if (etat.sable && attente.textContent !== etat.attente) attente.textContent = etat.attente;
        const texte = [
            etat.depart + " → " + etat.arrivee,
            "Jour " + etat.jour + " sur " + etat.total,
            etat.titre,
            etat.sable ? etat.attente : etat.sousTitre,
        ].join(" · ");
        if (resume.textContent !== texte) resume.textContent = texte;
        if (depart) afficher(performance.now());
    }
    function fermer() {
        if (!info) return;
        cancelAnimationFrame(raf);
        info = actuel = avant = numero = null;
        t = route = vitesse = apparition = 0;
        actions([]);
        // Masquer le dernier dessin avant de libérer la toile du sable.
        el.classList.toggle("dissous", !!disperse || el.classList.contains("dispersion-sobre"));
        nettoyerSable();
        el.classList.remove("dispersion-sobre");
    }
    return { suivre, fermer, sableEnCours: () => !!disperse && !sableFini };
}
