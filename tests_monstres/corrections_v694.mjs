// v694 — LE COMPTEUR DES REQUÊTES FIREBASE, DANS LES DÉPENSES DU MJ (firestore_compte.js).
// Lancer : node tests_monstres/corrections_v694.mjs   (CAPTURES=dossier : une image)
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { testerEnPartie } from "./partie_simulee.mjs";

const racine = new URL("../", import.meta.url);
const lire = nom => readFileSync(new URL(nom, racine), "utf8");
const ok = l => console.log("  " + l.padEnd(90) + " OK");
const SDK = "https://www.gstatic.com/firebasejs/9.23.0/firebase-firestore.js";

{
    // Tous les modules demandent Firestore à la même adresse : aucun n'échappe au compteur.
    for (const f of readdirSync(racine).filter(f => f.endsWith(".js")))
        for (const m of lire(f).matchAll(/https:\/\/[^"'`\s]*firebase-firestore[^"'`\s]*/g)) assert.equal(m[0], SDK, f);
    const carte = JSON.parse(lire("index.html").match(/<script type="importmap">([\s\S]*?)<\/script>/)[1]);
    assert.match(carte.imports[SDK], /^\.\/firestore_compte\.js\?v=\d+$/);
    assert.deepEqual(carte.scopes, { [carte.imports[SDK]]: { [SDK]: SDK } });
    ok("tout le jeu passe par le compteur ; lui seul reçoit le vrai SDK");
}

await testerEnPartie(async ({ p, wait }) => {
    // Ce que chaque geste ajoute (la lecture du compteur, une par appel, est retirée).
    const ajoute = (geste) => p.evaluate(async ([SDK, geste]) => {
        const fs = await import(SDK), avant = await window.COMPTEUR_FIREBASE.lire();
        await new Function("fs", "db", `return (async () => {${geste}})()`)(fs, {});
        await new Promise(r => setTimeout(r, 50));
        const apres = await window.COMPTEUR_FIREBASE.lire();
        return [apres.lectures - avant.lectures - 1, apres.ecritures - avant.ecritures, apres.suppressions - avant.suppressions];
    }, [SDK, geste]);
    await p.evaluate(() => { for (let i = 0; i < 4; i++) window.__docs["Essai/" + i] = { n: i }; });
    assert.deepEqual(await ajoute(""), [0, 0, 0]);
    assert.deepEqual(await ajoute(`await fs.getDoc(fs.doc(db, "Essai", "0"));`), [1, 0, 0]);
    assert.deepEqual(await ajoute(`await fs.getDocs(fs.query(fs.collection(db, "Essai")));`), [4, 0, 0]);
    assert.deepEqual(await ajoute(`await fs.getDocs(fs.collection(db, "Vide"));`), [1, 0, 0]);
    ok("une lecture par fiche reçue, une pour une question sans réponse");
    assert.deepEqual(await ajoute(`const d = fs.doc(db, "Essai", "9"); await fs.setDoc(d, { a: 1 }); await fs.updateDoc(d, { a: 2 }); await fs.deleteDoc(d);`), [0, 2, 1]);
    assert.deepEqual(await ajoute(`const l = fs.writeBatch(db), d = fs.doc(db, "Essai", "9"); l.set(d, {}); l.update(d, {}); l.delete(d); await l.commit(); fs.writeBatch(db).set(d, {});`), [0, 2, 1]);
    assert.deepEqual(await ajoute(`await fs.runTransaction(db, async tx => { const d = fs.doc(db, "Essai", "1"); await tx.get(d); tx.update(d, { n: 5 }); });`), [1, 1, 0]);
    assert.deepEqual(await ajoute(`await fs.runTransaction(db, async tx => { tx.update(fs.doc(db, "Essai", "1"), {}); throw new Error("non"); }).catch(() => {});`), [0, 0, 0]);
    ok("écritures et suppressions : seules, en lot, en transaction ; rien si elles n'ont pas eu lieu");
    assert.deepEqual(await ajoute(`
        const avant = window.__ecouter; let dire; window.__ecouter = (ref, f) => { dire = f; return () => {}; };
        const recus = [];
        fs.onSnapshot(fs.collection(db, "Essai"), s => recus.push(s));
        const liste = (...types) => ({ docChanges: () => types.map(type => ({ type })) });
        dire(liste("added", "added", "added")); dire(liste("modified")); dire(liste("removed"));
        fs.onSnapshot(fs.collection(db, "Vide"), s => recus.push(s)); dire(liste());
        fs.onSnapshot(fs.doc(db, "Essai", "1"), s => recus.push(s)); dire({ metadata: {} });
        window.__ecouter = avant;
        if (recus.length !== 5) throw new Error("écoutes perdues");`), [6, 0, 0]);
    ok("une écoute : ses fiches au départ, puis celles qui changent");

    // --- L'envoi groupé vers le total commun : une seule écriture, et un refus ne perd rien.
    const envoi = await p.evaluate(async (SDK) => {
        const fs = await import(SDK), vrai = window.setTimeout, C = window.COMPTEUR_FIREBASE, chemin = "Depenses_MJ_Compteur/firebase";
        let envoyer = null, delai = 0;
        window.dispatchEvent(new Event("pagehide")); localStorage.removeItem("ivalis_REQUETES_FIREBASE_ATTENTE");
        window.setTimeout = (f, ms, ...a) => { if (ms === 300000) { envoyer = f; delai++; return 999999; } return vrai(f, ms, ...a); };
        delete window.__docs[chemin];
        for (let i = 0; i < 5; i++) await fs.getDoc(fs.doc({}, "Essai", "1"));
        await envoyer();
        const parti = window.__docs[chemin], unSeul = delai;
        for (let i = 0; i < 3; i++) await fs.getDoc(fs.doc({}, "Essai", "1"));
        // (un refus : la fiche ne peut pas être écrite)
        const docs = window.__docs; window.__docs = new Proxy(docs, { set() { throw new Error("quota"); } });
        await envoyer(); window.__docs = docs;
        const apres = await C.lire();
        window.setTimeout = vrai;
        return { parti, unSeul, apres };
    }, SDK);
    assert(envoi.parti.lectures >= 5 && envoi.parti.ecritures >= 1, JSON.stringify(envoi));
    assert.equal(envoi.unSeul, 1);
    assert(envoi.apres.lectures >= envoi.parti.lectures + 3, JSON.stringify(envoi));
    ok("l'envoi est groupé ; un refus ne perd pas le compte");

    // --- La page des dépenses : un seul nombre, hors du tableau, et le bouton le remet à zéro.
    await p.evaluate(() => {
        window.__docs["Depenses_MJ_Compteur/firebase"] = { lectures: 12000, ecritures: 340, suppressions: 1 };
        window.verifierMdpParametres = async () => true; window.GRIMOIRE_PARAMETRES.ouvrir();
    });
    await wait(1800);
    await p.fill("#grimoire-mdp-param", "rune");
    await p.evaluate(() => document.querySelector("#grimoire-param-deverrouiller").click()); await wait(1200);
    await p.evaluate(() => document.querySelector("#grimoire-param-depenses").click()); await wait(1800);
    assert(await p.locator("#depenses-requetes").isVisible());
    const carte = p.locator("#depenses-requetes");
    const texte = async () => (await carte.innerText()).replace(/[\s\u202f\u00a0]+/g, " ");
    assert.match(await texte(), /^Requêtes Firebase ?1\d \d{3} ?1\d \d{3} lectures · 34\d écritures · \d suppressions?$/i);
    assert.equal(await p.locator("#depenses-mj-contenu table #depenses-requetes").count(), 0);
    if (process.env.CAPTURES) await p.screenshot({ path: process.env.CAPTURES + "/v694_depenses.png" });
    ok("la page des dépenses montre le total de la table, hors du tableau");
    await p.evaluate(() => { window.confirm = () => true; });
    await p.getByRole("button", { name: "Vider le journal et remettre à zéro" }).click(); await wait(500);
    const total = Number((await carte.locator(".depenses-carte-euros").innerText()).replace(/\D/g, ""));
    assert(total < 20, `${total} après la remise à zéro`);
    assert.deepEqual(await p.evaluate(() => window.__docs["Depenses_MJ_Compteur/firebase"]), { lectures: 0, ecritures: 0, suppressions: 0 });
    ok("le bouton du journal le remet à zéro pour tout le monde");

    // --- La page passe à l'arrière-plan : le compte attend sur l'appareil, et revient.
    const garde = await p.evaluate(async () => {
        const avant = await window.COMPTEUR_FIREBASE.lire();
        window.dispatchEvent(new Event("pagehide"));
        const cle = "ivalis_REQUETES_FIREBASE_ATTENTE", range = JSON.parse(localStorage.getItem(cle)), pendant = await window.COMPTEUR_FIREBASE.lire();
        document.dispatchEvent(new Event("visibilitychange"));
        const apres = await window.COMPTEUR_FIREBASE.lire();
        return { range: range.lectures > 0, pendant: pendant.lectures, apres: apres.lectures - avant.lectures, reste: localStorage.getItem(cle) };
    });
    assert.deepEqual(garde, { range: true, pendant: 0, apres: 2, reste: null });
    ok("la page se ferme : rien n'est perdu, rien n'est compté deux fois");

    // --- Compteur illisible : la page s'affiche quand même.
    await p.evaluate(async () => { window.COMPTEUR_FIREBASE.lire = async () => { throw new Error("quota"); }; await window.afficherDepensesMJ(); });
    assert.match(await texte(), /— compteur illisible/);
    ok("compteur illisible : la page le dit et reste utilisable");
});
console.log("\nTOUS LES CONTRÔLES PASSENT");
