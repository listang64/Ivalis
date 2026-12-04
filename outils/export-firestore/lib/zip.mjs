// =========================================================================
//  UN ZIP TOUT SIMPLE (sans compression), pour l'export fait dans le jeu
// =========================================================================
//  `creerZip({ "nom.json": "texte", … })` rend les octets (Uint8Array) d'une
//  archive ZIP « stockée » : Windows, macOS et l'iPad l'ouvrent sans rien
//  installer. Noms en UTF-8 (« dossier/fichier » range dans un dossier) ;
//  pas de fichier de plus de 4 Go.
// =========================================================================

const TABLE_CRC = (() => {
    const t = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
        let c = n;
        for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1;
        t[n] = c >>> 0;
    }
    return t;
})();
export function crc32(octets) {
    let c = 0xFFFFFFFF;
    for (let i = 0; i < octets.length; i++) c = TABLE_CRC[(c ^ octets[i]) & 0xFF] ^ (c >>> 8);
    return (c ^ 0xFFFFFFFF) >>> 0;
}

export function creerZip(fichiers, date = new Date()) {
    const enc = new TextEncoder();
    const heure = (date.getHours() << 11) | (date.getMinutes() << 5) | (date.getSeconds() >> 1);
    const jour = ((Math.max(1980, date.getFullYear()) - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate();
    const morceaux = [], central = [];
    let decalage = 0;
    for (const [nom, contenu] of Object.entries(fichiers)) {
        const n = enc.encode(nom), d = typeof contenu === "string" ? enc.encode(contenu) : contenu;
        const crc = crc32(d);
        const entete = new DataView(new ArrayBuffer(30));
        [[0, 0x04034b50, 4], [4, 20, 2], [6, 0x0800, 2], [8, 0, 2], [10, heure, 2], [12, jour, 2],
         [14, crc, 4], [18, d.length, 4], [22, d.length, 4], [26, n.length, 2], [28, 0, 2]]
            .forEach(([o, v, t]) => t === 4 ? entete.setUint32(o, v, true) : entete.setUint16(o, v, true));
        const c = new DataView(new ArrayBuffer(46));
        [[0, 0x02014b50, 4], [4, 20, 2], [6, 20, 2], [8, 0x0800, 2], [10, 0, 2], [12, heure, 2], [14, jour, 2],
         [16, crc, 4], [20, d.length, 4], [24, d.length, 4], [28, n.length, 2], [30, 0, 2], [32, 0, 2],
         [34, 0, 2], [36, 0, 2], [38, 0, 4], [42, decalage, 4]]
            .forEach(([o, v, t]) => t === 4 ? c.setUint32(o, v, true) : c.setUint16(o, v, true));
        morceaux.push(new Uint8Array(entete.buffer), n, d);
        central.push(new Uint8Array(c.buffer), n);
        decalage += 30 + n.length + d.length;
    }
    const tailleCentrale = central.reduce((s, m) => s + m.length, 0);
    const fin = new DataView(new ArrayBuffer(22));
    const nb = Object.keys(fichiers).length;
    [[0, 0x06054b50, 4], [4, 0, 2], [6, 0, 2], [8, nb, 2], [10, nb, 2], [12, tailleCentrale, 4], [16, decalage, 4], [20, 0, 2]]
        .forEach(([o, v, t]) => t === 4 ? fin.setUint32(o, v, true) : fin.setUint16(o, v, true));
    const tout = [...morceaux, ...central, new Uint8Array(fin.buffer)];
    const sortie = new Uint8Array(tout.reduce((s, m) => s + m.length, 0));
    let p = 0;
    for (const m of tout) { sortie.set(m, p); p += m.length; }
    return sortie;
}
