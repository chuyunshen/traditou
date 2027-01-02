import { getLines } from "./cues";

// A merged subtitle is complete once it has this many lines
const LINES_PER_SUBTITLE = 3;
// Show an unfinished subtitle rather than wait for more lines when it is due this soon
const SHOW_BEFORE_SECONDS = 3;
// A bigger gap between two cues means a pause, or that the user has skipped to another part of the video
const MAX_GAP_SECONDS = 2;
const SENTENCE_END = /[.!?…]["”»)\]]*$/;

/**
 * TV captions roll: each cue repeats the previous lines and adds a new one, which is hard to read.
 *     cue 1: a b      cue 2: b c      cue 3: c d e      cue 4: d e f
 * This merges them into subtitles that don't repeat: "a b c", "d e f".
 * In live captions, the last line also grows a few letters at a time: "Je", "Je suis", "Je suis venu".
 * Some shows have captions that don't roll. Those are only merged in the middle of a sentence.
 * Cues are added a few at a time, as the player loads them.
 */
export class RollingCueMerger {
    constructor() {
        this.lines = [];
        this.previousLines = [];
        this.startTime = null;
        this.endTime = null;
        this.seenCues = new Set();
    }

    // Returns the subtitles completed by these cues
    add(cues) {
        const subtitles = [];
        for (const cue of cues) {
            // Going back in the video makes some players load the same cues again
            const key = `${cue.startTime} ${cue.text}`;
            if (this.seenCues.has(key) || getLines(cue).length === 0) continue;
            this.seenCues.add(key);

            // Wait for a new line before finishing a complete subtitle: until then, the next cues
            // only show it for longer
            const hasNewLines = this.hasNewLines(cue);
            const isComplete = this.lines.length >= LINES_PER_SUBTITLE && hasNewLines;
            const isAfterSkip = Math.abs(cue.startTime - this.endTime) > MAX_GAP_SECONDS;
            const isNextSentence = SENTENCE_END.test(this.lines.at(-1)) && !this.repeatsLines(cue);
            if (isComplete || isAfterSkip || isNextSentence) subtitles.push(...this.flush());
            // The same words said again later are not a repeated line
            if (isAfterSkip) this.previousLines = [];

            if (this.lines.length === 0 && !hasNewLines && !isAfterSkip) {
                // Its subtitle was already shown early, so keep showing it
                subtitles.push({ startTime: cue.startTime, endTime: cue.endTime, text: this.previousLines.join(" ") });
                this.endTime = cue.endTime;
            } else {
                this.addLines(cue);
            }
        }
        return subtitles;
    }

    // Returns the unfinished subtitle if it can't wait any longer
    takeDue(currentTime) {
        return this.startTime < currentTime + SHOW_BEFORE_SECONDS ? this.flush() : [];
    }

    hasNewLines(cue) {
        const grownLine = this.getGrownLine(cue);
        return this.getNewLines(cue).some(line => line !== grownLine);
    }

    getNewLines(cue) {
        return getLines(cue).filter(line => !this.previousLines.includes(line) && !this.lines.includes(line));
    }

    repeatsLines(cue) {
        return Boolean(this.getGrownLine(cue)) || getLines(cue).some(line => this.lines.includes(line));
    }

    // Returns our last line with the letters that this cue adds to it, if it does
    getGrownLine(cue) {
        const lastLine = this.lines.at(-1);
        if (!lastLine || getLines(cue).includes(lastLine)) return undefined;
        return this.getNewLines(cue).find(line => line.startsWith(lastLine));
    }

    addLines(cue) {
        const newLines = this.getNewLines(cue);
        if (this.lines.length === 0) this.startTime = cue.startTime;
        if (this.getGrownLine(cue)) this.lines.pop(); // newLines has all of it
        this.endTime = cue.endTime;
        this.lines = [...this.lines, ...new Set(newLines)];
    }

    flush() {
        if (this.lines.length === 0) return [];
        const subtitle = { startTime: this.startTime, endTime: this.endTime, text: this.lines.join(" ") };
        this.previousLines = this.lines;
        this.lines = [];
        return [subtitle];
    }
}
