/**
 * Keeps our subtitles in step with the site's own ones, which are still on the page but hidden.
 * Prime Video puts ads into the video, so after an ad the times in its subtitle files are too early.
 */
import { getLines } from "./cues";

const TOLERANCE = 0.5; // seconds
const START_TOLERANCE = 0.2;

function withoutSpaces(text) {
    return text.replace(/\s+/g, "");
}

// From the page, or from the player's own text track
export function getOriginalText(selector, track = null) {
    const elements = [...document.querySelectorAll(selector)].map(element => element.textContent);
    const cues = [...track?.activeCues ?? []].flatMap(getLines);
    return withoutSpaces([...elements, ...cues].join(""));
}

/**
 * Call this when the site has just started to show originalText. Returns by how many seconds the
 * cues have to move for that line to start now, or 0 if they are fine. After skipping in the video,
 * the line can have started earlier. Use hasJustStarted if not, to notice small differences too.
 */
export function getShift(originalText, cues, currentTime, hasJustStarted = false) {
    const matches = cues.filter(({ text }) => withoutSpaces(text) === originalText);
    const isInStep = matches.some(({ startTime, endTime }) => (hasJustStarted
        ? Math.abs(currentTime - startTime) < START_TOLERANCE
        : currentTime > startTime - TOLERANCE && currentTime < endTime + TOLERANCE));
    // A line like "[rires]" can be anywhere, so wait for one that is there only once
    if (isInStep || matches.length !== 1) return 0;
    return currentTime - matches[0].startTime;
}
