// Opacité des murs et du terrain difficile quand l'œil d'or les révèle :
// assez pour les voir, pas assez pour cacher le décor de la carte.
const OPACITE_REVELATION = 0.5;

class Plateau {
    constructor(canvasId) {
        this.canvas = document.getElementById(canvasId);
        this.ctx = this.canvas.getContext('2d');

        // 4. Dimensions fixées à 1800x1800
        this.largeurLogique = 1800;
        this.hauteurLogique = 1800;
        this.ratioRendu = 1;
        this.resize(1800, 1800);

        // 2. Taille de l'hexagone (rayon). 
        // À ajuster selon la taille de tes images de personnages vus de haut.
        // Avec hexSize = 60, un token de 100x100 pixels rentrera parfaitement au centre.
        this.hexSize = 60; 

        // 1. Mathématiques pour l'orientation "Bord plat en haut" (Flat-topped)
        this.hexWidth = 2 * this.hexSize;
        this.hexHeight = Math.sqrt(3) * this.hexSize;

        // 3. Base de données locale de la grille
        // Structure clé-valeur (ex: "0,-1") idéale pour sauvegarder/charger depuis une BDD
        this.gridState = {};

        // NOUVEAU : Transparence de la grille par défaut
        this.gridOpacity = 0.8;
    }

    // ==========================================
    // SYSTÈME DE COORDONNÉES ET AIMANTATION
    // ==========================================

    /**
     * NOUVEAU : Adapte la résolution du canvas à l'image chargée en fond
     * Le canvas garde sa taille logique en CSS, mais dessine sur une surface plus dense
     * pour que la grille reste nette quand le plateau est zoomé.
     */
    resize(width, height) {
        this.largeurLogique = width;
        this.hauteurLogique = height;
        this.ratioRendu = this.calculerRatioRendu(width, height);

        this.canvas.width = Math.round(width * this.ratioRendu);
        this.canvas.height = Math.round(height * this.ratioRendu);
        this.canvas.style.width = width + "px";
        this.canvas.style.height = height + "px";
    }

    /**
     * Safari iOS abandonne le rendu des canvas trop volumineux : on plafonne la surface.
     */
    calculerRatioRendu(width, height) {
        // Plafond volontairement prudent : un canvas trop lourd fait décrocher le compositeur iOS
        const surfaceMax = 6000000;
        const ratioEcran = Math.min(window.devicePixelRatio || 1, 1.75);
        const ratioSurface = Math.sqrt(surfaceMax / Math.max(width * height, 1));
        return Math.max(1, Math.min(ratioEcran, ratioSurface));
    }

    /**
     * Convertit les coordonnées de la grille (q, r) en pixels (x, y) pour l'affichage.
     * C'est ici que tes tokens viendront s'aimanter (au centre exact de l'hexagone).
     */
    hexToPixel(q, r) {
        // Formules pour les hexagones à bords plats
        const x = this.hexSize * (3/2 * q);
        const y = this.hexSize * (Math.sqrt(3)/2 * q + Math.sqrt(3) * r);
        
        // Offset pour centrer le point 0,0 au milieu du canvas 1800x1800
        const offsetX = this.largeurLogique / 2;
        const offsetY = this.hauteurLogique / 2;
        
        return { x: x + offsetX, y: y + offsetY };
    }

    /**
     * Convertit un clic de souris (pixels) en case de la grille (q, r).
     * Indispensable pour le drag & drop, l'aimantation et les clics ciblés.
     */
    pixelToHex(x, y) {
        const offsetX = this.largeurLogique / 2;
        const offsetY = this.hauteurLogique / 2;
        const ptX = x - offsetX;
        const ptY = y - offsetY;

        // Conversion inversée pour les bords plats
        const q = (2/3 * ptX) / this.hexSize;
        const r = (-1/3 * ptX + Math.sqrt(3)/3 * ptY) / this.hexSize;

        return this.axialRound(q, r);
    }

