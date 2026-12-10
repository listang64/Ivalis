// =========================================================================
//  IVALIS — LE SERVEUR D'IMAGES (v566) : LES SECRETS RESTENT ICI
// =========================================================================
//  Nico : « Garder les identifiants et clés secrètes côté serveur. »
//  Le navigateur ne connaît plus le secret Cloudinary : il demande une signature (POST /signer), le serveur
//  vérifie le compte (jeton Firebase Auth d'un compte validé), contrôle les paramètres et signe. L'image part
//  ensuite directement du navigateur vers Cloudinary, avec cette signature d'une heure.
//
//  Variables d'environnement (jamais dans le dépôt) :
//    CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET   le compte Cloudinary
//    ORIGINES                 les adresses du jeu autorisées (CORS), séparées par des virgules
//    GOOGLE_APPLICATION_CREDENTIALS (ou l'identité du service hébergeur)  pour firebase-admin
//    PORT                     8080 par défaut
//
//  Demain (R2 + Sharp) : POST /signer rendra une adresse d'envoi présignée R2 (fournisseur « r2 »), et une route
//  GET /image/<clé>?l=…&q=… transformera l'original avec Sharp (voir LISEZ_MOI.md). Le jeu ne changera que son
//  adaptateur (images_r2.js) et CONFIG.fournisseur.
// =========================================================================
import http from "node:http";
import crypto from "node:crypto";
import { signer, verifierDemande } from "./signature.js";

const PORT = Number(process.env.PORT || 8080);
const ORIGINES = String(process.env.ORIGINES || "").split(",").map(o => o.trim()).filter(Boolean);
const CLOUDINARY = {
    compte: process.env.CLOUDINARY_CLOUD_NAME || "",
    cle: process.env.CLOUDINARY_API_KEY || "",
    secret: process.env.CLOUDINARY_API_SECRET || ""
};

// firebase-admin, chargé à la demande : vérifie le jeton et lit le statut du compte (Comptes/{uid}).
let admin = null;
async function compteValide(jeton) {
    if (!jeton) return false;
    if (!admin) {
        const app = await import("firebase-admin/app");
        if (!app.getApps().length) app.initializeApp();
        const [{ getAuth }, { getFirestore }] = await Promise.all([import("firebase-admin/auth"), import("firebase-admin/firestore")]);
        admin = { auth: getAuth(), db: getFirestore() };
    }
    try {
        const { uid } = await admin.auth.verifyIdToken(jeton);
        const fiche = await admin.db.collection("Comptes").doc(uid).get();
        return fiche.exists && fiche.data().Statut === "Valide";
    } catch (e) {
        return false;
    }
}

function repondre(res, origine, statut, corps) {
    const entetes = { "Content-Type": "application/json; charset=utf-8", "Vary": "Origin" };
    if (origine && ORIGINES.includes(origine)) {
        entetes["Access-Control-Allow-Origin"] = origine;
        entetes["Access-Control-Allow-Headers"] = "Content-Type, Authorization";
        entetes["Access-Control-Allow-Methods"] = "POST, OPTIONS";
    }
    res.writeHead(statut, entetes);
    res.end(corps === undefined ? "" : JSON.stringify(corps));
}

const serveur = http.createServer(async (req, res) => {
    const origine = req.headers.origin || "";
    if (req.method === "OPTIONS") return repondre(res, origine, 204);
    if (req.method !== "POST" || req.url !== "/signer") return repondre(res, origine, 404, { erreur: "introuvable" });
    if (ORIGINES.length && !ORIGINES.includes(origine)) return repondre(res, origine, 403, { erreur: "origine refusée" });
    if (!CLOUDINARY.compte || !CLOUDINARY.cle || !CLOUDINARY.secret) return repondre(res, origine, 500, { erreur: "serveur non configuré" });

    let brut = "";
    for await (const morceau of req) { brut += morceau; if (brut.length > 10000) return repondre(res, origine, 413, { erreur: "trop long" }); }
    let demande;
    try { demande = JSON.parse(brut || "{}"); } catch (e) { return repondre(res, origine, 400, { erreur: "JSON illisible" }); }

    const jeton = String(req.headers.authorization || "").replace(/^Bearer\s+/i, "");
    if (!(await compteValide(jeton))) return repondre(res, origine, 401, { erreur: "compte non validé" });

    const probleme = verifierDemande(demande);
    if (probleme) return repondre(res, origine, 400, { erreur: probleme });

    const timestamp = Math.floor(Date.now() / 1000).toString();
    return repondre(res, origine, 200, signer(demande.params || {}, timestamp, CLOUDINARY, (t) => crypto.createHash("sha1").update(t).digest("hex")));
});

serveur.listen(PORT, () => console.log(`Serveur d'images Ivalis : port ${PORT}`));
