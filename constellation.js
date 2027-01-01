// Ivalis — Les fils invisibles. Aucun ajout de feuille au grimoire.
// Le réseau est lu une fois par ouverture. Les deux regards et les changements
// de centre utilisent ensuite le même instantané de la partie.
import { chargerMedaillon, cadrage } from "./portrait_livre.js?v=3";

const JADE = "#72e7c7", OR = "#ffcf80", ROUGE = "#ff8573", ARGENT = "#bbd2f3";
const HUB = [909, 392];
const PLACES = [[635, 202], [1073, 189], [1280, 415], [1016, 603], [628, 532]];
const ORDRE = [[], [0], [0, 2], [0, 2, 4], [0, 1, 3, 4], [0, 1, 2, 3, 4]];
const parGroupe = PLACES.length;
// Toutes les relations à la fois : la plus grande taille où chaque portrait a sa case autour du
// centre, une rangée sur deux décalée. Les plus proches du centre vont aux liens les plus forts.
export function placesSerrees(nombre) {
    for (let taille = .9; ; taille -= .03) {
        const l = 196 * taille, h = 186 * taille, cases = [];
        for (let y = 100 + 62 * taille, r = 0; y + h * .62 <= 745; y += h, r++) {
            for (let x = 520 + l * (r % 2 ? 1 : .5); x + l / 2 <= 1430; x += l) {
                if (Math.abs(x - HUB[0]) > 108 + l / 2 || Math.abs(y - HUB[1]) > 122 + h / 2) cases.push([x, y]);
            }
        }
        if (cases.length < nombre && taille > .16) continue;
        const loin = ([x, y]) => Math.hypot((x - HUB[0]) / 1.35, y - HUB[1]);
        return { taille, places: cases.sort((a, b) => loin(a) - loin(b)).slice(0, nombre) };
    }
}

export function sentiment({ lien, axes }, social) {
    const fort = social.TYPES_LIENS_FORTS?.[lien.fort?.type];
    if (fort) return [fort, JADE];
    const aff = social.affinite(axes);
    if (aff <= -50) return ["Hostilité", ROUGE];
    if (aff <= -10 || axes.confiance <= -20) return ["Méfiance", ROUGE];
    if (axes.crainte >= 40) return ["Crainte", ROUGE];
    if (axes.dette >= 20) return ["Reconnaissance", OR];
    if (axes.respect >= 12 && axes.respect > Math.max(axes.confiance || 0, axes.attachement || 0))
        return [axes.respect >= 60 ? "Admiration" : "Respect", OR];
    if (axes.attachement >= 12 && axes.attachement >= (axes.confiance || 0))
        return [axes.attachement >= 40 ? "Amitié" : "Affection", JADE];
    if (axes.confiance >= 12) return ["Confiance", JADE];
    return [lien.etiquette || "Neutralité", ARGENT];
}

export function souvenir(lien) {
    const { de, vers } = lien;
    const dernier = [...(lien.derniers || [])].reverse().find(d =>
        d.resume && !d.annule && d.type !== "ajustement" && (!d.acteur ||
        (d.acteur === de && d.cible === vers) || (d.acteur === vers && d.cible === de)));
    return dernier?.resume || lien.histoire || "";
}

function laurels() {
    // Une palme et son reflet, partagés par le titre et le portrait central.
    const feuilles = Array.from({length: 6}, (_, i) => {
        const a = .18 + i * .142;
        return [-1, 1].map(s => `<g transform="translate(${-6+76*a-37*a*a} ${4-28*a-26*a*a}) rotate(${(-.43-.99*a+s*.85)*57.3})">
            <path d="M0 0Q6 -7 18 -1Q8 6 0 0" fill="#eac17b"/><path d="M0 0L13 -1" stroke="#996331" stroke-width=".8"/></g>`).join("");
    }).join("");
    return `<svg viewBox="-50 -66 100 80" aria-hidden="true"><path d="M-6 4Q32 -10 33 -50" stroke="#edc379" stroke-width="1.6" fill="none"/>${feuilles}</svg>`;
}
const palme = laurels();
const lauriers = `<span class="fi-palmes">${palme}${palme}</span>`;
const ligne = '<span class="fi-ligne" aria-hidden="true">✦</span>';
const ROUE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 1h4l.5 3 1.5.6 2.5-1.7 2.6 2.6L19.4 8l.6 1.5 3 .5v4l-3 .5-.6 1.5 1.7 2.5-2.6 2.6-2.5-1.7-1.5.6-.5 3h-4l-.5-3-1.5-.6-2.5 1.7-2.6-2.6L4.6 16 4 14.5 1 14v-4l3-.5.6-1.5-1.7-2.5 2.6-2.6L8 4.6 9.5 4ZM16 12a4 4 0 1 0-8 0 4 4 0 1 0 8 0Z"/></svg>';
const initiales = nom => String(nom || "?").trim().split(/\s+/).slice(0, 2).map(s => s[0]).join("").toUpperCase();
let fermerActive;

