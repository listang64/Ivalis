// Le flux du sonomètre reste local. La reconnaissance vocale du navigateur
// fournit les mots et peut livrer une dernière correction après le relâchement.
// (v655) `voix` : celle du personnage (sa fiche), que les autres joueurs du vocal entendent tant que le micro écoute.
export function dicter(bouton, terminer, apercu, voix) {
    const Reconnaissance = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!Reconnaissance) throw new Error("Dictée indisponible sur ce navigateur. Utilise le mode écrit.");
    let reco, contexte, flux, image, delai, relance, finie = false, relache = false;
    let acquis = "", courant = "";
    const barres = [...bouton.querySelectorAll(".niveau-rp i")];
    const texte = () => [acquis, courant].filter(Boolean).join(" ").trim();
    // Éviter une seconde ouverture du micro, qui peut suspendre le vocal sur iPad.
    const copie = window.GRIMOIRE_VOCAL?.copierMicroPourRecit?.();
    flux = copie;
    function fermerMicro() {
        cancelAnimationFrame(image);
        flux?.getTracks().forEach(piste => piste.stop());
        flux = null;
        contexte?.close().catch(() => {});
        contexte = null;
        if (voix) window.GRIMOIRE_VOCAL?.rendreVoix?.();
        bouton.classList.remove("ecoute");
        barres.forEach(b => b.style.removeProperty("height"));
    }
    function finir(erreur = "", annuler = false) {
        if (finie) return;
        finie = true;
        clearTimeout(delai);
        clearTimeout(relance);
        fermerMicro();
        try { reco?.abort(); } catch {}
        window.GRIMOIRE_VOCAL?.relancerSon?.();
        setTimeout(() => window.appliquerVolumesAudio?.(), 500);
        terminer(annuler ? "" : texte(), erreur, annuler);
    }
    async function niveau() {
        const Audio = window.AudioContext || window.webkitAudioContext;
        if (!Audio || (!copie && !navigator.mediaDevices?.getUserMedia)) return;
        try {
            contexte = new Audio();
            contexte.resume().catch(() => {});
            const son = copie || await navigator.mediaDevices.getUserMedia({ audio: true });
            if (finie || relache) { son.getTracks().forEach(p => p.stop()); return; }
            flux = son;
            const analyse = contexte.createAnalyser();
            analyse.fftSize = 1024;
            contexte.createMediaStreamSource(flux).connect(analyse);
            const signal = new Uint8Array(analyse.fftSize);
            const valeurs = barres.map(() => 0);
            function mesurer() {
                analyse.getByteTimeDomainData(signal);
                let energie = 0;
                for (const n of signal) energie += ((n - 128) / 128) ** 2;
                valeurs.unshift(Math.min(1, Math.sqrt(energie / signal.length) * 9));
                valeurs.pop();
                barres.forEach((b, i) => { b.style.height = (3 + 16 * valeurs[i]) + "px"; });
                image = requestAnimationFrame(mesurer);
            }
            mesurer();
        } catch { /* La dictée peut fonctionner même sans accès au flux brut. */ }
    }
    function ecouter() {
        if (finie || relache) return;
        try {
            const session = reco = new Reconnaissance();
            session.lang = "fr-FR";
            session.continuous = true;
            session.interimResults = true;
            session.onresult = e => {
                if (finie || session !== reco) return;
                courant = Array.from(e.results, r => r[0].transcript.trim()).filter(Boolean).join(" ");
                apercu(texte());
            };
            session.onerror = e => {
                if (finie || session !== reco || e.error === "no-speech") return;
                if (relache && e.error === "aborted") return finir();
                finir(["not-allowed", "service-not-allowed"].includes(e.error)
                    ? "Micro refusé. Autorise le micro ou passe en mode écrit."
                    : "Dictée interrompue. Réessaie ou passe en mode écrit.");
            };
            session.onend = () => {
                if (finie || session !== reco) return;
                reco = null;
                if (relache) return finir();
                acquis = texte();
                courant = "";
                relance = setTimeout(ecouter, 180);
            };
            // Les navigateurs récents acceptent la piste audio en entrée.
            // Les anciens ignorent cet argument et gardent leur micro par défaut.
            if (copie) session.start(copie.getAudioTracks()[0]);
            else session.start();
        } catch { finir("Impossible d’activer la dictée. Essaie le mode écrit."); }
    }
    bouton.classList.add("ecoute");
    if (voix) window.GRIMOIRE_VOCAL?.prendreVoix?.(voix);
    niveau();
    ecouter();
    return {
        annuler: () => finir("", true),
        relacher() {
            if (finie || relache) return;
            relache = true;
            if (!reco) return finir();
            delai = setTimeout(() => finir(), 1800);
            try { reco.stop(); } catch { finir(); }
            fermerMicro();
        }
    };
}

