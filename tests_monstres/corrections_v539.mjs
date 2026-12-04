// v539 — L'OUTIL D'EXPORT ANONYMISÉ DE FIRESTORE (outils/export-firestore), EN LECTURE SEULE.
// Le banc fait tourner tout l'export sur une FAUSSE base en mémoire (aucun réseau, aucun Firebase réel) :
// lecture seule (aucune écriture possible, aucune collection privée lue), anonymisation cohérente (joueurs,
// comptes, noms, e-mails, clés, jetons, mot de passe, Cloudinary, projet), types Firestore exacts, références
// conservées, statistiques (champs absents, structures, champs hérités, anomalies), mode limité, fichiers
// écrits, .gitignore, lanceur Windows. Le jeu n'est pas touché.
// Lancer : node tests_monstres/corrections_v539.mjs
import fs from 'fs';
import os from 'os';
import path from 'path';
import { execFileSync } from 'child_process';
import { pathToFileURL } from 'url';

const RACINE = process.env.IVALIS_RACINE || '/home/user/Ivalis';
const OUTIL = path.join(RACINE, 'outils', 'export-firestore');
let echecs = 0;
const verifier = (l, c, d = "") => { if (!c) echecs++; console.log(`  ${l.padEnd(84)} ${c ? "OK" : "ÉCHEC"} ${d}`); };
const titre = (t) => console.log("\n" + t);
const section = async (corps) => { try { await corps(); } catch (e) { verifier("la section a pu tourner", false, String(e && e.stack || e).slice(0, 300)); } };
const importer = (f) => import(pathToFileURL(path.join(OUTIL, f)).href);

