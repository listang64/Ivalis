// =========================================================================
//  LES TYPES FIRESTORE → JSON
// =========================================================================
//  Une valeur lue dans Firestore devient une valeur JSON lisible, et son type
//  Firestore exact est noté à part (`types`, chemin → type).
//
//  Le type vient du « proto » du document (`_fieldsProto`, ce que le serveur a
//  réellement envoyé) quand le SDK le donne : on y distingue un entier
//  (integerValue) d'un nombre à virgule (doubleValue), ce que JavaScript ne
//  sait pas faire (3 et 3.0 sont le même nombre). Sans proto, le type est
//  déduit de la valeur JavaScript, et un nombre rond est noté « integer ».
//
//  Ce qui n'existe pas en JSON garde une forme étiquetée :
//    { "__type": "timestamp", "valeur": "2026-01-02T03:04:05.000Z" }
//    { "__type": "geopoint", "latitude": 48.8, "longitude": 2.3 }
//    { "__type": "reference", "chemin": "Monde_Lieux/L_00001_X" }
//    { "__type": "bytes", "octets": 120 }            (le contenu n'est pas exporté)
//    { "__type": "double", "valeur": "NaN" }         (NaN, Infinity)
//  Un champ écarté par l'anonymisation : { "__exclu": "<raison>" }.
// =========================================================================

const CLES_PROTO = ["nullValue", "booleanValue", "integerValue", "doubleValue", "timestampValue", "stringValue",
    "bytesValue", "referenceValue", "geoPointValue", "arrayValue", "mapValue"];
const NOM_DU_TYPE = {
    nullValue: "null", booleanValue: "boolean", integerValue: "integer", doubleValue: "double",
    timestampValue: "timestamp", stringValue: "string", bytesValue: "bytes", referenceValue: "reference",
    geoPointValue: "geopoint", arrayValue: "array", mapValue: "map"
};

// Le type d'une valeur du proto (« stringValue »…), ou null.
export function typeDuProto(proto) {
    if (!proto || typeof proto !== "object") return null;
    if (typeof proto.valueType === "string" && NOM_DU_TYPE[proto.valueType]) return proto.valueType;
    return CLES_PROTO.find(k => proto[k] !== undefined && proto[k] !== null) || (("nullValue" in proto) ? "nullValue" : null);
}

const nomConstructeur = (v) => (v && v.constructor && v.constructor.name) || "";
const estTimestamp = (v) => v && typeof v === "object" && typeof v.toDate === "function"
    && (typeof v.seconds === "number" || typeof v._seconds === "number");
// (Le SDK web du jeu, minifié, renomme ses classes : on y reconnaît aussi les objets à leurs méthodes.)
const nonSimple = (v) => v && typeof v === "object" && Object.getPrototypeOf(v) !== Object.prototype && Object.getPrototypeOf(v) !== null;
const estGeoPoint = (v) => (nomConstructeur(v) === "GeoPoint" || (nonSimple(v) && typeof v.isEqual === "function" && typeof v.toJSON === "function"))
    && typeof v.latitude === "number" && typeof v.longitude === "number";
const estReference = (v) => v && typeof v === "object" && typeof v.path === "string" && (typeof v.collection === "function" || (nonSimple(v) && v.type === "document"));
const estOctets = (v) => (typeof Buffer !== "undefined" && Buffer.isBuffer(v)) || v instanceof Uint8Array || (nonSimple(v) && typeof v.toUint8Array === "function");
const estVecteur = (v) => (nomConstructeur(v) === "VectorValue" || nonSimple(v)) && typeof v.toArray === "function";

// Le type Firestore d'une valeur JavaScript (sans proto).
export function typeDeLaValeur(v) {
    if (v === null || v === undefined) return "null";
    if (typeof v === "boolean") return "boolean";
    if (typeof v === "string") return "string";
    if (typeof v === "number") return Number.isInteger(v) ? "integer" : "double";
    if (typeof v === "bigint") return "integer";
    if (Array.isArray(v)) return "array";
    if (estTimestamp(v)) return "timestamp";
    if (estReference(v)) return "reference";
    if (estOctets(v)) return "bytes";
    if (estVecteur(v)) return "vector";
    if (estGeoPoint(v)) return "geopoint";
    return "map";
}

