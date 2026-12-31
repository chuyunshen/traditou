/**
 * @jest-environment jsdom
 */
import { readFileSync } from "node:fs";
import { jest } from "@jest/globals";
import * as cues from "../content/core/cues";
import { createVideo, getShownSubtitles, installBrowser, setPlayerCaptions } from "./fakePlayer";

// jsdom can't read VTT files, so the "files" in these tests are cues in JSON
jest.unstable_mockModule("../content/core/cues", () => ({ ...cues, parseVtt: async text => JSON.parse(text) }));
const { VideoPlayerAdapter } = await import("../content/core/VideoPlayerAdapter");
const { SubtitleTranslator } = await import("../content/core/translator");
const { getDefaultLanguage } = await import("../languages");
const { services } = await import("../content/services");

const cue = (startTime, endTime, text) => ({ startTime, endTime, text });
const wait = () => jest.advanceTimersByTimeAsync(1100);

let cleanUp;
let video;

// Opens a page that is playing episode 1
async function start(hostname, mode, level, { hasTranslator = true } = {}) {
    cleanUp = installBrowser({ mode, level });
    if (!hasTranslator) delete globalThis.Translator;
    serve([]);
    const selector = services[hostname].originalSubtitlesSelector;
    document.body.innerHTML = `<main><div id="site-subtitles" class="${selector.slice(1)}"></div></main>`;
    video = createVideo("blob:episode-1");
    document.querySelector("main").append(video);
    await new VideoPlayerAdapter(services[hostname]).initialize();
}

function isSiteSubtitleVisible() {
    return getComputedStyle(document.getElementById("site-subtitles")).opacity !== "0";
}

// Answers requests with these cues, and with the word levels
function serve(cues) {
    globalThis.fetch = jest.fn(async url => ({
        ok: true,
        text: async () => url.startsWith("chrome-extension:") ? "la est sale\n\nnappe\n\n" : JSON.stringify(cues),
    }));
}

function loadFile(url, cues) {
    serve(cues);
    chrome.tabs.sendMessage(1, { type: "FETCH_SUBTITLE_FROM_PAGE", url, format: "vtt" });
}

async function openPopup() {
    const popup = new DOMParser().parseFromString(readFileSync("popup.html", "utf8"), "text/html");
    const container = document.createElement("div");
    container.append(...popup.body.children);
    document.body.append(container);
    jest.resetModules();
    await import("../settings.js");
    await wait();
}

beforeEach(() => {
    jest.useFakeTimers();
    jest.spyOn(console, "log").mockImplementation(() => {});
});

afterEach(() => {
    cleanUp();
    jest.useRealTimers();
    jest.restoreAllMocks();
    document.head.replaceChildren();
});

describe("popup options", () => {
    const shownInMode = {
        "dual-mode": ["Bonjour\n[en] Bonjour"],
        "french-mode": ["Bonjour"],
        "english-mode": ["[en] Bonjour"],
        "words-mode": ["Bonjour"], // no difficult words
        "off": [],
    };

    test.each(Object.entries(shownInMode))("%s shows the right subtitles", async (mode, expected) => {
        await start("ici.tou.tv", mode === "off" ? "dual-mode" : "off");
        setPlayerCaptions(video, [cue(1, 2, "Bonjour")]);
        await wait();

        await openPopup();
        document.getElementById(mode).click();
        await wait();

        expect(getShownSubtitles(video)).toEqual(expected);
        expect(isSiteSubtitleVisible()).toBe(mode === "off");
        expect(await chrome.storage.local.get()).toMatchObject({ mode });
    });

    test.each(Object.entries(shownInMode))("%s is remembered after a reload", async (mode, expected) => {
        await start("ici.tou.tv", mode);
        setPlayerCaptions(video, [cue(1, 2, "Bonjour")]);
        await wait();
        expect(getShownSubtitles(video)).toEqual(expected);
        expect(isSiteSubtitleVisible()).toBe(mode === "off");

        await openPopup();
        expect(document.querySelector("input:checked").id).toBe(mode);
    });

    test("shows subtitles that arrived while Traditou was off", async () => {
        await start("ici.tou.tv", "off");
        setPlayerCaptions(video, [cue(1, 2, "Bonjour")]);
        await wait();
        await chrome.storage.local.set({ mode: "dual-mode" });
        expect(getShownSubtitles(video)).toEqual(["Bonjour\n[en] Bonjour"]);
    });

    test("shows French until the translation is ready", async () => {
        await start("ici.tou.tv", "off");
        await chrome.storage.local.set({ mode: "english-mode" });
        let finishTranslation;
        jest.spyOn(SubtitleTranslator.prototype, "add").mockImplementation((cue, task) => {
            finishTranslation = () => task(async () => "Hello");
        });
        setPlayerCaptions(video, [cue(1, 2, "Bonjour")]);
        await wait();
        expect(getShownSubtitles(video)).toEqual(["Bonjour"]);
        finishTranslation();
        await wait();
        expect(getShownSubtitles(video)).toEqual(["Hello"]);
    });
});