    /**
     * Arrondi mathématique pour trouver le centre de la case la plus proche.
     * C'est le "moteur" de l'aimantation.
     */
    axialRound(q, r) {
        const s = -q - r;
        let rq = Math.round(q);
        let rr = Math.round(r);
        let rs = Math.round(s);

        const qDiff = Math.abs(rq - q);
        const rDiff = Math.abs(rr - r);
        const sDiff = Math.abs(rs - s);

        if (qDiff > rDiff && qDiff > sDiff) {
            rq = -rr - rs;
        } else if (rDiff > sDiff) {
            rr = -rq - rs;
        }
        return { q: rq, r: rr };
    }

    // ==========================================
    // GESTION DES ZONES ET DONNÉES (BDD)
    // ==========================================

    /**
     * Met à jour l'état d'une case. 
     * Prêt à être couplé avec une requête BDD pour synchroniser tous les joueurs.
     */
    setCaseState(q, r, stateData) {
        const key = `${q},${r}`;
        this.gridState[key] = { ...this.gridState[key], ...stateData };
    }

    getCaseState(q, r) {
        return this.gridState[`${q},${r}`] || {};
    }

    /**
     * Calcule une zone d'effet (AoE) pour une attaque ou un sort.
     * Retourne la liste de toutes les cases comprises dans le rayon donné.
     */
    getHexesInRadius(centerQ, centerR, radius) {
        const hexes = [];
        for (let q = -radius; q <= radius; q++) {
            for (let r = Math.max(-radius, -q - radius); r <= Math.min(radius, -q + radius); r++) {
                hexes.push({ q: centerQ + q, r: centerR + r });
            }
        }
        return hexes;
    }

    // ==========================================
    // MOTEUR DE RENDU
    // ==========================================