const isoDe = (v) => {
    try { return v.toDate().toISOString(); }
    catch (e) { return String(v.seconds ?? v._seconds); }
};

// Note un type pour un chemin (plusieurs types au même chemin : « integer|null »).
function noter(types, chemin, type) {
    if (!chemin) return;
    const deja = types[chemin];
    if (!deja) { types[chemin] = type; return; }
    const liste = deja.split("|");
    if (!liste.includes(type)) types[chemin] = [...liste, type].sort().join("|");
}

// LA CONVERSION. `valeur` : ce que rend snap.data() ; `proto` : la même valeur
// dans `_fieldsProto` (ou undefined) ; `chemin` : « Position_Region.x »,
// « Tags[] » ; `types` : rempli ; `anon` : l'anonymiseur (anonymisation.mjs).
export function convertir(valeur, proto, chemin, types, anon) {
    const cleProto = typeDuProto(proto);
    const type = cleProto ? NOM_DU_TYPE[cleProto] : typeDeLaValeur(valeur);
    if (type === "map" && valeur && typeof valeur === "object") {
        noter(types, chemin, "map");
        const sortie = {};
        const champsProto = (proto && proto.mapValue && proto.mapValue.fields) || {};
        for (const cle of Object.keys(valeur)) {
            const cleSortie = anon ? anon.cle(cle) : cle;
            const sousChemin = chemin ? `${chemin}.${cleSortie}` : cleSortie;
            const raison = anon ? anon.champExclu(cle, valeur[cle]) : null;
            if (raison) { sortie[cleSortie] = { __exclu: raison }; noter(types, sousChemin, "exclu"); continue; }
            sortie[cleSortie] = convertir(valeur[cle], champsProto[cle], sousChemin, types, anon);
        }
        return sortie;
    }
    noter(types, chemin, type);
    switch (type) {
        case "null": return null;
        case "boolean": return !!valeur;
        case "string": return anon ? anon.texte(String(valeur)) : String(valeur);
        case "integer": {
            const brut = cleProto ? proto.integerValue : valeur;
            const n = Number(brut);
            if (Number.isSafeInteger(n)) return n;
            // Au-delà de 2^53 : la chaîne exacte du serveur (sinon la valeur JavaScript, approchée).
            return typeof brut === "string" ? brut : (typeof valeur === "number" ? valeur : String(valeur));
        }
        case "double": {
            const n = Number(valeur);
            return Number.isFinite(n) ? n : { __type: "double", valeur: String(n) };
        }
        case "array": {
            const elements = Array.isArray(valeur) ? valeur : [];
            const protos = (proto && proto.arrayValue && proto.arrayValue.values) || [];
            return elements.map((v, i) => convertir(v, protos[i], `${chemin}[]`, types, anon));
        }
        case "timestamp": return { __type: "timestamp", valeur: estTimestamp(valeur) ? isoDe(valeur) : String(valeur) };
        case "geopoint": return { __type: "geopoint", latitude: Number(valeur && valeur.latitude), longitude: Number(valeur && valeur.longitude) };
        case "reference": {
            const p = valeur && typeof valeur.path === "string" ? valeur.path : String((proto && proto.referenceValue) || "").replace(/^projects\/[^/]+\/databases\/[^/]+\/documents\//, "");
            return { __type: "reference", chemin: anon ? anon.chemin(p) : p };
        }
        case "bytes": {
            const o = valeur && typeof valeur.toUint8Array === "function" ? valeur.toUint8Array() : valeur;
            return { __type: "bytes", octets: (o && (o.length ?? o.byteLength)) || 0 };
        }
        case "vector": return { __type: "vecteur", valeurs: estVecteur(valeur) ? valeur.toArray() : [] };
        default: return anon ? anon.texte(String(valeur)) : String(valeur);
    }
}

// Un document entier : { champs, types }.
export function convertirDocument(donnees, champsProto, anon) {
    const types = {};
    const champs = convertir(donnees || {}, champsProto ? { mapValue: { fields: champsProto } } : undefined, "", types, anon);
    return { champs, types };
}
