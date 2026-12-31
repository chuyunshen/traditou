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
const { services } = await import("../content/services");

const cue = (startTime, endTime, text) => ({ startTime, endTime, text });
const wait = () => jest.advanceTimersByTimeAsync(1100);

let cleanUp;
let video;

// Opens a page that is playing episode 1
async function start(hostname, savedMode) {
    cleanUp = installBrowser({ savedMode });
    const selector = services[hostname].originalSubtitlesSelector;
    document.body.innerHTML = `<main><div id="site-subtitles" class="${selector.slice(1)}"></div></main>`;
    video = createVideo("blob:episode-1");
    document.querySelector("main").append(video);
    await new VideoPlayerAdapter(services[hostname]).initialize();
}

function isSiteSubtitleVisible() {
    return getComputedStyle(document.getElementById("site-subtitles")).display !== "none";
}

function loadFile(url, cues) {
    globalThis.fetch = jest.fn(async () => ({ ok: true, text: async () => JSON.stringify(cues) }));
    chrome.tabs.sendMessage(1, { type: "FETCH_SUBTITLE_FROM_PAGE", url, format: "vtt" });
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
        "off": [],
    };

    async function openPopup() {
        const popup = new DOMParser().parseFromString(readFileSync("popup.html", "utf8"), "text/html");
        const container = document.createElement("div");
        container.append(...popup.body.children);
        document.body.append(container);
        jest.resetModules();
        await import("../popup.js");
        await wait();
    }

    test.each(Object.entries(shownInMode))("%s shows the right subtitles", async (mode, expected) => {
        await start("ici.tou.tv", mode === "off" ? "dual-mode" : "off");
        setPlayerCaptions(video, [cue(1, 2, "Bonjour")]);
        await wait();

        await openPopup();
        document.getElementById(mode).click();

        expect(getShownSubtitles(video)).toEqual(expected);
        expect(isSiteSubtitleVisible()).toBe(mode === "off");
        expect(chrome.storage.local.set).toHaveBeenCalledWith({ mode });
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
        chrome.tabs.sendMessage(1, { type: "mode", mode: "dual-mode" });
        expect(getShownSubtitles(video)).toEqual(["Bonjour\n[en] Bonjour"]);
    });

    test("shows French until the translation is ready", async () => {
        await start("ici.tou.tv", "off");
        chrome.tabs.sendMessage(1, { type: "mode", mode: "english-mode" });
        let finishTranslation;
        jest.spyOn(SubtitleTranslator.prototype, "add").mockImplementation(spans => {
            finishTranslation = () => spans.forEach((_, span) => { span.textContent = "Hello"; });
        });
        setPlayerCaptions(video, [cue(1, 2, "Bonjour")]);
        await wait();
        expect(getShownSubtitles(video)).toEqual(["Bonjour"]);
        finishTranslation();
        await wait();
        expect(getShownSubtitles(video)).toEqual(["Hello"]);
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
