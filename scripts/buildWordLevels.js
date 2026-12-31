/**
 * Makes data/wordLevels.txt, which has the French words of each level (A1 to C1), one level per
 * line. Words that aren't in it are harder than C1, or not French.
 *
 *     curl -LO https://www.lexique.org/databases/Lexique383/Lexique383.tsv
 *     node scripts/buildWordLevels.js Lexique383.tsv
 *
 * Levels are estimated from how common a word is in films and books, using Lexique 3.83
 * (http://www.lexique.org, CC BY-SA 4.0). The limits were compared with a CEFR word list: with
 * the one for B1, 73% of the A1-B1 words and 10% of the harder words are "B1 or easier".
 */
import { readFileSync, writeFileSync } from "node:fs";

// How many of the most common words (dictionary forms) someone knows at A1, A2, B1, B2 and C1
const WORDS_KNOWN = [1000, 2000, 3500, 7000, 13000];
// Subtitles are speech, so films count for more than books
const FILM_WEIGHT = 0.75;

const [header, ...rows] = readFileSync(process.argv[2], "utf8").trim().split("\n").map(line => line.split("\t"));
const column = Object.fromEntries(header.map((name, index) => [name, index]));

const frequencies = new Map(); // dictionary form -> frequency
for (const row of rows) {
    const frequency = FILM_WEIGHT * row[column.freqlemfilms2] + (1 - FILM_WEIGHT) * row[column.freqlemlivres];
    const lemma = row[column.lemme];
    frequencies.set(lemma, Math.max(frequency, frequencies.get(lemma) ?? 0));
}

const levels = new Map(); // dictionary form -> 0 (A1) to 4 (C1)
[...frequencies].sort((a, b) => b[1] - a[1]).forEach(([lemma], rank) => {
    const level = WORDS_KNOWN.findIndex(count => rank < count);
    if (level !== -1) levels.set(lemma, level);
});

const words = new Map(); // word as written -> its easiest level
function addWord(word, level) {
    if (level < (words.get(word) ?? Infinity)) words.set(word, level);
}
for (const row of rows) {
    const isInterjectionOrNumber = ["ONO", "ADJ:num"].includes(row[column.cgram]);
    const level = isInterjectionOrNumber ? 0 : levels.get(row[column.lemme]);
    if (level === undefined) continue;
    const word = row[column.ortho];
    addWord(word, level);
    // "parce" only exists as part of "parce que"
    if (word.includes(" ")) word.split(" ").forEach(part => addWord(part, level));
}

const lines = WORDS_KNOWN.map((_, level) =>
    [...words].filter(([word, wordLevel]) => wordLevel === level && !word.includes(" ")).map(([word]) => word).sort().join(" "));
writeFileSync("data/wordLevels.txt", lines.join("\n") + "\n");
console.log(lines.map(line => line.split(" ").length).join(", "), "words");
