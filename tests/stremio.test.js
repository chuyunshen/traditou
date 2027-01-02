/**
 * @jest-environment jsdom
 */
import { jest } from "@jest/globals";
import * as cues from "../content/core/cues";
import { getShift } from "../content/core/originalSubtitles";
import { SUBTITLES_EVENT } from "../content/stremio/subtitlesEvent";
import { createVideo, getShownSubtitles, installBrowser, setPlayerCaptions } from "./fakePlayer";

// jsdom can't read VTT files, so the "files" in these tests are cues in JSON
jest.unstable_mockModule("../content/core/cues", () => ({
    ...cues,
    srtToVtt: text => text,
    parseVtt: async text => JSON.parse(text),
}));
const { VideoPlayerAdapter } = await import("../content/core/VideoPlayerAdapter");
const { services } = await import("../content/services");

const wait = () => jest.advanceTimersByTimeAsync(1100);
const cue = (startTime, endTime, text) => ({ startTime, endTime, text });
const FRENCH = [cue(0, 2, "La brume effleure la vallée")];
const ENGLISH = [cue(0, 2, "The mist brushes the valley")];

let cleanUp;
let video;
let original;

beforeEach(async () => {
    jest.useFakeTimers();
    jest.spyOn(console, "log").mockImplementation(() => {});
    cleanUp = installBrowser({ mode: "dual-mode" });
    chrome.i18n = { detectLanguage: async text => ({ languages: [{ language: /\b(la|le)\b/i.test(text) ? "fr" : "en" }] }) };
    document.body.innerHTML = '<div class="player-container-x1"><div class="video-container-x2"><div></div></div></div>';
    video = createVideo("https://example.com/film.mp4");
    original = document.createElement("div");
    document.querySelector("[class*='video-container'] div").append(video, original);
    await new VideoPlayerAdapter(services["web.stremio.com"]).initialize();
});

afterEach(() => {
    cleanUp();
    jest.useRealTimers();
    jest.restoreAllMocks();
    document.head.replaceChildren();
});

async function showFile(cues) {
    original.textContent = cues[0].text;
    document.dispatchEvent(new CustomEvent(SUBTITLES_EVENT, { detail: JSON.stringify(cues) }));
    await wait();
}

const isOriginalVisible = () => getComputedStyle(original).opacity !== "0";

test("translates French subtitles, and leaves the next ones alone if they aren't in French", async () => {
    await showFile(FRENCH);
    expect(getShownSubtitles(video)).toEqual(["La brume effleure la vallée\n[en] La brume effleure la vallée"]);
    expect(isOriginalVisible()).toBe(false);
    await showFile(ENGLISH);
    expect(getShownSubtitles(video)).toEqual([]);
    expect(isOriginalVisible()).toBe(true);
});

test("takes over French subtitles inside the video, until the user switches them off", async () => {
    setPlayerCaptions(video, FRENCH);
    const [track] = video.textTracks;
    track.mode = "showing";
    await wait();
    expect(getShownSubtitles(video)).toEqual(["La brume effleure la vallée\n[en] La brume effleure la vallée"]);
    expect(track.mode).toBe("hidden");

    await chrome.storage.local.set({ mode: "off" });
    await wait();
    expect(getShownSubtitles(video)).toEqual(["La brume effleure la vallée"]);

    await chrome.storage.local.set({ mode: "dual-mode" });
    track.mode = "disabled";
    await wait();
    expect(getShownSubtitles(video)).toEqual([]);
    expect(track.mode).toBe("disabled");
});

test("leaves other languages inside the video alone", async () => {
    setPlayerCaptions(video, ENGLISH);
    const [track] = video.textTracks;
    Object.assign(track, { label: "English", mode: "showing" });
    await wait();
    expect(getShownSubtitles(video)).toEqual(["The mist brushes the valley"]);
});

test("notices small delays when a line has just started", () => {
    const subtitles = [cue(10, 13, "Bonjour")];
    expect(getShift("Bonjour", subtitles, 10.4)).toBe(0);
    expect(getShift("Bonjour", subtitles, 10.4, true)).toBeCloseTo(0.4);
    expect(getShift("Bonjour", subtitles, 10.1, true)).toBe(0);
});

test("turns SRT files into WebVTT", () => {
    expect(cues.srtToVtt("1\r\n0:00:02,5 --> 00:00:05,000\r\n{\\an8}Bonjour, 10:00:00,5\r\n"))
        .toBe("WEBVTT\n\n1\n00:00:02.500 --> 00:00:05.000\nBonjour, 10:00:00,5\n");
    expect(cues.srtToVtt("WEBVTT\n\n")).toBe("WEBVTT\n\n");
});
