import { quests } from './quests.js';
import { element } from './dom.js';
const planKey = 'zhivinka.adventure.v1', scoreKey = 'zhivinka.scores.v1';
export function course(input) {
    const c = input;
    if (!Array.isArray(c?.stages) || c.stages.length !== 3 || !c.stages.every(x => typeof x === 'string' && String(x) !== 'off' && Object.hasOwn(quests, x)) ||
        typeof c.pair !== 'boolean' || ![3, 5, 10].includes(c.target))
        throw Error('course');
    return { stages: c.stages.slice(), pair: c.pair, target: c.target };
}
export function begin(input) { return { ...course(input), index: 0, won: false }; }
export function turn(journey, count) {
    const n = journey.index * journey.target + count;
    return journey.pair ? (n % 2 ? '🐰' : '🐱') : '';
}
// Only advance after the game's own round celebration and reset.
export function nextStage(journey, count) {
    if (!journey.won || count !== 0)
        return;
    journey.won = false;
    journey.index++;
    return journey.stages[journey.index] || 'off';
}
export function scores(storage = () => window.localStorage) {
    function read() {
        try {
            const data = JSON.parse(storage().getItem(scoreKey) || 'null');
            if (!data || typeof data !== 'object')
                return null;
            const stats = {};
            for (const key of Object.keys(quests)) {
                const row = data[key];
                if (row && [row.points, row.rounds].every(n => Number.isSafeInteger(n) && n >= 0))
                    stats[key] = { points: row.points, rounds: row.rounds };
            }
            return stats;
        }
        catch {
            return null;
        }
    }
    function write(data) {
        try {
            if (data)
                storage().setItem(scoreKey, JSON.stringify(data));
            else
                storage().removeItem(scoreKey);
            return true;
        }
        catch {
            return false;
        }
    }
    return {
        read, enable: () => write({}), clear: () => write(null),
        record(mode, win) {
            const stats = read();
            if (!stats || mode === 'off')
                return;
            const row = stats[mode] ??= { points: 0, rounds: 0 };
            row.points++;
            if (win)
                row.rounds++;
            write(stats);
        }
    };
}
export function adventurePanel(run) {
    const $ = element, history = scores(), summary = $('familyScores'), toggle = $('countGames');
    const selects = ['stageOne', 'stageTwo', 'stageThree'].map(k => $(k));
    const pair = $('twoPlayers'), target = $('roundSize');
    for (const field of selects)
        for (const [key, [icon, name]] of Object.entries(quests)) {
            if (key !== 'off')
                field.add(new Option(icon + ' ' + name, key));
        }
    function apply(plan) {
        selects.forEach((s, i) => s.value = plan.stages[i]);
        pair.checked = plan.pair;
        target.value = String(plan.target);
    }
    function display() {
        const stats = history.read();
        toggle.textContent = stats ? 'Очистить и выключить' : 'Считать на устройстве';
        const rows = Object.entries(stats || {}).map(([name, value]) => {
            const [icon, label] = quests[name];
            return icon + ' ' + label + ' • ' + value.points + ' / ' + value.rounds;
        });
        summary.textContent = rows.length ? rows.join('\n') : stats ? 'Пока нет очков.' : 'Подсчёт выключен.';
    }
    $('familyReport').addEventListener('toggle', display);
    toggle.onclick = () => {
        if (history.read() && !confirm('Стереть только игровые результаты и выключить подсчёт?'))
            return;
        if (history.read() ? history.clear() : history.enable())
            display();
        else
            summary.textContent = 'Браузер запретил сохранение.';
    };
    $('lessonPlan').onclick = () => apply({ stages: ['size', 'count', 'letters'], target: 3, pair: false });
    $('familyPlan').onclick = () => apply({ stages: ['sky', 'ball', 'bubble'], target: 3, pair: true });
    try {
        apply(course(JSON.parse(localStorage.getItem(planKey) || 'null')));
    }
    catch {
        apply({ stages: ['sky', 'ball', 'bubble'], target: 3, pair: false });
    }
    $('startAdventure').onclick = () => {
        const plan = course({ stages: selects.map(s => s.value), pair: pair.checked, target: Number(target.value) });
        try {
            localStorage.setItem(planKey, JSON.stringify(plan));
        }
        catch { /* playable without storage */ }
        run(plan);
    };
    return history;
}
