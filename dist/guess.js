import { recognizer, defaultMotion } from './recognition.js';
import { sprite } from './album.js';
import { element } from './dom.js';
import { treasures, isTreasure } from './treasures.js';
const $ = element;
export const actions = {
    friend: ['Друг', 'Оживить друга', 'Новый герой присоединится к игре.'],
    cat: ['Котёнок', 'Позвать котёнка', 'Выбери «Мячи», чтобы котёнок ловил мячики!'],
    rabbit: ['Зайчик', 'Позвать зайчика', 'Зайчик присоединится к игре. Коснись его, чтобы он подпрыгнул!'],
    bear: ['Мишка', 'Позвать мишку', 'Мишка пойдёт гулять с друзьями.'],
    house: ['Домик', 'Позвать домой', 'Герои побегут к твоему домику.'],
    car: ['Машина', 'Поехали!', 'Выбранный герой сядет в машину.'],
    balloon: ['Шарик', 'Полетели!', 'Шарик поднимет героя в воздух.'],
    sunny: ['Солнце', 'Включить солнце', 'Над героями засияет твоё солнце.'],
    storm: ['Тучка', 'Вызвать дождь', 'Из тучки польётся дождик.'],
    food: ['Угощение', 'Покормить', 'Перетащи угощение к герою.'],
    star: ['Звезда', 'Зажечь звезду', 'Поймай звёздочки в ночном небе.'],
    heart: ['Сердце', 'Подарить сердце', 'Твоё сердечко будет летать вместе с друзьями.'],
    tree: ['Дерево', 'Посадить дерево', 'Друзья соберутся под твоим деревом.'],
    flower: ['Цветок', 'Позвать бабочек', 'К цветку прилетят бабочки. Помоги друзьям поймать их!'],
    plane: ['Самолёт', 'На взлёт!', 'Самолёт облетит поляну.'],
    butterfly: ['Бабочка', 'Выпустить бабочку', 'Бабочка замашет крыльями.'],
    fish: ['Рыбка', 'Пустить плавать', 'Рыбка поплывёт рядом с друзьями.']
};
export function guessing(apply, notice) {
    const box = $('guess'), book = recognizer(), forget = $('forgetShapes'), options = $('guessOptions');
    let sample, item, role;
    function refresh() {
        const n = book.count;
        forget.hidden = !n;
        forget.textContent = 'Забыть примеры (' + n + ')';
    }
    forget.onclick = () => {
        if (!confirm('Забыть все примеры для угадывания? Герои в альбоме останутся.'))
            return;
        if (!book.clear())
            $('hubNote').textContent = 'Браузер запретил очистку примеров.';
        refresh();
    };
    function choose(key) {
        role = key;
        for (const b of options.querySelectorAll('button'))
            b.setAttribute('aria-pressed', String(b.dataset.role === key));
        const prop = isTreasure(key);
        $('learnChoice').hidden = prop || !sample?.grid;
        $('acceptGuess').textContent = prop ? 'В сказку!' : actions[key][1];
        $('guessHint').textContent = prop ? treasures[key][0] + ' появится в игре.' : actions[key][2];
    }
    const icons = { friend: '🙂', cat: '🐱', rabbit: '🐰', bear: '🐻', house: '🏠', car: '🚙', balloon: '🎈', sunny: '☀️', storm: '🌧️', food: '🍎', star: '⭐', heart: '❤️', tree: '🌳', flower: '🌷', plane: '✈️', butterfly: '🦋', fish: '🐟' };
    function arrange(first = []) {
        options.replaceChildren();
        const all = [...first, 'chest', 'key', 'boat', ...Object.keys(actions), ...Object.keys(treasures)];
        for (const key of new Set(all)) {
            const b = document.createElement('button'), icon = document.createElement('span');
            icon.textContent = isTreasure(key) ? treasures[key][1] : icons[key];
            icon.setAttribute('aria-hidden', 'true');
            b.type = 'button';
            b.append(icon, isTreasure(key) ? treasures[key][0] : actions[key][0]);
            b.dataset.role = key;
            b.onclick = () => choose(key);
            options.append(b);
        }
    }
    $('acceptGuess').onclick = () => {
        if (!box.open || !item || !sample)
            return;
        const remember = $('learnShape').checked;
        if (!apply(item, role)) {
            $('guessHint').textContent = 'Уже 20 героев. Можно выбрать предмет.';
            return;
        }
        if (remember && !isTreasure(role))
            notice(book.learn(sample, role) ? 'Запомнили на этом устройстве!' : 'Играем без сохранения примера');
        box.close();
    };
    box.onclose = () => { if (!box.open) {
        item = sample = null;
        $('guessArt').replaceChildren();
        refresh();
    } };
    return {
        refresh, book,
        remember(hero) {
            const ok = book.learn(book.guess(hero), hero.role || 'friend', hero.style);
            $('hubNote').textContent = ok ? 'Запомнили форму на этом устройстве!' : 'Не удалось сохранить пример.';
            refresh();
        },
        motion(hero) {
            if (hero.role && hero.style)
                return;
            const { role, personal, style } = book.guess(hero);
            hero.role ??= role || 'friend';
            hero.style ??= style || defaultMotion(hero.role, personal);
        },
        offer(next, first) {
            arrange(first);
            item = next;
            sample = book.guess(next);
            $('guessTitle').textContent = sample.role ? (sample.personal ? 'Узнаю! Это ' : 'Это ') + actions[sample.role][0].toLowerCase() + '?' : 'Что получилось?';
            $('guessArt').replaceChildren(sprite(next));
            $('learnShape').checked = false;
            $('learnChoice').hidden = !sample.grid;
            choose(sample.role || 'friend');
            box.showModal();
            box.scrollTop = 0;
        }
    };
}
