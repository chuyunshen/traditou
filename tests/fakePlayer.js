/**
 * The parts of the browser that jsdom doesn't have: text tracks, a built-in translator and the
 * extension API.
 */
import { TextDecoder } from "node:util";
import { jest } from "@jest/globals";

class FakeCueList extends Array {
    getCueById(id) {
        return this.find(cue => cue.id === id) ?? null;
    }
}

class FakeTrack {
    constructor(video, label) {
        this.video = video;
        this.label = label;
        this.mode = "hidden";
        this.cues = new FakeCueList();
    }
    get activeCues() {
        const { currentTime } = this.video;
        return this.cues.filter(cue => cue.startTime <= currentTime && currentTime < cue.endTime);
    }
    addCue(cue) {
        this.cues.push(cue);
    }
    removeCue(cue) {
        this.cues.splice(this.cues.indexOf(cue), 1);
    }
}

export function createVideo(src) {
    const video = document.createElement("video");
    const tracks = Object.assign([], { addEventListener() {} });
    Object.defineProperties(video, {
        textTracks: { value: tracks },
        currentSrc: { value: src, writable: true },
        currentTime: { value: 0, writable: true },
    });
    video.addTextTrack = (kind, label) => {
        tracks.push(new FakeTrack(video, label));
        return tracks.at(-1);
    };
    return video;
}

// The captions the site's own player has loaded
export function setPlayerCaptions(video, cues) {
    let track = video.textTracks.find(track => track.label === "Français");
    if (!track) {
        track = new FakeTrack(video, "Français");
        video.textTracks.unshift(track);
    }
    track.cues = FakeCueList.from(cues);
}

// What the viewer sees: the subtitles of the tracks that are showing
export function getShownSubtitles(video) {
    return video.textTracks
        .filter(track => track.mode === "showing")
        .flatMap(track => track.cues.map(cue => cue.text));
}

let observers = [];

export function installBrowser(settings) {
    const NativeObserver = window.MutationObserver;
    globalThis.MutationObserver = class extends NativeObserver {
        constructor(callback) {
            super(callback);
            observers.push(this);
        }
    };
    globalThis.TextDecoder = TextDecoder;
    globalThis.ResizeObserver = class {
        observe() {}
        disconnect() {}
    };
    globalThis.VTTCue = class {
        constructor(startTime, endTime, text) {
            Object.assign(this, { startTime, endTime, text });
        }
    };
    globalThis.Translator = {
        availability: async () => "available",
        create: async ({ targetLanguage }) => ({ translate: async text => `[${targetLanguage}] ${text}` }),
    };

    const listeners = [];
    const settingsListeners = [];
    const storage = { ...settings };
    globalThis.chrome = {
        runtime: {
            getURL: path => `chrome-extension://traditou/${path}`,
            onMessage: { addListener: listener => listeners.push(listener) },
        },
        storage: {
            local: {
                get: async () => ({ ...storage }),
                set: async values => {
                    Object.assign(storage, values);
                    const changes = Object.fromEntries(
                        Object.entries(values).map(([name, newValue]) => [name, { newValue }]));
                    settingsListeners.forEach(listener => listener(changes));
                },
            },
            onChanged: { addListener: listener => settingsListeners.push(listener) },
        },
        tabs: {
            query: async () => [{ id: 1 }],
            sendMessage: (_, message) => new Promise(resolve =>
                listeners.forEach(listener => listener(message, {}, resolve))),
        },
    };

    return () => {
        observers.forEach(observer => observer.disconnect());
        observers = [];
        globalThis.MutationObserver = NativeObserver;
    };
}