// --- LA FAUSSE BASE -------------------------------------------------------------------------------
class Timestamp { constructor(s) { this.seconds = s; this.nanoseconds = 0; } toDate() { return new Date(this.seconds * 1000); } }
function fausseBase(docs) {
    const journal = { lectures: [], ecritures: 0, listes: [] };
    const ecrire = () => { journal.ecritures++; return Promise.resolve(); };
    const parentDe = (p) => p.split('/').slice(0, -1).join('/');
    const snap = (p) => { const d = docs[p]; const id = p.split('/').pop();
        return { id, ref: ref(p), exists: true, data: () => JSON.parse(JSON.stringify(d.data), (k, v) => v && v.__ts ? new Timestamp(v.__ts) : v),
                 ...(d.proto ? { _fieldsProto: d.proto } : {}) }; };
    const sousCols = (p) => [...new Set(Object.keys(docs).filter(k => k.startsWith(p + '/') && k.split('/').length === p.split('/').length + 2).map(k => k.split('/')[p.split('/').length]))].sort();
    function requete(chemin, debut = null, lim = null) {
        return {
            orderBy: () => requete(chemin, debut, lim), startAfter: (s) => requete(chemin, s.id, lim), limit: (n) => requete(chemin, debut, n),
            get: async () => {
                journal.lectures.push(chemin);
                let ids = Object.keys(docs).filter(k => parentDe(k) === chemin).sort();
                if (debut) ids = ids.filter(k => k.split('/').pop() > debut);
                if (lim != null) ids = ids.slice(0, lim);
                return { docs: ids.map(snap) };
            },
            doc: (id) => ref(`${chemin}/${id}`), add: ecrire
        };
    }
    function ref(p) { return { id: p.split('/').pop(), path: p, collection: (n) => requete(`${p}/${n}`),
        listCollections: async () => { journal.listes.push(p); return sousCols(p).map(id => ({ id })); },
        set: ecrire, update: ecrire, delete: ecrire, create: ecrire, get: async () => snap(p) }; }
    const db = {
        collection: (c) => requete(c), doc: (p) => ref(p),
        listCollections: async () => [...new Set(Object.keys(docs).map(k => k.split('/')[0]))].sort().map(id => ({ id })),
        batch: () => ({ set: ecrire, commit: ecrire }), runTransaction: ecrire, bulkWriter: ecrire, recursiveDelete: ecrire
    };
    return { db, journal };
}
const FieldPath = { documentId: () => '__name__' };
const D = (data, proto) => ({ data, ...(proto ? { proto } : {}) });
const TENUE = { titre: "Philosophe d'Athènes", description: "Himation de laine écrue.", type: "Armure légère", palette: "ocre et terre de Sienne" };
const BASE = {
    'Joueurs/P_01': D({ ID_Joueur: 'P_01', Nom: 'Aldebrand', Uid: 'uidAAAA1111' }),
    'Joueurs/P_02': D({ ID_Joueur: 'P_02', Nom: 'Séraphine', Uid: 'uidBBBB2222' }),
    'Comptes/uidAAAA1111': D({ Nom: 'Aldebrand', Email: 'aldebrand@example.com', Role: 'admin', ID_Joueur: 'P_01' }),
    'Comptes/uidCCCC3333': D({ Nom: 'Zéphyrin', Email: 'z@example.org', Statut: 'En_attente' }),
    'MDP_Nouvelle_Partie/config': D({ mdp_parametres: 'motdepasse-a-ne-pas-lire' }),
    'Messages_Chat/m1': D({ Texte: 'message à ne pas lire' }),
    'Monde_Races/R1': D({ Nom: 'Humain', Descriptif_Physique: '' }),
    'Monde_Races/R2': D({ Nom: 'Gob', Descriptif_Physique: 'peau verdâtre' }),
    'Monde_Lieux/L_00001_Pont': D({ Nom_Du_Lieu: 'Pont de Kallias', Carte_Regionale: 3, Position_Region: { x: 0.5, y: 0.25, taille: 0.04 }, Rond: 2,
        URL_Calque_Region: 'https://res.cloudinary.com/moncompte/image/upload/q_auto,f_auto/v1/calque.png', Calque_Plein: true,
        Reputations: { GAME_1: { Score: 2, Tags: ['a aidé'] } }, Cree_Le: { __ts: 1764800000 } },
        { Nom_Du_Lieu: { stringValue: 'Pont de Kallias', valueType: 'stringValue' }, Carte_Regionale: { integerValue: '3', valueType: 'integerValue' },
          Position_Region: { valueType: 'mapValue', mapValue: { fields: { x: { doubleValue: 0.5, valueType: 'doubleValue' }, y: { doubleValue: 0.25, valueType: 'doubleValue' }, taille: { doubleValue: 0.04, valueType: 'doubleValue' } } } },
          Rond: { doubleValue: 2, valueType: 'doubleValue' }, URL_Calque_Region: { stringValue: 'x', valueType: 'stringValue' }, Calque_Plein: { booleanValue: true, valueType: 'booleanValue' },
          Reputations: { valueType: 'mapValue', mapValue: { fields: { GAME_1: { valueType: 'mapValue', mapValue: { fields: { Score: { integerValue: '2', valueType: 'integerValue' }, Tags: { valueType: 'arrayValue', arrayValue: { values: [{ stringValue: 'a aidé', valueType: 'stringValue' }] } } } } } } } },
          Cree_Le: { timestampValue: { seconds: '1764800000' }, valueType: 'timestampValue' } }),
    'Monde_Lieux/L_00002_Vieux': D({ Nom_Du_Lieu: 'Vieux Gué', Carte_Regionale: 0, Position_Region: { x: 0.1, y: 0.1, taille: 0.04 }, URL_Calque_Region: 'https://exemple/c.png', Ancien_Champ_Test: 'hérité' }),
    'Monde_Batiment/B-12': D({ ID_Batiment: 'B-12', ID_Lieu: 'L_00001_Pont', Nom_Batiment: 'Le Péage', Description_Details: '', Stigmates: '', URL_Cloudinary: '' }),
    'Monde_Batiment/B-99': D({ ID_Batiment: 'B-99', ID_Lieu: 'L_99999_Absent', Nom_Batiment: 'Fantôme' }),
    'Monde_PNJ/PNJ_0001_Myrto': D({ Nom_PNJ: 'Myrto', Race: 'Humain', Statut: 'Vivant', ID_Lieu: 'L_00001_Pont', ID_Batiment: 'B-12', ID_Partie: 'GAME_1', Version_Creation: 538,
        Secret_Mental: "Elle connaît Aldebrand depuis l'enfance ; écrire à aldebrand@example.com.", Tenue: TENUE, URL_Cloudinary: 'https://res.cloudinary.com/moncompte/image/upload/v1/PNJ/m.png' }),
    'Monde_PNJ/PNJ_0002_Vieux': D({ Nom_PNJ: 'Vieux', Race: 'Elfe', Statut: 'Vivant', ID_Lieu: 'L_00001_Pont', ID_Batiment: '', Memoires_Groupes: { GAME_1: 'un souvenir' } }),
    'Systeme_Parties/GAME_1': D({ ID_Partie: 'GAME_1', Mot_De_Passe: 'secret123', Nom_Du_Groupe: 'La bande de Séraphine', Lieu_Actuel: 'B-12', Statut: 'En_cours',
        Bourses_Joueurs: { P_01: 10, P_02: 5 }, Camp: { Membres: { PNJ_0001_Myrto: { Type: 'invite', Par: 'P_02' } } },
        Recit_Precedent: 'la clé ' + 'AIza' + 'SyA1234567890abcdefghijklmnopqrstuv traînait là', Jeton: 'abc' }),
    'Systeme_Parties/GAME_1/Ames/PNJ_0001_Myrto': D({ id: 'PNJ_0001_Myrto', type: 'pnj', nom: 'Myrto', statut: 'vivant', psyche: { traits: { prudence: 70 } } }),
    'Systeme_Parties/GAME_1/Ames/PERSO_1': D({ id: 'PERSO_1', type: 'heros', nom: 'Kallias', statut: 'vivant' }),
    'Systeme_Parties/GAME_1/Liens/PNJ_0001_Myrto~PERSO_1': D({ de: 'PNJ_0001_Myrto', vers: 'PERSO_1', axes: { confiance: -8.5, familiarite: 5 }, origine: 'rencontre' }),
    'Systeme_Parties/GAME_1/Liens/PNJ_0001_Myrto~PNJ_0404_Perdu': D({ de: 'PNJ_0001_Myrto', vers: 'PNJ_0404_Perdu', axes: {} }),
    'Systeme_Parties/GAME_1/Souvenirs/s1': D({ ame: 'PNJ_0001_Myrto', texte: 'Aldebrand a payé le péage.', importance: 1 }),
    'Systeme_Parties/GAME_1/Social/etat': D({ tour: 3 }),
    'Systeme_Parties/GAME_1/Evenements_Sociaux/000001': D({ numero: 1, acteur: 'PERSO_1', cible: 'PNJ_0001_Myrto' }),
    'Systeme_Parties/GAME_1/RP_Prives/r1': D({ texte: 'conversation privée très secrète' }),
    'Systeme_Parties/GAME_1/Discussions/d1': D({ texte: 'discussion privée' }),
    'Systeme_Parties/GAME_2': D({ ID_Partie: 'GAME_2', Statut: 'En_cours' }),
    'Personnages/PERSO_1': D({ ID_Joueur: 'P_01', Prenom_Personnage: 'Kallias', ID_Partie: 'GAME_1', Uid: 'uidAAAA1111' }),
    'Personnages/PERSO_1/Competences/c1': D({ Nom: 'Coup' }),
    'Caracteristiques/PERSO_1': D({ force: 12, dex: 10, con: 14, int: 8, sag: 10, cha: 13 }),
    'Classes/CLASSE_PISTEUR': D({ nom: 'Pisteur', ordre: 1 }),
    'Cerveau_IA/INST_1': D({ Titre_Menu: 'Règles', Contenu_Direct: 'Bearer abcdefghijklmnopqrstuvwxyz123456', Statut_Actif: true }),
    'Carte_Monde/Regions': D({ Voisins: { '1': { '2': true } } }),
    'Carte_Livre/Zones': D({ Zones: [] }),
    'Cartes_Regionales/3': D({ image: 'https://res.cloudinary.com/moncompte/image/upload/v1/r3.png' })
};
const CODE = fs.readdirSync(RACINE).filter(f => f.endsWith('.js')).map(f => ({ nom: f, texte: fs.readFileSync(path.join(RACINE, f), 'utf-8') }));
const PROJET = 'projet-test-123';
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'export-v539-'));
const lireSortie = (dossier) => Object.fromEntries(fs.readdirSync(dossier).map(f => [f, fs.readFileSync(path.join(dossier, f), 'utf-8')]));

