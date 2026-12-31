const TTML = "http://www.w3.org/ns/ttml";

// "00:01:02.500" -> 62.5
function parseTime(time) {
    return time.split(":").reduce((total, part) => total * 60 + Number(part), 0);
}

/**
 * Reads the subtitle files of Prime Video. Returns { startTime, endTime, text } objects. The files
 * also name their language, but it can be wrong: some French ones say "en".
 *
 * A file is a TTML document, or an MP4 file with several of them, one for each part of the video.
 */
export function parseTtml(file) {
    const documents = file.match(/<tt[\s>].*?<\/tt>/gs);
    if (!documents) throw new Error("Invalid TTML file");

    const cues = [];
    for (const cue of documents.flatMap(parseDocument)) {
        // A subtitle that is on the screen when a part ends is in the next part too
        const previous = cues.at(-1);
        if (previous?.text === cue.text && cue.startTime <= previous.endTime) {
            previous.endTime = Math.max(previous.endTime, cue.endTime);
        } else {
            cues.push(cue);
        }
    }
    return cues;
}

function parseDocument(ttml) {
    const xml = new DOMParser().parseFromString(ttml, "application/xml");
    return [...xml.getElementsByTagNameNS(TTML, "p")].map(paragraph => {
        for (const lineBreak of [...paragraph.getElementsByTagNameNS(TTML, "br")]) lineBreak.replaceWith("\n");
        return {
            startTime: parseTime(paragraph.getAttribute("begin")),
            endTime: parseTime(paragraph.getAttribute("end")),
            text: paragraph.textContent,
        };
    });
}
