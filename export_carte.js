export function exporterCarte(code, titre, resume, fichier) {
    const boite = document.createElement("dialog");
    boite.className = "export-noms-carte";
    boite.setAttribute("aria-label", titre);
    boite.innerHTML = `
        <strong></strong>
        <p></p>
        <textarea aria-label="Code à copier" readonly spellcheck="false"></textarea>
        <p role="status"></p>
        <div><button type="button" class="nom-copier">Copier le code</button>
            <a download>Télécharger le JSON</a>
            <button type="button" class="nom-fermer">Fermer</button></div>`;
    const zone = boite.querySelector("textarea"), statut = boite.querySelector('[role="status"]');
    boite.querySelector("strong").textContent = titre;
    boite.querySelector("p").textContent = resume + " Copie ce code pour le partager.";
    boite.querySelector("a").download = fichier;
    zone.value = code;
    const url = URL.createObjectURL(new Blob([code], { type: "application/json" }));
    boite.querySelector("a").href = url;
    boite.querySelector(".nom-copier").onclick = async () => {
        try {
            await navigator.clipboard.writeText(code);
            statut.textContent = "Code copié !";
        } catch {
            zone.focus();
            zone.select();
            statut.textContent = "Code sélectionné. Utilise la commande Copier de ton appareil.";
        }
    };
    boite.querySelector(".nom-fermer").onclick = () => boite.close();
    boite.onclose = () => { URL.revokeObjectURL(url); boite.remove(); };
    document.body.appendChild(boite);
    boite.showModal();
}
