import { element } from './dom.js';
import { shelf } from './album.js';
import { checkExamples } from './recognition.js';
import { model } from './model.js';
import { paints } from './quests.js';
const $ = element, limit = 16 * 1024 * 1024, perFile = 16;
function base64(pixels) {
    let bytes = '';
    for (let i = 0; i < pixels.length; i += 8192)
        bytes += String.fromCharCode(...pixels.subarray(i, i + 8192));
    return btoa(bytes);
}
function decodeHero(data) {
    const { width, height, pixels, name, toy, hat, tint, role, style } = data;
    if (![width, height].every(x => Number.isSafeInteger(x) && x > 0 && x <= 400) ||
        typeof pixels !== 'string' || pixels.length !== 4 * Math.ceil(width * height * 4 / 3) ||
        typeof name !== 'string' || name.length > 18 || typeof toy !== 'boolean' || !model.roles.includes(role) ||
        !['walk', 'fly', 'swim', 'drive'].includes(style) || !['', '👑', '🎩', '🎀', '🧢', '🌸'].includes(hat) ||
        !(tint === '' || paints.includes(tint)))
        throw Error('metadata');
    const bytes = atob(pixels);
    if (bytes.length !== width * height * 4)
        throw Error('size');
    return { width, height, pixels: Uint8ClampedArray.from(bytes, c => c.charCodeAt(0)), name, toy, hat, tint, role, style };
}
async function checksum(body) {
    const bytes = new TextEncoder().encode(JSON.stringify(body));
    const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
    return Array.from(digest, n => n.toString(16).padStart(2, '0')).join('');
}
export async function packAlbum(items, examples) {
    if (items.length > perFile)
        throw Error('split album');
    const heroes = items.map(h => ({
        width: h.width, height: h.height, pixels: base64(h.pixels), role: h.role || 'friend', style: h.style || 'walk',
        toy: !!h.toy, name: h.name || '', hat: h.hat || '', tint: h.tint || ''
    }));
    const body = { format: 'zhivinka-album', version: 1, heroes, examples };
    return JSON.stringify({ body, sha256: await checksum(body) });
}
export async function unpackAlbum(file) {
    if (file.size > limit)
        throw Error('size');
    const { body, sha256 } = JSON.parse(await file.text());
    if (body?.format !== 'zhivinka-album' || body.version !== 1 || !Array.isArray(body.heroes) ||
        body.heroes.length > perFile || await checksum(body) !== sha256)
        throw Error('checksum');
    const examples = checkExamples(body.examples);
    const items = body.heroes.map(decodeHero);
    if (!items.length && !examples.length)
        throw Error('empty');
    return { items, examples };
}
// The explicit download link also passes Android's trusted click check.
export function transfers(book, refresh) {
    const album = $('album'), note = $('transferNote'), save = $('backupAlbum');
    const choose = $('restoreAlbum'), links = $('backupFiles');
    let generation = 0;
    function clear() {
        generation++;
        for (const a of links.querySelectorAll('a'))
            URL.revokeObjectURL(a.href);
        links.replaceChildren();
        note.textContent = '';
    }
    album.addEventListener('close', clear);
    save.onclick = async () => {
        clear();
        const version = generation, staged = [];
        try {
            const items = await shelf('list'), examples = book.examples();
            if (!items.length && !examples.length)
                throw Error('empty');
            const files = Math.max(1, Math.ceil(items.length / perFile)), ready = [];
            for (let i = 0; i < files; i++) {
                const text = await packAlbum(items.slice(i * perFile, (i + 1) * perFile), examples);
                const blob = new Blob([text], { type: 'application/json' });
                await unpackAlbum(blob);
                if (version !== generation || !album.open)
                    return;
                ready.push(blob);
            }
            // A family replacing a phone must not be offered only the first
            // part of a backup before the remaining parts have been checked.
            const complete = document.createDocumentFragment();
            ready.forEach((blob, i) => {
                const link = document.createElement('a');
                link.href = URL.createObjectURL(blob);
                staged.push(link.href);
                link.download = 'Zhivinka-album-' + (i + 1) + '.json';
                link.textContent = files === 1 ? 'Скачать копию' : 'Скачать часть ' + (i + 1) + ' из ' + files;
                complete.append(link);
            });
            links.replaceChildren(complete);
            staged.length = 0;
            note.textContent = 'Героев — ' + items.length + ', форм — ' + examples.length + '. Скачайте ' + (files === 1 ? 'файл.' : 'все части.');
        }
        catch (error) {
            if (version !== generation)
                return;
            clear();
            note.textContent = error instanceof Error && error.message === 'empty' ? 'Пока нечего сохранять.' : 'Не удалось подготовить копию.';
        }
        finally {
            for (const url of staged)
                URL.revokeObjectURL(url);
        }
    };
    choose.onchange = async () => {
        const files = Array.from(choose.files ?? []);
        choose.value = '';
        if (!files.length)
            return;
        clear();
        const version = generation;
        try {
            // Check every selected part before creating any album entry.
            // Bound the selection independently of the size limit for each file.
            if (files.length > 16 || files.reduce((size, file) => size + file.size, 0) > 4 * limit) {
                note.textContent = 'Выберите меньше частей за один раз. Альбом не изменён.';
                return;
            }
            const items = [], uniqueExamples = new Map();
            for (const file of files) {
                const part = await unpackAlbum(file);
                if (version !== generation || !album.open)
                    return;
                items.push(...part.items);
                for (const example of part.examples)
                    uniqueExamples.set(JSON.stringify(example), example);
            }
            const examples = [...uniqueExamples.values()];
            if (!confirm('Добавить героев (' + items.length + ') и примеры форм (' + examples.length + ') из копии? Старые останутся.'))
                return;
            // Use one album transaction for all selected parts. Optional shapes
            // retain their own storage and capacity rules after the album commits.
            const added = await shelf('import', null, items);
            let restored = true;
            for (let i = 0; i < examples.length; i += 32)
                if (!book.merge(examples.slice(i, i + 32)))
                    restored = false;
            if (!album.open || version !== generation)
                return;
            await refresh();
            if (version === generation)
                note.textContent = 'Добавлено героев — ' + added.length + '. ' +
                    (restored ? 'Альбом и формы проверены.' : 'Часть форм не поместилась. Существующие формы сохранены.');
        }
        catch {
            if (version === generation)
                note.textContent = 'Копия не загружена. Проверьте файл и свободное место.';
        }
    };
}
