import { getTimescale, parseMp4Vtt } from "../content/core/mp4Vtt";
import { createFile, init, toArrayBuffer } from "./mp4Files";

test("reads the times and the text", () => {
    const timescale = getTimescale(init);
    expect(timescale).toBe(48000);
    const samples = [[1, ""], [2, "Il fait froid,\nmaintenant."], [1, "Déjà?"]];
    const cues = [
        { startTime: 9, endTime: 11, text: "Il fait froid,\nmaintenant." },
        { startTime: 11, endTime: 12, text: "Déjà?" },
    ];
    expect(parseMp4Vtt(createFile(8, samples), timescale)).toEqual(cues);
    expect(parseMp4Vtt(createFile(8, samples, 1), timescale)).toEqual(cues);
});

test("only the first file has the number of units per second", () => {
    expect(getTimescale(createFile(0, [[4, ""]]))).toBe(null);
    expect(() => parseMp4Vtt(createFile(0, [[4, "Un"]]), null)).toThrow("Invalid MP4 subtitles");
});

test("refuses other files", () => {
    expect(() => parseMp4Vtt(toArrayBuffer(Buffer.from("<html></html>")), 48000)).toThrow("Invalid MP4 subtitles");
});