export async function ouvrirConstellation(ecran, options, api) {
    fermerActive?.();
    const partie = window.ID_PARTIE_COURANTE, precedent = document.activeElement;
    const voile = document.createElement("section");
    voile.className = "fi-voile";
    voile.setAttribute("role", "dialog");
    voile.setAttribute("aria-label", "Relations");
    voile.innerHTML = `
      <div class="fi-scene">
        <h2>Relations ${lauriers}${ligne}</h2>
        <div class="fi-buste" aria-hidden="true"></div>
        <div class="fi-cercles"></div>
        <canvas width="930" height="680" aria-hidden="true"></canvas>
        <div class="fi-reseau"></div>
        <div class="fi-info" aria-live="polite">
          <h3></h3>${ligne}<div class="fi-humeur"></div><div class="fi-lien"></div>
          <div class="fi-texte"></div><button class="fi-voir" hidden></button>
        </div>
        <div class="fi-etat" role="status">Les relations se dessinent…</div>
        <div class="fi-regard" hidden>
          <button>Ses sentiments</button><button>Le regard des autres</button>
        </div>
        <button class="fi-toutes" hidden></button>
        <div class="fi-suite" hidden>
          <button aria-label="Liens précédents">‹</button><span></span><button aria-label="Liens suivants">›</button>
        </div>
      </div>
      <button class="fi-fermer" aria-label="Fermer les relations">×</button>`;
    const el = s => voile.querySelector(s);
    const scene = el(".fi-scene"), carte = el(".fi-reseau"), etat = el(".fi-etat");
    const regard = el(".fi-regard"), suite = el(".fi-suite"), voir = el(".fi-voir"), bascule = el(".fi-toutes");
    const reduit = matchMedia("(prefers-reduced-motion: reduce)");
    const vie = new AbortController(), opt = { signal: vie.signal };
    let reseau, centre, selection, sens = "out", page = 0, arreter, dev, ensemble, toutes = false;
    const estHeros = id => reseau.ames[id]?.type === "heros";   // (v700) d'un héros, seulement ce que les autres pensent de lui
    const nom = id => reseau.ames[id]?.nom || reseau.fiches?.[reseau.ames[id]?.ref || id]?.Nom_PNJ || options.nom || "Inconnu";
    const image = id => {
        const ame = reseau.ames[id];
        return api.portrait(ame, reseau.fiches?.[ame.ref || id]);
    };
    const sceneLivre = ecran.querySelector("#grimoire-scene");
    const etaitInerte = sceneLivre?.inert;
    if (sceneLivre) sceneLivre.inert = true;
    ecran.append(voile);
    function taille() {
        const k = Math.min(voile.clientWidth / 1440, voile.clientHeight / 836);
        scene.style.transform = "translate(-50%, -50%) scale(" + k + ")";
    }
    const dimensions = new ResizeObserver(taille);
    dimensions.observe(voile);
    taille();
    function fermer(immediat = true) {
        if (vie.signal.aborted) return;
        fermerActive = null;
        vie.abort();
        dimensions.disconnect();
        surveillance.disconnect();
        arreter?.();
        if (sceneLivre) sceneLivre.inert = etaitInerte;
        if (immediat || reduit.matches) voile.remove();
        else {
            voile.inert = true;
            voile.classList.add("fi-fin");
            setTimeout(() => voile.remove(), 300);
            precedent?.focus?.({preventScroll:true});
        }
    }
    function boutonDev() {
        if (!api.modeDev()) { dev?.remove(); dev = null; return; }
        if (dev) return;
        dev = document.createElement("button");
        dev.className = "fi-dev";
        dev.title = "DEV · Ancienne page";
        dev.setAttribute("aria-label", dev.title);
        dev.innerHTML = ROUE;
        dev.onclick = () => {
            if (!api.modeDev()) return;
            fermer();
            api.ancienne(centre);
        };
        voile.append(dev);
    }
    const surveillance = new MutationObserver(() => {
        if (!ecran.classList.contains("visible")) fermer();
    });
    surveillance.observe(ecran, { attributes:true, attributeFilter:["class"] });
    fermerActive = fermer;
    boutonDev();
    window.addEventListener("storage", boutonDev, opt);
    window.addEventListener("ivalis-mode-dev", boutonDev, opt);
    window.addEventListener("partie-courante-maj", () => fermer(), opt);
    ecran.addEventListener("grimoire-page", e => { if (!e.detail?.relecture) fermer(); }, opt);
    ecran.querySelector("#menu-livre")?.addEventListener("click", () => fermer(), opt);
    el(".fi-fermer").onclick = () => fermer(false);
    el(".fi-fermer").focus({preventScroll:true});
    document.addEventListener("keydown", e => {
        if (e.key !== "Escape") return;
        e.preventDefault();
        e.stopPropagation();
        if (selection) choisir(null); else fermer(false);
    }, { ...opt, capture:true });
    voile.onclick = e => {
        if (selection && !e.target.closest("button,.fi-info")) choisir(null);
    };
    function choisir(l) {
        selection = l;
        const id = l?.id;
        for (const b of carte.querySelectorAll("button")) b.setAttribute("aria-pressed", b.dataset.ame === id);
        carte.classList.toggle("fi-choix", !!l);
        const a = reseau.ames[centre];
        const humeur = estHeros(centre) ? null : window.SOCIAL.humeurActive(a, Number(reseau.etat?.tour || 0) + 1);
        const emotion = humeur?.emotion || "calme";
        const mot = ({ joie: "Joie", peur: "Peur", honte: "Honte", gratitude: "Gratitude",
            mefiance: "Méfiance", tristesse: "Tristesse", colere: "Colère" })[emotion]
            || window.SOCIAL.NOMS_EMOTIONS[emotion] || emotion;
        el(".fi-humeur").hidden = estHeros(centre);
        el(".fi-humeur").textContent = "Humeur · " + mot.charAt(0).toUpperCase() + mot.slice(1);
        const etiquette = el(".fi-lien");
        etiquette.hidden = !l;
        voir.hidden = !l;
        if (l) {
            etiquette.style.color = l.couleur;
            etiquette.textContent = l.titre + " · " + nom(id);
            voir.textContent = "Voir les relations de " + nom(id);
            voir.onclick = () => centrer(id);
        }
        const texte = el(".fi-texte");
        texte.textContent = l ? souvenir(l.lien) || (nom(l.lien.de) + " " + window.SOCIAL.resumeLien(l.axes) + ".") : humeur?.cause || "";
        texte.scrollTop = 0;
    }
    function portrait(id, principal) {
        const noeud = document.createElement(principal ? "div" : "button");
        noeud.className = principal ? "fi-noeud fi-centre" : "fi-noeud";
        noeud.dataset.ame = id;
        noeud.innerHTML = '<span class="fi-visage"></span>' + (principal ? lauriers : '<span class="fi-nom"></span><span class="fi-type"></span>');
        const cadre = noeud.firstChild;
        chargerMedaillon(cadre, image(id), "", "");
        if (!cadre.firstChild) cadre.textContent = initiales(nom(id));
        carte.append(noeud);
        return noeud;
    }
    function tracer() {
        arreter?.();
        carte.replaceChildren();
        const { montres, caches } = api.liensDuRegard(reseau, centre, sens, "tous", window.SOCIAL);
        const connus = montres.concat(caches).filter(l => l.id !== centre);
        const tous = toutes ? connus : connus.filter(l => ensemble(centre, l.id));
        const nb = toutes ? 1 : Math.ceil(tous.length / parGroupe);
        suite.hidden = nb <= 1;
        suite.querySelector("span").textContent = (page + 1) + " / " + nb;
        suite.firstElementChild.onclick = () => { page = (page + nb - 1) % nb; tracer(); };
        suite.lastElementChild.onclick = () => { page = (page + 1) % nb; tracer(); };
        regard.hidden = estHeros(centre);
        Array.from(regard.children).forEach((bouton, i) => {
            const direction = i ? "in" : "out";
            bouton.setAttribute("aria-pressed", sens === direction);
            bouton.onclick = () => {
                if (sens !== direction) { sens = direction; page = 0; tracer(); }
            };
        });
        bascule.hidden = false;
        bascule.textContent = toutes ? "Au même endroit" : "Toutes les relations";
        bascule.onclick = () => { toutes = !toutes; page = 0; tracer(); };
        etat.hidden = !!tous.length;
        etat.textContent = connus.length ? "Aucune de ses relations n’est au même endroit." : estHeros(centre) ? "Personne n’a encore d’avis sur ce personnage." : "Aucun lien connu dans ce sens.";
        const principal = portrait(centre, true);
        const liens = toutes ? tous : tous.slice(page * parGroupe, (page + 1) * parGroupe);
        const serre = liens.length > parGroupe && placesSerrees(liens.length);
        carte.classList.toggle("fi-serre", !!serre);
        liens.forEach((l, i) => {
            [l.titre, l.couleur] = sentiment(l, window.SOCIAL);
            l.place = serre ? i : ORDRE[liens.length][i];
            l.ou = serre ? serre.places[i] : PLACES[l.place];
            l.taille = serre ? serre.taille : 1;
            const b = l.bouton = portrait(l.id, false);
            b.style.setProperty("--fil", l.couleur);
            b.querySelector(".fi-nom").textContent = nom(l.id);
            b.querySelector(".fi-type").textContent = l.titre;
            b.title = nom(l.id) + " · " + l.titre;
            b.onclick = () => { api.son(); choisir(selection === l ? null : l); };
        });
        choisir(null);
        arreter = animer(el("canvas"), principal, liens, sens, reduit);
    }
    function centrer(id) {
        centre = id;
        page = 0;
        sens = estHeros(id) ? "in" : "out";
        const titre = el("h3");
        titre.textContent = nom(id);
        titre.style.fontSize = Math.max(28, Math.min(56, 490 / nom(id).length)) + "px";
        const fond = el(".fi-buste");
        fond.replaceChildren();
        const ref = image(id);
        if (ref) {
            const img = new Image();
            img.alt = "";
            // Réutiliser la mesure des deux bords de la tête du ruban.
            // Une image en pied devient un buste, même si le visage est décalé.
            if (globalThis.IMAGES.id(ref)) img.crossOrigin = "anonymous";
            img.onerror = () => {
                if (img.hasAttribute("crossorigin")) {
                    img.removeAttribute("crossorigin");
                    img.src = globalThis.IMAGES.url(ref, 840);
                } else img.remove();
            };
            img.onload = () => {
                if (fond.firstChild !== img) return;
                const cadre = cadrage(img);
                if (cadre) {
                    const cote = 500;
                    img.style.width = (cote * cadre.largeur) + "px";
                    img.style.height = "auto";
                    img.style.left = (274 - cote * (.5 - cadre.gauche)) + "px";
                    img.style.top = (230 - cote * (.5 - cadre.haut)) + "px";
                }
                img.classList.add("fi-charge");
            };
            img.src = globalThis.IMAGES.url(ref, 840);
            fond.append(img);
        }
        tracer();
    }
    async function lire() {
        etat.textContent = "Les relations se dessinent…";
        try {
            reseau = await api.lire();
            ensemble = api.memeEndroit(reseau);
            if (vie.signal.aborted || partie !== window.ID_PARTIE_COURANTE) return;
            const id = api.identifier(reseau);
            if (id) centrer(id);
            else etat.textContent = "Aucune relation connue pour " + (options.nom || "ce personnage") + ".";
        } catch (e) {
            if (vie.signal.aborted) return;
            console.warn("[Fils invisibles]", e);
            etat.textContent = "Lecture impossible. ";
            const retry = document.createElement("button");
            retry.textContent = "Réessayer";
            retry.onclick = lire;
            etat.append(retry);
        }
    }
    await lire();
    return true;
}