const { executerExport, COLLECTIONS } = await importer('lib/export.mjs');
const { lectureSeule } = await importer('lib/lecture.mjs');

let sortie = null, stats = null, journalBase = null;
titre("1. L'export complet sur la fausse base : lecture seule");
await section(async () => {
    const { db, journal } = fausseBase(BASE);
    journalBase = journal;
    const r = await executerExport({ db, FieldPath, projet: PROJET, limite: null, dossier: path.join(tmp, 'complet'), fichiersCode: CODE,
        maintenant: new Date('2026-12-04T10:00:00Z') });
    sortie = lireSortie(r.dossier); stats = r.stats;
    verifier("aucune écriture dans la base", journal.ecritures === 0, `(${journal.ecritures})`);
    const lus = new Set(journal.lectures);
    verifier("MDP_Nouvelle_Partie et Messages_Chat jamais lus", !lus.has('MDP_Nouvelle_Partie') && !lus.has('Messages_Chat'));
    verifier("conversations privées jamais lues (RP_Prives, Discussions)", ![...lus].some(l => /RP_Prives|Discussions|Conseil_Messages/.test(l)));
    verifier("sous-collection hors demande jamais lue (Personnages/*/Competences)", ![...lus].some(l => /Competences/.test(l)));
    verifier("Joueurs et Comptes lus (table d'anonymisation) mais non exportés", lus.has('Joueurs') && lus.has('Comptes') && !sortie['Joueurs.json'] && !sortie['Comptes.json']);
    const attendus = [...COLLECTIONS.map(c => c + '.json'), ...['Ames', 'Liens', 'Souvenirs', 'Social', 'Evenements_Sociaux'].map(s => `Systeme_Parties__${s}.json`), 'SCHEMA_FIRESTORE.md', 'STATISTIQUES_FIRESTORE.json'];
    verifier("un fichier par collection et sous-collection + SCHEMA + STATISTIQUES", attendus.every(f => sortie[f]) && Object.keys(sortie).length === attendus.length, `(${Object.keys(sortie).length})`);
});
await section(async () => {
    const { db, journal } = fausseBase(BASE);
    const ro = lectureSeule(db);
    const essais = [() => ro.batch(), () => ro.collection('A').doc('x').set({}), () => ro.collection('A').add({}), () => ro.doc('A/x').update({}),
                    () => ro.doc('A/x').delete(), () => ro.runTransaction(), () => ro.bulkWriter(), () => ro.recursiveDelete()];
    let bloques = 0;
    for (const f of essais) { try { await f(); } catch (e) { bloques++; } }
    verifier("le garde-fou bloque les 8 écritures, la base n'a rien reçu", bloques === essais.length && journal.ecritures === 0, `(${bloques})`);
});

