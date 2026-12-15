import { quests, lesson } from './quests.js';
// Fixed instructions only. No microphone, text entry, or game data goes to a voice service.
export const tour = [
    { id: 'homeStory', key: 'tip-book', text: 'Хочешь послушать сказку? Нажми на жёлтую книжку.' },
    { id: 'homeWorlds', key: 'tip-world', text: 'Нажми на голубую планету, чтобы поиграть.' },
    { id: 'createHero', key: 'tip-draw', text: 'Чтобы порисовать, выбери карандаш.' },
    { id: 'openToy', key: 'tip-toy', text: 'Хочешь оживить игрушку? Нажми на мишку.' },
    { id: 'open', key: 'tip-paper', text: 'А если рисунок на бумаге, нажми на камеру.' },
];
export function gameCue(mode, count) {
    if (mode === 'off')
        return undefined;
    // Same data as the visual question. Never read the correct slot out loud.
    if (mode === 'letters' || mode === 'english') {
        const question = lesson(mode, count);
        return { key: 'ask-' + mode + '-' + count % 10, text: question.title };
    }
    const text = mode === 'count' ? 'Сколько здесь точек? Нажми на цифру.' : quests[mode][2];
    return { key: 'tip-' + mode, text };
}
export function promptScripts() {
    const out = {};
    for (const { key, text } of tour)
        out[key] = text;
    for (const mode of Object.keys(quests)) {
        for (let n = 0; n < 10; n++) {
            const cue = gameCue(mode, n);
            if (cue)
                out[cue.key] = cue.text;
        }
    }
    return out;
}
