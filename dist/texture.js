// Fit a small local texture classifier to this frame only. The seeds are
// anonymous patches near the tap (or centre) and the outside rim. No spatial
// coordinates enter the model, so a blank picture cannot learn a centre blob.
export function textureMask(rgb, w, h, focus) {
    const side = Math.min(w, h);
    if (side < 48)
        return null;
    const n = w * h, r = side < 105 ? 2 : 3, margin = r + 3;
    const cx = Math.floor(w * (focus?.[0] ?? .5)), cy = Math.floor(h * (focus?.[1] ?? .5));
    const radius = Math.max(3, Math.floor(side * .056));
    if (Math.min(cx, w - cx, cy, h - cy) < radius + margin + 1)
        return null;
    const luma = new Float32Array(n);
    for (let i = 0; i < n; i++)
        luma[i] = (rgb[i * 3] + 2 * rgb[i * 3 + 1] + rgb[i * 3 + 2]) / 4;
    // Mean absolute differences in two directions at three scales. Integral
    // images keep the work bounded even for a patterned 330x330 preview.
    const features = [], sum = new Float64Array(n), k = 2 * r + 1;
    for (const delta of [1, w, 2, 2 * w, 3, 3 * w]) {
        const f = new Float32Array(n);
        features.push(f);
        for (let y = 1; y < h; y++) {
            let row = 0;
            for (let x = 1; x < w; x++) {
                const i = y * w + x;
                if (x >= 3 && y >= 3)
                    row += Math.abs(luma[i] - luma[i - delta]);
                sum[i] = sum[i - w] + row;
            }
        }
        for (let y = margin; y < h - margin; y++)
            for (let x = margin; x < w - margin; x++) {
                const i = y * w + x, p = i + r * w + r;
                const mean = (sum[p] - sum[p - k] - sum[p - k * w] + sum[p - k * w - k]) / (k * k);
                f[i] = Math.log1p(Math.max(0, mean));
            }
    }
    const pos = [], neg = [];
    for (let a = 0; a < 8; a++)
        for (let b = 0; b < 8; b++) {
            const u = a / 7, v = b / 7;
            pos.push((cy + Math.round((u * 2 - 1) * radius)) * w + cx + Math.round((v * 2 - 1) * radius));
            const offset = margin + Math.floor(a / 4) * Math.max(1, Math.floor(side * .027));
            const x = Math.round(margin + v * (w - 2 * margin - 1)), y = Math.round(margin + v * (h - 2 * margin - 1));
            neg.push([offset * w + x, (h - offset - 1) * w + x, y * w + offset, y * w + w - 1 - offset][a % 4]);
        }
    let separation = 0;
    for (const f of features) {
        const average = (samples) => samples.reduce((s, i) => s + f[i], 0) / samples.length;
        const a = average(pos), b = average(neg), mid = (a + b) / 2;
        const spread = Math.sqrt([...pos, ...neg].reduce((s, i) => s + (f[i] - mid) ** 2, 0) / 128);
        separation += ((a - b) / Math.max(spread, .32)) ** 2;
        for (let i = 0; i < n; i++)
            f[i] = Math.max(-3, Math.min(3, (f[i] - mid) / Math.max(.22, spread)));
    }
    if (separation < 4)
        return null;
    // Six inputs, four tanh units and one logit. Fixed initialisation and a
    // bounded fitting pass give identical decisions on repeat frames.
    const weights = Float64Array.from({ length: 28 }, (_, i) => Math.sin(i * 37 + 7) * .23);
    const output = Float64Array.of(.25, -.28, .19, -.22);
    const hidden = new Float64Array(4);
    let bias = 0;
    function predict(i) {
        let z = bias;
        for (let j = 0; j < 4; j++) {
            const o = j * 7;
            let s = weights[o + 6];
            for (let d = 0; d < 6; d++)
                s += weights[o + d] * features[d][i];
            hidden[j] = Math.tanh(s);
            z += output[j] * hidden[j];
        }
        return z;
    }
    function fit(i, target) {
        const delta = .038 * (target - 1 / (1 + Math.exp(-predict(i))));
        bias += delta;
        for (let j = 0; j < 4; j++) {
            const o = j * 7, s = hidden[j], back = delta * output[j] * (1 - s * s);
            output[j] += delta * s;
            for (let d = 0; d < 6; d++)
                weights[o + d] += back * features[d][i];
            weights[o + 6] += back;
        }
    }
    for (let pass = 0; pass < 12; pass++)
        for (let i = 0; i < 64; i++) {
            if (i % 4 === 1)
                continue;
            fit(pos[i], 1);
            fit(neg[i], 0);
        }
    let valid = 0;
    for (let i = 1; i < 64; i += 4)
        valid += Number(predict(pos[i]) > 1 && predict(neg[i]) < -1);
    if (valid < 14)
        return null;
    const mask = new Uint8Array(n);
    let rim = 0, total = 0;
    for (let y = margin; y < h - margin; y++)
        for (let x = margin; x < w - margin; x++) {
            const i = y * w + x;
            if (predict(i) <= .3)
                continue;
            mask[i] = 1;
            total++;
            if (x === margin || y === margin || x === w - margin - 1 || y === h - margin - 1)
                rim++;
        }
    if (total < n * .03 || total > n * .68 || rim > (w + h) * .08)
        return null;
    return mask;
}