titre("2. L'anonymisation : cohérente, sans reste");
await section(async () => {
    const tout = Object.values(sortie).join('\n');
    const interdits = ['P_01', 'P_02', 'uidAAAA1111', 'uidBBBB2222', 'uidCCCC3333', 'Aldebrand', 'Séraphine', 'aldebrand@example.com', 'secret123', 'AIzaSy',
        'moncompte', 'abcdefghijklmnopqrstuvwxyz123456', PROJET, 'conversation privée', 'discussion privée', 'motdepasse-a-ne-pas-lire', 'Zéphyrin'];
    const restes = interdits.filter(x => tout.includes(x));
    verifier("aucun identifiant, nom, e-mail, mot de passe, clé, jeton, compte, projet", restes.length === 0, restes.join(', '));
    const parties = JSON.parse(sortie['Systeme_Parties.json']).documents;
    const g1 = parties.find(d => d.id === 'GAME_1').champs;
    verifier("Mot_De_Passe écarté, sa place gardée", g1.Mot_De_Passe && g1.Mot_De_Passe.__exclu === 'mot de passe');
    verifier("un champ « Jeton » écarté", g1.Jeton && g1.Jeton.__exclu === 'jeton');
    verifier("Bourses_Joueurs : clés JOUEUR_01 / JOUEUR_02 (même ordre que les numéros)", g1.Bourses_Joueurs.JOUEUR_01 === 10 && g1.Bourses_Joueurs.JOUEUR_02 === 5);
    verifier("Camp.Membres.<PNJ>.Par = JOUEUR_02 (la même table partout)", g1.Camp.Membres.PNJ_0001_Myrto.Par === 'JOUEUR_02');
    verifier("nom d'un joueur dans un texte → Joueur_2", g1.Nom_Du_Groupe === 'La bande de Joueur_2', g1.Nom_Du_Groupe);
    verifier("clé d'API dans un texte → [clé exclue]", g1.Recit_Precedent.includes('[clé exclue]'));
    const perso = JSON.parse(sortie['Personnages.json']).documents[0];
    verifier("Personnages.ID_Joueur = JOUEUR_01 ; Uid connu → COMPTE_01", perso.champs.ID_Joueur === 'JOUEUR_01' && perso.champs.Uid === 'COMPTE_01', JSON.stringify([perso.champs.ID_Joueur, perso.champs.Uid]));
    const myrto = JSON.parse(sortie['Monde_PNJ.json']).documents.find(d => d.id === 'PNJ_0001_Myrto').champs;
    verifier("Secret_Mental gardé (donnée du jeu), nom et e-mail masqués dedans", myrto.Secret_Mental.includes('Joueur_1') && myrto.Secret_Mental.includes('[email exclu]'), myrto.Secret_Mental);
    verifier("URL Cloudinary : compte_cloudinary", myrto.URL_Cloudinary.startsWith('https://res.cloudinary.com/compte_cloudinary/image/upload/'));
    const cerveau = JSON.parse(sortie['Cerveau_IA.json']).documents[0].champs;
    verifier("jeton Bearer dans un texte → Bearer [jeton exclu]", cerveau.Contenu_Direct === 'Bearer [jeton exclu]');
    verifier("vérification finale à zéro (identifiants, noms, secrets)", stats.verification_finale.identifiants === 0 && stats.verification_finale.noms === 0 && stats.verification_finale.secrets === 0, JSON.stringify(stats.verification_finale));
    const a = stats.anonymisation;
    verifier("bilan : joueurs, noms, e-mails, clés, jetons, Cloudinary comptés", a.identifiants_joueurs >= 3 && a.noms_remplaces >= 3 && a.emails >= 1 && a.cles >= 1 && a.jetons >= 1 && a.urls_cloudinary >= 2, JSON.stringify(a));
    verifier("la table de correspondance n'est écrite nulle part", !/Aldebrand|uidAAAA/.test(JSON.stringify(stats)));
});