describe("difficult words", () => {
    const text = "La nappe est sale";
    const annotated = "La <ruby><b><u>nappe</u></b><rt>tablecloth</rt></ruby> est sale";

    beforeEach(() => {
        jest.spyOn(SubtitleTranslator.prototype, "createTranslator").mockImplementation(async function () {
            this.translator = {
                translate: async sentence => sentence.includes("[nappe]") ? "The [tablecloth] is dirty" : "[en]",
            };
        });
    });

    test("translates words above the chosen level only", async () => {
        await start("telequebec.tv", "words-mode", "A1");
        loadFile("https://site/1.vtt", [cue(1, 2, text)]);
        await wait();
        expect(getShownSubtitles(video)).toEqual([annotated]);
        expect(isSiteSubtitleVisible()).toBe(false);
    });

    test("choosing a level in the popup turns the mode on and updates the subtitles", async () => {
        await start("telequebec.tv", "dual-mode");
        loadFile("https://site/1.vtt", [cue(1, 2, text)]);
        await wait();

        await openPopup();
        const select = document.getElementById("level");
        for (const [level, expected] of [["A1", annotated], ["C1", text], ["A1", annotated]]) {
            select.value = level;
            select.dispatchEvent(new Event("change"));
            await wait();
            expect(document.querySelector("input:checked").id).toBe("words-mode");
            expect(getShownSubtitles(video)).toEqual([expected]);
        }
    });

    test("still works in the next episode", async () => {
        await start("telequebec.tv", "words-mode", "A1");
        const nextVideo = createVideo("blob:episode-2");
        video.replaceWith(nextVideo);
        await wait();
        loadFile("https://site/2.vtt", [cue(1, 2, text)]);
        await wait();
        expect(getShownSubtitles(nextVideo)).toEqual([annotated]);
    });
});

describe("browsers without built-in translation", () => {
    test("shows what Google Translate makes of the page", async () => {
        await start("telequebec.tv", "dual-mode", "B1", { hasTranslator: false });
        loadFile("https://site/1.vtt", [cue(1, 2, "Bonjour")]);
        await wait();
        expect(getShownSubtitles(video)).toEqual(["Bonjour"]);

        document.documentElement.className = "translated-ltr";
        document.querySelector("#invisible-translate-wrapper span").innerHTML = "<font><font>Hello</font></font>";
        await wait();
        document.documentElement.className = "";
        expect(getShownSubtitles(video)).toEqual(["Bonjour\nHello"]);
    });

    test("the popup turns off the options that need it", async () => {
        await start("telequebec.tv", "dual-mode", "B1", { hasTranslator: false });
        await openPopup();
        expect(document.getElementById("words-mode").disabled).toBe(true);
        expect(document.getElementById("level").disabled).toBe(true);
        expect(document.getElementById("language-setting").hidden).toBe(true);
        expect(document.getElementById("dual-mode").disabled).toBe(false);
    });
});

describe("subtitle position", () => {
    const getBottom = () => document.head.textContent.match(/translateY\(-(.*?)\)/)[1];

    test("stays off the bottom edge, and above the controls while they are visible", async () => {
        await start("ici.tou.tv");
        expect(getBottom()).toBe("5%");

        const controls = document.createElement("div");
        controls.className = "rcplayer-bottom-controller rcplayer-hidden";
        document.body.append(controls);
        await wait();
        expect(getBottom()).toBe("5%");

        controls.classList.replace("rcplayer-hidden", "rcplayer-show");
        await wait();
        expect(getBottom()).toBe("100px");

        controls.classList.replace("rcplayer-show", "rcplayer-hidden");
        await wait();
        expect(getBottom()).toBe("5%");
    });
});

