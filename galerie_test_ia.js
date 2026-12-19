// Un emplacement par profil, modèle et illustration. Aucun secret de fournisseur ici.
async function transaction(profil, mode, action) {
    const db = await new Promise((ok, non) => {
        const req = indexedDB.open("ivalis-galeries-ia", 1);
        req.onupgradeneeded = () => req.result.createObjectStore("galeries");
        req.onerror = () => non(req.error);
        req.onsuccess = () => ok(req.result);
    });
    try {
        return await new Promise((ok, non) => {
            const tx = db.transaction("galeries", mode);
            const table = tx.objectStore("galeries");
            const resultat = action(table, profil);
            tx.oncomplete = () => ok(resultat?.result);
            tx.onabort = () => non(tx.error);
        });
    } finally { db.close(); }
}

export function lireGalerie(profil) {
    return transaction(profil, "readonly", table =>
        table.getAll(IDBKeyRange.bound([profil], [profil, []])));
}

export function sauverCase(profil, serie, id, i, r) {
    return transaction(profil, "readwrite", table => {
        table.put({ serie }, [profil, "serie"]);
        if (!id) return;
        // Ni URL blob temporaire ni lien signé de téléchargement dans la base.
        const { blob, prix, extension, essai, cloud, emplacement, fournisseur, tache } = r;
        const commande = tache?.id ? { id: tache.id, cout: tache.cout, suivi: tache.suivi } : undefined;
        table.put({ id, i, blob, prix, extension, essai, cloud, emplacement, fournisseur, tache: commande, essaiCommande: commande && serie.uuid },
            [profil, id, i]);
    });
}

export async function publierCase(r) {
    if (!r.blob || r.cloud || !globalThis.IMAGES?.pret()) return;
    // Un dépôt signé sur le même public_id remplace le fichier en une seule opération.
    // Ne jamais effacer l’original avant d’avoir la nouvelle image.
    if (!/^[0-9a-f-]{36}$/.test(r.emplacement)) throw new Error("Emplacement invalide.");
    const depot = await globalThis.IMAGES.deposer(r.blob, { remplacer: "Ivalis/Tests-IA/" + r.emplacement });
    r.cloud = depot.url;
}
