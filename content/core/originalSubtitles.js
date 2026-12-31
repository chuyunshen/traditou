/**
 * Keeps our subtitles in step with the site's own ones, which are still on the page but hidden.
 * Prime Video puts ads into the video, so after an ad the times in its subtitle files are too early.
 */
const TOLERANCE = 0.5; // seconds

function withoutSpaces(text) {
    return text.replace(/\s+/g, "");
}

export function getOriginalText(selector) {
    return withoutSpaces([...document.querySelectorAll(selector)].map(element => element.textContent).join(""));
}

/**
 * Call this when the site has just started to show originalText. Returns by how many seconds the
 * cues have to move for that line to start now, or 0 if they are fine.
 */
export function getShift(originalText, cues, currentTime) {
    const matches = cues.filter(({ text }) => withoutSpaces(text) === originalText);
    const isInStep = matches.some(({ startTime, endTime }) =>
        currentTime > startTime - TOLERANCE && currentTime < endTime + TOLERANCE);
    // A line like "[rires]" can be anywhere, so wait for one that is there only once
    if (isInStep || matches.length !== 1) return 0;
    return currentTime - matches[0].startTime;
}
