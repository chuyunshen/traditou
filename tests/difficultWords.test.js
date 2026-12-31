import { readFileSync } from "node:fs";
import { jest } from "@jest/globals";
import { annotateDifficultWords, findDifficultWords, isObvious } from "../content/core/difficultWords";

const file = readFileSync("data/wordLevels.txt", "utf8");
const wordLevels = new Map(file.trim().split("\n").flatMap((line, level) => line.split(" ").map(word => [word, level])));
const find = (text, level = "B1") => findDifficultWords(text, level, wordLevels).map(({ word }) => word);

test("finds the words above the level", () => {
    const text = "Il a hébergé son frère et mis la nappe sur la table";
    expect(find(text, "B1")).toEqual(["hébergé", "nappe"]);
    expect(find(text, "C1")).toEqual([]);
    expect(find("Je suis allé à la maison parce que j'étais fatigué", "A2")).toEqual([]);
});

test("gives an absolute beginner nearly all words", () => {
    expect(find("Bonjour Ricardo, je mange les pommes de mon frère", "A1"))
        .toEqual(["Bonjour", "mange", "pommes", "mon", "frère"]);
});

test("handles apostrophes, hyphens and ligatures", () => {
    expect(find("Aujourd’hui, qu'est-ce qu’on fait jusqu'à midi? Quelqu'un vient-il? Sais-tu, le cœur...")).toEqual([]);
    expect(find("C'est l’héritage")).toEqual(["héritage"]);
});

test("skips names", () => {
    expect(find("Bonjour Véronique! Ricardo est là")).toEqual([]);
});

test("skips common Québec words, but not the less common ones", () => {
    expect(find("Ma blonde a pris mon char, faque chus tanné de la chicane")).toEqual(expect.arrayContaining(["tanné", "chicane"]));
    expect(find("Ma blonde a pris mon char, mon chum est niaiseux, t'sais")).toEqual([]);
});

test("gives an absolute beginner the common Québec words too", () => {
    expect(find("Tsé, ma blonde a une poutine dans son char", "A1")).toEqual(["Tsé", "blonde", "dans", "son", "char"]);
    expect(find("Tsé, ma blonde a une poutine dans son char", "A2")).toEqual([]);
});

test("ignores translations that look like the word", () => {
    expect(isObvious("célébrer", "celebrate")).toBe(true);
    expect(isObvious("dirty", "Dirty")).toBe(true);
    expect(isObvious("avocat", "lawyer")).toBe(false);
    expect(isObvious("nappe", "tablecloth")).toBe(false);
});

test("an absolute beginner only misses translations that are the same word", () => {
    expect(isObvious("vallée", "valley", "A2")).toBe(true);
    expect(isObvious("vallée", "valley", "A1")).toBe(false);
    expect(isObvious("Train", "train", "A1")).toBe(true);
});

describe("annotating", () => {
    beforeAll(() => {
        globalThis.chrome = { runtime: { getURL: path => path } };
        globalThis.fetch = async () => ({ text: async () => file });
    });

    test("translates a word as it is used in the sentence", async () => {
        const translate = jest.fn(async () => "He [hosted] his brother");
        expect(await annotateDifficultWords("Il a hébergé son frère", "B1", translate))
            .toBe("Il a <ruby><b><u>hébergé</u></b><rt>hosted</rt></ruby> son frère");
        expect(translate.mock.calls).toEqual([["Il a [hébergé] son frère"]]);
    });

    test("isn't confused by brackets in the subtitle", async () => {
        const translate = jest.fn(async () => "(Julie) The [tablecloth] (laughs)");
        expect(await annotateDifficultWords("[Julie] La nappe [rires]", "B1", translate))
            .toBe("[Julie] La <ruby><b><u>nappe</u></b><rt>tablecloth</rt></ruby> [rires]");
        expect(translate.mock.calls[0]).toEqual(["(Julie) La [nappe] (rires)"]);
    });

    test("translates the word alone if the brackets are lost", async () => {
        const translate = async text => text === "nappe" ? "tablecloth" : "The tablecloth";
        expect(await annotateDifficultWords("La nappe", "B1", translate)).toContain("<rt>tablecloth</rt>");
    });

    test("translates common Québec words for an absolute beginner", async () => {
        const translate = async text => ({ voiture: "car", copine: "girlfriend" })[text] ?? "";
        expect(await annotateDifficultWords("ma blonde, un char", "A1", translate))
            .toBe("ma <ruby><b><u>blonde</u></b><rt>girlfriend</rt></ruby>, un <ruby><b><u>char</u></b><rt>car</rt></ruby>");
    });

    test("translates Québec words by their standard French equivalent", async () => {
        const translate = async text => ({ "fatigué": "tired" })[text];
        expect(await annotateDifficultWords("Je suis tannée", "B1", translate)).toContain("<u>tannée</u></b><rt>tired</rt>");
    });
});
