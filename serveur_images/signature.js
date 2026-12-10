// =========================================================================
//  IVALIS — LA SIGNATURE DU SERVEUR D'IMAGES (v566), pure (un banc la vérifie)
// =========================================================================
//  Ce que le serveur accepte de signer, et comment. La chaîne signée est celle de Cloudinary : les paramètres triés,
//  « clé=valeur » joints par &, puis le secret (la même que images_cloudinary.js, chaineASigner).
// =========================================================================
export const OPERATIONS = ["deposer", "supprimer"];
// Un dossier ou une clé du jeu : lettres, chiffres, _ - /, sans « .. » ni barre en tête.
const CHEMIN = /^(?!\/)(?!.*\.\.)[A-Za-z0-9_\-/]{1,120}$/;

// Rend "" si la demande est acceptable, sinon la raison du refus.
export function verifierDemande(d) {
    if (!d || typeof d !== "object") return "demande vide";
    if (d.fournisseur && d.fournisseur !== "cloudinary") return "fournisseur inconnu";
    if (!OPERATIONS.includes(d.operation)) return "opération inconnue";
    const p = d.params || {};
    const cles = Object.keys(p);
    if (d.operation === "supprimer") {
        if (cles.length !== 1 || !CHEMIN.test(String(p.public_id || ""))) return "clé à supprimer invalide";
        return "";
    }
    // deposer : un dossier, ou une clé à remplacer (jamais les deux), ou rien.
    if (cles.some(k => k !== "folder" && k !== "public_id") || cles.length > 1) return "paramètres de dépôt invalides";
    if (p.folder !== undefined && !CHEMIN.test(String(p.folder))) return "dossier invalide";
    if (p.public_id !== undefined && !CHEMIN.test(String(p.public_id))) return "clé invalide";
    return "";
}

export const chaineASigner = (params) => Object.keys(params).sort().map(k => `${k}=${params[k]}`).join("&");

// La réponse attendue par le service des images du jeu (images_service.js, signer).
export function signer(params, timestamp, cloudinary, sha1) {
    const aSigner = { ...params, timestamp };
    return { ...params, timestamp, signature: sha1(chaineASigner(aSigner) + cloudinary.secret), cle_api: cloudinary.cle, compte: cloudinary.compte };
}
