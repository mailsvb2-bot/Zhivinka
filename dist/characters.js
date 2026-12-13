// Look for two small, separate dark features at similar heights in the top of a cutout.
export function eyes(pixels, w, h) {
    if (w < 30 || h < 30)
        return [];
    const mask = new Uint8Array(w * h), blobs = [];
    for (let y = 1; y < h * .62; y++)
        for (let x = 1; x < w - 1; x++) {
            const i = y * w + x, p = 4 * i;
            if (pixels[p + 3] > 160 && pixels[p] + 2 * pixels[p + 1] + pixels[p + 2] < 410)
                mask[i] = 1;
        }
    const queue = new Int32Array(mask.length);
    for (let i = 0; i < mask.length; i++)
        if (mask[i]) {
            queue[0] = i;
            mask[i] = 0;
            let n = 1, l = w, r = 0, t = h, b = 0;
            for (let j = 0; j < n; j++) {
                const v = queue[j], x = v % w, y = Math.floor(v / w);
                l = Math.min(l, x);
                r = Math.max(r, x);
                t = Math.min(t, y);
                b = Math.max(b, y);
                for (const q of [v - 1, v + 1, v - w, v + w])
                    if (mask[q]) {
                        mask[q] = 0;
                        queue[n++] = q;
                    }
            }
            const a = r - l + 1, d = b - t + 1;
            if (n >= 4 && n >= a * d * .32 && t > h * .06 && a / w < .21 && d / h < .19 && a / d > .32 && a / d < 2.1 && a / w > .018)
                blobs.push({ x: (l + r) / 2, y: (t + b) / 2, a, d, n });
        }
    let best = [], value = 0;
    for (const a of blobs.slice(0, 60))
        for (const b of blobs.slice(0, 60)) {
            if (a.x > w * .49 || b.x < w * .51 || b.x - a.x < w * .13 || b.x - a.x > w * .72)
                continue;
            if (Math.abs(a.y - b.y) > Math.max(a.d, b.d) * .65 || Math.abs(a.x + b.x - w) > w * .19)
                continue;
            const k = Math.min(a.n, b.n) / Math.max(a.n, b.n);
            if (k > .44 && k * a.n > value) {
                best = [a, b];
                value = k * a.n;
            }
        }
    return best;
}
export function blink(pixels, W, H, pad, pair, t) {
    const phase = (t + 1.6) % 3.8;
    if (!pair.length || phase > .21)
        return;
    const strength = Math.sin(Math.PI * phase / .21);
    for (const eye of pair) {
        const x = Math.round(eye.x) + pad, y = Math.round(eye.y) + pad;
        const rx = Math.ceil(eye.a * .65), ry = Math.ceil(eye.d * .62);
        if (x - rx < 0 || x + rx >= W || y - ry < 1 || y + ry >= H - 1)
            continue;
        const gap = Math.max(1, Math.round((1 - strength) * ry));
        for (let u = -rx; u <= rx; u++)
            for (let v = gap; v <= ry; v++) {
                const p = y * W + x + u;
                pixels[p - v * W] = pixels[p - (ry + 1) * W];
                pixels[p + v * W] = pixels[p + (ry + 1) * W];
            }
    }
}
export function differentFrame(data, previous, w, h) {
    let light = 0, sx = 0, sy = 0, n = 0;
    for (let i = 0; i < w * h; i++) {
        const j = i * 4;
        light += (data[j] + 2 * data[j + 1] + data[j + 2]) / 4;
        if (previous && Math.abs(data[j + 1] - previous[j + 1]) > 38) {
            sx += i % w;
            sy += Math.floor(i / w);
            n++;
        }
    }
    const fraction = n / (w * h);
    return { dark: light / (w * h) < 12, spot: fraction > .034 && fraction < .34 ? [sx / n / w, sy / n / h] : null };
}
// Grow only into transparent pixels. The next frame rewrites the grid.
export function halo(pixels, w, h) {
    for (let y = 4; y < h - 4; y++)
        for (let x = 4; x < w - 4; x++) {
            const i = y * w + x;
            if (pixels[i] >>> 24)
                continue;
            if ((pixels[i - 4] >>> 24) > 170 || (pixels[i + 4] >>> 24) > 170 ||
                (pixels[i - 4 * w] >>> 24) > 170 || (pixels[i + 4 * w] >>> 24) > 170 ||
                (pixels[i - 2] >>> 24) > 170 || (pixels[i + 2] >>> 24) > 170 ||
                (pixels[i - 2 * w] >>> 24) > 170 || (pixels[i + 2 * w] >>> 24) > 170)
                pixels[i] = 0x9fffffff;
        }
}
