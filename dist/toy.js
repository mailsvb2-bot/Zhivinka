import { textureMask } from './texture.js';
import { expandMask } from './pixels.js';
// Foreground extraction for a photographed, centred physical object.
// Compare against colours around the image boundary, independently of
// the brightness of paper. Keep the largest central connected silhouette.
import { clamp, restore } from './paper.js';
const { min, max, ceil, floor, round, abs, hypot } = Math;
function smallPhoto({ width: W, height: H, data }) {
    const step = max(1, ceil(max(W, H) / 330)), w = ceil(W / step), h = ceil(H / step);
    const rgb = new Uint8ClampedArray(w * h * 3);
    for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++) {
            let count = 0, r = 0, g = 0, b = 0;
            for (let v = y * step; v < min(H, (y + 1) * step); v++)
                for (let u = x * step; u < min(W, (x + 1) * step); u++) {
                    const i = (v * W + u) * 4;
                    r += data[i];
                    g += data[i + 1];
                    b += data[i + 2];
                    count++;
                }
            const p = (y * w + x) * 3;
            rgb[p] = r / count;
            rgb[p + 1] = g / count;
            rgb[p + 2] = b / count;
        }
    return { rgb, w, h, step };
}
// Shadows can lower the brightness of the whole subject. Penalise colour
// shifts more strongly than uniform darkening.
function difference(r, g, b) {
    const light = (r + g * 2 + b) * .25;
    return abs(light) * .67 + (max(r, g, b) - min(r, g, b)) * .85;
}
function foreground({ rgb, w, h }) {
    const n = w * h, edges = [], palette = [];
    const rim = max(1, round(min(w, h) * .039));
    for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++) {
            if (x >= rim && y >= rim && x < w - rim && y < h - rim)
                continue;
            const i = 3 * (y * w + x), r = rgb[i], g = rgb[i + 1], b = rgb[i + 2];
            let best = null, low = 18;
            edges.push(i);
            for (const c of palette) {
                const d = difference(r - c.r, g - c.g, b - c.b);
                if (d < low) {
                    best = c;
                    low = d;
                }
            }
            if (!best) {
                if (palette.length < 66)
                    palette.push({ r, g, b, count: 1 });
                continue;
            }
            const k = 1 / (++best.count);
            best.r += (r - best.r) * k;
            best.g += (g - best.g) * k;
            best.b += (b - best.b) * k;
        }
    const main = palette.sort((a, b) => b.count - a.count).slice(0, 14).filter((c, i) => !i || c.count >= edges.length * .008);
    const values = new Float32Array(n);
    for (let i = 0; i < n; i++) {
        const r = rgb[i * 3], g = rgb[i * 3 + 1], b = rgb[i * 3 + 2];
        let least = 512;
        for (const c of main)
            least = min(least, difference(r - c.r, g - c.g, b - c.b));
        values[i] = least;
    }
    const levels = edges.map(i => values[i / 3]).sort((a, b) => a - b);
    const threshold = clamp(levels[floor(.93 * levels.length)] * 1.6 + 7, 17, 48);
    const out = new Uint8Array(n);
    for (let y = 1; y < h - 1; y++)
        for (let x = 1; x < w - 1; x++) {
            const pos = y * w + x;
            let hits = 0;
            for (let v = -1; v <= 1; v++)
                for (let u = -1; u <= 1; u++)
                    hits += Number(values[pos + v * w + u] > threshold);
            out[pos] = Number(hits >= 5);
        }
    return out;
}
function central(mask, w, h, focus) {
    const n = w * h, q = new Int32Array(n);
    const label = new Int32Array(n);
    let length = 0, id = 0, chosen = 0, best = 0;
    function add(i) {
        if (!mask[i] || label[i])
            return;
        q[length++] = i;
        label[i] = id;
    }
    for (let i = 0; i < n; i++) {
        if (!mask[i] || label[i])
            continue;
        let sx = 0, sy = 0, rim = 0;
        length = 0;
        id++;
        add(i);
        for (let k = 0; k < length; k++) {
            const p = q[k], x = p % w, y = floor(p / w);
            sx += x;
            sy += y;
            if (x < 3 || x > w - 4 || y < 3 || y > h - 4)
                rim++;
            add(p - 1);
            add(p + 1);
            add(p - w);
            add(p + w);
            add(p - w - 1);
            add(p - w + 1);
            add(p + w + 1);
            add(p + w - 1);
        }
        if (length < n * .009 || length > n * .88 || rim > (w + h) * .29)
            continue;
        const dist = hypot(sx / length / w - (focus?.[0] ?? .5), sy / length / h - (focus?.[1] ?? .5));
        if (focus) {
            const x = clamp(floor(focus[0] * w), 0, w - 1), y = clamp(floor(focus[1] * h), 0, h - 1);
            if (label[y * w + x] !== id)
                continue;
        }
        const score = length / (1 + dist * dist * 24) / (1 + rim * .055);
        if (score > best) {
            best = score;
            chosen = id;
        }
    }
    if (!chosen)
        return null;
    // Exterior flood fill retains white patches, eyes and highlights,
    // even when a part of the toy has the exact colour of the wall.
    const exterior = new Uint8Array(n);
    length = 0;
    function visit(i) {
        if (label[i] === chosen || exterior[i])
            return;
        exterior[i] = 1;
        q[length++] = i;
    }
    visit(0);
    for (let k = 0; k < length; k++) {
        const p = q[k], x = p % w;
        if (x)
            visit(p - 1);
        if (x < w - 1)
            visit(p + 1);
        if (p >= w)
            visit(p - w);
        if (p < n - w)
            visit(p + w);
    }
    if (length < n * .1)
        return null;
    for (let i = 0; i < n; i++)
        mask[i] = 1 - exterior[i];
    return mask;
}
// A pale plush and the wall can share the same palette. Look for an
// enclosing contour across local changes in colour, even on a light gradient.
// Compare averaged strips to suppress camera grain and isolated pixels.
function contrasts({ rgb, w, h }) {
    const edge = new Float32Array(w * h);
    const gap = (p, d, s) => rgb[p + d - s] + rgb[p + d] + rgb[p + d + s] - rgb[p - d - s] - rgb[p - d] - rgb[p - d + s];
    function strength(i, d, s) {
        const p = i * 3;
        return difference(gap(p, d, s), gap(p + 1, d, s), gap(p + 2, d, s)) / 3;
    }
    for (let y = 1; y < h - 1; y++)
        for (let x = 1; x < w - 1; x++) {
            const i = y * w + x;
            edge[i] = max(strength(i, 3, 3 * w), strength(i, 3 * w, 3));
        }
    return edge;
}
function enclosed(edge, w, h, threshold, bridge) {
    const n = w * h, out = new Uint8Array(n), q = new Int32Array(n);
    let size = 0;
    function reach(i) {
        if (out[i] || edge[i] >= threshold)
            return;
        // Join one-pixel breaks in weak or downsampled contours, but never
        // seal the outermost frame used to seed the background.
        if (bridge && i > w && i < n - w && i % w > 0 && i % w < w - 1 &&
            max(edge[i - 1], edge[i + 1], edge[i - w], edge[i + w]) >= threshold)
            return;
        out[i] = 1;
        q[size++] = i;
    }
    reach(0);
    for (let j = 0; j < size; j++) {
        const i = q[j], x = i % w;
        if (x)
            reach(i - 1);
        if (x < w - 1)
            reach(i + 1);
        if (i >= w)
            reach(i - w);
        if (i < n - w)
            reach(i + w);
    }
    // Suppress open lines, frame edges and scattered texture. Reject busy
    // backgrounds where the exterior flood could not leave the image rim.
    if (size < n * .12)
        return null;
    const mask = new Uint8Array(n);
    for (let i = w + 1; i < n - w - 1; i++) {
        if (!out[i] && !out[i - 1] && !out[i + 1] && !out[i - w] && !out[i + w])
            mask[i] = 1;
    }
    return mask;
}
function silhouette(small, focus = null, refine = false) {
    const { w, h } = small, n = w * h;
    let best = central(foreground(small), w, h, focus);
    const area = (m) => m ? m.reduce((a, b) => a + b, 0) : 0;
    let count = area(best);
    if (!refine && count >= n * .065)
        return best;
    const edge = contrasts(small);
    for (const level of refine ? [24, 13, 7, 4] : [18, 7]) {
        const shape = enclosed(edge, w, h, level, level <= 7);
        if (!shape)
            continue;
        const candidate = central(shape, w, h, focus), size = area(candidate);
        if (!candidate || size < max(n * .014, count * 1.35) || size > n * .78)
            continue;
        // Do not exchange an existing toy for an unrelated patch elsewhere.
        if (best) {
            let overlap = 0;
            for (let i = 0; i < n; i++)
                if (best[i] && candidate[i])
                    overlap++;
            if (overlap < count * .72)
                continue;
        }
        best = candidate;
        count = size;
        if (count >= n * .065)
            break;
    }
    // A repeated fabric pattern can enclose a large patch of background
    // while missing the very point in the viewfinder we are selecting.
    const missedCentre = !focus && best && !best[floor(h / 2) * w + floor(w / 2)];
    if (count < n * .06 || missedCentre) {
        const rough = textureMask(small.rgb, w, h, focus);
        if (rough) {
            const texture = central(rough, w, h, focus || [.5, .5]);
            if (texture && area(texture) > Math.max(missedCentre ? 0 : count * 1.35, n * .035))
                return texture;
        }
    }
    return best;
}
export function steadyToy(rgba, last) {
    let variation = 0, total = 0;
    for (let i = 0; i < rgba.length; i += 4) {
        total += rgba[i] + 2 * rgba[i + 1] + rgba[i + 2];
        if (last)
            variation += abs(rgba[i] - last[i]) + 2 * abs(rgba[i + 1] - last[i + 1]) + abs(rgba[i + 2] - last[i + 2]);
    }
    if (total / rgba.length < 26)
        return 'dark';
    if (!last || variation / rgba.length > 6.2)
        return 'moving';
    const low = smallPhoto({ width: 64, height: 64, data: rgba });
    return silhouette(low) ? 'steady' : 'aim';
}
export function toyMask(photo, focus = null, refine = false) {
    const { width: W, height: H } = photo;
    const small = smallPhoto(photo), { step } = small;
    const m = silhouette(small, focus, refine);
    if (!m)
        return null;
    return expandMask(m, W, H, step);
}
// Scanline fill with automatic closure, also works on patterned backgrounds
// where the foreground colour is indistinguishable from the furniture.
export function outlineMask(w, h, points) {
    if (points.length < 3)
        return null;
    const mask = new Uint8ClampedArray(w * h);
    let area = 0;
    for (let y = 0; y < h; y++) {
        const xs = [], v = y + .5;
        let prev = points[points.length - 1];
        for (const p of points) {
            if ((prev[1] > v) !== (p[1] > v))
                xs.push(prev[0] + (p[0] - prev[0]) * (v - prev[1]) / (p[1] - prev[1]));
            prev = p;
        }
        xs.sort((a, b) => a - b);
        for (let i = 1; i < xs.length; i += 2) {
            const a = clamp(round(xs[i - 1]), 0, w), b = clamp(round(xs[i]), 0, w);
            mask.fill(255, y * w + a, y * w + b);
            area += b - a;
        }
    }
    return area >= max(36, w * h * .001) && area < w * h * .978 ? mask : null;
}
export function toyDrawing(photo, alpha = toyMask(photo)) {
    if (!alpha)
        return null;
    const { width: W, height: H, data } = photo;
    let l = W, r = 0, t = H, b = 0;
    for (let y = 0; y < H; y++)
        for (let x = 0; x < W; x++) {
            if (!alpha[y * W + x])
                continue;
            l = min(x, l);
            r = max(x, r);
            t = min(y, t);
            b = max(y, b);
        }
    const width = r - l + 1, height = b - t + 1;
    if (min(width, height) < 6)
        return null;
    const pixels = new Uint8ClampedArray(width * height * 4), background = data.slice();
    for (let y = t; y <= b; y++)
        for (let x = l; x <= r; x++) {
            const i = y * W + x, j = ((y - t) * width + x - l) * 4;
            if (!alpha[i])
                continue;
            pixels[j] = data[i * 4];
            pixels[j + 1] = data[i * 4 + 1];
            pixels[j + 2] = data[i * 4 + 2];
            pixels[j + 3] = alpha[i];
            for (let oy = -1; oy <= 1; oy++)
                for (let ox = -1; ox <= 1; ox++) {
                    if (x + ox >= 0 && x + ox < W && y + oy >= 0 && y + oy < H)
                        background[(i + oy * W + ox) * 4 + 3] = 0;
                }
        }
    restore(background, W, H);
    return { photo, background, items: [{ x: l, y: t, width, height, pixels, toy: true }], hidden: new Set(), toy: true };
}
