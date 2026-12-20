import { element } from './dom.js';
function check(worker, repair) {
    return new Promise((resolve, reject) => {
        const channel = new MessageChannel();
        const timeout = setTimeout(() => { channel.port1.close(); reject(Error()); }, 30000);
        channel.port1.onmessage = e => { clearTimeout(timeout); channel.port1.close(); resolve(e.data === true); };
        worker.postMessage(repair ? 'repair' : 'verify', [channel.port2]);
    });
}
export function offline() {
    const offline = element('offline'), label = element('offlineLabel'), state = element('offlineState');
    const box = element('offlineBox'), hint = element('installHint');
    const install = element('install'), retry = element('retryCache');
    const bundled = !!document.querySelector('meta[name=zhivinka-standalone]');
    let event, busy = false, ready = false, recheck = false;
    const installed = () => matchMedia('(display-mode: standalone)').matches ||
        navigator.standalone;
    function instructions() {
        install.hidden = !ready || !event || !!installed() || bundled;
        hint.textContent = bundled ? 'Все файлы игры уже внутри.' :
            installed() ? 'Перед поездкой откройте игру в авиарежиме и проверьте альбом.' :
                /iPad|iPhone|iPod/.test(navigator.userAgent) || navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1 ?
                    'Откройте в Safari, нажмите «Поделиться» и «На экран Домой». Запустите с иконки при включённом интернете и дождитесь проверки.' :
                    'Если кнопки установки нет, откройте меню браузера и выберите «Добавить на главный экран». Перед поездкой проверьте запуск в авиарежиме.';
    }
    function status(ok, message) {
        ready = ok;
        state.textContent = message;
        offline.toggleAttribute('data-ready', ready);
        label.textContent = ready ? 'Готово без интернета' : 'Играть без интернета';
        instructions();
    }
    window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); event = e; instructions(); });
    window.addEventListener('appinstalled', () => { event = undefined; instructions(); });
    install.onclick = async () => {
        if (!event || !ready)
            return;
        const pending = event;
        event = undefined;
        install.hidden = true;
        try {
            await pending.prompt();
            await pending.userChoice;
        }
        catch { }
        instructions();
    };
    async function verify(repair = false) {
        if (busy)
            return;
        if (bundled) {
            status(true, 'Можно играть без интернета, даже после перезапуска.');
            return;
        }
        if (!window.isSecureContext || !('serviceWorker' in navigator)) {
            status(false, 'Для установки откройте Живинку по HTTPS в обычном браузере.');
            hint.textContent = '';
            return;
        }
        busy = true;
        retry.hidden = true;
        status(false, 'Проверяем игру, картинки и модель распознавания…');
        let timer;
        try {
            const worker = await Promise.race([
                (async () => {
                    const existing = await navigator.serviceWorker.getRegistration('./');
                    if (!existing || existing.scope !== new URL('./', location.href).href || repair)
                        await navigator.serviceWorker.register('./sw.js', { scope: './', updateViaCache: 'none' });
                    const active = (await navigator.serviceWorker.ready).active;
                    if (!active)
                        throw Error();
                    // ready can resolve during activation, before the worker controls this page.
                    if (active.state !== 'activated') {
                        await new Promise((resolve, reject) => {
                            function changed() {
                                if (active?.state === 'activated' || active?.state === 'redundant') {
                                    active.removeEventListener('statechange', changed);
                                    if (active.state === 'activated')
                                        resolve();
                                    else
                                        reject(Error());
                                }
                            }
                            active.addEventListener('statechange', changed);
                            changed();
                        });
                    }
                    return active;
                })(),
                new Promise((_, reject) => { timer = setTimeout(() => reject(Error()), 25000); })
            ]);
            if (!worker || !await check(worker, repair))
                throw Error();
            if (!recheck)
                status(true, 'Игра, картинки и модель проверены. Можно играть без интернета.');
        }
        catch {
            if (!recheck) {
                status(false, 'Загрузка не завершена. Проверьте интернет и свободное место, затем скачайте игру заново.');
                retry.hidden = false;
            }
        }
        finally {
            clearTimeout(timer);
            busy = false;
            if (recheck) {
                recheck = false;
                void verify();
            }
        }
    }
    offline.onclick = () => {
        box.showModal();
        if (!bundled && navigator.storage?.persist)
            void navigator.storage.persist().catch(() => { });
        void verify();
    };
    retry.onclick = () => void verify(true);
    // A new controller invalidates any old success, including an in-flight reply.
    // Let the ongoing check or repair settle, then verify the current worker once.
    if (!bundled && window.isSecureContext && 'serviceWorker' in navigator) {
        navigator.serviceWorker.addEventListener('controllerchange', () => {
            if (busy)
                recheck = true;
            else
                void verify();
        });
    }
    window.addEventListener('online', () => { if (!ready)
        void verify(); });
    void verify();
}
