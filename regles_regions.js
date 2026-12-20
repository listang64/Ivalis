// Les tables appartiennent à la fiche du monde. Les exemplaires de lieux
// appartiennent à la partie. Un tirage partagé est transporté dans le voyage.
const cle = s => String(s || "").normalize("NFC").trim().toLowerCase().replace(/\s+/g," ");
const peuple = s => cle(s).normalize("NFD").replace(/\p{M}/gu,"").replace(/^(?:(?:les?|la|des?|un|une)\s+|l['’])/,"").replace(/s$/,"");
function ici(p = window.PARTIE_DATA || {}) {
    return Number(p?.Position_Groupe?.Region || window.VILLAGES_REGIONAUX?.[p?.Lieu_Actuel]?.numero || p?.Camp?.Position?.Region || 0);
}
const fiche = (n = ici()) => window.CARTES_REGIONALES?.[n]?.regles || {};
const races = n => fiche(n).races || [];
const design = (nom,n) => races(n).find(r => peuple(r.nom) === peuple(nom))?.design?.trim() || "";
function catalogue() {
    const liste = ["Humain", ...(window.DONNEES_RACES || []).map(r => r.nom), ...(window.RACES_MONDE || []).map(r => r.Nom)];
    return [...new Map(liste.filter(Boolean).reverse().map(n => [peuple(n),n])).values()].sort((a,b) => a.localeCompare(b,"fr"));
}
function avecRaces(d) {
    const liste = [...(d.races || [])];
    for (const nom of catalogue()) {
        if (!liste.some(r => peuple(r.nom) === peuple(nom))) liste.push({nom, pct:0, design:""});
    }
    return liste;
}
const total = lignes => Math.round(lignes.reduce((s,l) => s+Number(l.pct),0)*100)/100;
function verifier(d) {
    function table(lignes, nom, variantes = false, estRace = false) {
        const vus = new Set();
        for (const l of lignes) {
            if (!cle(l.nom)) throw Error(nom+" — complète le nom de chaque ligne.");
            if (vus.has(cle(l.nom))) throw Error(nom+" — nom en double « "+l.nom+" ».");
            vus.add(cle(l.nom));
            if (!Number.isFinite(l.pct) || l.pct < 0 || l.pct > 100 || Math.round(l.pct*100)/100 !== l.pct)
                throw Error(nom+" — indique un pourcentage de 0 à 100 avec deux décimales au plus.");
            if (l.max != null && (!Number.isSafeInteger(l.max) || l.max < 0)) throw Error(nom+" — le maximum doit être entier et positif ou nul.");
            if (!variantes && !estRace) table(l.variantes || [], nom+" · "+l.nom,true);
        }
        if (lignes.length && total(lignes)!==100 && !(estRace && total(lignes)===0)) throw Error(nom+" — le total doit atteindre 100 % (actuellement "+total(lignes)+" %).");
    }
    table(d.lieux,"Lieux");
    table(d.rencontres,"Rencontres");
    table(d.races,"Races",false,true);
    if (!Number.isFinite(d.partRencontres) || d.partRencontres<0 || d.partRencontres>100) throw Error("La part des rencontres doit être comprise entre 0 et 100 %.");
}
function tirer(lignes, hasard = Math.random) {
    const options = lignes.filter(l => l.pct > 0);
    if (!options.length) return null;
    let reste = hasard() * options.reduce((s,l) => s+l.pct,0);
    return options.find(l => (reste -= l.pct) < 0) || options.at(-1);
}
function places(n, ligne, existants = Object.values(window.VILLAGES_REGIONAUX || {})) {
    if (ligne.max == null) return Infinity;
    return ligne.max - existants.filter(v => +v.numero === +n && (!v.partie || v.partie === window.ID_PARTIE_COURANTE) &&
        cle(v.type) === cle(ligne.nom)).length;
}
function choix(lignes, hasard) {
    const l = tirer(lignes,hasard);
    if (!l) return null;
    return {nom:l.nom, variante:tirer(l.variantes || [],hasard)?.nom || "", max:l.max ?? null};
}
function compteur(n, nom, partie = window.PARTIE_DATA) {
    return (partie?.Rencontres_Regions?.[n] || []).find(l => cle(l.nom)===cle(nom))?.nombre || 0;
}
function evenement(n, hasard = Math.random, partie) {
    const d = fiche(n), lieux = d.lieux || [], rencontres = d.rencontres || [];
    if (!lieux.length && !rencontres.length) return null; // Ancien catalogue et dialogues.
    const libres = lieux.filter(l => l.pct > 0 && places(n,l) > 0);
    const possibles = rencontres.filter(l => l.pct>0 && (l.max==null || compteur(n,l.nom,partie)<l.max));
    const part = (d.partRencontres ?? 50)/100;
    if (possibles.length && part>0 && ((lieux.length && !libres.length) || hasard()<part))
        return {Rencontre:choix(possibles,hasard)};
    if (rencontres.length && part===1) return false;
    if (!lieux.length) return {}; // Catalogue habituel pour la part des lieux.
    return libres.length ? {LieuRegional:choix(libres,hasard)} : false;
}
function race(n, hasard) {
    return tirer(races(n),hasard)?.nom || "";
}
// Réserver les races avant la narration permet au casting, au MJ et aux
// portraits de suivre les mêmes choix, même si MIA renvoie les noms dans le désordre.
function distribution(n, nombre, hasard) {
    return Array.from({length:nombre},()=>race(n,hasard)).filter(Boolean);
}
function anatomie(nom, base, n) {
    const local=design(nom,n);
    return local ? [base,"PRIORITÉ RÉGIONALE — remplace les traits incompatibles ci-dessus : "+local].filter(Boolean).join("\n") : base;
}
function sceneRoute(p = window.PARTIE_DATA) {
    return !p?.Lieu_Actuel && !p?.Voyage_Groupe && p?.Voyage_Termine?.Rencontre && p.Voyage_Termine.Id
        ? "Route_"+p.Voyage_Termine.Id : "";
}
function contexte(n = ici(), court = false) {
    const d = fiche(n), poids = races(n).filter(l => l.pct>0);
    return [d.culture && "Culture locale et mentalité des habitants : "+d.culture,
        !court && d.architecture && "Architecture régionale : "+d.architecture,
        !court && poids.length && "Répartition des nouveaux PNJ locaux : "+poids.map(l => l.nom+" "+l.pct+" %").join(", ")+". Respecte les races tirées pour les nouveaux personnages. Ne modifie pas les personnages connus.",
        ...races(n).filter(r => r.design).map(r => "Apparence régionale prioritaire des "+r.nom+" (remplace toute indication contraire) : "+r.design)
    ].filter(Boolean).join("\n");
}
window.REGLES_REGIONS = { ici, fiche, peuple, design, avecRaces, total, verifier, cle, compteur, anatomie, distribution, sceneRoute, places, evenement, race, contexte };
