/** Makes MP4 files with WebVTT subtitles, like those of TV5+ and Crave. */
const number = (value, bytes = 4) => {
    const buffer = Buffer.alloc(bytes);
    buffer.writeUIntBE(value, bytes > 6 ? bytes - 6 : 0, Math.min(bytes, 6));
    return buffer;
};
const box = (type, ...contents) => {
    const content = Buffer.concat(contents);
    return Buffer.concat([number(content.length + 8), Buffer.from(type), content]);
};
export const toArrayBuffer = buffer => new Uint8Array(buffer).buffer;

// The first file, which has the number of units per second
export const init = toArrayBuffer(Buffer.concat([
    box("ftyp", Buffer.from("cwvt")),
    box("moov", box("trak", box("mdia", box("mdhd", number(0), number(1), number(1), number(48000), number(0))))),
]));

// One of the other files, with [seconds, text] samples
export function createFile(startTime, samples, version = 0) {
    const contents = samples.map(([, text]) =>
        box("vttc", ...(text ? [box("vsid", number(0)), box("sttg", Buffer.from("line:90%")), box("payl", Buffer.from(text))] : [])));
    const trun = samples.flatMap(([seconds], index) =>
        [number(seconds * 48000), number(contents[index].length), number(0)]);
    return toArrayBuffer(Buffer.concat([
        box("styp", Buffer.from("msdh")),
        box("moof", box("mfhd", number(0), number(1)), box("traf",
            box("tfdt", number(version, 1), number(0, 3), number(startTime * 48000, version ? 8 : 4)),
            box("trun", number(0xb05), number(samples.length), number(0), number(0), ...trun))),
        box("mdat", ...contents),
    ]));
}
