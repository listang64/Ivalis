import { milieu, sableProche } from "./voyage_atmosphere.js?v=2";

// Frise de voyage. Toutes les coordonnées sont en unités du dessin original.
export const VITESSE_ROUTE = 82;
export const DUREE_PANORAMIQUE = 6.4;
const FONDU = 1.6;
export const DUREE_CYCLE = 2 * (DUREE_PANORAMIQUE + FONDU);

// Le paysage reste calé sur le même bord pendant le fondu, puis repart
// dans l’autre sens. La marche et le premier plan gardent leur direction.
export function cycleLumiere(secondes) {
    const phase = Math.max(0, secondes) % DUREE_CYCLE;
    const nuit = phase >= DUREE_CYCLE / 2;
    const t = phase % (DUREE_CYCLE / 2);
    const u = Math.min(1, t / DUREE_PANORAMIQUE);
    const avance = (1 - Math.cos(Math.PI * u)) / 2;
    const f = Math.max(0, (t - DUREE_PANORAMIQUE) / FONDU);
    const fondu = f * f * (3 - 2 * f);
    return { dx: 210 * (nuit ? 1 - avance : avance), nuit: nuit ? 1 - fondu : fondu };
}

export function dessinateur(c) {
    const W = 1100,
        H = 584;
    const { sin, cos, PI, abs, min, max } = Math,
        tau = 2 * PI,
        cl = (x) => max(0, min(1, x)),
        ease = (x) => cl(x) ** 2 * (3 - 2 * cl(x)),
        lerp = (a, b, t) => a + (b - a) * t,
        mod = (a, b) => ((a % b) + b) % b;
    let seed = 1721;
    function rnd() {
        return (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
    }
    function local(x = 0, y = 0, r = 0, w = 1, h = w) {
        c.save();
        c.translate(x, y);
        if (r) c.rotate(r);
        if (w !== 1 || h !== 1) c.scale(w, h);
    }
    function end() {
        c.restore();
    }
    function path(d, f, s, w = 1) {
        let p = new Path2D(d);
        if (f) {
            c.fillStyle = f;
            c.fill(p);
        }
        if (s) {
            c.strokeStyle = s;
            c.lineWidth = w;
            c.stroke(p);
        }
    }
    function poly(pt, f, s, w = 1) {
        c.beginPath();
        c.moveTo(...pt[0]);
        for (let i = 1; i < pt.length; i++) c.lineTo(...pt[i]);
        c.closePath();
        if (f) {
            c.fillStyle = f;
            c.fill();
        }
        if (s) {
            c.strokeStyle = s;
            c.lineWidth = w;
            c.stroke();
        }
    }
    function line(pt, s, w = 1) {
        path("M" + pt.join("L"), null, s, w);
    }
    function rect(x, y, w, h, color) {
        c.fillStyle = color;
        c.fillRect(x, y, w, h);
    }
    function circ(x, y, r, f, s, w = 1) {
        c.beginPath();
        c.arc(x, y, r, 0, tau);
        if (f) {
            c.fillStyle = f;
            c.fill();
        }
        if (s) {
            c.strokeStyle = s;
            c.lineWidth = w;
            c.stroke();
        }
    }
    function grad(g, colors) {
        colors.forEach((v, i) => g.addColorStop(i / (colors.length - 1), v));
        return g;
    }
    function vert(a, b, ...colors) {
        return grad(c.createLinearGradient(0, a, 0, b), colors);
    }
    function light(x, y, r, color) {
        let g = c.createRadialGradient(x, y, 0, x, y, r);
        g.addColorStop(0, color);
        g.addColorStop(1, color.slice(0, 7) + "00");
        rect(x - r, y - r, 2 * r, 2 * r, g);
    }
    function caption(txt, x, y, sz, font, color, spacing = 0, weight = 400, largeur = 1000) {
        c.textAlign = "center";
        c.textBaseline = "middle";
        const famille = font === "Imperial" ? "Cinzel" : "IM Fell English";
        c.font = (font === "Ital" ? "italic " : "") + weight + " " + sz + 'px "' + famille + '", Georgia, serif';
        c.fillStyle = color;
        c.letterSpacing = spacing + "px";
        c.fillText(txt, x + spacing / 2, y, largeur);
        c.letterSpacing = "0px";
    }
    const ink = "#150f1a",
        edge = "#e9a658",
        gold = "#ffcf73";
    function segment(a, b, w, v, f, shine = false) {
        let dx = b[0] - a[0],
            dy = b[1] - a[1],
            l = Math.hypot(dx, dy);
        local(...a, Math.atan2(-dx, dy));
        path(
            "M-" +
                w +
                " 0 Q0 -" +
                1.7 * w +
                " " +
                w +
                " 0 L" +
                v +
                " " +
                l +
                " Q0 " +
                (l + 1.6 * v) +
                " -" +
                v +
                " " +
                l +
                "Z",
            f,
        );
        if (shine) path("M-" + w + " 0 L-" + v + " " + l + " L-" + (w - 1.6) + " 2Z", edge);
        end();
    }
    function knee(a, b, L, K, sign) {
        let x = b[0] - a[0],
            y = b[1] - a[1],
            d = Math.hypot(x, y) || 1,
            ang = Math.atan2(y, x) - sign * Math.acos(max(-1, min(1, (L * L + d * d - K * K) / (2 * d * L))));
        return [a[0] + L * cos(ang), a[1] + L * sin(ang)];
    }
    // Le pied posé suit le défilement du sol. Le genou s’articule autour de la cheville et de la hanche.
    function traveler(id, X, Y, scale, travel, moving, t, look) {
        let lead = id === 2,
            archer = id === 0,
            mage = id === 1;
        let phase = mod(travel / (scale * 97) + [0.23, 0.53, 0][id], 1),
            a = phase * tau;
        let bounce = (2.3 * cos(a * 2 - 0.5) - 0.45 * sin(a * 4)) * moving,
            hipY = -70.9 + moving * 3.4 + bounce;
        let breath = sin(t * 2.7 + id) * 0.85,
            lean = 0.5 + moving * 3.6 + sin(a) * 0.8 * moving;
        let swing = -cos(a) * moving,
            tx = lean,
            ty = hipY - 42 + breath,
            headY = ty - 17,
            hip = [0, hipY];
        const cloth = lead ? "#791d23" : mage ? "#423051" : "#17393e",
            lit = lead ? "#ce4529" : mage ? "#985672" : "#417274";
        local(X, Y, 0, scale);
        function leg(back) {
            let q = mod(phase + (back ? 0.5 : 0), 1),
                ground = q < 0.53,
                u = cl((q - 0.53) / 0.47);
            let x = ground ? 25.705 - q * 97 : -25.705 - 7 * sin(PI * u) + 51.41 * ease(u),
                y = -5 - 12 * sin(u * PI) ** 1.4;
            if (!ground) y -= 2 * sin(u * tau);
            let ankle = [lerp(back ? -10 : 11, x, moving), lerp(-5, y, moving)],
                kn = knee(hip, ankle, 33.6, 33.6, 1);
            let tint = back ? "#160f1d" : "#291824";
            segment(hip, kn, 10.1, 6.6, tint, !back);
            segment(kn, ankle, 6, 3.8, tint, !back);
            local(...kn, Math.atan2(kn[0] - ankle[0], ankle[1] - kn[1]));
            let d = Math.hypot(ankle[0] - kn[0], ankle[1] - kn[1]);
            path("M-6 2 L7 1 L7 10 L3 " + d + " L-4 " + d + " Q-6 11 -6 2", back ? ink : "#211826");
            if (!back) {
                path("M-6 6 L6 4 M-6 9 L6 7 M-4 23 L4 22", null, "#ae6a38", 1.45);
                path("M6 4L4 22 3 10Z", "#fcac50");
            }
            end();
            local(...ankle, ground ? -0.16 * max(0, 1 - q * 11) * moving : sin(tau * u) * 0.43 * moving);
            path("M-5 -3 L3 -5 Q6 0 12 1 L14 4 Q10 6 -5 5Z", ink);
            if (!back) path("M-5 3L13 3", null, "#824426", 1.2);
            end();
        }
        function arm(back) {
            let sh = [tx - 1, ty + 3],
                sign = back ? -1 : 1;
            let palm = [tx + sign * swing * 14 + 4, ty + 36 - 3 * abs(swing)];
            if (mage && !back) palm = [28 + 6 * swing, ty + 15 + sin(a) * moving * 2];
            if (lead && back) palm = [tx + 19 - 6 * swing, ty + 23 + swing * 4];
            if (archer && !back) palm = [tx + 14, ty + 12];
            let el = knee(sh, palm, 21, 20, -1);
            let tint = back ? ink : "#37222a";
            segment(sh, el, 6.9, 4.7, tint);
            segment(el, palm, 5.3, 3.4, tint, !back);
            segment([lerp(el[0], palm[0], 0.25), lerp(el[1], palm[1], 0.25)], palm, 5, 3.3, back ? ink : "#211623");
            circ(...palm, 4, back ? ink : "#4d2a29");
            if (mage && !back) {
                local(...palm, 0.05 + swing * 0.082);
                line(
                    [
                        [0, 44],
                        [0, -53],
                    ],
                    "#241522",
                    3.6,
                );
                line(
                    [
                        [-1, -23],
                        [-1, -53],
                    ],
                    "#ffba55",
                    1,
                );
                path("M0 -43Q-16 -57 -4 -66 Q-10 -52 0 -50 Q10 -52 5 -67 Q15 -55 0 -43", "#42222a", "#f7a43a", 1);
                circ(0, -58, 4, "#fffada", "#ffb538");
                light(0, -58, 18 + sin(t * 5) * 3, "#ffb11fcc");
                end();
            }
            if (lead && back) {
                local(...palm, 0.32 + 0.1 * swing);
                line(
                    [
                        [0, 49],
                        [0, -82],
                    ],
                    "#241523",
                    3.2,
                );
                line(
                    [
                        [-1, 42],
                        [-1, -82],
                    ],
                    edge,
                    0.75,
                );
                path("M-4 -80L0 -100 4 -80 0 -77Z", ink, edge, 0.9);
                path("M0 -99L0 -78 4 -80Z", gold);
                end();
            }
            if (lead && !back) {
                local(palm[0] - 9, ty + 28 + sin(a) * 2 * moving, 0.03 * swing, 0.86, 1);
                circ(0, 0, 25, ink, edge, 1.3);
                circ(0, 0, 22, "#251824", "#946135", 2);
                circ(0, 0, 18, null, "#583623", 1);
                for (let i = 0; i < 12; i++) circ(cos((i * PI) / 6) * 22, sin((i * PI) / 6) * 22, 1, "#edbb6b");
                path("M-13 9 L0 -13 13 9 8 9 0 -5 -8 9Z", "#d79448");
                path("M-24 -6 A25 25 0 0 1 11 -22", null, "#ffde87", 1.5);
                end();
            }
        }
        leg(true);
        arm(true);
        leg(false);
        local(tx, ty, lean * -0.002);
        path("M-9 -4 Q2 -10 12 -3 Q19 5 10 18 L8 33 L16 55 L0 60 L-23 56 L-13 30 L-16 8Z", ink);
        path("M-7 0L11 -3 10 30 -9 36Z", mage ? "#472445" : "#32212a");
        path("M-10 2 L10 23 M-12 30L9 29", null, "#a56535", 3);
        path("M-15 33 L9 30 L14 53 L-1 55 L-20 53Z", cloth);
        path("M-20 52L14 52", null, edge, 1.5);
        for (let i = 0; i < 5; i++)
            line(
                [
                    [-11 + 4 * i, 34],
                    [-17 + 7 * i, 54],
                ],
                ink,
                2.4,
            );
        if (mage) path("M-12 19 Q-11 38 -34 91 L-21 88 L-4 94 L9 89 L14 91 Q6 48 10 32Z", "#30203b", "#4a2945", 1);
        if (archer) {
            // Arc derrière l'épaule, à la même inclinaison que le dos.
            path("M-16 -23 Q-39 6 -19 48", null, ink, 3);
            line(
                [
                    [-16, -23],
                    [-19, 48],
                ],
                ink,
                1,
            );
        }
        end();
        // Plusieurs plis indépendants donnent du poids au manteau.
        let gust = sin(t * 5 + id) * 3.1 + sin(t * 8) * 1.3;
        local(tx - 4, ty - 3);
        let tail = -39 - (lead ? 15 : 0) - moving * 13 + gust;
        let hem = (mage ? 86 : lead ? 70 : 55) + gust + 7 * (1 - moving);
        path(
            "M0 -4 Q-16 -2 -22 17 Q-33 42 " +
                tail +
                " " +
                (hem - 6) +
                " Q" +
                (tail + 10) +
                " " +
                (hem - 11) +
                " " +
                (tail + 13) +
                " " +
                hem +
                " L" +
                (tail + 19) +
                " " +
                (hem - 4) +
                " Q-29 " +
                (hem + 7) +
                " -10 49 Q2 27 5 3Z",
            cloth,
            ink,
            1.4,
        );
        path(
            "M-2 -3 Q-17 -2 -22 17 Q-33 42 " +
                tail +
                " " +
                (hem - 6) +
                " L" +
                (tail + 6) +
                " " +
                (hem - 8) +
                " Q-22 41 -15 13Z",
            lit,
        );
        path("M-7 7 Q-22 42 " + (tail + 17) + " " + (hem - 4) + " Q-16 " + (hem - 12) + " -7 7Z", ink);
        path("M-2 -4 Q-16 -5 -24 16 Q-36 46 " + tail + " " + (hem - 6), null, "#ffb447", 1.2);
        end();
        local(tx + 2, headY, -0.05 - 0.115 * look + 0.033 * moving * sin(a * 2));
        path("M-6 18L-6 9 Q-13 4 -9 -7 Q-5 -14 5 -10 Q10 -7 10 -2 L13 3 10 4 9 10 5 11 5 17Z", "#2e1920");
        path("M10 -4 L10 -1 13 3 10 4 M9 7L9 10 5 10", null, "#f5a952", 0.85);
        if (lead) {
            path(
                "M-5 -10 Q-8 -25 -29 -16 Q-21 -31 -2 -26 Q10 -23 12 -15 L7 -13 Q-1 -22 -7 -19L-2 -10Z",
                "#962425",
                ink,
                1.3,
            );
            path("M-30 -15 Q-20 -32 -3 -26 Q7 -24 11 -17", null, "#ffad40", 1.2);
            path("M-14 3Q-14 -14 1 -14Q12 -14 13 -4 L7 -4 6 9 2 15 -2 4 -12 7Z", ink);
            path("M-14 3Q-14 -14 1 -14Q11 -14 13 -4 L5 -3 4 10 M-10 -1L8 -3", null, "#e6a054", 1.5);
        } else if (archer) {
            path("M-21 13 L-11 -7 Q-8 -18 3 -14 L13 -5 Q4 -7 3 7 L8 14 L-9 23Z", "#132132", ink, 1.3);
            path("M-18 7L-10 -9Q-3 -19 11 -6 L5 -8 Q-1 -11 -18 7", "#a36339");
        } else {
            circ(-8, -9, 7, "#2d1727");
            path("M-19 27 Q-13 14 -14 0 Q-10 -20 5 -12 L12 -5 Q6 -3 0 0 Q-2 16 -19 27Z", "#251624");
            path("M-13 0 Q-11 -13 4 -12 M-11 -9L-8 -19 -5 -11 0 -18 1 -10 7 -14 7 -9", null, "#e7a349", 1.4);
            circ(3, 3, 1.8, gold);
        }
        end();
        local(tx, ty);
        path("M-18 2 L-9 -8 Q4 -2 11 -7 L14 1 Q2 11 -18 2", cloth);
        path("M-17 1Q-9 -7 -7 -7L12 0", null, lit, 2);
        circ(7, 1, 3, gold, "#592819");
        end();
        if (archer) {
            // Flèches engagées dans le tube. La sangle du carquois suit le torse,
            // et le bord supérieur retient les fûts derrière la capuche.
            local(tx - 13, ty + 4, -0.31 + 0.019 * swing);
            for (let i = 0; i < 4; i++) {
                local(-4 + 2.7 * i, 0, (i - 1.5) * 0.064);
                const haut = -26 - (i % 2) * 4;
                line(
                    [
                        [0, 5],
                        [0, haut],
                    ],
                    "#492216",
                    1.45,
                );
                path("M0 " + haut + "l-2 -2v7l2 3 2 -3v-7Z", i % 2 ? "#8f3221" : "#be6828", ink, 0.65);
                end();
            }
            path("M-7 -8L7 -8 6 29 3 33 -4 33 -6 29Z", "#442322", ink, 2);
            path("M-6 -4L-4 26 1 32 -4 30Z", "#a8673b");
            for (const yy of [-7, -2, 25, 29])
                line(
                    [
                        [-6, yy],
                        [6, yy],
                    ],
                    "#d39651",
                    1.7,
                );
            diamond(0, 9, 3, "#e1a652");
            end();
        }
        arm(false);
        end();
    }
    function cut(x, y, w, h, d) {
        return (
            "M" +
            (x + d) +
            " " +
            y +
            "h" +
            (w - 2 * d) +
            "l" +
            d +
            " " +
            d +
            "v" +
            (h - 2 * d) +
            "l-" +
            d +
            " " +
            d +
            "h-" +
            (w - 2 * d) +
            "l-" +
            d +
            " -" +
            d +
            "v-" +
            (h - 2 * d) +
            "Z"
        );
    }
    const brass = () => vert(0, H, "#995327", "#fff0ad", "#a96b35", "#ffd790", "#815526", "#fff0ab", "#925328");
    function diamond(x, y, r, f, s, w = 1) {
        poly(
            [
                [x, y - r],
                [x + r, y],
                [x, y + r],
                [x - r, y],
            ],
            f,
            s,
            w,
        );
    }
    function star(x, y, r, spin = 0) {
        local(x, y, spin);
        for (let i = 0; i < 8; i++) {
            local(0, 0, (i * PI) / 4);
            let h = i % 2 ? r * 0.62 : r,
                b = r * (i % 2 ? 0.095 : 0.15);
            poly(
                [
                    [0, 0],
                    [-b, -b],
                    [0, -h],
                    [b, -b],
                ],
                "#fbe5a0",
                "#552e19",
                0.8,
            );
            poly(
                [
                    [0, 0],
                    [0, -h],
                    [b, -b],
                ],
                "#af7132",
            );
            end();
        }
        circ(0, 0, r * 0.17, "#682121", gold, 1.3);
        end();
    }
    function badge(x, y, r, inner = "#18151b") {
        local(x, y, 0, r / 50);
        circ(0, 2, 52, "#120e0c", "#43240f", 2);
        circ(0, 0, 50, vert(-50, 50, "#fff8cd", "#9a5321", "#f9d590", "#6b3414", "#f3be74"), "#e5b46d", 0.8);
        circ(0, 0, 46, inner, "#5d350e", 2);
        circ(0, 0, 39.7, null, "#c9924c", 1);
        for (let j = 0; j < 48; j++) {
            local(0, 0, (j * tau) / 48);
            line(
                [
                    [0, -45],
                    [0, -42],
                ],
                j % 3 ? "#8f5a2d" : "#fff4c4",
                j % 3 ? 1.2 : 2,
            );
            end();
        }
        end();
    }
    function corner(x, y, i) {
        local(x, y, (PI / 2) * i);
        path(
            "M-3 85L-3 10 L10 -3 H85 L72 3 H41 L4 41 V72Z",
            vert(-3, 48, "#ebc789", "#542c11", "#c8914a", "#46270e"),
            "#d59b56",
            1.7,
        );
        path("M5 68V12L12 5H68M2 32H24V13H13V21H18 M32 2V24H24", null, "#f9d68e", 2);
        diamond(9, 9, 5, "#8e2a14", "#ffdd8a", 1.4);
        path("M9 68V42L42 9H68", null, "#f1bd76", 1.3);
        for (let j of [9, 18, 27]) {
            circ(j, 53 - j, 1.6, "#ffe196");
        }
        end();
    }
    function crest() {
        local(550, 0);
        for (let s of [1, -1]) {
            local(0, 0, 0, s, 1);
            for (let j = 6; j >= 0; j--) {
                let w = 145 - j * 13;
                local(29, j * 3, -0.08 + j * 0.061);
                path(
                    "M0 0 Q38 -2 " + w + " -29 Q" + (w - 16) + " -6 21 9 L0 9Z",
                    vert(-28, 9, "#feeba0", "#8c5225", "#e7b463", "#613917"),
                    "#28170c",
                    1.7,
                );
                path("M12 6 Q62 -3 " + (w - 3) + " -27", null, "#ffd688", 0.9);
                end();
            }
            end();
        }
        badge(0, 0, 48);
        for (let k = 0; k < 8; k++) {
            local(0, 0, (k * PI) / 4);
            diamond(0, -32, 1.8, gold);
            end();
        }
        star(0, 0, 35);
        end();
    }
    function tent() {
        path("M-20 11L4 -16M17 11L-4 -16M-14 11H13L0 -11Z", null, gold, 2.1);
        path("M-13 10L0 -10 L11 10 5 10 0 -3 -5 10Z", gold);
        line(
            [
                [-19, 12],
                [19, 12],
            ],
            gold,
            2,
        );
    }
    function temple() {
        path("M-18 -7L0 -16L18 -7 Z M-16 -4 H16 M-16 11 H16 M-19 14H19", null, gold, 2);
        for (let j of [-12, -4, 4, 12]) rect(j - 1.6, -2, 3.2, 12, gold);
    }
    function rail(progress, t, info) {
        local(0, 375);
        const from = 122,
            len = 856;
        let x = from + 38 + progress * (len - 76);
        line(
            [
                [from, 0],
                [from + len, 0],
            ],
            "#120d0b",
            9,
        );
        line(
            [
                [from, 0],
                [from + len, 0],
            ],
            "#795334",
            5,
        );
        line(
            [
                [from, 0],
                [from + len, 0],
            ],
            "#261b1c",
            3,
        );
        line(
            [
                [from, 0],
                [x, 0],
            ],
            "#fd9923",
            4.3,
        );
        line(
            [
                [from, 0],
                [x, 0],
            ],
            "#fff9cd",
            1.6,
        );
        for (let i = 1; i < info.total; i += Math.ceil(info.total / 22)) {
            let at = from + 38 + ((len - 76) * i) / info.total;
            diamond(at, 0, 10, "#19141a", "#dda256", 1.4);
            diamond(at, 0, 5, at < x ? "#ffe397" : "#785027");
        }
        for (let i of [0, 1]) {
            local(from + len * i, 0);
            badge(0, 0, 32);
            local(0, 0, 0, 1.07);
            const name = i ? info.arrivee : info.depart;
            if (/^(le )?camp$/i.test(name)) tent();
            else if ((i && info.lieu) || (!i && info.depLieu)) temple();
            else star(0, 0, 20);
            end();
            const mots = name.split(" ");
            let lignes = [name];
            if (name.length > 17 && mots.length > 1) {
                let j = 1;
                while (j < mots.length - 1 && mots.slice(0, j).join(" ").length < name.length / 2 - 2) j++;
                lignes = [mots.slice(0, j).join(" "), mots.slice(j).join(" ")];
            }
            lignes.forEach((l, j) => caption(l, 0, 54 + j * 22, 19, "Imperial", "#edd29b", 0.7, 600, 207));
            end();
        }
        light(x, 0, 43 + sin(t * 4) * 6, "#ffb33790");
        diamond(x, 0, 16, "#7c280f", "#ffce63", 2);
        diamond(x, 0, 11, "#ffac34", "#fff5a2", 1);
        diamond(x, 0, 7, "#ffffe4");
        light(x, 0, 21, "#ffd866b0");
        for (let j = 0; j < 6; j++) {
            let v = mod(t * 0.82 + j * 0.17, 1);
            local(x - v * 30, sin(j * 92) * v * 13);
            c.globalAlpha *= 1 - v;
            circ(0, 0, 1.45, "#ffe298");
            end();
        }
        end();
    }
    function filigree(y, width) {
        for (let sign of [1, -1]) {
            local(550 + sign * width, y, 0, sign, 1);
            diamond(0, 0, 4, "#e1aa61");
            line(
                [
                    [8, 0],
                    [95, 0],
                ],
                grad(c.createLinearGradient(8, 0, 95, 0), ["#d49a4d", "#d49a4d00"]),
                1.2,
            );
            for (let i = 0; i < 3; i++) {
                local(11 + 11 * i, -1, 0, 1 - i * 0.17);
                path("M0 0 Q2 -7 13 -7Q9 -1 0 0M0 2 Q4 10 13 9Q9 3 0 2", "#cda266");
                end();
            }
            end();
        }
    }
    function button(x, y, w, str, kind, hover, press) {
        local(x, y + press * 2, 0, 1 + 0.021 * hover);
        let red = kind === "go",
            tones = red ? ["#a33925", "#762018", "#481116"] : ["#41302a", "#221d1e", "#141317"];
        if (red) light(0, 0, w * 0.7, "#d4481024");
        path(cut(-w / 2, -27, w, 54, 11), "#130d0a", vert(-26, 27, "#f0bf6b", "#9e5e2a", "#ffe597"), 2);
        path(cut(-w / 2 + 4, -23, w - 8, 46, 9), vert(-25, 25, ...tones), red ? "#d89a50" : "#7f5a36", 1.3);
        if (hover || press) {
            local();
            c.globalAlpha *= max(hover, press) * 0.23;
            path(cut(-w / 2 + 5, -22, w - 10, 44, 9), "#ffdf89");
            end();
        }
        for (let j of [-1, 1]) diamond(j * (w / 2 - 9), 0, 3, "#ebc57b");
        local(-w / 2 + 39, 0);
        if (red) {
            circ(-2, -2, 8, null, "#ffde91", 2.2);
            line(
                [
                    [4, 4],
                    [12, 12],
                ],
                "#ffde91",
                3,
            );
            diamond(-2, -2, 4, "#ffdb81");
        } else {
            path("M-10 -7L-3 0 -10 7 M0 -7L7 0 0 7", null, gold, 2.3);
        }
        end();
        caption(str, 13, 2, 23, "Fell", "#ffeab7", 0, 400, w - 72);
        end();
    }
    function marker(x, y, t, k, signe) {
        if (k <= 0) return;
        local(x, y - 5 * sin(t * 2.7), 0, k);
        let wave = mod(t * 0.76, 1);
        light(0, 0, 84, "#ffbe3a98");
        local();
        c.globalAlpha *= 1 - wave;
        circ(0, 0, 26 + wave * 45, null, "#fff0ab", 2.3);
        end();
        path("M-9 24L0 44L9 24Z", "#91251c", "#ffe390", 1.8);
        badge(0, 0, 30, signe === "?" ? "#203459" : "#7e1d17");
        caption(signe, 0, 3, 41, "Fell", "#fff2c2", 0, 700);
        end();
    }
    function foreground(dist, t, aride) {
        let color = "#0c0c14";
        rect(0, 323, 1100, 42, color);
        seed = 670;
        for (let j = 0; j < 320; j++) {
            let pos = rnd() * 1450,
                x = mod(pos - dist, 1450) - 150,
                y = 323 + rnd() * 14,
                r = rnd() * 12;
            if (!aride && j % 8 === 0) {
                for (let a = 0; a < 8; a++) {
                    let h = rnd() * 24,
                        dx = (rnd() - 0.55) * 26 + sin(x * 0.004 + t) * 2;
                    path(
                        "M" +
                            x +
                            " " +
                            y +
                            "q" +
                            dx / 3 +
                            " -" +
                            h * 0.86 +
                            " " +
                            dx +
                            " -" +
                            h +
                            "l" +
                            (-dx + 2) +
                            " " +
                            h +
                            "Z",
                        color,
                    );
                }
            }
            poly(
                [
                    [x - r, y + 8],
                    [x - 3, y - r * 0.29],
                    [x + r * 0.7, y - r * 0.32],
                    [x + 2 * r, y + 9],
                ],
                color,
            );
        }
        if (aride) return;
        const xpos = mod(990 - dist * 1.6, 1540) - 170;
        for (let j of [xpos, xpos + 640, xpos - 670]) {
            local(j, 357, 0, 1.3);
            for (let i = 0; i < 20; i++) {
                local(0, 0, i * 0.16 - 1.65 + 0.08 * sin(t * 1.9 + i * 0.7), 0.4 + 0.9 * rnd());
                path("M0 0 Q-8 -31 -2 -54 Q5 -40 0 0", "#100e15");
                end();
            }
            end();
        }
    }
    function birds(t) {
        for (let j = 0; j < 7; j++) {
            let x = 1320 - mod(650 + 37 * t, 1580) + (j - 3) * 28,
                y = 132 - j * 9 + 22 * sin(j * 0.8) + 15 * cos(t * 0.54) + 6 * sin(1.7 * t + 0.3 * j);
            local(x, y, -0.15, 0.42 + 0.14 * sin(j * 6.86));
            let z = sin(t * 7 + j) * 8;
            path("M-16 " + z + " Q-6 -4 0 1 Q8 -5 16 " + z + " Q7 -1 0 6 Q-9 -1 -16 " + z, "#573236");
            end();
        }
    }
    // Les reflets restent attachés à leur étendue d’eau pendant le travelling.
    function atmosphere(id, t, dx, nuit) {
        seed = 880 + id;
        if (nuit < 1 && [3, 7, 8, 10, 11, 12].includes(id)) {
            local();
            c.globalAlpha *= 1 - nuit;
            birds(t);
            end();
        }
        const eau = { 6: 265, 7: 203, 8: 300, 11: 227, 12: 254, 13: 258, 14: 277 }[id];
        if (eau) {
            for (let j = 0; j < 90; j++) {
                let x = 1310 * rnd() - dx,
                    y = eau + rnd() * (311 - eau);
                if (id === 12 && (x + dx < 260 || x + dx > 1110)) continue;
                let f = sin(t * 3 + j * 0.99),
                    largeur = 2 + rnd() * 14;
                if (f > 0) {
                    local(x, y);
                    c.globalAlpha *= f * 0.68;
                    rect(-2, 0, largeur * f, 1.4, id === 13 ? "#78f4ff" : "#fffed8");
                    end();
                }
            }
        }
        if ([1, 3, 6, 8, 13].includes(id)) {
            for (let j = 0; j < 12; j++) {
                local(mod(j * 128 + t * (8 + j) - dx, 1610) - 240, 205 + sin(t * 0.41 + j * 72) * 42, 0, 1, 0.21);
                light(0, 0, 175, id === 13 ? "#b6b9ff31" : "#fffbe631");
                end();
            }
        }
        if (id === 14 && nuit) {
            local();
            c.globalAlpha *= nuit;
            c.globalCompositeOperation = "screen";
            for (let i = 0; i < 32; i++) {
                let x = i * 34 - dx,
                    y = 54 + 25 * sin(i * 0.36 - t * 0.64) + i * 1.7;
                local(x, y, -0.4, 0.51, 1);
                light(0, 0, 85, i < 19 ? "#35febc31" : "#648df42a");
                end();
            }
            end();
        }
    }
    function particules(id, t, dist, nuit, sol) {
        if (id === 5) return sableProche(c, t, sol, nuit);
        seed = 415 + id;
        const couleur = {
            1: "#ffdf52",
            2: "#ff8119",
            3: "#fffef2",
            6: "#cba2f9",
            7: "#e44b73",
            8: "#d7f0ff",
            10: "#ef8738",
            11: "#ffb5ce",
            12: "#abf5ff",
            13: "#67e8ff",
            14: "#ffffff",
        }[id];
        const neige = id === 14,
            petale = [6, 7, 10, 11].includes(id),
            pluie = id === 8;
        for (let i = 0; i < (neige || pluie ? 128 : 68); i++) {
            let vitesse = 0.55 + rnd(),
                p = sin(t * 0.9 + i);
            let vent = ({ 2: 55, 8: 72, 14: 32 }[id] || 19) * vitesse;
            let x = mod(1200 * rnd() - dist * 0.29 - vent * t + 11 * p, 1200) - 50;
            let chute =
                { 1: -6, 2: -49, 3: 9, 6: 16, 7: 29, 8: 312, 10: 22, 11: 23, 12: -14, 13: -9, 14: 47 }[id] *
                vitesse;
            let y = mod(420 * rnd() + t * chute + 8 * cos(t + i), 420) - 38;
            if (id === 12) y = 241 + mod(y, 90);
            let a = 0.48 + 0.37 * sin(i * 8 + t * 2.1),
                sz = 0.48 + rnd() * 1.45;
            local(x, y);
            c.globalAlpha *= a;
            if (pluie) {
                line([[0, 0], [3, -13]], couleur, 0.8);
                end();
                continue;
            }
            if (petale && i % 2) {
                c.rotate(t * 1.8 + 5 * i);
                c.scale(1, 0.7 + p * 0.46);
                path("M-5 0Q0 -5 6 0Q0 3 -5 0", couleur);
            } else {
                if (i % 4 === 0 || id === 2) light(0, 0, sz * 5, couleur + "bc");
                circ(0, 0, sz, i % 2 ? couleur : "#fff7db");
            }
            end();
        }
    }
    function paysage(couche, alpha, route, t) {
        if (!couche || !alpha) return 0;
        local();
        c.globalAlpha *= alpha;
        const { image, imageNuit, id } = couche;
        const secondes = (route - couche.depart) / VITESSE_ROUTE;
        const { dx, nuit } = cycleLumiere(imageNuit ? secondes : Math.min(secondes, DUREE_PANORAMIQUE));
        // Tenir le cratère, les sommets, les astres et les aurores dans le champ.
        const haut = { 1: 6, 2: 12, 3: 24, 5: 14, 7: 11, 8: 13, 10: 15, 11: 40, 12: 34, 13: 22, 14: 8 }[id] ?? 73;
        if (nuit < 1) c.drawImage(image, -dx, -haut, 1310, 434);
        if (nuit > 0) {
            local();
            c.globalAlpha *= nuit;
            c.drawImage(imageNuit, -dx, -haut, 1310, 434);
            light(550, 265, 360, "#abcdff36");
            end();
        }
        milieu(c, id, t, nuit, dx, haut);
        atmosphere(id, t, dx, nuit);
        end();
        return nuit;
    }
    function cadre() {
        for (let [b, w, f] of [
            [-8, 2, "#b68444"],
            [-5, 4, brass()],
            [-2, 2, "#3b1b10"],
            [0, 2, brass()],
            [6, 1, "#d7ad71ad"],
        ])
            path(cut(b, b, W - 2 * b, H - 2 * b, 18), null, f, w);
        for (let [i, x, y] of [
            [0, 0, 0],
            [1, W, 0],
            [2, W, H],
            [3, 0, H],
        ])
            corner(x, y, i);
        for (let x of [1, W - 1]) {
            for (let y of [114, 292, 463]) {
                diamond(x, y, 6, "#522b14", "#e5ab60", 1);
                circ(x, y, 2, "#ffe68b");
            }
        }
        for (let sign of [1, -1]) {
            local(550, H, 0, sign, 1);
            path("M0 9L40 9L80 2L22 -3L0 -13Z", "#1b1314", "#bf8e4d", 1.8);
            for (let k = 0; k < 4; k++) diamond(23 + k * 11, 2, 4 - k * 0.65, "#d2a05d");
            end();
        }
        diamond(550, H, 14, "#5b3016", "#f7d68c", 1.4);
        diamond(550, H, 8, "#932e1f", "#e7b464", 1.4);
        crest();
    }
    function panneau(info, t, part, survol) {
        rect(0, 346, W, 240, vert(346, 585, "#0c0b13", "#151622", "#100e17", "#07060a"));
        light(550, 446, 390, "#9267451a");
        rail(part, t, info);
        const { signe, titre, sousTitre, jour, total } = info;
        const accroche = signe === "!" ? "Lieu en vue" : "Jour " + jour + " sur " + total;
        filigree(423, accroche.length > 13 ? 151 : 123);
        caption(accroche, 550, 424, 18, "Imperial", "#ebbc70", 3.3, 650, 275);
        const y = info.boutons.length ? 474 : 481;
        c.shadowColor = "#040304";
        c.shadowBlur = 8;
        caption(
            titre,
            550,
            y,
            Math.min(49, 1680 / Math.max(1, titre.length)),
            "Fell",
            vert(y - 25, y + 21, "#fffada", "#ffedc1", "#e1b573"),
            0,
            400,
            792,
        );
        c.shadowBlur = 0;
        if (!info.boutons.length) caption(sousTitre, 550, 532, 24, "Ital", "#e5d4bd", 0, 400, 899);
        for (let b of info.boutons) {
            local();
            if (b.inactif) c.globalAlpha *= 0.67;
            button(b.x, 532, b.w, b.nom, b.principal ? "go" : "pass", survol === b.action && !b.inactif ? 1 : 0, 0);
            end();
        }
    }
    return ({ info, t, route, vitesse, part, avant, actuel, fondu, bulle, survol }) => {
        c.clearRect(0, 0, 1152, 680);
        local(26, 64);
        c.lineJoin = "round";
        c.lineCap = "round";
        path(cut(-9, -9, W + 18, H + 18, 24), "#1c1513", "#2a1b10", 4);
        local();
        c.clip(new Path2D(cut(0, 0, W, H, 16)));
        rect(0, 0, W, 365, vert(0, 325, "#33243c", "#ed9e6d", "#f3d9b2"));
        const nuitAvant = paysage(avant, 1, route, t);
        const nuit = paysage(actuel, fondu, route, t);
        const id = actuel?.id || info.region;
        // La longueur d'une foulée au sol est indépendante de la durée du trajet.
        const avance = Math.min(route * 0.32, info.studio ? 130 : part * 257),
            distance = route - avance,
            groupe = 236 + avance;
        for (let i = 0; i < 3; i++)
            traveler(i, groupe + 151 * i, 325, [0.91, 0.86, 1.025][i], route, vitesse, t, bulle);
        foreground(distance, t, [2, 5, 14].includes(id));
        rect(0, 0, W, 360, vert(303, 348, "#0c0b1300", "#0c0b13ca", "#0c0b13"));
        if (avant && fondu < 1) {
            local();
            c.globalAlpha *= 1 - fondu;
            particules(avant.id, t, route, nuitAvant, distance);
            end();
        }
        local();
        c.globalAlpha *= fondu;
        particules(id, t, route, nuit, distance);
        end();
        if (info.signe) marker(groupe + 307, 111, t, bulle, info.signe);
        panneau(info, t, part, survol);
        end();
        cadre();
        end();
    };
}
