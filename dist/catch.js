import { question, specialMotion, rhythm } from './quests.js';
import { clamp } from './paper.js';
const { sin, cos, PI, hypot, min, max } = Math;
export const goal = 10;
const tau = 2 * PI;
export function gameMode(preference, tilt, landscape, attached) {
    if (preference !== 'auto')
        return preference;
    if (tilt)
        return tilt;
    return landscape || attached ? 'ball' : 'sky';
}
// The ball has a rolling phase and occasional bounces. Airborne targets
// drift up or float sideways. All positions are in camera canvas pixels.
export function advanceTarget(o, dt, W, H) {
    if (specialMotion(o, dt, W, H))
        return;
    o.age += dt;
    const r = o.r;
    if (o.kind === 'ball') {
        o.x += o.vx * dt;
        o.angle += o.vx * dt / r;
        o.vy += H * 1.35 * dt;
        o.y += o.vy * dt;
        if (o.y >= o.floor) {
            o.y = o.floor;
            o.vy = -Math.abs(o.vy) * .73;
            if (Math.abs(o.vy) < H * .10) {
                o.vy = 0;
                o.rest += dt;
                if (o.rest > .65) {
                    o.vy = -H * .53;
                    o.rest = 0;
                }
            }
        }
    }
    else {
        const flutter = o.kind === 'star' ? 1 : 1.55;
        o.x += dt * (o.vx + sin(o.age * flutter + o.phase) * W * .068);
        o.y += dt * (o.vy + cos(o.age * 2 + o.phase) * H * .018);
        o.angle = (o.kind === 'star' ? .25 : .12) * sin(o.age * 2 + o.phase);
        if (o.y < r + .125 * H) {
            o.vy = Math.abs(o.vy);
            o.y = r + .125 * H;
        }
        if (o.y > H - r * 1.5) {
            o.vy = -Math.abs(o.vy);
            o.y = H - r * 1.5;
        }
    }
    const margin = W > 1.5 * H ? max(r * 1.2, W * .135) : r * 1.2;
    if (o.x < margin) {
        o.vx = Math.abs(o.vx);
        o.x = margin;
    }
    if (o.x > W - margin) {
        o.vx = -Math.abs(o.vx);
        o.x = W - margin;
    }
}
export function touches(o, hero) {
    const s = hero.screen;
    // Elliptical contact is forgiving at the hands but excludes the corners
    // of the opaque bounding rectangle.
    return hypot((s.x - o.x) / (.43 * s.w + .9 * o.r), (s.y - o.y) / (.45 * s.h + .95 * o.r)) <= 1;
}
export function catchGame(W, H, progress, random = Math.random) {
    const unit = min(W, H), targets = [], pops = [];
    let mode = 'off', elapsed = 0, serial = 0, spawn = 0, chase = null, celebrate = progress.count >= (progress.limit ?? goal) ? 2.3 : 0;
    let sequence = 0, miss = 0;
    function answers(set) {
        set.forEach(({ label, correct, size }, i) => targets.push({ kind: 'answer', vx: 0, vy: 0, rest: 0, floor: H, cloud: mode === 'hide', id: ++sequence, label, correct,
            age: 0, r: unit * .093 * size, x: W * (.21 + .29 * i), y: H * (i === 1 ? .49 : .32), phase: 0, angle: 0, color: i }));
    }
    const make = (heroes) => {
        const kind = mode === 'sky' ? (serial % 2 ? 'balloon' : 'star') : mode;
        const r = unit * (kind === 'dance' ? .094 : kind === 'star' ? .065 : .059);
        const dir = serial++ % 2 ? 1 : -1;
        const floor = H * (.58 + random() * .32);
        let x = 0, y = 0;
        for (let i = 0; i < 18; i++) {
            x = W * (.12 + random() * .76);
            y = H * (.23 + random() * (kind === 'ball' ? .25 : .51));
            if (!heroes.some(h => touches({ x, y, r: r * 1.4 }, h)) &&
                !targets.some(o => hypot(o.x - x, o.y - y) < r * 3.1))
                break;
        }
        if (kind === 'race') {
            x = W * (progress.count % 2 ? .18 : .82);
            y = H * (.45 + .22 * (progress.count % 3));
        }
        if (kind === 'soccer') {
            x = W * (.3 + random() * .4);
            y = H * .72;
        }
        if (kind === 'dance') {
            x = W * .5;
            y = H * .54;
        }
        const speed = 1 + .07 * min(progress.round - 1, 4);
        targets.push({ x, y, r, kind, id: ++sequence, age: 0, floor, angle: 0, rest: 0, phase: random() * tau,
            color: Math.floor(random() * 4),
            vx: dir * speed * W * (kind === 'ball' ? .137 + random() * .04 : .04 + random() * .02),
            vy: kind === 'ball' ? 0 : -(.055 + random() * .025) * H * speed });
    };
    function choose(modeName) {
        if (modeName === mode)
            return;
        mode = modeName;
        spawn = 0;
        miss = 0;
        elapsed = 0;
        serial = 0;
        chase = null;
        targets.length = pops.length = 0;
    }
    function at(u, v) {
        let best = null, near = Infinity;
        for (const o of targets) {
            const d = hypot(o.x - u * W, o.y - v * H);
            if (d < 1.6 * o.r && d < near) {
                best = o.id;
                near = d;
            }
        }
        return best;
    }
    function aim(id, heroes, pressed = elapsed) {
        const o = targets.find(t => t.id === id);
        if (!o || !heroes.length)
            return false;
        if (o.kind === 'dance') {
            o.beat = rhythm(pressed);
            if (!o.beat)
                miss = .55;
            return true;
        }
        if (o.cloud && o.age < 1.6)
            return true;
        if (o.kind === 'answer' && !o.correct) {
            miss = .85;
            o.wrong = .65;
            chase = null;
            return true;
        }
        if (o.kick)
            return false;
        let nearest = Infinity;
        for (const h of heroes) {
            if (h.id === o.leader)
                continue;
            const d = hypot(o.x - h.screen.x, o.y - h.screen.y);
            if (d < nearest) {
                nearest = d;
                chase = { target: id, actor: h.id };
            }
        }
        return true;
    }
    function advance(dt, heroes) {
        const events = [];
        if (!dt || !heroes.length || mode === 'off')
            return events;
        elapsed += dt;
        miss = max(0, miss - dt);
        for (let i = pops.length - 1; i >= 0; i--) {
            pops[i].age += dt;
            if (pops[i].age > .68)
                pops.splice(i, 1);
        }
        if (celebrate > 0) {
            celebrate = max(0, celebrate - dt);
            if (!celebrate) {
                progress.count = 0;
                progress.round++;
                spawn = 0;
            }
            return events;
        }
        spawn -= dt;
        const limit = ['soccer', 'race', 'tag', 'dance'].includes(mode) ? 1 : mode === 'sky' ? 4 : 3;
        if (targets.length < limit && spawn <= 0) {
            const set = question(mode, progress.count, random);
            if (set) {
                if (!targets.length)
                    answers(set);
            }
            else
                make(heroes);
            spawn = .72;
        }
        for (let i = targets.length - 1; i >= 0; i--) {
            const o = targets[i];
            advanceTarget(o, dt, W, H);
            if (mode === 'tag') {
                o.leader = undefined;
                if (heroes.length > 1) {
                    const leader = heroes[progress.count % heroes.length];
                    o.leader = leader.id;
                    o.x = leader.screen.x;
                    o.y = leader.screen.y;
                }
            }
            if (mode === 'race' && o.age > Math.max(3, 6 - progress.round * .25)) {
                targets.splice(i, 1);
                if (chase?.target === o.id)
                    chase = null;
                miss = .9;
                spawn = .9;
                continue;
            }
            if (o.age < .26)
                continue;
            if (o.wrong)
                o.wrong = max(0, o.wrong - dt);
            if (o.kind === 'answer' && (!o.correct || chase?.target !== o.id))
                continue;
            let h = heroes.find(a => a.id !== o.leader && touches(o, a));
            if (o.kind === 'dance') {
                if (!o.beat)
                    continue;
                h = heroes[0];
            }
            else if (o.kind === 'soccer') {
                if (!o.kick) {
                    if (!h)
                        continue;
                    o.kick = true;
                    o.actor = h.id;
                    o.vx = (W * .5 - o.x) / .56;
                    o.vy = (H * .19 - o.y) / .56;
                    chase = null;
                    continue;
                }
                if (o.y > H * .2)
                    continue;
                h = heroes.find(a => a.id === o.actor);
                if (!h) {
                    targets.splice(i, 1);
                    continue;
                }
            }
            if (!h)
                continue;
            if (o.kind === 'answer') {
                targets.length = 0;
                spawn = .35;
                i = 0;
            }
            else
                targets.splice(i, 1);
            if (chase?.target === o.id)
                chase = null;
            progress.count++;
            pops.push({ ...o, age: 0 });
            const win = progress.count === (progress.limit ?? goal);
            events.push({ actor: h.id, kind: o.kind, win, ...(o.kind === "paint" ? { color: o.color } : {}) });
            if (win) {
                celebrate = 2.3;
                targets.length = 0;
                chase = null;
                break;
            }
        }
        if (chase && !heroes.some(h => h.id === chase.actor))
            chase = null;
        return events;
    }
    function steer(heroes) {
        if (!chase)
            return null;
        const player = heroes.find(h => h.id === chase.actor), o = targets.find(t => t.id === chase.target);
        if (!player || !o || player.id === o.leader) {
            chase = null;
            return null;
        }
        return { id: player.id, u: o.x / W, v: clamp((o.y + player.screen.h * .45) / H, .06, .96) };
    }
    return { choose, advance, aim, at, steer, targets, pops,
        resetRound() {
            progress.count = 0;
            progress.round = 1;
            celebrate = 0;
            choose('off');
        },
        feed(id, u, v) {
            const o = targets.find(t => t.id === id && t.kind === 'food');
            if (!o)
                return false;
            chase = null;
            o.x = clamp(u, .05, .95) * W;
            o.y = clamp(v, .08, .92) * H;
            return true;
        },
        get raceTime() { return Math.max(3, 6 - progress.round * .25); },
        get mistake() { return miss > 0; },
        release() { chase = null; },
        get pursued() { return chase?.target; }, get celebration() { return celebrate; },
        get mode() { return mode; }, get time() { return elapsed; } };
}
