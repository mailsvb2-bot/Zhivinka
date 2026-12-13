import { bytes } from './engine-bytes.js';
// One instance per document. No URL, fetch or asynchronous start-up race.
// Browsers forbidding Wasm retain the reference implementation.
function load() {
    try {
        const binary = Uint8Array.from(atob(bytes), c => c.charCodeAt(0));
        const instance = new WebAssembly.Instance(new WebAssembly.Module(binary));
        return instance.exports;
    }
    catch {
        return null;
    }
}
const engine = load();
export const pixelBackend = engine ? 'wasm' : 'portable';
function scratch(words) {
    if (!engine)
        return null;
    const start = engine.reserve(words);
    return start ? new Uint32Array(engine.memory.buffer, start, words) : null;
}
export function warp(source, w, h, X, Y, nx, ny, step, buffer, portable = false) {
    const W = nx * step;
    if (source.length !== w * h || X.length !== (nx + 1) * (ny + 1) || X.length !== Y.length || buffer.length !== W * ny * step)
        throw Error('Invalid mesh');
    if (!portable && engine) {
        const offset = source.length + 2 * X.length;
        const block = scratch(offset + buffer.length);
        if (block) {
            block.set(source);
            const xy = new Float32Array(block.buffer, block.byteOffset + 4 * source.length, X.length * 2);
            xy.set(X);
            xy.set(Y, X.length);
            if (engine.warp(w, h, nx, ny, step)) {
                buffer.set(block.subarray(offset));
                return;
            }
        }
    }
    for (let j = 0; j < ny; j++)
        for (let i = 0; i < nx; i++) {
            const a = j * (nx + 1) + i, b = a + nx + 1;
            for (let dy = 0; dy < step; dy++) {
                const f = dy / step;
                let x = X[a] + (X[b] - X[a]) * f, y = Y[a] + (Y[b] - Y[a]) * f;
                const dx = (X[a + 1] + (X[b + 1] - X[a + 1]) * f - x) / step;
                const dv = (Y[a + 1] + (Y[b + 1] - Y[a + 1]) * f - y) / step;
                let p = (j * step + dy) * W + i * step;
                for (let k = 0; k < step; k++, p++, x += dx, y += dv) {
                    const u = Math.round(x), v = Math.round(y);
                    buffer[p] = u >= 0 && v >= 0 && u < w && v < h ? source[v * w + u] : 0;
                }
            }
        }
}
export function expandMask(m, W, H, step, portable = false) {
    const w = Math.ceil(W / step), h = Math.ceil(H / step);
    if (w < 2 || h < 2 || w * h !== m.length || step < 1)
        throw Error('Invalid mask');
    const alpha = new Uint8ClampedArray(W * H);
    if (!portable && engine) {
        const block = scratch(m.length + alpha.length);
        if (block) {
            block.set(m);
            if (engine.alpha(W, H, step)) {
                alpha.set(block.subarray(m.length));
                return alpha;
            }
        }
    }
    for (let y = 0; y < H; y++) {
        const v = Math.max(0, Math.min((y + .5) / step - .5, h - 1.001)), b = Math.floor(v), dv = v - b;
        for (let x = 0; x < W; x++) {
            const u = Math.max(0, Math.min((x + .5) / step - .5, w - 1.001)), a = Math.floor(u), du = u - a, i = b * w + a;
            alpha[y * W + x] = 255 * ((1 - dv) * ((1 - du) * m[i] + du * m[i + 1]) + dv * ((1 - du) * m[i + w] + du * m[i + w + 1]));
        }
    }
    return alpha;
}
