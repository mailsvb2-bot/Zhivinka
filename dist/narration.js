// Independent IMA streams, 16 kHz, mono. Web Audio supplies PCM even on
// WebViews with no media codec, Russian language pack or speech service.
const steps = [
    7, 8, 9, 10, 11, 12, 13, 14, 16, 17, 19, 21, 23, 25, 28, 31, 34, 37, 41, 45, 50, 55, 60, 66, 73, 80, 88, 97, 107, 118,
    130, 143, 157, 173, 190, 209, 230, 253, 279, 307, 337, 371, 408, 449, 494, 544, 598, 658, 724, 796, 876, 963,
    1060, 1166, 1282, 1411, 1552, 1707, 1878, 2066, 2272, 2499, 2749, 3024, 3327, 3660, 4026, 4428, 4871,
    5358, 5894, 6484, 7132, 7845, 8630, 9493, 10442, 11487, 12635, 13899, 15289, 16818, 18500, 20350,
    22385, 24623, 27086, 29794, 32767
];
const adjust = [-1, -1, -1, -1, 2, 4, 6, 8];
export function decodeVoice(bytes) {
    let index = 0, level = 0;
    const pcm = new Float32Array(bytes.length * 2);
    for (let i = 0; i < pcm.length; i++) {
        const n = i & 1 ? bytes[i >> 1] & 15 : bytes[i >> 1] >> 4;
        const step = steps[index];
        const d = (step >> 3) + (n & 4 ? step : 0) + (n & 2 ? step >> 1 : 0) + (n & 1 ? step >> 2 : 0);
        level = Math.min(32767, Math.max(-32768, level + (n & 8 ? -d : d)));
        index = Math.min(88, Math.max(0, index + adjust[n & 7]));
        pcm[i] = level / 32768;
    }
    return pcm;
}
// The single-file build replaces this initializer with the same checked clips.
const embedded = null;
async function loadClip(key, signal) {
    if (!/^[a-z0-9-]+$/.test(key))
        throw Error('clip id');
    if (embedded)
        return decodeVoice(Uint8Array.from(atob(embedded[key]), ch => ch.charCodeAt(0)));
    const response = await fetch('voice/' + key + '.ima', { signal, credentials: 'same-origin', redirect: 'error' });
    if (!response.ok || response.headers.get('Content-Type')?.includes('text/html'))
        throw Error('clip missing');
    const bytes = new Uint8Array(await response.arrayBuffer());
    if (bytes.length < 4000 || bytes.length > 512000)
        throw Error('clip size');
    return decodeVoice(bytes);
}
export function narrator(report) {
    let context, source, buffer;
    let request, offset = 0, started = 0, tick = 0;
    function detach() {
        window.clearInterval(tick);
        if (source) {
            source.onended = null;
            source.stop();
            source.disconnect();
            source = undefined;
        }
    }
    function cancelOpening() {
        const current = request;
        if (!current)
            return false;
        request = undefined;
        current.controller.abort();
        // Leaving during an unresolved resume must not reuse that device on
        // the next user gesture. A ready output can still be reused after a fetch.
        if (!current.outputReady)
            retireStuckOutput(current.opening, true);
        return true;
    }
    function stop() {
        cancelOpening();
        detach();
        offset = 0;
        buffer = undefined;
        report('idle', 0);
    }
    function bookmark() {
        if (!context || !buffer)
            return;
        const position = context.currentTime - started;
        // An output clock can reset during a device change or on close. A
        // previously observed position belongs to the story, not that graph.
        if (Number.isFinite(position))
            offset = Math.max(offset, Math.min(buffer.duration, position));
    }
    function pause() {
        if (cancelOpening() && !source) {
            if (buffer)
                report('paused', offset / buffer.duration);
            else
                report('idle', 0);
            return;
        }
        if (!context || !source || !buffer)
            return;
        const device = context;
        bookmark();
        detach();
        // An interrupted device can hang on the next resume. The user's
        // pause still pauses, and the next tap opens a fresh graph if needed.
        retireStuckOutput(device);
        report('paused', offset / buffer.duration);
    }
    function fail(current) {
        if (request !== current)
            return;
        current.controller.abort();
        request = undefined;
        detach();
        // A playback-device failure does not change the selected story or bookmark.
        report('error', buffer ? offset / buffer.duration : 0);
    }
    function retireStuckOutput(device, force = false) {
        if (!device || device !== context || device.state === 'running' && !force)
            return;
        context = undefined;
        if (device.state !== 'closed')
            void device.close().catch(() => { });
    }
    async function play(keys) {
        // The story owner calls stop before switching stories; a repeat tap
        // while this story loads must not invalidate its original gesture or fetch.
        if (request)
            return;
        if (source) {
            pause();
            return;
        }
        const current = { controller: new AbortController(), outputReady: false };
        request = current;
        report('loading', buffer ? offset / buffer.duration : 0);
        // A disconnected audio device can leave resume() pending indefinitely.
        const expiry = window.setTimeout(() => {
            if (request !== current)
                return;
            retireStuckOutput(current.opening, !current.outputReady);
            fail(current);
        }, 9000);
        try {
            // Unlock synchronously in the original tap, before any fetch.
            // A closed device graph cannot be resumed; the decoded story and offset remain valid.
            if (!context || context.state === 'closed')
                context = new AudioContext();
            const ctx = current.opening = context;
            const ready = ctx.resume().then(() => {
                if (ctx.state !== 'running')
                    throw Error('audio output unavailable');
                current.outputReady = true;
            });
            const [clips] = await Promise.all([
                buffer ? Promise.resolve([]) : Promise.all(keys.map(id => loadClip(id, current.controller.signal))), ready
            ]);
            if (request !== current)
                return;
            if (ctx.state !== 'running')
                throw Error('audio output unavailable');
            let node;
            try {
                if (!buffer) {
                    const decoded = ctx.createBuffer(1, clips.reduce((n, clip) => n + clip.length, 0), 16000);
                    let cursor = 0;
                    for (const clip of clips) {
                        decoded.copyToChannel(clip, 0, cursor);
                        cursor += clip.length;
                    }
                    // Failed allocation/copy never keeps a partial story for Retry.
                    buffer = decoded;
                }
                const preparing = ctx.createBufferSource();
                node = preparing;
                preparing.buffer = buffer;
                if (offset >= buffer.duration)
                    offset = 0;
                const beginsAt = ctx.currentTime, duration = buffer.duration;
                started = beginsAt - offset;
                preparing.onended = () => {
                    if (preparing !== source)
                        return;
                    // Browsers also emit ended when a source is cut short. The
                    // media clock, not the event alone, confirms the whole story.
                    if (ctx.state === 'closed' || ctx.currentTime + 128 / ctx.sampleRate < started + duration) {
                        bookmark();
                        detach();
                        retireStuckOutput(ctx, true);
                        report('error', offset / duration);
                        return;
                    }
                    detach();
                    offset = 0;
                    report('ended', 1);
                };
                preparing.connect(ctx.destination);
                preparing.start(beginsAt, offset);
            }
            catch (error) {
                if (node) {
                    node.onended = null;
                    node.disconnect();
                }
                // A graph that reports running can still fail before it creates
                // a source. Retry with a fresh graph and the same complete story.
                retireStuckOutput(ctx, true);
                throw error;
            }
            // Only a started source can be stopped by cleanup or pause.
            source = node;
            const duration = buffer.duration;
            let previousAudio = ctx.currentTime, previousPoll = performance.now(), stationaryFor = 0;
            const update = () => {
                if (node !== source)
                    return;
                if (ctx.state !== 'running') {
                    // A suspended or interrupted device may never send an ended event.
                    // An interrupted active device can leave resume() hanging on the
                    // old graph. Release it here so the next tap opens an output while
                    // it still owns the gesture, using the same decoded story and offset.
                    bookmark();
                    detach();
                    retireStuckOutput(ctx);
                    report('error', offset / duration);
                    return;
                }
                const audioTime = ctx.currentTime, wallTime = performance.now(), elapsed = wallTime - previousPoll;
                if (!Number.isFinite(audioTime) || audioTime < previousAudio) {
                    // Do not wait for a reset clock to catch up with the old graph.
                    detach();
                    retireStuckOutput(ctx, true);
                    report('error', offset / duration);
                    return;
                }
                // A foreground output can stay nominally running while its media clock
                // stops. Count consecutive observations, not time when JS was suspended.
                stationaryFor = audioTime > previousAudio || elapsed > 1000 || globalThis.document?.hidden ? 0 : stationaryFor + elapsed;
                previousAudio = audioTime;
                previousPoll = wallTime;
                if (stationaryFor >= 2000) {
                    bookmark();
                    detach();
                    retireStuckOutput(ctx, true);
                    report('error', offset / duration);
                    return;
                }
                bookmark();
                report('playing', offset / duration);
            };
            tick = window.setInterval(update, 200);
            update();
        }
        catch {
            if (request === current) {
                retireStuckOutput(current.opening, !current.outputReady);
                fail(current);
            }
        }
        finally {
            window.clearTimeout(expiry);
            if (request === current)
                request = undefined;
        }
    }
    return { play, pause, stop };
}
