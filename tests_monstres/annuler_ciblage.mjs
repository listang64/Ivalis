// ANNULER LE CIBLAGE POUR REPRENDRE LA MAIN SUR SON PION.
// Une fois le ciblage démarré, le clic sur N'IMPORTE QUEL pion (y compris le
// sien) partait vers ajouterCibleCiblage — impossible de se re-sélectionner.
// Le mode zone avait déjà un ✖ pour s'en sortir (bulle-validation-zone) ; le
// ciblage à une seule cible n'en avait aucun, d'où le premier ANNULER
// flottant (voir git log, tâche « Bouton annuler ciblage »).
//
// REFONTE DU BOUTON FIN DE TOUR : ce ANNULER-là ne bouge pas (le ciblage se
// déroule comme avant), mais il a maintenant un voisin qu'il ne faut pas
// confondre avec lui — pendant le ciblage, le bouton fin de tour affiche
// « fin de tour » et TERMINE le tour sans dépenser la carte, là où ANNULER
// referme seulement le ciblage et rend la main pour continuer à se déplacer.
// Ce banc vérifie donc, sur le VRAI code : (1) qu'ANNULER est bien câblé et
// que l'ouverture/fermeture du ciblage rafraîchit le bouton fin de tour,
// (2) que nettoyerCiblage retire les deux boutons et lève le verrou, et
// (3) que le clic sur son propre pion redevient une sélection de mouvement
// une fois le ciblage annulé.
import fs from 'fs';

const combat = fs.readFileSync('/home/user/Ivalis/combat.js', 'utf-8');
const moteur = fs.readFileSync('/home/user/Ivalis/moteur_effets.js', 'utf-8');
const moteurSansImport = moteur.replace(/^import[\s\S]*?from\s+"[^"]+";/gm, '');

function fonction(src, marqueur, finLigne = '};') {
    const lignes = src.split('\n');
    const d = lignes.findIndex(l => l.startsWith(marqueur));
    if (d < 0) throw new Error("introuvable : " + marqueur);
    let f = d; for (let i = d + 1; i < lignes.length; i++) { if (lignes[i] === finLigne) { f = i; break; } }
    return lignes.slice(d, f + 1).join('\n');
}

let echecs = 0;
const verifier = (l, c, d = "") => { if (!c) echecs++; console.log(`  ${l.padEnd(64)} ${c ? "OK" : "ÉCHEC"} ${d}`); };

console.log("1. LE CODE CÂBLE BIEN UN BOUTON ANNULER EN MODE CIBLE UNIQUE");
{
    const pose = moteur.slice(moteur.indexOf('window.poserBoutonsCibleUnique = function'), moteur.indexOf('// LA SECONDE PHASE : LE SOUTIEN SE VISE À PART.'));
    verifier("le ciblage à une cible ne pose plus RÉSOUDRE ni ANNULER", pose.length > 0 && !pose.includes('btn-resoudre-carte') && !pose.includes('btn-annuler-ciblage'));
    const interfaceCombat = fs.readFileSync('/home/user/Ivalis/interface_combat.js', 'utf-8');
    verifier("le sous-bandeau annule le ciblage", /id:"annuler-cible"[^}]+window\.nettoyerCiblage\(\)/.test(interfaceCombat));

    // L'ancien bouton doré « Appliquer » (qui démarrait le ciblage) est parti :
    // c'est le bouton fin de tour, sous son image « lancer », qui le remplace.
    verifier("l'ancien bouton Appliquer n'est plus posé nulle part",
             !moteur.includes('btn-appliquer-carte'));
    // Et l'ouverture du ciblage doit rafraîchir le bouton fin de tour, qui
    // passe alors sur « fin de tour » : renoncer à sa carte sans la dépenser.
    const ouverture = moteur.slice(moteur.indexOf('window.demarrerCiblage = async function'),
                                   moteur.indexOf('window.validerZoneAoE = function'));
    verifier("l'ouverture du ciblage rafraîchit le bouton fin de tour",
             ouverture.includes('window.actualiserBoutonFinTour()'));
}

