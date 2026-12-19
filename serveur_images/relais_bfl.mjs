// Ivalis · relais facultatif pour FLUX 3.1, Node.js 20+, sans dépendances.
// node relais_bfl.mjs https://listang64.github.io
import { createServer } from "node:http";
import { createHash, randomBytes } from "node:crypto";
import { pathToFileURL } from "node:url";

const adresse = "127.0.0.1:31624";
const api = "https://api.bfl.ai/v1/";
const limite = 32 * 1024 * 1024;

export function creerRelais(origine, code, appeler = fetch) {
    const empreinte = createHash("sha256").update(code).digest("hex");
    const suivis = new Map();
    return createServer(async (req, res) => {
        function fin(status, objet) {
            res.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store" });
            res.end(JSON.stringify(objet));
        }
        if (req.headers.host !== adresse || req.headers.origin !== origine) return fin(403);
        res.setHeader("Access-Control-Allow-Origin", origine);
        res.setHeader("Access-Control-Allow-Private-Network", "true");
        res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
        res.setHeader("Access-Control-Allow-Headers", "Content-Type, X-Key, X-Code");
        if (req.method === "OPTIONS") return fin(204);
        if (req.method === "GET" && req.url === "/etat") return fin(200, { empreinte });
        if (req.headers["x-code"] !== code || !req.headers["x-key"]) return fin(403);
        const headers = { "x-key": req.headers["x-key"] };
        const options = { headers, redirect: "error", signal: AbortSignal.timeout(90000) };
        try {
            if (req.method === "POST" && req.url === "/flux-3.1-image") {
                const morceaux = [];
                let taille = 0;
                for await (const partie of req) {
                    if ((taille += partie.length) > limite) return fin(413);
                    morceaux.push(partie);
                }
                const { prompt, mode, width, height, images, output_format } = JSON.parse(Buffer.concat(morceaux));
                if (!["fast", "quality"].includes(mode) || output_format !== "png" ||
                    (images && (!Array.isArray(images) || images.some(i => !/^[A-Za-z0-9+/]+=*$/.test(i))))) return fin(400);
                headers["Content-Type"] = "application/json";
                const r = await appeler(api + "flux-3.1-image", { ...options, method: "POST",
                    body: JSON.stringify({ prompt, mode, width, height, images, output_format }) });
                if (!r.ok) return fin(r.status);
                const { id, cost, polling_url } = await r.json();
                if (id && polling_url) {
                    const url = new URL(polling_url);
                    if (url.protocol === "https:" && url.hostname.endsWith(".bfl.ai") &&
                        !url.username && !url.password && !url.port) {
                        if (!url.searchParams.has("id")) url.searchParams.set("id", id);
                        suivis.set(id, url.href);
                    }
                }
                return fin(200, { id, cost });
            }
            if (req.method !== "GET" || !req.url.startsWith("/get_result?id=")) return fin(404);
            const id = new URLSearchParams(req.url.split("?")[1]).get("id");
            if (!id) return fin(400);
            const r = await appeler(suivis.get(id) || api + "get_result?id=" + encodeURIComponent(id), options);
            if (!r.ok) return fin(r.status);
            const { status, state, result, cost } = await r.json();
            if ((status || state) !== "Ready") return fin(200, { status, state, cost });
            // Seul BFL fournit le lien signé. Aucun en-tête d’authentification sur le stockage.
            if (!result?.sample?.startsWith("https://")) return fin(502);
            const image = await appeler(result.sample, { signal: options.signal });
            if (!image.ok || Number(image.headers.get("content-length")) > limite) return fin(502);
            const octets = Buffer.from(await image.arrayBuffer());
            if (octets.length > limite) return fin(413);
            suivis.delete(id);
            return fin(200, { status: "Ready", cost, png: octets.toString("base64") });
        } catch { return fin(502); }
    });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
    const site = new URL(process.argv[2] || "https://listang64.github.io");
    if (site.protocol !== "https:" && !["localhost", "127.0.0.1"].includes(site.hostname))
        throw new Error("Utilise l’adresse HTTPS du jeu.");
    const code = randomBytes(16).toString("hex");
    creerRelais(site.origin, code).listen(31624, "127.0.0.1", () => {
        console.log("Ivalis · Black Forest Labs · " + site.origin + "\nCode temporaire à coller dans Test IA\n" + code + "\nCtrl+C pour quitter.");
    });
}
