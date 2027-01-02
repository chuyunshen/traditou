/**
 * Reads WebVTT subtitles that are inside MP4 files. Crave sends its subtitles like this, and TV5+
 * those of copy-protected shows: a file that describes them (SUB0_init.mp4), then one file for
 * every few seconds (SUB0_00000001.m4s). An MP4 file consists of boxes, which can contain other boxes.
 */

const HEADER_SIZE = 8; // of a box: its size and its type, 4 bytes each

// Returns the contents of the boxes at this path: find(file, "moof", "traf") finds file > moof > traf
function find(view, type, ...path) {
    const found = [];
    for (let start = 0; start + HEADER_SIZE <= view.byteLength;) {
        const size = view.getUint32(start);
        if (size < HEADER_SIZE || start + size > view.byteLength) break;
        const boxType = String.fromCharCode(...[4, 5, 6, 7].map(index => view.getUint8(start + index)));
        if (boxType === type) {
            const content = new DataView(view.buffer, view.byteOffset + start + HEADER_SIZE, size - HEADER_SIZE);
            found.push(...(path.length > 0 ? find(content, ...path) : [content]));
        }
        start += size;
    }
    return found;
}

// Times that can be 4 or 8 bytes long, depending on the version of the box
const getTime = (view, offset) =>
    view.getUint8(0) === 1 ? Number(view.getBigUint64(offset)) : view.getUint32(offset);

// Units per second of the times in the other files. Only the first file has it, others give null.
export function getTimescale(buffer) {
    const [mdhd] = find(new DataView(buffer), "moov", "trak", "mdia", "mdhd");
    return mdhd ? mdhd.getUint32(mdhd.getUint8(0) === 1 ? 20 : 12) : null;
}

// How long each sample is on the screen, and its size in the file
function getSamples(trun) {
    const flags = trun.getUint32(0);
    if (!(flags & 0x100) || !(flags & 0x200)) throw new Error("MP4 subtitles without durations or sizes");
    const count = trun.getUint32(4);
    const start = 8 + (flags & 0x1 ? 4 : 0) + (flags & 0x4 ? 4 : 0);
    // Each sample has a number for every one of these flags. The duration and the size come first.
    const length = [0x100, 0x200, 0x400, 0x800].filter(flag => flags & flag).length * 4;
    return Array.from({ length: count }, (_, index) => ({
        duration: trun.getUint32(start + index * length),
        size: trun.getUint32(start + index * length + 4),
    }));
}

export function parseMp4Vtt(buffer, timescale) {
    const file = new DataView(buffer);
    const [tfdt] = find(file, "moof", "traf", "tfdt");
    const [trun] = find(file, "moof", "traf", "trun");
    const [mdat] = find(file, "mdat");
    if (!timescale || !tfdt || !trun || !mdat) throw new Error("Invalid MP4 subtitles");

    // A sample is a "vttc" box with the text in "payl", or an empty one while there is no subtitle
    const cues = [];
    let time = getTime(tfdt, 4);
    let position = 0;
    for (const { duration, size } of getSamples(trun)) {
        const sample = new DataView(mdat.buffer, mdat.byteOffset + position, size);
        for (const text of find(sample, "vttc", "payl")) {
            cues.push({
                startTime: time / timescale,
                endTime: (time + duration) / timescale,
                text: new TextDecoder().decode(text),
            });
        }
        time += duration;
        position += size;
    }
    return cues;
}
