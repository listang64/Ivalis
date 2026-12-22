// Pour les bancs de la voix : une voix fabriquée, et un micro simulé qui la dit en boucle.
// Une voix fabriquée : des battements à `f0`, dont la hauteur ondule, dans une gorge de `gorge` cm (quatre formants), par mots de 0,45 s.
export function parole(fs, duree, f0, gorge) {
    const x = new Float32Array(Math.round(fs * duree)); let phase = 0, bas = 0;
    for (let i = 0; i < x.length; i++) {
        phase += f0 * (1 + 0.1 * Math.sin(2 * Math.PI * 1.3 * i / fs)) / fs;
        if (phase >= 1) { phase -= 1; const u = phase * fs / f0; x[i] += 1 - Math.min(1, u); if (i) x[i - 1] += Math.min(1, u); }
    }
    for (let i = 0; i < x.length; i++) { bas += (1 - Math.exp(-2 * Math.PI * 700 / fs)) * (x[i] - bas); const t = i / fs % 0.55; x[i] = (bas + 0.02 * x[i]) * Math.min(1, t / 0.03, Math.max(0, (0.45 - t) / 0.05)); }
    for (const [f, l] of [[500, 70], [1500, 90], [2500, 120], [3500, 170]]) {
        const r = Math.exp(-Math.PI * l / fs), c = 2 * r * Math.cos(2 * Math.PI * f * 17.2 / gorge / fs); let y1 = 0, y2 = 0;
        for (let i = 0; i < x.length; i++) { const y = x[i] * (1 - c + r * r) + c * y1 - r * r * y2; y2 = y1; y1 = y; x[i] = y; }
    }
    let pic = 0; for (const v of x) pic = Math.max(pic, Math.abs(v)); return x.map((v) => v / pic * 0.5);
}
/** Dans la page : le micro parle à `f0` Hz. Le module du fil audio passe par un Blob (le faux réseau des bancs n'atteint pas ce fil). */
export const microEssai = (p, f0) => p.evaluate(({ source, f0 }) => {
    const vrai = AudioWorklet.prototype.addModule;
    AudioWorklet.prototype.addModule = async function (u) { const t = await (await fetch(u)).text(); return vrai.call(this, URL.createObjectURL(new Blob([t], { type: "text/javascript" }))); };
    const ctx = new AudioContext(), x = new Function("return " + source)()(ctx.sampleRate, 6, f0, 17.2); window.__micros = [];
    navigator.mediaDevices.getUserMedia = async () => {
        const d = ctx.createMediaStreamDestination(), s = ctx.createBufferSource(), b = ctx.createBuffer(1, x.length, ctx.sampleRate);
        b.copyToChannel(x, 0); s.buffer = b; s.loop = true; s.connect(d); s.start(); window.__micros.push(d.stream); return d.stream;
    };
}, { source: parole.toString(), f0 });
