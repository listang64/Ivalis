// Stockage distinct des clés de jeu. Le navigateur conserve la clé de chiffrement
// non exportable avec les données. Un script du même site peut toujours les lire.
const magasin = "profils";

async function transaction(mode, action) {
    const db = await new Promise((resolve, reject) => {
        const ouverture = indexedDB.open("ivalis-test-ia", 1);
        ouverture.onupgradeneeded = () => ouverture.result.createObjectStore(magasin);
        ouverture.onerror = () => reject(ouverture.error);
        ouverture.onsuccess = () => resolve(ouverture.result);
    });
    try {
        return await new Promise((resolve, reject) => {
            const tx = db.transaction(magasin, mode);
            const requete = action(tx.objectStore(magasin));
            tx.oncomplete = () => resolve(requete.result);
            tx.onabort = () => reject(tx.error);
        });
    } finally { db.close(); }
}

export async function sauverCles(profil, valeurs) {
    const cle = await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const donnees = new TextEncoder().encode(JSON.stringify(valeurs));
    const contenu = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, cle, donnees);
    await transaction("readwrite", table => table.put({ cle, iv, contenu }, profil));
}

export async function lireCles(profil) {
    const entree = await transaction("readonly", table => table.get(profil));
    if (!entree) return null;
    const donnees = await crypto.subtle.decrypt({ name: "AES-GCM", iv: entree.iv }, entree.cle, entree.contenu);
    return JSON.parse(new TextDecoder().decode(donnees));
}

export function oublierCles(profil) {
    return transaction("readwrite", table => table.delete(profil));
}