describe("language", () => {
    test("choosing another language translates the subtitles again", async () => {
        await start("telequebec.tv");
        loadFile("https://site/1.vtt", [cue(1, 2, "Un")]);
        await wait();

        await openPopup();
        const select = document.getElementById("language");
        expect(select.value).toBe("en"); // jsdom's browser language
        select.value = "es";
        select.dispatchEvent(new Event("change"));
        await wait();
        expect(getShownSubtitles(video)).toEqual(["Un\n[es] Un"]);
    });

    test.each([
        [["fr-CA", "es-MX", "en"], "es"],
        [["zh-TW"], "zh-Hant"],
        [["zh-CN"], "zh"],
        [["nb-NO"], "no"],
        [["fr"], "en"],
    ])("browser languages %j give %s", (languages, expected) => {
        jest.spyOn(navigator, "languages", "get").mockReturnValue(languages);
        expect(getDefaultLanguage()).toBe(expected);
    });
});

describe("next episode", () => {
    test("Tou.tv: same <video>, new source", async () => {
        await start("ici.tou.tv");
        setPlayerCaptions(video, [cue(1, 2, "Un")]);
        await wait();

        video.currentSrc = "blob:episode-2";
        setPlayerCaptions(video, [cue(1, 2, "Deux")]);
        await wait();
        expect(getShownSubtitles(video)).toEqual(["Deux\n[en] Deux"]);
    });

    test("Télé-Québec: new <video>", async () => {
        await start("telequebec.tv");
        loadFile("https://site/1.vtt", [cue(1, 2, "Un")]);
        await wait();
        expect(getShownSubtitles(video)).toEqual(["Un\n[en] Un"]);

        const nextVideo = createVideo("blob:episode-2");
        video.replaceWith(nextVideo);
        await wait();
        loadFile("https://site/2.vtt", [cue(1, 2, "Deux")]);
        await wait();
        expect(getShownSubtitles(nextVideo)).toEqual(["Deux\n[en] Deux"]);
    });

    test.each(["french-mode", "off"])("keeps the chosen mode (%s)", async mode => {
        await start("telequebec.tv", mode);
        const nextVideo = createVideo("blob:episode-2");
        video.replaceWith(nextVideo);
        await wait();
        loadFile("https://site/2.vtt", [cue(1, 2, "Deux")]);
        await wait();
        expect(getShownSubtitles(nextVideo)).toEqual(mode === "off" ? [] : ["Deux"]);
        expect(isSiteSubtitleVisible()).toBe(mode === "off");
    });

    test("ignores a file of the previous episode that arrives late", async () => {
        await start("telequebec.tv");
        await wait();
        let sendFile;
        globalThis.fetch = () => new Promise(resolve => {
            sendFile = () => resolve({ ok: true, text: async () => JSON.stringify([cue(1, 2, "Un")]) });
        });
        chrome.tabs.sendMessage(1, { type: "FETCH_SUBTITLE_FROM_PAGE", url: "https://site/1.vtt", format: "vtt" });
        video.currentSrc = "blob:episode-2";
        await wait();
        sendFile();
        await wait();
        expect(getShownSubtitles(video)).toEqual([]);
    });

    test("TV5+: an ad in its own <video> doesn't remove the subtitles", async () => {
        await start("www.tv5plus.ca");
        loadFile("https://site/1.vtt", [cue(1, 2, "Un")]);
        await wait();

        const ad = createVideo("https://ads/ad.mp4");
        ad.title = "Advertisement";
        document.querySelector("main").append(ad);
        await wait();
        ad.remove();
        await wait();
        expect(getShownSubtitles(video)).toEqual(["Un\n[en] Un"]);
        expect(getShownSubtitles(ad)).toEqual([]);
    });
});

test("fetches each subtitle file once, even though our own request is reported too", async () => {
    await start("telequebec.tv");
    loadFile("https://site/1.vtt", [cue(1, 2, "Un")]);
    chrome.tabs.sendMessage(1, { type: "FETCH_SUBTITLE_FROM_PAGE", url: "https://site/1.vtt", format: "vtt" });
    await wait();
    expect(fetch).toHaveBeenCalledTimes(1);
});