titre("3. Types Firestore, structures, références");
await section(async () => {
    const lieux = JSON.parse(sortie['Monde_Lieux.json']).documents;
    const pont = lieux.find(d => d.id === 'L_00001_Pont');
    verifier("entier du serveur : Carte_Regionale integer", pont.types.Carte_Regionale === 'integer' && pont.champs.Carte_Regionale === 3);
    verifier("double du serveur : Position_Region.x double ; 2.0 reste double", pont.types['Position_Region.x'] === 'double' && pont.types.Rond === 'double');
    verifier("map imbriquée : Reputations.GAME_1.Tags[] string", pont.types['Reputations.GAME_1.Tags[]'] === 'string' && pont.champs.Reputations.GAME_1.Tags[0] === 'a aidé');
    verifier("timestamp étiqueté en ISO", pont.types.Cree_Le === 'timestamp' && pont.champs.Cree_Le.__type === 'timestamp' && pont.champs.Cree_Le.valeur === new Date(1764800000000).toISOString());
    verifier("chemin et identifiant du document conservés", pont.chemin === 'Monde_Lieux/L_00001_Pont' && pont.parent === null);
    const myrto = JSON.parse(sortie['Monde_PNJ.json']).documents.find(d => d.id === 'PNJ_0001_Myrto');
    verifier("références conservées : ID_Lieu, ID_Batiment, ID_Partie", myrto.champs.ID_Lieu === 'L_00001_Pont' && myrto.champs.ID_Batiment === 'B-12' && myrto.champs.ID_Partie === 'GAME_1');
    verifier("Tenue gardée avec ses quatre clés", JSON.stringify(myrto.champs.Tenue) === JSON.stringify(TENUE));
    const liens = JSON.parse(sortie['Systeme_Parties__Liens.json']).documents;
    const l = liens.find(d => d.id === 'PNJ_0001_Myrto~PERSO_1');
    verifier("sous-collection : identifiant, chemin et parent", l && l.chemin === 'Systeme_Parties/GAME_1/Liens/PNJ_0001_Myrto~PERSO_1' && l.parent === 'Systeme_Parties/GAME_1');
    verifier("nombre à virgule sans proto : double (axes.confiance)", l.types['axes.confiance'] === 'double');
    const g1 = JSON.parse(sortie['Systeme_Parties.json']).documents.find(d => d.id === 'GAME_1');
    verifier("noms des sous-collections de la partie notés (même privées, sans contenu)", JSON.stringify(g1.sous_collections) === JSON.stringify(['Ames', 'Discussions', 'Evenements_Sociaux', 'Liens', 'RP_Prives', 'Social', 'Souvenirs']), JSON.stringify(g1.sous_collections));
});

