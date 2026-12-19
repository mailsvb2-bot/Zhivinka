import { model } from './model.js';
// Pool alpha coverage, discarding the white paper inside photographed outlines.
// The model only sees a normalised 16×16 shape and its aspect ratio.
function describe({ pixels, width: w, height: h, toy, strokes }) {
    if (!pixels || w < 8 || h < 8 || pixels.length !== 4 * w * h)
        return null;
    let l = w, r = -1, t = h, b = -1;
    const mask = new Uint8Array(w * h);
    for (let i = 0; i < mask.length; i++) {
        const p = 4 * i;
        if (pixels[p + 3] < 100)
            continue;
        if (!toy) {
            if (strokes?.length === mask.length) {
                if (!strokes[i])
                    continue;
            }
            else if (Math.min(pixels[p], pixels[p + 1], pixels[p + 2]) > 218)
                continue;
        }
        mask[i] = 1;
        const x = i % w, y = Math.floor(i / w);
        if (x < l)
            l = x;
        if (x > r)
            r = x;
        if (y < t)
            t = y;
        if (y > b)
            b = y;
    }
    const W = r - l + 1, H = b - t + 1;
    if (W < 7 || H < 7)
        return null;
    const grid = [];
    for (let v = 0; v < 16; v++)
        for (let u = 0; u < 16; u++) {
            const x0 = l + Math.floor(u * W / 16), x1 = l + Math.ceil((u + 1) * W / 16);
            const y0 = t + Math.floor(v * H / 16), y1 = t + Math.ceil((v + 1) * H / 16);
            let sum = 0;
            for (let y = y0; y < y1; y++)
                for (let x = x0; x < x1; x++)
                    sum += mask[y * w + x];
            grid.push(sum / ((x1 - x0) * (y1 - y0)));
        }
    const peak = Math.max(.12, grid.slice().sort((a, b) => b - a).slice(0, 16).reduce((a, b) => a + b, 0) / 16);
    return [...grid.map(n => Math.min(1, n / peak)), Math.max(-3.2, Math.min(3.2, 2 * Math.log(W / H)))];
}
// Signed int8 weights in PyTorch OIHW order. Dequantise once, not on every frame.
const layers = model.layers.map(({ scale, weights, bias }) => {
    const signed = new Int8Array(Uint8Array.from(atob(weights), c => c.charCodeAt(0)).buffer);
    return { weight: Float32Array.from(signed, n => n * scale), bias };
});
function convolve(x, side, index) {
    const { weight, bias } = layers[index], size = side ** 2, channels = x.length / size;
    const next = side / 2, out = new Float32Array(next * next * bias.length);
    for (let o = 0; o < bias.length; o++)
        for (let y = 0; y < side; y++)
            for (let u = 0; u < side; u++) {
                let sum = bias[o];
                for (let c = 0; c < channels; c++) {
                    const base = (o * channels + c) * 9;
                    for (let j = Math.max(-1, -y); j <= Math.min(1, side - y - 1); j++) {
                        const p = c * size + (y + j) * side + u, k = base + (j + 1) * 3 + 1;
                        if (u > 0)
                            sum += weight[k - 1] * x[p - 1];
                        sum += weight[k] * x[p];
                        if (u + 1 < side)
                            sum += weight[k + 1] * x[p + 1];
                    }
                }
                const a = (o * next + (y >> 1)) * next + (u >> 1);
                if (sum > out[a])
                    out[a] = sum; // fused ReLU + max pool
            }
    return out;
}
function linear(x, index) {
    const { weight, bias } = layers[index];
    return bias.map((b, k) => {
        let n = b;
        for (let j = 0; j < x.length; j++)
            n += weight[k * x.length + j] * x[j];
        return index === 3 ? Math.max(0, n) : n;
    });
}
export function predict(input) {
    const a = convolve(input.slice(0, 256), 16, 0), b = convolve(a, 8, 1), c = convolve(b, 4, 2);
    const logits = linear(linear([...c, input[256]], 3), 4);
    const max = Math.max(...logits), score = 1 / logits.reduce((s, n) => s + Math.exp(n - max), 0);
    return { role: model.roles[logits.indexOf(max)], score };
}
const key = 'zhivinka.shapes.v1';
function distance(a, b) {
    let err = 0;
    for (let i = 0; i < a.length; i++)
        err += (a[i] - b[i]) ** 2;
    return err / 256;
}
// One entry per near-identical example. Only a deliberate confirmation
// with opt-in writes anything. Older examples expire when the limit is reached.
export function checkExamples(input) {
    if (!Array.isArray(input) || input.length > 32)
        throw Error('examples');
    return input.map(({ role, toy, grid, style }) => {
        if (!model.roles.includes(role) || typeof toy !== 'boolean' ||
            (style !== undefined && !['walk', 'fly', 'drive', 'swim'].includes(style)) ||
            !Array.isArray(grid) || grid.length !== 257 ||
            !grid.every((n, i) => Number.isFinite(n) && (i === 256 ? Math.abs(n) <= 3.21 : n >= 0 && n <= 1)))
            throw Error('example');
        return { role, toy, grid, style };
    });
}
export function recognizer(storage = () => window.localStorage) {
    function read() {
        try {
            const data = JSON.parse(storage().getItem(key) || '[]');
            if (!Array.isArray(data))
                return [];
            return data.slice(-32).filter(row => model.roles.includes(row?.role) && Array.isArray(row.grid) &&
                row.grid.length === 257 && row.grid.every(Number.isFinite) &&
                (row.style === undefined || ['drive', 'swim', 'fly', 'walk'].includes(row.style)));
        }
        catch {
            return [];
        }
    }
    return {
        get count() { return read().length; },
        examples() { return read().map(({ role, style, toy, grid }) => ({ role, style, toy: !!toy, grid })); },
        merge(examples) {
            if (!examples.length)
                return true;
            const rows = read();
            let full = false, added = false;
            for (const row of checkExamples(examples)) {
                if (rows.some(r => !!r.toy === row.toy && distance(r.grid, row.grid) <= .008))
                    continue;
                if (rows.length === 32) {
                    full = true;
                    continue;
                }
                rows.push(row);
                added = true;
            }
            try {
                if (added)
                    storage().setItem(key, JSON.stringify(rows));
                return !full;
            }
            catch {
                return false;
            }
        },
        clear() { try {
            storage().removeItem(key);
            return true;
        }
        catch {
            return false;
        } },
        learn(sample, role, style) {
            const grid = sample.grid;
            if (!grid || !model.roles.includes(role))
                return false;
            const rows = read().filter(row => !!row.toy !== !!sample.toy || distance(row.grid, grid) > .008);
            rows.push({ role, style, toy: !!sample.toy, grid: grid.map(n => Math.round(n * 31) / 31) });
            try {
                storage().setItem(key, JSON.stringify(rows.slice(-32)));
                return true;
            }
            catch {
                return false;
            }
        },
        guess(item) {
            const grid = describe(item);
            if (!grid)
                return { role: null, grid };
            let best = .032, match;
            for (const row of read()) {
                if (!!row.toy !== !!item.toy)
                    continue;
                const delta = distance(row.grid, grid);
                if (delta <= best) {
                    match = row;
                    best = delta;
                }
            }
            if (match)
                return { role: match.role, personal: true, style: match.style, toy: item.toy, grid };
            // Photographic toy silhouettes and lines are outside the training set.
            if (item.toy || Math.abs(grid[256]) > 2.65)
                return { role: null, toy: item.toy, grid };
            const { role, score } = predict(grid);
            return { role: score >= .86 && role !== 'friend' ? role : null, grid };
        }
    };
}
export function defaultMotion(role, personal = false) {
    if (role === 'car')
        return 'drive';
    if (role === 'fish')
        return 'swim';
    if (role === 'plane' || role === 'butterfly')
        return 'fly';
    if (personal && role && ['heart', 'sunny', 'storm', 'balloon'].includes(role))
        return 'fly';
    return 'walk';
}
