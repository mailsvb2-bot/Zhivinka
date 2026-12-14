import { tale } from './senses.js';
import { element } from './dom.js';
import { assistant } from './connector.js';
import { books, places, followUp } from './books.js';
import { narrator } from './narration.js';
const $ = element;
export const continuation = followUp;
export function storybook(actor, scene, draw, enter) {
    const box = $('storyBox'), back = $('storyReturn'), line = $('storyText');
    const read = $('readStory'), hint = $('readHint'), cover = $('storyArt');
    const meter = $('storyProgress'), shelf = $('books');
    let page = 0, waiting = false, last, book, current;
    let speaking, watch = 0;
    const labels = { idle: 'Слушать', loading: 'Готовлю…', playing: 'Пауза', paused: 'Дальше', ended: 'Сначала', error: 'Повторить' };
    function report(state, progress) {
        meter.value = progress;
        if (box.dataset.state === state)
            return;
        box.dataset.state = state;
        read.querySelector('span').textContent = labels[state];
        read.querySelector('use').setAttribute('href', state === 'playing' ? '#pause' : '#play');
        hint.textContent = state === 'error' ? 'Нажми «Повторить». Если тишина, проверь громкость и загрузку сказок.' : '';
    }
    const voice = narrator(report);
    function stop() {
        window.clearTimeout(watch);
        if (speaking) {
            speaking = undefined;
            window.speechSynthesis?.cancel();
        }
        voice.stop();
    }
    function listen() {
        if (!current)
            return;
        const entry = current;
        if (speaking) {
            stop();
            return;
        }
        if (entry.clips.length) {
            void voice.play(entry.clips);
            return;
        }
        // Only adult-approved free-form text is not part of the recorded book.
        const synth = window.speechSynthesis;
        const local = synth?.getVoices().find(v => v.localService && /^ru\b/i.test(v.lang));
        function noReader() {
            stop();
            hint.textContent = 'Эту новую историю можно прочесть вместе. Нажми «Ещё» для сказки с голосом.';
        }
        if (!local) {
            noReader();
            return;
        }
        try {
            const message = speaking = new SpeechSynthesisUtterance(entry.text);
            message.voice = local;
            message.lang = local.lang;
            message.rate = .94;
            message.onstart = () => { if (speaking === message) {
                clearTimeout(watch);
                report('playing', 0);
                read.querySelector('span').textContent = 'Стоп';
            } };
            message.onend = () => { if (speaking === message) {
                stop();
                report('ended', 1);
            } };
            message.onerror = () => { if (speaking === message)
                noReader(); };
            watch = window.setTimeout(() => { if (speaking === message)
                noReader(); }, 3500);
            synth.speak(message);
        }
        catch {
            noReader();
        }
    }
    function show(entry, play = true) {
        stop();
        current = entry;
        back.hidden = true;
        $('storyTitle').textContent = entry.title;
        line.textContent = entry.text;
        $('storyCastBox').hidden = !entry.personal;
        $('storyCastBox').open = false;
        $('storyCast').hidden = !entry.personal;
        $('storyCast').textContent = entry.personal || '';
        const name = entry.illustration;
        cover.src = 'art/' + name + '.webp';
        shelf.hidden = !book;
        for (const button of shelf.children)
            button.setAttribute('aria-pressed', String(button === shelf.children[books.findIndex(b => b === book)]));
        if (!box.open)
            box.showModal();
        box.scrollTop = 0;
        if (play && $('audio').getAttribute('aria-pressed') !== 'false')
            listen();
    }
    const closeAssistant = assistant(() => ({ world: scene()?.world || 'plain', role: last || (scene() ? actor().role : undefined) || 'friend' }), text => {
        show({ title: 'Наша история', text, clips: [], illustration: 'heart' }, false);
    });
    const aiAvailable = !$('askAI').hidden;
    $('askAI').addEventListener('click', stop);
    function openBook(next) {
        book = next;
        waiting = false;
        $('askAI').hidden = true;
        show({ title: next.title, text: next.text, clips: ['book-' + next.id], illustration: next.id });
    }
    for (const entry of books) {
        const button = document.createElement('button'), img = new Image();
        const name = entry.id;
        img.src = 'art/' + name + '.webp';
        img.alt = '';
        button.dataset.book = name;
        button.title = entry.title;
        button.setAttribute('aria-label', entry.title);
        button.append(img);
        button.onclick = () => openBook(entry);
        shelf.append(button);
    }
    function inScene() {
        const d = scene();
        if (!d)
            return;
        book = undefined;
        waiting = false;
        $('askAI').hidden = !aiAvailable;
        const s = actor(), friend = d.items.find(h => h !== s && h.name && h.name !== s.name)?.name;
        const n = page++ % 3, world = d.world && Object.hasOwn(places, d.world) ? d.world : 'plain';
        show({ title: ['Волшебный карандаш', 'Утро в кармане', 'Дом для звезды'][n],
            text: tale(undefined, world, undefined, n), clips: ['start-' + world + '-' + n, 'end-' + n],
            personal: s.name || friend ? tale(s.name, world, friend, n) : undefined, illustration: ['plane', 'sun', 'star'][n] });
    }
    $('homeStory').onclick = () => openBook(books[0]);
    $('story').onclick = inScene;
    $('nextStory').onclick = () => book ? openBook(books[(books.indexOf(book) + 1) % books.length]) : inScene();
    read.onclick = listen;
    back.onclick = () => { if (current)
        show(current); };
    $('drawStory').onclick = async () => {
        if (!current)
            return;
        const saved = current;
        stop();
        box.close();
        if (book) {
            enter(book);
            book = undefined;
            current = saved;
            $('askAI').hidden = !aiAvailable;
        }
        $('role').value = 'auto';
        waiting = true;
        back.hidden = true;
        const completed = await draw();
        if (!completed && waiting) {
            waiting = false;
            show(saved, false);
        }
    };
    box.onclose = () => { if (!box.open)
        stop(); };
    window.addEventListener('pagehide', stop);
    document.addEventListener('visibilitychange', () => {
        if (document.hidden) {
            if (speaking || box.dataset.state === 'loading')
                stop();
            else
                voice.pause();
        }
    });
    return {
        placed(role) {
            last = role;
            if (!waiting)
                return;
            waiting = false;
            current = { title: 'Что было дальше?', text: continuation(role), clips: ['draw-' + role],
                personal: actor().name ? continuation(role, actor().name) : undefined, illustration: 'star' };
            back.hidden = false;
        },
        cancel() { if (waiting) {
            waiting = false;
            back.hidden = false;
        } },
        reset() {
            stop();
            closeAssistant();
            last = undefined;
            page = 0;
            waiting = false;
            current = book = undefined;
            back.hidden = true;
            line.textContent = '';
            $('storyCast').textContent = '';
            if (box.open)
                box.close();
        }
    };
}
