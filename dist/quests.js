// One set of rules for the camera, drawing pad and album scenes.
export const quests = {
    sky: ['⭐', 'Небо', 'Лови звёзды и лопай шарики!'],
    ball: ['🏐', 'Мячи', 'Коснись мячика, чтобы герой его поймал'],
    bubble: ['🫧', 'Пузыри', 'Лови пузыри, пока они поднимаются'],
    wing: ['🦋', 'Бабочки', 'Бабочки меняют курс. Коснись одной!'],
    rain: ['💧', 'Дождик', 'Лови капли, пока они не упали'],
    food: ['🍎', 'Угощение', 'Перетащи угощение к герою или позови его к еде'],
    paint: ['🎨', 'Краски', 'Поймай краску, чтобы раскрасить героя'],
    soccer: ['⚽', 'Футбол', 'Коснись мяча. Герой ударит в сторону ворот'],
    letters: ['А', 'Буквы', ''],
    count: ['3', 'Цифры', ''],
    english: ['Aa', 'Английский', ''],
    size: ['●', 'Размеры', 'Найди самый большой круг'],
    dance: ['🎵', 'Дискотека', 'Коснись ноты на пульсе, когда кольцо зелёное'],
    race: ['🏁', 'Гонки', 'Обгони улитку! Веди героя или коснись флажка'],
    tag: ['🐝', 'Догонялки', 'Коснись пчёлки. Если героев двое, один догонит другого'],
    hide: ['☁️', 'Прятки', 'Запомни, где звезда, и коснись нужного облака'],
    off: ['☾', 'Без игры', '']
};
export const paints = ['#ff427b', '#499aff', '#22c691', '#ba75fd'];
const alphabet = ['А', 'О', 'У', 'И', 'М', 'П', 'К', 'Т', 'С', 'Р'];
const words = [['sun', '☀️'], ['cat', '🐱'], ['dog', '🐶'], ['fish', '🐟'], ['apple', '🍎'], ['car', '🚗'], ['moon', '🌙'], ['tree', '🌳'], ['bird', '🐦'], ['star', '⭐']];
export function lesson(mode, count) {
    const n = count % 10;
    if (mode === 'letters')
        return { title: 'Найди букву ' + alphabet[n], values: alphabet };
    if (mode === 'count')
        return { title: 'Сколько здесь точек?  ' + '●'.repeat(n + 1), values: alphabet.map((_, i) => String(i + 1)) };
    if (mode === 'english')
        return { title: 'Что значит «' + words[n][0] + '»?', values: words.map(x => x[1]) };
    if (mode === 'hide')
        return { title: 'Коснись облака, в котором была звезда' };
    if (mode === 'size')
        return { title: quests.size[2] };
}
export function question(mode, count, random) {
    const q = lesson(mode, count);
    if (!q)
        return;
    const slot = Math.floor(random() * 3);
    return [0, 1, 2].map(i => {
        const d = (i - slot + 3) % 3;
        return { correct: d === 0, label: q.values?.[(count + d) % 10], size: mode === 'size' ? [1.24, .8, .55][d] : 1 };
    });
}
export function rhythm(t) { return Math.abs(t / .8 - Math.round(t / .8)) < .24; }
export function specialMotion(o, dt, W, H) {
    const k = o.kind;
    if (!['bubble', 'wing', 'rain', 'tag', 'race', 'soccer', 'dance', 'answer', 'food', 'paint'].includes(k))
        return false;
    o.age += dt;
    const a = o.age + o.phase;
    if (k === 'soccer' && o.kick) {
        o.x += dt * o.vx;
        o.y += dt * o.vy;
        o.angle += dt * 9;
    }
    else if (k === 'rain' || k === 'bubble') {
        o.y += dt * H * (k === 'rain' ? .26 : -.115);
        o.x += dt * W * .06 * Math.sin(a * 3);
        if (o.y > H - o.r || o.y < .14 * H + o.r) {
            o.y = k === 'rain' ? .15 * H + o.r : H - 1.1 * o.r;
            o.x = W * (.5 + .32 * Math.sin(a * 7));
        }
    }
    else if (k === 'wing' || k === 'tag') {
        o.x = W * (.5 + .345 * Math.sin(a * (k === 'tag' ? 1.5 : .83)));
        o.y = H * (.51 + .247 * Math.sin(2.2 * a) + .035 * Math.sin(6 * a));
        o.angle = .3 * Math.cos(a * 4);
    }
    else if (k === 'dance')
        o.y = H * (.54 + .06 * Math.sin(o.age * 7.85));
    o.x = Math.min(W * .87, Math.max(W * .13, o.x));
    return true;
}