console.log("\n2. nettoyerCiblage LÈVE LE VERROU ET REND LA MAIN (v381 : plus de boutons RÉSOUDRE / ANNULER à retirer)");
{
    const { chromium } = await import('/opt/node22/lib/node_modules/playwright/index.mjs');
    const b = await chromium.launch();
    const p = await b.newPage();
    await p.route('**', r => r.fulfill({ contentType: 'text/html', body: '<html><body></body></html>' }));
    await p.goto('https://banc.ivalis/');

    const SRC_NETTOIE = fonction(moteurSansImport, 'window.nettoyerCiblage = function() {');

    const res = await p.evaluate((src) => {
        window.ETAT_CIBLAGE = { actif: true };
        window.surlignerEffetCarteActif = () => {};
        window.retirerAssombrissement = () => {};
        window.rafraichirVoileTour = () => { window.__voileRafraichi = true; };
        window.actualiserBoutonFinTour = () => { window.__boutonRafraichi = true; };
        window.VTT_CIBLAGE_MOUSEMOVE = () => {}; window.VTT_CIBLAGE_WHEEL = () => {};
        window.VTT_CIBLAGE_CLICK = () => {}; window.VTT_CIBLAGE_TOUCHSTART = () => {};
        window.VTT_CIBLAGE_TOUCHMOVE = () => {};

        eval(src);
        window.nettoyerCiblage();

        return {
            actif: window.ETAT_CIBLAGE.actif,
            resoudrePresent: !!document.getElementById("btn-resoudre-carte"),
            annulerPresent: !!document.getElementById("btn-annuler-ciblage"),
            voileRafraichi: window.__voileRafraichi,
            boutonRafraichi: window.__boutonRafraichi
        };
    }, SRC_NETTOIE);

    verifier("le ciblage n'est plus actif", res.actif === false);
    // (v367 : la barre RÉSOUDRE / ANNULER n'est plus jamais posée ; v381 : nettoyerCiblage ne la cherche plus.)
    verifier("plus de bouton RÉSOUDRE ni ANNULER, et le moteur ne les cherche plus", !res.resoudrePresent && !res.annulerPresent
             && !/btn-resoudre-carte|btn-annuler-ciblage/.test(SRC_NETTOIE));
    verifier("la fenêtre de tour est rafraîchie (la compétence redevient lançable)", res.voileRafraichi === true);
    verifier("le bouton fin de tour repasse sur « lancer »", res.boutonRafraichi === true);

    await b.close();
}

