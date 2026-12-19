import { tour, gameCue } from './prompts.js';
import { element } from './dom.js';
import { narrator } from './narration.js';
export function guide(current) {
    const home = element('tour'), repeat = element('hintVoice');
    let index = -1, marked;
    const enabled = () => !document.hidden && element('audio').getAttribute('aria-pressed') !== 'false';
    const voice = narrator(state => {
        if (state === 'ended' && index >= 0 && index + 1 < tour.length && enabled()) {
            step(index + 1);
            return;
        }
        if (state === 'ended' || state === 'error')
            clear();
        (index < 0 ? repeat : home).dataset.state = state;
    });
    function clear() {
        marked?.classList.remove('pointed');
        marked = undefined;
        index = -1;
        home.setAttribute('aria-pressed', 'false');
        home.dataset.state = 'idle';
    }
    function stop() { clear(); voice.stop(); }
    function step(n) {
        stop();
        if (!enabled())
            return;
        index = n;
        home.setAttribute('aria-pressed', 'true');
        const cue = tour[n];
        marked = element(cue.id);
        marked.classList.add('pointed');
        void voice.play([cue.key]);
    }
    function prompt() {
        stop();
        const task = current();
        if (!task || !enabled() || document.querySelector('dialog[open]:not(#cameraBox)'))
            return;
        const cue = gameCue(task.mode, task.count);
        if (cue)
            void voice.play([cue.key]);
    }
    home.onclick = () => index >= 0 ? stop() : step(0);
    repeat.onclick = prompt;
    document.addEventListener('click', event => {
        const target = event.target;
        if (target.closest('#tour,#hintVoice'))
            return;
        if (index >= 0 || target.closest('button'))
            stop();
    }, true);
    document.addEventListener('visibilitychange', () => { if (document.hidden)
        stop(); });
    window.addEventListener('zhivinka:background', stop);
    window.addEventListener('pagehide', stop);
    return { prompt, stop };
}
