import { warp } from './pixels.js';
import { eyes, blink } from './characters.js';
import { pick } from './interactions.js';
const { min, max, sin, cos, PI, round, ceil } = Math;
const unit = (n) => min(1, max(0, n));
const smooth = (n) => unit(n) ** 2 * (3 - 2 * unit(n));
const tau = 2 * PI;
export function surface(w, h) {
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    return canvas;
}
// Locate the split between feet. Use a much softer deformation on a
// single continuous silhouette such as a car, balloon or a face.
export function legSplit(pixels, w, h) {
    const bottom = new Int32Array(w);
    for (let x = 0; x < w; x++) {
        for (let y = h - 1; y >= 0; y--)
            if (pixels[(y * w + x) * 4 + 3] > 100) {
                bottom[x] = y;
                break;
            }
    }
    let best = 0, pivot = .5, left = 0;
    const right = new Int32Array(w + 1);
    for (let i = w - 1; i >= 0; i--)
        right[i] = max(bottom[i], right[i + 1]);
    for (let i = 0; i < .7 * w; i++) {
        if (i > 0)
            left = max(left, bottom[i - 1]);
        if (i < round(.3 * w))
            continue;
        const gap = (min(left, right[i + 1]) - bottom[i]) / h;
        if (gap > best) {
            best = gap;
            pivot = i / w;
        }
    }
    return { pivot, amount: smooth((best - .04) / .16) };
}
// Bind the original pixels to a grid. Per vertex weights blend the head,
// sides and two feet. The inverse map avoids cracks between neighbouring cells.
export function skin(rgba, w, h, plush = false) {
    const { pivot, amount } = legSplit(rgba, w, h), pair = eyes(rgba, w, h);
    const source = new Uint32Array(rgba.buffer, rgba.byteOffset, w * h);
    const pad = ceil(max(w, h) * .15), step = 9;
    const nx = ceil((w + pad * 2) / step), ny = ceil((h + pad * 2) / step), W = nx * step, H = ny * step;
    const grid = [];
    for (let j = 0; j <= ny; j++)
        for (let i = 0; i <= nx; i++) {
            const u = i * step - pad, v = j * step - pad;
            const x = u / w, y = v / h;
            const side = smooth((Math.abs(x - .5) - .21) / .25);
            const arm = side * smooth((y - .18) / .21) * smooth((.82 - y) / .24);
            const leg = smooth((y - .64) / .33) * (.18 + .82 * amount);
            const dir = 2 * smooth(.5 + (x - pivot) * 6) - 1;
            grid.push({ u, v, arm, leg, dir, head: smooth((.5 - y) / .5), x, y });
        }
    const X = new Float32Array(grid.length), Y = X.slice();
    const buffer = new Uint32Array(W * H);
    function frame(mode, t, boost, pace = 1, clock = t, style) {
        const cycle = t * tau, dance = sin(cycle), wave = cos(cycle);
        const lift = max(0, 1 - ((t % 1 - .5) * 2.34) ** 2);
        // The soft upper edge lags behind each stride. Both paws lift on contact.
        const sway = plush ? .048 * pace * sin(cycle - .9) : 0;
        const stretch = mode === 0 ? .054 * (lift - .52) : .018 * wave;
        const stride = mode === 0 ? lift : mode === 1 ? dance : wave * .56;
        for (let i = 0; i < grid.length; i++) {
            const { x, y, u, v, head, dir, arm, leg } = grid[i];
            if (mode === 3) {
                const stride = pace * dance, up = max(0, dir * stride);
                X[i] = u + w * (.028 * stride * head + .072 * wave * pace * leg - .034 * wave * pace * arm);
                Y[i] = v + h * (.098 * up * leg + .063 * stride * arm * dir + boost * .075 * arm);
                if (style === 'swim')
                    X[i] += w * .067 * sin(clock * 6 + 5 * y) * (.36 + y * .64);
                if (style === 'fly')
                    Y[i] += h * arm * .096 * sin(clock * 10);
                if (style === 'drive') {
                    X[i] = u;
                    Y[i] = v;
                }
                if (plush) {
                    X[i] += w * (sway * head * head + .036 * dir * arm * boost);
                    Y[i] += h * (.066 * boost * arm + .032 * head * head * (boost + Math.abs(stride)));
                }
                continue;
            }
            const swing = mode === 0 ? lift * .085 : mode === 1 ? .083 * wave * dir : .084 * sin(cycle * 2);
            const bend = mode === 1 ? .077 * dance * head : mode === 2 ? .045 * Math.sin(y * 4 + cycle) : .016 * head * dance;
            X[i] = u + w * (stretch * (x - .5) + bend + sway * head * head - dir * leg * stride * .047 + arm * .014 * wave);
            Y[i] = v + h * (stretch * (.51 - y) + arm * (swing + .045 * boost) + leg * (mode === 0 ? .052 * lift : max(0, dir * stride) * .1));
        }
        warp(source, w, h, X, Y, nx, ny, step, buffer);
        if (style !== 'drive')
            blink(buffer, W, H, pad, pair, clock);
        return buffer;
    }
    return { frame, W, H, pad };
}
function sparkle(c, x, y, size, angle, color) {
    c.save();
    c.translate(x, y);
    c.rotate(angle);
    c.fillStyle = color;
    c.strokeStyle = '#ffffffae';
    c.lineWidth = size * .14;
    c.beginPath();
    for (let i = 0; i < 8; i++) {
        const a = PI * i * .25, r = i % 2 ? size * .35 : size;
        c.lineTo(r * cos(a), r * sin(a));
    }
    c.closePath();
    c.fill();
    c.stroke();
    c.restore();
}
export function burst(c, x, y, progress, radius) {
    if (progress < 0 || progress >= 1)
        return;
    c.save();
    c.globalAlpha = 1 - progress ** 2;
    for (let i = 0; i < 15; i++) {
        const a = tau * i / 15, r = radius * (.15 + 1.25 * progress) * (i % 3 * .15 + .67);
        sparkle(c, x + cos(a) * r, y + sin(a) * r + radius * progress * (progress - .65), radius * (.035 + i % 4 * .012), a + progress * 4, ['#ffbd12', '#ff6993', '#8a61ff', '#30cea7'][i % 4]);
    }
    c.restore();
}
export function bindDrawing(subject, limit = 510) {
    const sw = subject.width, sh = subject.height;
    const k = min(1, limit / max(sw, sh)), w = max(1, round(sw * k)), h = max(1, round(sh * k));
    const src = surface(sw, sh), scaled = surface(w, h);
    src.getContext('2d').putImageData(new ImageData(subject.pixels, sw, sh), 0, 0);
    const sc = scaled.getContext('2d', { willReadFrequently: true });
    sc.drawImage(src, 0, 0, w, h);
    const rig = skin(sc.getImageData(0, 0, w, h).data, w, h, subject.toy);
    const raw = new ImageData(new Uint8ClampedArray(rig.frame(0, 0, 0).buffer), rig.W, rig.H);
    return { w, h, rig, raw };
}
function makeDancer(subject, W, H, id, count) {
    const sw = subject.width, sh = subject.height;
    const { w, h, rig, raw } = bindDrawing(subject, count > 3 ? 260 : 450);
    const sprite = surface(rig.W, rig.H), ctx = sprite.getContext('2d');
    const scale = min(1, .75 * W / sw, .69 * H / sh);
    const fw = sw * scale, fh = sh * scale;
    const cx = max(fw * .58, min(W - fw * .58, subject.x + sw * .5));
    const cy = max(fh * .62 + H * .08, min(H - fh * .57, subject.y + sh * .5));
    const reach = max(0, min(cx - fw * .55, W - cx - fw * .55, W * .18, count > 1 ? max(fw * .35, W * .045) : W));
    const jump = max(0, min(cy - fh * .55, H * .19, fh * .38));
    return function dance(c, mode, time, extra) {
        const t = time + id * .371;
        const boost = extra && (extra.id === null || extra.id === id) ? max(0, sin(extra.progress * PI)) : 0;
        const a = t * tau, b = sin(a), z = cos(a);
        const bounce = max(0, 1 - ((t % 1 - .5) * 2.34) ** 2);
        let x = cx, y = cy, r = 0, sx = 1, sy = 1;
        if (mode === 0) {
            x += min(reach, fw * .04) * b;
            y -= jump * bounce;
            r = .085 * b;
            const compress = .088 * smooth((z - .57) / .43);
            sx += compress;
            sy -= compress;
            y += fh * compress * .42;
        }
        else if (mode === 1) {
            x += min(reach, fw * .115) * b;
            y -= jump * .24 * (1 - cos(a * 2));
            r = .185 * b;
        }
        else {
            x += reach * sin(a * .5);
            y -= jump * (.49 - .48 * z);
            r = .19 * cos(a * .5);
        }
        r -= boost * .15;
        y -= min(max(0, y - fh * .56), .17 * H) * boost;
        const altitude = unit((cy - y) / (.2 * H));
        c.save();
        c.translate(x, cy + fh * .48);
        c.scale(1 - altitude * .4, 1);
        const shadow = c.createRadialGradient(0, 0, 0, 0, 0, fw * .46);
        shadow.addColorStop(0, 'rgba(49,24,80,' + (.23 - .12 * altitude) + ')');
        shadow.addColorStop(1, 'rgba(49,24,80,0)');
        c.scale(1, .12);
        c.fillStyle = shadow;
        c.fillRect(-fw * .5, -fw * .5, fw, fw);
        c.restore();
        const alpha = rig.frame(mode, t, boost);
        ctx.putImageData(raw, 0, 0);
        const scaleX = sx * fw / w, scaleY = sy * fh / h;
        c.save();
        c.translate(x, y);
        c.rotate(r);
        c.scale(scaleX, scaleY);
        c.drawImage(sprite, -w * .5 - rig.pad, -h * .5 - rig.pad);
        c.restore();
        const rad = min(W, H, max(fw, fh) * 1.6);
        for (let i = 0; i < (count === 1 ? 5 : 2); i++) {
            const phase = t * .5 + i / 5;
            const ax = x + (i % 2 ? 1 : -1) * (.59 * fw + rad * .05 * sin(phase * tau));
            const ay = y + fh * (i * .38 - .35) + .03 * rad * cos(phase * tau);
            sparkle(c, ax, ay, rad * .021 * (.85 + .5 * sin(phase * tau)), phase * PI, ['#ffc220', '#ab72f0', '#ff8a98'][i % 3]);
        }
        return { id, cx: x, cy: y, w: rig.W, h: rig.H, alpha, local(px, py) {
                const dx = px - x, dy = py - y;
                return [(dx * cos(r) + dy * sin(r)) / scaleX + w * .5 + rig.pad,
                    (dy * cos(r) - dx * sin(r)) / scaleY + h * .5 + rig.pad];
            } };
    };
}
export function makePlayer(drawing) {
    const { photo, background, items, hidden } = drawing;
    const { width: W, height: H } = photo;
    const bg = surface(W, H);
    bg.getContext('2d').putImageData(new ImageData(background, W, H), 0, 0);
    const dancers = items.map((item, id) => makeDancer(item, W, H, id, items.length));
    let hits = [];
    function paint(canvas, mode, t, extra = null) {
        const c = canvas.getContext('2d');
        c.setTransform(canvas.width / W, 0, 0, canvas.height / H, 0, 0);
        c.drawImage(bg, 0, 0);
        hits = [];
        dancers.forEach((dance, id) => {
            if (!hidden.has(id))
                hits.push(dance(c, mode, t, extra));
        });
        if (extra && hits.length)
            burst(c, extra.x * W, extra.y * H, extra.progress, min(W, H) * .4);
    }
    paint.hit = (u, v, slop) => pick(hits, u * W, v * H, slop);
    return paint;
}