// On prélève les grains dans l'encre des mots visibles. Le front d'érosion
// suit le même balayage que les particules et ne touche jamais au parchemin.
export async function disperserEncre(mots, signal, reponse) {
    if (!mots.length || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const visibles = mots.map(mot => ({ mot, r: mot.getBoundingClientRect() }))
        .filter(({r}) => r.width && r.height && r.right > 0 && r.left < innerWidth && r.top < innerHeight);
    if (!visibles.length) return;
    const x0 = Math.min(...visibles.map(m => m.r.left));
    const x1 = Math.max(...visibles.map(m => m.r.right));
    const y0 = Math.min(...visibles.map(m => m.r.top));
    const y1 = Math.max(...visibles.map(m => m.r.bottom));
    const toile = document.createElement("canvas");
    toile.className = "sable-plume";
    toile.setAttribute("aria-hidden", "true");
    toile.width = Math.ceil(x1 - x0) + 230;
    toile.height = Math.ceil(y1 - y0) + 130;
    toile.style.left = (x0 - 4) + "px";
    toile.style.top = (y0 - 110) + "px";
    const c = toile.getContext("2d");
    c.textBaseline = "middle";
    const debut = x => 0.53 * x / (x1 - x0);
    for (const {mot, r} of visibles) {
        const style = getComputedStyle(mot);
        c.font = [style.fontStyle, style.fontWeight, style.fontSize, style.fontFamily].join(" ");
        c.fillText(mot.textContent, r.left - x0 + 4, r.top - y0 + 110 + r.height / 2, r.width);
    }
    const pixels = c.getImageData(0, 0, toile.width, toile.height).data;
    const grains = [];
    for (let i = 3; i < pixels.length; i += 4) {
        if (pixels[i] < 45) continue;
        const x = (i >> 2) % toile.width, y = Math.floor((i >> 2) / toile.width);
        grains.push({x, y, depart: debut(x) + Math.random() * 0.07, vent: 65 + Math.random() * 136,
            hauteur: 16 + Math.random() * 70, phase: Math.random() * 6.28, taille: 0.65 + Math.random() });
    }
    c.clearRect(0, 0, toile.width, toile.height);
    document.body.append(toile);
    let frame;
    try {
        await new Promise(resolve => {
            const debutAnimation = performance.now();
            // Garder de l’encre et des grains en mouvement même quand la
            // réponse tarde. Le dernier souffle commence à la réception.
            const attente = ms => .55 * ms / (ms + 3300);
            let limite, reprise, depart, duree, termine = false;
            reponse.then(() => {
                if (termine) return;
                reprise = performance.now();
                depart = attente(reprise - debutAnimation);
                duree = (1 - depart) * 1750;
                limite = setTimeout(fin, duree + 100);
            }, fin);
            function fin() {
                termine = true;
                cancelAnimationFrame(frame);
                clearTimeout(limite);
                signal.removeEventListener("abort", fin);
                resolve();
            }
            signal.addEventListener("abort", fin, { once: true });
            function dessiner(maintenant) {
                const ms = Math.max(0, maintenant - debutAnimation);
                const uFin = Math.max(0, (maintenant - reprise) / duree);
                const t = reprise === undefined ? attente(ms)
                    : depart + (1 - depart) * uFin * (.38 + .62 * uFin);
                if (signal.aborted || t >= 1) return fin();
                for (const {mot, r} of visibles) {
                    const x = (t - debut(r.left - x0)) / (debut(r.width) + 0.06);
                    if (x > 0) mot.style.clipPath = 'inset(-10% -5% -10% ' + Math.min(101, x * 105) + '%)';
                }
                c.clearRect(0, 0, toile.width, toile.height);
                const pas = Math.max(1, Math.ceil(grains.length / 9000));
                for (let i = 0; i < grains.length; i += pas) {
                    const g = grains[i], u = (t - g.depart) / 0.4;
                    if (u < 0 || u >= 1) continue;
                    c.fillStyle = u < 0.18 ? "#563019" : g.phase < 3 ? "#ad6c2b" : "#dfab5a";
                    c.globalAlpha = (1 - u) ** 1.4;
                    c.fillRect(g.x + g.vent * u * u, g.y - u * g.hauteur + 12 * u * Math.sin(g.phase + u * 7 + g.y * 0.04 + ms * .002), g.taille, g.taille);
                }
                frame = requestAnimationFrame(dessiner);
            }
            frame = requestAnimationFrame(dessiner);
        });
    } finally {
        cancelAnimationFrame(frame);
        toile.remove();
    }
}