// Les portraits et leurs fils partagent la même horloge et le même repère.
// Seul le calque des traits est redessiné. Les images restent dans le DOM.
function animer(canvas, principal, liens, sens, reduit) {
    const g = canvas.getContext("2d");
    const debut = performance.now();
    const courbes = [84, -68, 77, -60, -84];
    let frame;
    function position(b, [x, y], i, t, taille = 1) {
        const n = i % 7;
        const u = x + Math.sin(t * (.68 + n * .046) + 2*i) * (i ? 4.7 * taille : 2);
        const v = y + Math.cos(t * (.82 + n * .034) + 1.4*i) * (i ? 6.6 * taille : 3);
        b.style.transform = `translate3d(${u}px,${v}px,0) translate(-50%,-50%) scale(${taille})`;
        return [u, v];
    }
    function dessiner(ms) {
        const t = reduit.matches ? 0 : (ms - debut) / 1000;
        const [x, y] = position(principal, HUB, 0, t);
        g.setTransform(1, 0, 0, 1, -510, -70);
        g.clearRect(510, 70, 930, 680);
        const choix = principal.parentElement.classList.contains("fi-choix");
        liens.forEach(({ bouton, place, ou, taille, couleur }, i) => {
            const [u, v] = position(bouton, ou, place + 1, t, taille);
            const age = reduit.matches ? 2 : t - Math.min(i, 12) * .05;
            const f = Math.max(0, Math.min(1, (age - .12) / .64));
            if (age < 1 || bouton.style.opacity !== "1") bouton.style.opacity = Math.max(0, Math.min(1, (age - .47) * 3.5));
            const dx = u-x, dy = v-y, h = courbes[place % 5] * taille / Math.hypot(dx, dy);
            const cx = (x+u)/2-h*dy, cy = (y+v)/2+h*dx;
            // Une courbe de Bézier quadratique partielle puis les étincelles.
            function point(a) {
                const b = 1-a;
                return [b*b*x + 2*a*b*cx + a*a*u, b*b*y + 2*a*b*cy + a*a*v];
            }
            const actif = bouton.getAttribute("aria-pressed") === "true";
            g.save();
            g.globalAlpha = choix && !actif ? .24 : 1;
            g.beginPath();
            g.moveTo(x, y);
            g.quadraticCurveTo(x+(cx-x)*f, y+(cy-y)*f, ...point(f));
            g.lineWidth = actif ? 2.6 : 1.5;
            g.strokeStyle = couleur;
            g.shadowColor = couleur;
            g.shadowBlur = 8;
            g.stroke();
            g.shadowBlur = 0;
            if (f === 1) {
                g.strokeStyle = couleur + "65";
                g.lineWidth = .75;
                for (const d of [-1, 1]) {
                    g.beginPath();
                    g.moveTo(x, y);
                    g.quadraticCurveTo(cx+d*12, cy+d*17, u, v);
                    g.stroke();
                }
            }
            for (let j = 0; j < (liens.length > parGroupe ? 1 : 3); j++) {
                let a = (t*(.16+.013*(place%7))+.33*j+.067*place)%1;
                if (sens === "in") a = 1-a;
                if (a > f) continue;
                const [px, py] = point(a), r = j ? 9 : 19;
                const feu = g.createRadialGradient(px,py,0,px,py,r);
                feu.addColorStop(0, "#fffce5");
                feu.addColorStop(.15, couleur + "be");
                feu.addColorStop(1, couleur + "00");
                g.fillStyle = feu;
                g.fillRect(px-r,py-r,2*r,2*r);
                g.fillStyle = "#fffbe1";
                g.fillRect(px-.5,py-r/3,1,r*2/3);
                g.fillRect(px-r/3,py-.5,r*2/3,1);
            }
            g.restore();
        });
        if (!reduit.matches) frame = requestAnimationFrame(dessiner);
    }
    function reprendre() { cancelAnimationFrame(frame); dessiner(performance.now()); }
    reduit.addEventListener("change", reprendre);
    const conteneur = principal.parentElement;
    const choix = new MutationObserver(() => { if (reduit.matches) reprendre(); });
    choix.observe(conteneur, { attributes:true, subtree:true, attributeFilter:["aria-pressed"] });
    reprendre();
    return () => {
        cancelAnimationFrame(frame);
        reduit.removeEventListener("change", reprendre);
        choix.disconnect();
    };
}
