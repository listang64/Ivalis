import { db } from "./firebase-config.js?v=2";
import { doc, getDoc } from "https://www.gstatic.com/firebasejs/9.23.0/firebase-firestore.js";

// Un compagnon incarné peut n'avoir son avatar que sur sa fiche de personnage.
// On reste sur l'identifiant du PNJ, même si deux personnages ont le même nom.
function portraitsLocaux({idPnj, fiche, portrait}) {
    const personnages = [window.PERSOS_JOUEURS_PARTIE, window.PERSOS_PARTIE]
        .flatMap(l => Array.isArray(l) ? l : []).filter(p => p?.idPersonnage === idPnj);
    return [portrait, fiche?.URL_Avatar_Equipe, fiche?.URL_Cloudinary,
        ...personnages.flatMap(p => [p.urlCloudinary, p.urlAvatarEquipe, p.urlPortraitReference])];
}

// Ne relire les fiches que si aucun portrait local ne charge. Le registre
// peut notamment avoir été ouvert avant la fin de la génération d'image.
async function relirePortraits(id, partie) {
    const refs = await Promise.all(["Monde_PNJ", "Personnages"].map(async collection => {
        try {
            const fiche = (await getDoc(doc(db, collection, id))).data();
            if (!fiche || (fiche.ID_Partie && fiche.ID_Partie !== partie)) return [];
            return [fiche.URL_Avatar_Equipe, fiche.URL_Cloudinary];
        } catch { return []; }
    }));
    return refs.flat();
}

export async function chargerPortraitPrive(conteneur, scene) {
    if (!conteneur || !scene.idPnj) return;
    const essayes = new Set();
    const avatar = conteneur.classList.contains("avatar-dp");
    const partie = window.ID_PARTIE_COURANTE;
    const charger = async refs => {
        for (const ref of refs) {
            if (typeof ref !== "string" || !ref.trim()) continue;
            const source = globalThis.IMAGES.url(ref.trim());
            if (!source || essayes.has(source)) continue;
            essayes.add(source);
            const image = new Image();
            image.alt = "";
            image.draggable = false;
            const ok = await new Promise(resolve => {
                image.onload = () => resolve(true);
                image.onerror = () => resolve(false);
                image.src = source;
            });
            if (window.ID_PARTIE_COURANTE !== partie || !conteneur.isConnected) return true;
            if (!ok) continue;
            scene.portrait = ref;
            if (avatar) {
                image.className = "avatar-dp pnj";
                conteneur.replaceWith(image);
            } else conteneur.replaceChildren(image);
            return true;
        }
        return false;
    };
    if (await charger(portraitsLocaux(scene))) return;
    scene.portraitsRelus ??= relirePortraits(scene.idPnj, partie);
    await charger(await scene.portraitsRelus);
}