    drawHex(x, y, state) {
        // On vérifie quels outils le Maître du Jeu est en train d'utiliser
        const isGommeMode = window.VTT_MODE_EFFACEMENT === true;
        const isMursMode = window.VTT_MODE_MURS === true;
        const isDifficileMode = window.VTT_MODE_DIFFICILE === true;
        const isSpawnMode = window.VTT_MODE_SPAWN === true;
        // L'œil d'or ne fait QUE révéler — il n'arme jamais le pinceau, donc
        // il n'entre pas dans isEditingMode ci-dessous, seulement dans les
        // deux conditions d'affichage plus bas.
        const isRevealMode = window.VTT_REVELER_TERRAIN === true;

        // 1. GOMME : Si supprimée et qu'aucun outil d'édition n'est actif, on l'efface totalement (invisible).
        // Avec un outil en main (gomme/murs/difficile), on garde la case visible pour pouvoir
        // continuer à y peindre des murs ou du terrain difficile par-dessus.
        //
        // L'ŒIL D'OR LA MONTRE AUSSI. Une case gommée est infranchissable,
        // exactement comme un mur (le cerveau la refuse au même titre, voir
        // mouvement_pur.js) — et un mur ou un terrain difficile peint
        // PAR-DESSUS une case gommée restait invisible à l'œil, alors que
        // l'outil de peinture, lui, le montrait. C'étaient les cases que l'œil
        // « oubliait ».
        const isEditingMode = isGommeMode || isMursMode || isDifficileMode || isSpawnMode;
        if (state.isDeleted && !isEditingMode && !isRevealMode) return;
        // La grille de jeu peut disparaître sans cacher les cibles ni le terrain révélé par l’œil.
        if (this.grilleMasquee && !isEditingMode && !state.isTargeted
            && !(isRevealMode && (state.isBlocked || state.isDifficult || state.isDeleted))) return;
        const infranchissableRevele = isRevealMode && !isEditingMode && state.isDeleted;

        this.ctx.beginPath();
        for (let i = 0; i < 6; i++) {
            const angle_rad = Math.PI / 180 * (60 * i);
            const hx = x + this.hexSize * Math.cos(angle_rad);
            const hy = y + this.hexSize * Math.sin(angle_rad);
            
            if (i === 0) this.ctx.moveTo(hx, hy);
            else this.ctx.lineTo(hx, hy);
        }
        this.ctx.closePath();

        // 2. RENDU VISUEL
        if (state.isDeleted && isGommeMode) {
            this.ctx.fillStyle = 'rgba(255, 0, 0, 0.2)'; 
            this.ctx.fill();
            this.ctx.strokeStyle = 'rgba(255, 0, 0, 0.8)';
        } else if (state.isTargeted) {
            this.ctx.fillStyle = 'rgba(255, 50, 50, 0.4)'; 
            this.ctx.fill();
            this.ctx.strokeStyle = `rgba(0, 0, 0, ${this.gridOpacity})`;
        } else if ((state.isBlocked && (isMursMode || isRevealMode)) || infranchissableRevele) {
            // L'ŒIL D'OR MONTRE À 50 % (demande de Nico) : on doit voir le
            // décor de la carte à travers. Le pinceau du MJ garde son noir
            // presque plein, pour qu'on voie bien ce qu'on peint.
            this.ctx.fillStyle = isMursMode ? 'rgba(0, 0, 0, 0.85)' : `rgba(0, 0, 0, ${OPACITE_REVELATION})`;
            this.ctx.fill();
            this.ctx.strokeStyle = 'rgba(255, 255, 255, 0.3)';
        } else if (state.isDifficult && (isDifficileMode || isRevealMode)) {
            // NOUVEAU : Violet translucide avec contour blanc pour le terrain difficile (visible uniquement outil en main)
            this.ctx.fillStyle = `rgba(155, 89, 182, ${OPACITE_REVELATION})`; 
            this.ctx.fill();
            this.ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
        } else if (state.isSpawnEnnemi && isSpawnMode) {
            // LES CASES D'APPARITION DES ENNEMIS (v261) : rouge sang, une tête
            // de mort au centre, seulement pinceau SPAWN en main — c'est une
            // affaire de MJ, l'œil d'or des joueurs ne les montre pas.
            this.ctx.fillStyle = 'rgba(196, 28, 28, 0.42)';
            this.ctx.fill();
            this.ctx.strokeStyle = 'rgba(255, 120, 120, 0.9)';
            this.ctx.lineWidth = 2;
            this.ctx.stroke();
            this.ctx.lineWidth = 1;
            this.ctx.save();
            this.ctx.fillStyle = 'rgba(255, 225, 225, 0.92)';
            this.ctx.font = `${Math.round(this.hexSize * 0.8)}px serif`;
            this.ctx.textAlign = 'center';
            this.ctx.textBaseline = 'middle';
            this.ctx.fillText('☠', x, y + this.hexSize * 0.04);
            this.ctx.restore();
            return;
        } else {
            // Cas standard
            this.ctx.strokeStyle = `rgba(0, 0, 0, ${this.gridOpacity})`;
        }

        this.ctx.lineWidth = 1;
        this.ctx.stroke();
    }

    renderMap() {
        this.ctx.setTransform(1, 0, 0, 1, 0, 0);
        this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
        this.ctx.setTransform(this.ratioRendu, 0, 0, this.ratioRendu, 0, 0);

        const maxDist = Math.sqrt(Math.pow(this.largeurLogique / 2, 2) + Math.pow(this.hauteurLogique / 2, 2));
        const mapRadius = Math.ceil(maxDist / this.hexSize);

        for (let q = -mapRadius; q <= mapRadius; q++) {
            for (let r = Math.max(-mapRadius, -q - mapRadius); r <= Math.min(mapRadius, -q + mapRadius); r++) {
                const { x, y } = this.hexToPixel(q, r);
                
                if (x >= -this.hexSize && x <= this.largeurLogique + this.hexSize && 
                    y >= -this.hexSize && y <= this.hauteurLogique + this.hexSize) {
                    
                    const state = this.getCaseState(q, r);
                    this.drawHex(x, y, state); 
                }
            }
        }
    }
}