console.log("\n3. LE CLIC SUR SON PROPRE PION REPREND LA MAIN APRÈS L'ANNULATION");
{
    // (v566) Le service des images d'abord, comme dans index.html : le jeu y prend ses adresses d'images.
    const SERVICE_IMAGES = ['images_service.js', 'images_cloudinary.js'].map(f => `<script>${fs.readFileSync('/home/user/Ivalis/' + f, 'utf-8')}</script>`).join('\n');
    const page = `<!DOCTYPE html><html><head><meta charset="utf-8"></head><body>
${SERVICE_IMAGES}
<div id="conteneur-tokens-vtt" style="position:relative;width:600px;height:400px;overflow:hidden"></div>
<script>
window.PLATEAU_VTT = { hexToPixel: (q,r) => ({ x: 100 + q*60, y: 100 + r*60 }),
                       getCaseState: () => ({ isBlocked:false, isDeleted:false, isDifficult:false }) };
window.VTT_SCALE = 1; window.ZONES_PERSISTANTES = {}; window.TOKEN_SELECTIONNE = null;
window.estCombattantMort = function(id) {
  const p = (window.PERSOS_PARTIE||[]).find(x => x.idPersonnage === id);
  return !p || p.statut === "Mort" || (p.PV_Max > 0 && p.PV_Actuels <= 0);
};
window.PERSOS_PARTIE = [
  { idPersonnage:"J1", prenom:"Pliors", camp:"Allié", PV_Max:42, PV_Actuels:42,
    Fatigue_Max:100, fatigueActuelle:100, couleur:"#4a1c1c", Etats_Alteres:[] }
];
window.TOKENS_VTT_DATA = { J1:{q:0,r:0,taille:55} };
window.afficherMessageFlottantHex = function(){};
// Le panneau latéral a été supprimé, et afficherDansPanneauGauche avec lui :
// cliquer sur un pion le SÉLECTIONNE, sans plus rien installer nulle part.
// Le halo du pion sélectionné (construireHaloVTT) n'est pas ce que ce banc
// vérifie : un simple élément vide suffit à ne pas interrompre le clic.
window.actualiserGrilleCombat = () => {};
window.construireHaloVTT = function() { return document.createElement("div"); };
window.positionnerTokenVTT = function(div) {
  const q = parseFloat(div.dataset.q), r = parseFloat(div.dataset.r), t = parseFloat(div.dataset.taille);
  const px = window.PLATEAU_VTT.hexToPixel(q, r);
  div.style.left = px.x + "px"; div.style.top = px.y + "px";
  div.style.width = t + "px"; div.style.height = t + "px";
};
window.CIBLES_AJOUTEES = [];
window.ajouterCibleCiblage = function(id) { window.CIBLES_AJOUTEES.push(id); };
window.NETTOYAGES = 0;
window.nettoyerCiblage = function() { window.NETTOYAGES++; window.ETAT_CIBLAGE = { actif: false }; };
window.ANNULATIONS_MOUVEMENT = 0;
window.annulerMouvement = function() { window.ANNULATIONS_MOUVEMENT++; };
window.CHEMIN_MOUVEMENT = [];
${fonction(combat, 'window.appliquerTokensVTT = function')}
window.appliquerTokensVTT(window.TOKENS_VTT_DATA);
</script></body></html>`;

    const { chromium } = await import('/opt/node22/lib/node_modules/playwright/index.mjs');
    const b = await chromium.launch();
    const p = await b.newPage({ viewport: { width: 640, height: 480 } });
    await p.route('**', r => r.request().isNavigationRequest() ? r.fulfill({contentType:'text/html', body:page}) : r.abort());
    const erreurs = []; p.on('pageerror', e => erreurs.push(e.message));
    await p.goto('https://banc.ivalis/');
    await p.waitForTimeout(100);
    console.log("erreurs JS :", erreurs.length ? erreurs : "aucune");

    const pendantCiblage = await p.evaluate(() => {
        window.ETAT_CIBLAGE = { actif: true };
        window.TOKEN_SELECTIONNE = null;
        document.getElementById("token-J1").click();
        return { cibles: [...window.CIBLES_AJOUTEES], selection: window.TOKEN_SELECTIONNE };
    });
    verifier("pendant le ciblage, cliquer son pion vise une cible, ne le sélectionne pas",
             pendantCiblage.cibles.join() === "J1" && pendantCiblage.selection === null);

    const apresAnnulation = await p.evaluate(() => {
        window.ETAT_CIBLAGE = { actif: false }; // ce que nettoyerCiblage vient de poser
        window.CIBLES_AJOUTEES = [];
        document.getElementById("token-J1").click();
        return { cibles: [...window.CIBLES_AJOUTEES], selection: window.TOKEN_SELECTIONNE,
                 selectionne: window.TOKEN_SELECTIONNE };
    });
    verifier("après annulation, le même clic redevient une sélection de mouvement",
             apresAnnulation.cibles.length === 0 && apresAnnulation.selection === "J1");
    verifier("et le pion redevient celui qu'on a sélectionné",
             apresAnnulation.selectionne === "J1", String(apresAnnulation.selectionne));

    // =====================================================================
    console.log("\n4. SEUL LE TRAJET PORTE UNE CROIX");
    const croix = (id) => p.evaluate((i) => {
        const t = document.getElementById("token-" + i);
        const c = t && t.querySelector(".croix-annuler-ciblage");
        const m = t && t.querySelector(".croix-annuler-deplacement");
        const dessin = (el) => el ? { texte: el.innerText,
                                      rouge: /d32f2f|211, 47, 47/.test(el.style.background || ""),
                                      titre: el.title } : null;
        return { ciblage: dessin(c), deplacement: dessin(m) };
    }, id);

    // Le décor : deux pions, et c'est J1 qui vise.
    await p.evaluate(() => {
        window.PERSOS_PARTIE.push({ idPersonnage: "M1", prenom: "Gnoll", camp: "Ennemi",
            estMonstre: true, PV_Max: 30, PV_Actuels: 30, Etats_Alteres: [] });
        window.TOKENS_VTT_DATA = { J1: { q: 0, r: 0, taille: 55 }, M1: { q: 2, r: 0, taille: 55 } };
        window.TOKEN_SELECTIONNE = "J1";
        window.CHEMIN_MOUVEMENT = [];
        window.ETAT_CIBLAGE = { actif: true, idLanceur: "J1" };
        window.appliquerTokensVTT(window.TOKENS_VTT_DATA);
    });
    const enCiblage = await croix("J1");
    const surLaCible = await croix("M1");
    verifier("aucun bouton d’annulation sur le lanceur et la cible",
             !enCiblage.ciblage && !enCiblage.deplacement && !surLaCible.ciblage);
    // Le clic sur le sous-bandeau est exercé en partie par interface_combat.mjs.
    await p.evaluate(() => window.nettoyerCiblage());
    await p.evaluate(() => {
        window.CHEMIN_MOUVEMENT = [{ q: 1, r: 0, cost: 2 }];
        window.appliquerTokensVTT(window.TOKENS_VTT_DATA);
    });
    const enDeplacement = await croix("J1");
    verifier("la croix du déplacement revient quand un chemin est tracé",
             !!enDeplacement.deplacement && !enDeplacement.ciblage,
             JSON.stringify(enDeplacement));

    const clicMouvement = await p.evaluate(() => {
        document.querySelector("#token-J1 .croix-annuler-deplacement").click();
        return window.ANNULATIONS_MOUVEMENT;
    });
    verifier("et elle annule bien le déplacement", clicMouvement === 1, String(clicMouvement));

    // LES DEUX ENSEMBLE : le ciblage passe devant. On peut avoir un chemin
    // tracé ET ouvrir une carte — c'est même le cas courant.
    await p.evaluate(() => {
        window.ETAT_CIBLAGE = { actif: true, idLanceur: "J1" };
        window.CHEMIN_MOUVEMENT = [{ q: 1, r: 0, cost: 2 }];
        window.appliquerTokensVTT(window.TOKENS_VTT_DATA);
    });
    const lesDeux = await croix("J1");
    verifier("un chemin antérieur laisse le ciblage libre", !lesDeux.ciblage && !lesDeux.deplacement);
    const bloc = moteur.slice(moteur.indexOf("window.VTT_CIBLAGE_CLICK = function"),
                              moteur.indexOf("window.VTT_CIBLAGE_TOUCHSTART"));
    verifier("le plateau laisse le clic au sous-bandeau", bloc.includes("!conteneur.contains(e.target)") &&
             bloc.indexOf("!conteneur.contains(e.target)") < bloc.indexOf("e.stopPropagation()"));

    await b.close();
}

console.log(echecs === 0 ? "\nTOUS LES CONTRÔLES PASSENT" : `\n${echecs} ÉCHEC(S)`);
process.exit(echecs === 0 ? 0 : 1);
