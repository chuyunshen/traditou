/**
 * Reading and reshaping cues. Everything here returns plain { startTime, endTime, text } objects.
 */

export async function parseVtt(vtt) {
    const video = document.createElement("video");
    const track = document.createElement("track");
    const url = URL.createObjectURL(new Blob([vtt], { type: "text/vtt" }));
    track.default = true;
    video.append(track);
    try {
        await new Promise((resolve, reject) => {
            track.onload = resolve;
            track.onerror = () => reject(new Error("Invalid VTT file"));
            track.src = url;
        });
        return [...track.track.cues];
    } finally {
        URL.revokeObjectURL(url);
    }
}

// SRT files are almost the same as WebVTT. Some have positions like {\an8}, which WebVTT doesn't know.
export function srtToVtt(srt) {
    if (srt.trimStart().startsWith("WEBVTT")) return srt;
    const cues = srt
        .replace(/\r\n?/g, "\n")
        .replace(/\{\\[^}\n]*\}/g, "")
        .replace(/^.*-->.*$/gm, times => times.replace(/(\d+):(\d+):(\d+)[,.](\d+)/g, (_, hours, ...rest) => {
            const [minutes, seconds, fraction] = rest;
            return `${hours.padStart(2, "0")}:${minutes}:${seconds}.${fraction.padEnd(3, "0")}`;
        }));
    return `WEBVTT\n\n${cues}`;
}

// Text of a cue, one entry per line, without tags like <b> or <c.white.bg_black>
export function getLines(cue) {
    return cue.text
        .split("\n")
        .map(line => line.replace(/<\/?[a-z][^>]*>/gi, "").replace(/\s+/g, " ").trim())
        .filter(Boolean);
}

// Players also use VTT files for seek bar previews, where every cue is an image URL
export function isThumbnailTrack(cues) {
    const imageCue = /^https?:\/\/\S+$|^\S+\.(jpe?g|png|webp)\S*$|#xywh=/i;
    return cues.length > 0 && cues.every(cue => imageCue.test(cue.text.trim()));
}

// Chrome's own language detection
export async function isFrench(cues) {
    const { languages } = await chrome.i18n.detectLanguage(cues.map(cue => getLines(cue).join(" ")).join("\n"));
    return languages[0]?.language === "fr";
}

export function flattenCues(cues) {
    return cues.map(cue => ({
        startTime: cue.startTime,
        endTime: cue.endTime,
        text: getLines(cue).join(" "),
    }));
}

// Some sites cut their subtitles into short files that each start from zero. The header says
// where the file belongs in the video, on a 90 kHz clock.
export function getTimeOffset(vtt) {
    const timestamp = vtt.match(/^X-TIMESTAMP-MAP=.*MPEGTS:(\d+)/m);
    return timestamp ? Number(timestamp[1]) / 90000 : 0;
}

export function shiftCues(cues, seconds) {
    return cues.map(cue => ({
        startTime: cue.startTime + seconds,
        endTime: cue.endTime + seconds,
        text: cue.text,
    }));
}

/**
 * Brightcove stitches ads into the video but leaves them out of the subtitle times. The playlist
 * has the real position of each file, and the file's path has the times it covers in milliseconds:
 * .../30000/60000/0/segment4.vtt
 * Returns how many seconds to shift each file, by URL without the query.
 */
export function getPlaylistOffsets(playlist) {
    const offsets = new Map();
    let position = 0;
    let duration = 0;
    for (const line of playlist.split(/\r?\n/)) {
        if (line.startsWith("#EXTINF:")) {
            duration = parseFloat(line.slice("#EXTINF:".length));
        } else if (line && !line.startsWith("#")) {
            const url = line.split("?")[0];
            const start = url.match(/\/(\d+)\/\d+\/\d+\/[^/]+\.vtt$/);
            if (start) offsets.set(url, position - Number(start[1]) / 1000);
            position += duration;
        }
    }
    return offsets;
}
