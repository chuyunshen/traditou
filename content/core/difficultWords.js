import { getFrenchEquivalent, isCommonInQuebec, isUntranslatable } from "./quebecWords";

export const DEFAULT_LEVEL = "B1";
const LEVELS = ["A2", "B1", "B2", "C1"]; // The lines of data/wordLevels.txt. A1 gets nearly all words.
// The only words that an absolute beginner (A1) doesn't need, besides those of one or two letters
const ARTICLES = new Set(["les", "des", "une", "aux"]);

// The apostrophes of these words don't separate two words
const WORD = /aujourd['’]hui|quelqu['’]une?s?|t['’]sais|\p{L}+(?:-\p{L}+)*/giu;
const SENTENCE_START = /(^|[.?!…:;"“”«»()[\]♪–-])\s*$/;

// They get more words translated: also common Québec words, which courses don't teach, and words that
// only look like their translation
const isBeginner = level => level === "A1" || level === "A2";

let wordLevels = null; // Map: word -> index in LEVELS

// See scripts/buildWordLevels.js
async function loadWordLevels() {
    if (!wordLevels) {
        const response = await fetch(chrome.runtime.getURL("data/wordLevels.txt"));
        const lines = (await response.text()).trim().split("\n");
        wordLevels = new Map(lines.flatMap((line, level) => line.split(" ").map(word => [word, level])));
    }
    return wordLevels;
}

function normalize(word) {
    return word.toLowerCase().replace(/’/g, "'").replace(/œ/g, "oe");
}

/**
 * Finds the words someone of this level may not know: "B1" gives the B2 words and up, "A1" gives
 * nearly all words.
 * Returns their positions in the text as { word, start, end }.
 */
export function findDifficultWords(text, level, wordLevels) {
    const userLevel = LEVELS.indexOf(level);

    const isDifficult = ({ word, start }) => {
        const normalized = normalize(word);
        if (word.length < 3 || isUntranslatable(normalized)) return false;
        const isCommon = isCommonInQuebec(normalized);
        if (isCommon && !isBeginner(level)) return false;
        const wordLevel = wordLevels.get(normalized);
        if (/^\p{Lu}/u.test(word)) {
            // Probably a name
            const isAtStart = SENTENCE_START.test(text.slice(0, start));
            if (!isAtStart || (wordLevel === undefined && !isCommon)) return false;
        }
        if (level === "A1") return !ARTICLES.has(normalized);
        return getFrenchEquivalent(normalized) !== null || wordLevel === undefined || wordLevel > userLevel;
    };

    const words = [];
    for (const { 0: word, index } of text.matchAll(WORD)) {
        // The "l" of "l'heure" or "jusqu" of "jusqu'à"
        const isElided = /^['’]\p{L}/u.test(text.slice(index + word.length));
        if (isElided || /['’]/.test(word)) continue;
        if (wordLevels.has(normalize(word))) {
            words.push({ word, start: index, end: index + word.length });
            continue;
        }
        // "sais-tu" isn't in the list, but "sais" and "tu" are
        for (const part of word.matchAll(/\p{L}+/gu)) {
            const start = index + part.index;
            words.push({ word: part[0], start, end: start + part[0].length });
        }
    }
    return words.filter(isDifficult);
}

// "célébrer" and "celebrate" are too similar for the translation to be of any help. For a beginner
// they have to be the same, like "train". This depends on the language: nothing looks like Chinese.
export function isObvious(word, translation, level) {
    const [a, b] = [word, translation].map(text =>
        normalize(text).normalize("NFD").replace(/\p{M}/gu, ""));
    if (a === b) return true;
    if (isBeginner(level)) return false;
    let shared = 0;
    while (shared < a.length && a[shared] === b[shared]) shared++;
    return shared >= 4 && shared >= 0.6 * Math.min(a.length, b.length);
}

// Translates a word as it is used in the text: "avocat" is a lawyer or an avocado
async function translateWord({ word, start, end }, text, translate) {
    const equivalent = getFrenchEquivalent(normalize(word));
    if (equivalent) return translate(equivalent);

    // Subtitles can have brackets of their own, e.g. for who is speaking
    const [before, after] = [text.slice(0, start), text.slice(end)].map(part =>
        part.replaceAll("[", "(").replaceAll("]", ")"));
    const translation = await translate(`${before}[${word}]${after}`);
    // The brackets are usually still around the word after translating
    return translation.match(/\[([^\][]+)\]/)?.[1] ?? translate(word);
}

/**
 * Returns the text as a WebVTT cue in which the difficult words are bold and underlined, with
 * their translation underneath.
 */
export async function annotateDifficultWords(text, level, translate) {
    let annotated = "";
    let position = 0;
    for (const difficultWord of findDifficultWords(text, level, await loadWordLevels())) {
        const { word, start, end } = difficultWord;
        const translation = (await translateWord(difficultWord, text, translate)).trim();
        if (!translation || isObvious(word, translation, level)) continue;
        annotated += `${text.slice(position, start)}<ruby><b><u>${word}</u></b><rt>${translation}</rt></ruby>`;
        position = end;
    }
    return annotated + text.slice(position);
}
