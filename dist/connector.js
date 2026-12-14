import { element } from './dom.js';
export function assistant(context, accept) {
    const open = element('askAI'), box = element('assistantBox');
    const config = element('aiConfig'), choice = element('aiProvider');
    const code = element('aiCode'), preview = element('aiPreview'), note = element('aiNote');
    const story = element('aiStory'), idea = element('aiIdea'), use = element('aiAccept');
    let active;
    open.hidden = !!document.querySelector('meta[name=zhivinka-standalone]') || !window.isSecureContext;
    function clear() {
        active?.abort();
        active = undefined;
        code.value = '';
        preview.textContent = '';
        use.hidden = true;
        choice.replaceChildren();
        config.hidden = true;
    }
    async function request(task) {
        if (!box.open)
            return;
        if (task && !code.value) {
            note.textContent = 'Введите код доступа от владельца Живинки.';
            return;
        }
        active?.abort();
        const current = active = new AbortController();
        const timer = setTimeout(() => current.abort(), 24000);
        story.disabled = idea.disabled = choice.disabled = true;
        use.hidden = true;
        preview.textContent = '';
        note.textContent = task ? 'Сочиняем…' : 'Проверяем доступные сервисы…';
        try {
            if (!navigator.onLine)
                throw Error();
            const { world, role } = context();
            const options = task ? { method: 'POST',
                headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + code.value },
                body: JSON.stringify({ provider: choice.value, task, world, role }) } : {};
            const response = await fetch('./api/ai/' + (task ? 'generate' : 'providers'), {
                ...options, signal: current.signal, cache: 'no-store', redirect: 'error', credentials: 'omit'
            });
            if (!response.ok)
                throw Error(String(response.status));
            const data = await response.json();
            if (active !== current || !box.open)
                return;
            if (task) {
                if (typeof data.text !== 'string' || !data.text.trim())
                    throw Error();
                preview.textContent = data.text;
                use.hidden = false;
                note.textContent = 'Прочитайте и решите, показать ли ребёнку.';
            }
            else {
                const providers = data.providers;
                if (!providers?.length)
                    throw Error();
                for (const provider of providers)
                    choice.add(new Option(provider.label, provider.id));
                config.hidden = false;
                note.textContent = 'Код доступа не сохраняется.';
            }
        }
        catch (error) {
            if (active !== current || !box.open)
                return;
            const status = error instanceof Error ? error.message : '';
            note.textContent = status === '401' ? 'Проверьте код доступа.' : status === '429' ? 'Подождите немного и повторите.' :
                'Сервис недоступен. Сказки на устройстве работают и без интернета.';
        }
        finally {
            clearTimeout(timer);
            if (active === current) {
                story.disabled = idea.disabled = choice.disabled = false;
                active = undefined;
            }
        }
    }
    open.onclick = () => { clear(); box.showModal(); void request(); };
    story.onclick = () => void request('story');
    idea.onclick = () => void request('idea');
    use.onclick = () => { if (preview.textContent) {
        accept(preview.textContent);
        box.close();
        clear();
    } };
    box.onclose = () => { if (!box.open)
        clear(); };
    return () => { clear(); if (box.open)
        box.close(); };
}
