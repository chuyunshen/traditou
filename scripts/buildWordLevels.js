/**
 * Makes data/wordLevels.txt, which has the French words that are known at each level (A2 to C1), one
 * level per line. Words that aren't in it are harder than C1, or not French.
 *
 *     curl -LO https://www.lexique.org/databases/Lexique383/Lexique383.tsv
 *     node scripts/buildWordLevels.js Lexique383.tsv
 *
 * A2, B1 and B2 come from taughtWords.txt, since a common word isn't always an easy one. C1 is
 * estimated from how common a word is in films and books. That, and the forms of each word ("mange",
 * "mangeons"), are from Lexique 3.83 (http://www.lexique.org, CC BY-SA 4.0).
 */
import { readFileSync, writeFileSync } from "node:fs";

const LEVELS = ["A2", "B1", "B2", "C1"];
const C1 = LEVELS.indexOf("C1");
// How many of the most common words (dictionary forms) someone knows at C1
const WORDS_KNOWN_AT_C1 = 10000;
// Subtitles are speech, so films count for more than books
const FILM_WEIGHT = 0.75;

const [header, ...rows] = readFileSync(process.argv[2], "utf8").trim().split("\n").map(line => line.split("\t"));
const column = Object.fromEntries(header.map((name, index) => [name, index]));

const levels = new Map(); // dictionary form -> index in LEVELS
let level;
for (const line of readFileSync("scripts/taughtWords.txt", "utf8").split("\n")) {
    if (line.startsWith("#")) {
        const heading = LEVELS.indexOf(line.slice(2, 4));
        if (heading !== -1) level = heading;
    } else {
        for (const word of line.split(" ").filter(Boolean)) levels.set(word.replaceAll("_", " "), level);
    }
}

const frequencies = new Map(); // dictionary form -> frequency
for (const row of rows) {
    const frequency = FILM_WEIGHT * row[column.freqlemfilms2] + (1 - FILM_WEIGHT) * row[column.freqlemlivres];
    const lemma = row[column.lemme];
    frequencies.set(lemma, Math.max(frequency, frequencies.get(lemma) ?? 0));
}
[...frequencies].sort((a, b) => b[1] - a[1]).slice(0, WORDS_KNOWN_AT_C1).forEach(([lemma]) => {
    if (!levels.has(lemma)) levels.set(lemma, C1);
});

const words = new Map(); // word as written -> its easiest level
function addWord(word, level) {
    if (level < (words.get(word) ?? Infinity)) words.set(word, level);
}
const isInterjection = row => row[column.cgram] === "ONO";
// "Pouce!" is an interjection, but "pouce" is a word to learn
const notInterjections = new Set(rows.filter(row => !isInterjection(row)).map(row => row[column.ortho]));
for (const row of rows) {
    const word = row[column.ortho];
    const isEasy = row[column.cgram] === "ADJ:num" || (isInterjection(row) && !notInterjections.has(word));
    const level = isEasy ? 0 : Math.min(levels.get(row[column.lemme]) ?? Infinity, levels.get(word) ?? Infinity);
    addWord(word, level);
    // "parce" only exists as part of "parce que"
    if (word.includes(" ")) word.split(" ").forEach(part => addWord(part, level));
}

const lines = LEVELS.map((_, level) =>
    [...words].filter(([word, wordLevel]) => wordLevel === level && !word.includes(" ")).map(([word]) => word).sort().join(" "));
writeFileSync("data/wordLevels.txt", lines.join("\n") + "\n");
console.log(lines.map((line, level) => `${LEVELS[level]}: ${line.split(" ").length} words`).join(", "));
console.log("Not in Lexique:", [...levels.keys()].filter(word => !frequencies.has(word) && !words.has(word)).join(", "));