titre("4. Statistiques : champs absents, structures, champs hérités, anomalies");
await section(async () => {
    const L = stats.collections.Monde_Lieux;
    verifier("Calque_Plein : présent 1, absent 1", L.champs.Calque_Plein.presents === 1 && L.champs.Calque_Plein.absents === 1);
    verifier("clés d'identifiants regroupées : Reputations.{id}.Score", !!L.champs['Reputations.{id}.Score']);
    verifier("champ inconnu du code signalé (Ancien_Champ_Test)", L.champs.Ancien_Champ_Test.absent_du_code === true && L.champs_absents_du_code.includes('Ancien_Champ_Test'));
    verifier("champ du jeu non signalé (Nom_Du_Lieu, Position_Region.x)", !L.champs.Nom_Du_Lieu.absent_du_code && !L.champs['Position_Region.x'].absent_du_code);
    verifier("deux structures de lieux recensées", L.structures.length === 2);
    const R = stats.anomalies.resume;
    verifier("PNJ : sans_partie, sans_version_creation, memoires_groupes, race_inconnue", R.Monde_PNJ && R.Monde_PNJ.sans_partie === 1 && R.Monde_PNJ.sans_version_creation === 1 && R.Monde_PNJ.memoires_groupes === 1 && R.Monde_PNJ.race_inconnue === 1, JSON.stringify(R.Monde_PNJ));
    verifier("lieux : carte_regionale_invalide, ancien_calque", R.Monde_Lieux && R.Monde_Lieux.carte_regionale_invalide === 1 && R.Monde_Lieux.ancien_calque === 1, JSON.stringify(R.Monde_Lieux));
    verifier("bâtiment : lieu_introuvable", R.Monde_Batiment && R.Monde_Batiment.lieu_introuvable === 1);
    verifier("lien : lien_sans_ame ; partie : Lieu_Actuel B-12 trouvé", R['Systeme_Parties/*/Liens'] && R['Systeme_Parties/*/Liens'].lien_sans_ame === 1 && !(R.Systeme_Parties || {}).lieu_actuel_introuvable);
    verifier("export complet : anomalies fiables", stats.anomalies.fiables === true && stats.export_complet === true);
    const v = stats.sous_collections_vues;
    verifier("RP_Prives : exclue (conversations privées) ; Competences : non exportée", /exclue/.test(v['Systeme_Parties/*/RP_Prives'].statut) && /non exportée/.test(v['Personnages/*/Competences'].statut));
    const ne = stats.collections_racine.non_exportees.map(x => x.nom);
    verifier("collections racine non exportées listées (Joueurs, Comptes, Messages_Chat, MDP_Nouvelle_Partie)", ['Joueurs', 'Comptes', 'Messages_Chat', 'MDP_Nouvelle_Partie'].every(n => ne.includes(n)));
    verifier("projet jamais écrit (projet_firebase)", stats.projet === 'projet_firebase');
    const md = sortie['SCHEMA_FIRESTORE.md'];
    verifier("SCHEMA_FIRESTORE.md : format, vue d'ensemble, sections, anonymisation", /## Format des fichiers/.test(md) && /## Vue d'ensemble/.test(md) && /## Monde_PNJ/.test(md) && /absent du code/.test(md) && /Vérification finale/.test(md));
});

titre("5. Le mode limité");
await section(async () => {
    const { db } = fausseBase(BASE);
    const r = await executerExport({ db, FieldPath, projet: PROJET, limite: 1, dossier: path.join(tmp, 'limite'), fichiersCode: CODE });
    const tropGrand = Object.entries(r.stats.collections).filter(([m, c]) => !m.includes('/*/') && c.documents > 1);
    verifier("au plus 1 document par collection", tropGrand.length === 0, tropGrand.map(x => x[0]).join(', '));
    verifier("Systeme_Parties : une partie lue", r.stats.collections.Systeme_Parties.documents === 1);
    verifier("anomalies croisées marquées non fiables", r.stats.anomalies.fiables === false && r.stats.anomalies.liste.filter(a => 'fiable' in a).every(a => a.fiable === false));
    verifier("limite notée dans les fichiers", JSON.parse(lireSortie(r.dossier)['Monde_PNJ.json']).limite === 1);
});
await section(async () => {
    // La pagination : 7 documents lus par pages de 3.
    const docs = {}; for (let i = 0; i < 7; i++) docs[`Classes/C${i}`] = D({ nom: 'c' + i });
    const { db, journal } = fausseBase(docs);
    const { lireCollection } = await importer('lib/lecture.mjs');
    const l = await lireCollection(db, 'Classes', { FieldPath, taillePage: 3 });
    const l2 = await lireCollection(db, 'Classes', { FieldPath, taillePage: 3, limite: 5 });
    verifier("pagination : 7 lus en pages de 3 ; limite 5 respectée", l.length === 7 && new Set(l.map(d => d.id)).size === 7 && l2.length === 5, `(${l.length}, ${l2.length}, ${journal.lectures.length} pages)`);
});

titre("6. Le code de l'outil, le dépôt, le lanceur Windows");
await section(async () => {
    const fichiers = ['exporter.mjs', ...fs.readdirSync(path.join(OUTIL, 'lib')).map(f => 'lib/' + f)];
    const interdit = /\b(setDoc|updateDoc|deleteDoc|addDoc|writeBatch|deleteField|runTransaction|bulkWriter|recursiveDelete)\b|\.(update|delete|create)\s*\(|\.batch\s*\(|\.set\s*\(\s*\{/;
    const fautes = [];
    for (const f of fichiers) fs.readFileSync(path.join(OUTIL, f), 'utf-8').split('\n').forEach((ligne, i) => {
        if (!ligne.includes('liste-interdite') && interdit.test(ligne)) fautes.push(`${f}:${i + 1}`);
    });
    verifier("aucun appel d'écriture Firestore dans le code de l'outil", fautes.length === 0, fautes.join(' '));
    verifier("firebase-admin avec les Application Default Credentials, projet imposé", /applicationDefault\(\)/.test(fs.readFileSync(path.join(OUTIL, 'exporter.mjs'), 'utf-8')) && /projectId: projet/.test(fs.readFileSync(path.join(OUTIL, 'exporter.mjs'), 'utf-8')));
    verifier("aucune clé de compte de service dans l'outil", !/private_key|cert\(|credential\.cert|keyFilename/.test(fichiers.map(f => fs.readFileSync(path.join(OUTIL, f), 'utf-8')).join('\n')));
    const ign = (p) => { try { execFileSync('git', ['-C', RACINE, 'check-ignore', '-q', p]); return true; } catch (e) { return false; } };
    verifier(".gitignore : exports/ et node_modules/ de l'outil ignorés", ign('outils/export-firestore/exports/2026-12-04/Monde_PNJ.json') && ign('outils/export-firestore/node_modules/x/index.js'));
    verifier(".gitignore du dépôt : la ligne de l'outil", /outils\/export-firestore\/exports\//.test(fs.readFileSync(path.join(RACINE, '.gitignore'), 'utf-8')));
    const bat = fs.readFileSync(path.join(OUTIL, 'lancer-export.bat'), 'utf-8');
    verifier("lancer-export.bat : fins de ligne Windows, npm ci, node exporter.mjs %*", /\r\n/.test(bat) && !/[^\r]\n/.test(bat) && /npm ci/.test(bat) && /node exporter\.mjs %\*/.test(bat));
    const readme = fs.readFileSync(path.join(OUTIL, 'README.md'), 'utf-8');
    verifier("README : Node, gcloud, impersonation lecture seule, datastore.viewer, lancement, --limite", ['nodejs.org', 'gcloud auth application-default login', '--impersonate-service-account', 'roles/datastore.viewer', 'lancer-export.bat', '--limite'].every(x => readme.includes(x)));
    verifier("le jeu ne charge pas l'outil (index.html)", !/export-firestore|outils\//.test(fs.readFileSync(path.join(RACINE, 'index.html'), 'utf-8')));
    const pkg = JSON.parse(fs.readFileSync(path.join(OUTIL, 'package.json'), 'utf-8'));
    verifier("package.json : firebase-admin en version exacte, module ES", /^\d+\.\d+\.\d+$/.test(pkg.dependencies['firebase-admin']) && pkg.type === 'module');
});
await section(async () => {
    const lancer = (args) => { try { return { code: 0, sortie: execFileSync('node', ['exporter.mjs', ...args], { cwd: OUTIL, encoding: 'utf-8', stdio: ['ignore', 'pipe', 'pipe'] }) }; }
                               catch (e) { return { code: e.status, sortie: String(e.stdout) + String(e.stderr) }; } };
    verifier("--aide : sort sans rien lire", lancer(['--aide']).code === 0);
    verifier("--limite 0 refusé", lancer(['--projet', 'demo-projet', '--limite', '0', '--oui']).code === 1);
    verifier("une collection hors liste refusée (Joueurs)", /hors de la liste/.test(lancer(['--projet', 'demo-projet', '--collections', 'Joueurs', '--oui']).sortie));
    verifier("--oui sans projet refusé", /Aucun projet/.test(lancer(['--oui']).sortie));
});
await section(async () => {
    // Avec le vrai SDK (s'il est installé) : le garde-fou bloque ses écritures, hors réseau.
    if (!fs.existsSync(path.join(OUTIL, 'node_modules', 'firebase-admin'))) { console.log("  (firebase-admin non installé ici : vérification avec le vrai SDK sautée)"); return; }
    const sortieSdk = execFileSync('node', ['--input-type=module', '-e', `
        const { initializeApp } = await import('firebase-admin/app'); const { getFirestore, FieldPath } = await import('firebase-admin/firestore');
        const { lectureSeule } = await import('./lib/lecture.mjs');
        const db = lectureSeule(getFirestore(initializeApp({ projectId: 'demo-banc' }, 'banc')));
        const q = db.collection('Monde_Lieux').orderBy(FieldPath.documentId()).limit(2);
        let n = 0; for (const f of [() => db.batch(), () => db.collection('A').doc('x').set({}), () => db.doc('A/x').update({}), () => db.doc('A/x').delete(), () => db.runTransaction(async () => {})]) { try { f(); } catch (e) { n++; } }
        console.log(typeof q.get === 'function' ? 'requete' : 'non', n); process.exit(0);`], { cwd: OUTIL, encoding: 'utf-8', env: { ...process.env, GOOGLE_CLOUD_PROJECT: 'demo-banc' } });
    verifier("vrai SDK : requêtes de lecture possibles, 5 écritures bloquées (hors réseau)", sortieSdk.trim() === 'requete 5', sortieSdk.trim());
});

fs.rmSync(tmp, { recursive: true, force: true });
console.log(`\n${echecs === 0 ? "✔️  Tout est vert" : `❌ ${echecs} échec(s)`}`);
process.exit(echecs ? 1 : 0);
