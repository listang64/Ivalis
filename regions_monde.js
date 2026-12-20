// Les fiches régionales sont partagées. Les inscriptions courbes du livre
// restent des éléments graphiques indépendants (parfois plusieurs par région).
import { db } from "./firebase-config.js?v=2";
import { doc, runTransaction } from "https://www.gstatic.com/firebasejs/9.23.0/firebase-firestore.js";
import { exporterCarte } from "./export_carte.js?v=1";

const regions = () => Object.values(window.CARTES_REGIONALES || {}).sort((a, b) => a.numero - b.numero);
const boites = () => Object.values(window.ZONES_LIVRE);
const fiche = numero => doc(db, "Cartes_Regionales", String(numero));

export function exporterRegions(largeur, hauteur, prochainNumero) {
    const liste = boites();
    if (!liste.length) return;
    // Même structure que le document de la carte, sans arrondir ni renuméroter.
    const Zones = Object.fromEntries(liste.map(z => [z.numero, {
        Numero: z.numero, Region: z.region, Points: z.points
    }]));
    const Regions = Object.fromEntries(regions().map(c => [c.numero, { Numero: c.numero, Nom: c.nom }]));
    const code = JSON.stringify({
        format: "Ivalis/Zones_Monde_581", version: 1, largeur, hauteur,
        Prochain_Numero: prochainNumero, Zones, Regions
    });
    const libres = liste.filter(z => !z.region).length;
    const inconnues = liste.filter(z => z.region && !Regions[z.region]).length;
    const pluriel = (n, mot) => n + " " + mot + (n > 1 ? "s" : "");
    const resume = [pluriel(liste.length, "boîte"), pluriel(Object.keys(Regions).length, "région")];
    if (libres) resume.push(pluriel(libres, "boîte") + " sans région");
    if (inconnues) resume.push(pluriel(inconnues, "fiche") + " à vérifier");
    exporterCarte(code, "Exporter les boîtes et les régions", resume.join(" · ") + ".", "ivalis-boites-regions.json");
}

class Conflit extends Error {}

// La création depuis une boîte enregistre la fiche et le lien ensemble. Un
// autre poste peut avoir choisi le même numéro pendant la saisie.
async function sauvegarder({ nom, numero, ancienNom, zone, regionInitiale, refZones }) {
    return runTransaction(db, async tx => {
        if (numero) {
            const ref = fiche(numero);
            const ficheActuelle = (await tx.get(ref)).data();
            if (ficheActuelle?.Nom && ficheActuelle.Nom !== ancienNom) {
                throw new Conflit("Cette région a été renommée ailleurs. Rouvre sa fiche.");
            }
            tx.set(ref, { Numero: numero, Nom: nom }, { merge: true });
            return numero;
        }
        let n = 1 + Math.max(0, ...regions().map(c => c.numero), ...boites().map(z => z.region));
        if (zone) {
            const z = (await tx.get(refZones)).data()?.Zones?.[zone];
            if (!z || (Number(z.Region) || 0) !== regionInitiale) {
                throw new Conflit("Cette boîte a changé. Rouvre-la avant de créer la région.");
            }
        }
        while ((await tx.get(fiche(n))).exists()) n++;
        tx.set(fiche(n), { Numero: n, Nom: nom });
        if (zone) tx.update(refZones, { ["Zones." + zone + ".Region"]: n });
        return n;
    });
}

export function ouvrirGestion({ estDev, refZones, zone = null, numero = 0, creation = false }) {
    if (!estDev() || document.getElementById("gestion-regions")) return;
    const regionInitiale = window.ZONES_LIVRE[zone]?.region;
    const boite = document.createElement("dialog");
    boite.id = "gestion-regions";
    boite.setAttribute("aria-labelledby", "gestion-regions-titre");
    boite.innerHTML = `
      <form>
        <strong id="gestion-regions-titre">Gérer les régions</strong>
        <label>Créer ou renommer<select name="region"><option value="0">＋ Nouvelle région</option></select></label>
        <label>Nom de la région<input name="nom" required autocomplete="off" placeholder="Nom de la région"></label>
        <p class="region-conseil"></p>
        <p role="alert"></p>
        <div><button type="button">Annuler</button><button type="submit">Créer</button></div>
      </form>`;
    const form = boite.querySelector("form");
    const choix = form.elements.region, champ = form.elements.nom;
    const valider = form.querySelector('[type="submit"]'), annuler = form.querySelector('[type="button"]');
    const erreur = form.querySelector('[role="alert"]');
    for (const c of regions()) choix.add(new Option(c.numero + " · " + c.nom, c.numero));
    choix.value = String(numero);
    choix.parentElement.hidden = !!zone || creation;
    let ancienNom;
    const mettreAJour = () => {
        const n = Number(choix.value);
        ancienNom = window.CARTES_REGIONALES[n]?.nom || "";
        champ.value = ancienNom;
        erreur.textContent = "";
        valider.textContent = n ? "Renommer" : zone ? "Créer et associer" : "Créer la région";
        boite.querySelector(".region-conseil").textContent = n
            ? "Le nom change dans toutes les parties. Les boîtes et les lieux restent associés."
            : zone ? "La nouvelle région sera associée à la boîte n° " + zone + " dans toutes les parties."
            : "La région sera disponible dans toutes les parties. Clique ensuite sur une boîte pour l’y associer.";
    };
    mettreAJour();
    choix.onchange = () => { mettreAJour(); champ.select(); };
    annuler.onclick = () => boite.close();
    boite.oncancel = e => { if (valider.disabled) e.preventDefault(); };
    boite.onclose = () => boite.remove();
    document.body.appendChild(boite);
    boite.showModal();
    champ.focus();
    champ.select();
    return new Promise(resolve => {
        boite.addEventListener("close", () => resolve(null));
        form.onsubmit = async e => {
            e.preventDefault();
            if (valider.disabled || !estDev()) return;
            const nom = champ.value.trim().replace(/\s+/g, " ").normalize("NFC");
            const n = Number(choix.value);
            if (!nom) { erreur.textContent = "Indique un nom."; return; }
            if (regions().some(c => c.numero !== n && c.nom.localeCompare(nom, "fr", { sensitivity: "accent" }) === 0)) {
                erreur.textContent = "Ce nom est déjà utilisé par une région.";
                return;
            }
            valider.disabled = annuler.disabled = choix.disabled = champ.disabled = true;
            erreur.textContent = "";
            const action = valider.textContent;
            valider.textContent = "Enregistrement…";
            try {
                const id = await sauvegarder({ nom, numero: n, ancienNom, zone, regionInitiale, refZones });
                window.majFicheRegionaleLocale(id, { Nom: nom });
                if (zone && !n && window.ZONES_LIVRE[zone]) {
                    window.ZONES_LIVRE[zone].region = id;
                    window.dispatchEvent(new CustomEvent("zones-livre-maj"));
                }
                window.dispatchEvent(new CustomEvent("cartes-regionales-maj"));
                resolve(id);
                boite.close();
            } catch (e) {
                valider.disabled = annuler.disabled = choix.disabled = champ.disabled = false;
                valider.textContent = action;
                erreur.textContent = e instanceof Conflit ? e.message : "Enregistrement impossible. Vérifie ta connexion et réessaie.";
                console.error("Région de la carte", e);
            }
        };
    });
}
