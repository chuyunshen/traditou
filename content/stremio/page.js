/**
 * Runs as part of Stremio's own page, unlike our other scripts. Stremio's subtitles come from the
 * add-ons the user has installed, which can be on any website. Reading them here, when Stremio
 * does, means that Traditou doesn't need access to all websites.
 */
import { isTraditouTrack } from "../core/subtitleTracks";
import { SUBTITLES_EVENT } from "./subtitlesEvent";

const MAX_SIZE = 5_000_000; // bytes, more than any subtitle file

// Stremio only downloads the subtitles that it's going to show
const { arrayBuffer } = Response.prototype;
Response.prototype.arrayBuffer = async function () {
    const buffer = await arrayBuffer.call(this);
    if (buffer.byteLength < MAX_SIZE) {
        const text = decode(buffer);
        if (/^\s*[\d:]+[,.]\d+\s*-->/m.test(text)) {
            document.dispatchEvent(new CustomEvent(SUBTITLES_EVENT, { detail: text }));
        }
    }
    return buffer;
};

// Older French files aren't in UTF-8
function decode(buffer) {
    try {
        return new TextDecoder("utf-8", { fatal: true }).decode(buffer);
    } catch {
        return new TextDecoder("windows-1252").decode(buffer);
    }
}

// Stremio takes every text track for subtitles of the video. Hide ours from it: they would be in
// its menu, and it would switch them off.
const textTracks = Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, "textTracks");
Object.defineProperty(HTMLMediaElement.prototype, "textTracks", {
    ...textTracks,
    get() {
        return new Proxy(textTracks.get.call(this), {
            get(list, key) {
                const tracks = [...list].filter(track => !isTraditouTrack(track));
                if (key === Symbol.iterator) return () => tracks.values();
                if (key === "length" || /^\d+$/.test(String(key))) return tracks[key];
                const value = list[key];
                return typeof value === "function" ? value.bind(list) : value;
            },
            set(list, key, value) {
                list[key] = value;
                return true;
            },
        });
    },
});
