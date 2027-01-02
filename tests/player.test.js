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
const { askForReview } = await import("../content/core/reviewRequest");
const { SubtitleTranslator } = await import("../content/core/translator");
const { getDefaultLanguage } = await import("../languages");
const { services } = await import("../content/services");
const { createFile, init } = await import("./mp4Files");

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
    const adapter = new VideoPlayerAdapter(services[hostname]);
    await adapter.initialize();
    return adapter;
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
        document.getElementById(mode === "off" || mode === "dual-mode" ? "power" : mode).click();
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
        expect(document.getElementById("power").checked).toBe(mode !== "off");
        if (mode !== "off") expect(document.querySelector("input[name=mode]:checked").id).toBe(mode);
    });

    test("the switch turns the last mode on again", async () => {
        await start("ici.tou.tv", "french-mode");
        setPlayerCaptions(video, [cue(1, 2, "Bonjour")]);
        await openPopup();
        document.getElementById("power").click();
        await wait();
        expect(getShownSubtitles(video)).toEqual([]);

        document.querySelector("#options").remove();
        await openPopup();
        expect(document.getElementById("power").checked).toBe(false);
        document.getElementById("power").click();
        await wait();
        expect(getShownSubtitles(video)).toEqual(["Bonjour"]);
    });

    test("the preview follows the options", async () => {
        await start("ici.tou.tv");
        await openPopup();
        const getPreview = () => document.getElementById("preview").innerHTML;
        const french = "La brume effleure la vallée qui sommeille";
        const english = "The mist brushes the slumbering valley";
        expect(getPreview()).toBe(`${french}<br>${english}`);
        for (const [option, expected] of [["french-mode", french], ["english-mode", english], ["power", french]]) {
            document.getElementById(option).click();
            await wait();
            expect(getPreview()).toBe(expected);
        }
        document.getElementById("words-mode").click();
        await wait();
        expect(document.getElementById("power").checked).toBe(true);
        expect(getPreview()).toContain("<u>effleure</u></b><rt>brushes</rt>");
        document.getElementById("dual-mode").click();
        const language = document.getElementById("language");
        const previews = new Set();
        for (const { value } of language.options) {
            language.value = value;
            language.dispatchEvent(new Event("change"));
            await wait();
            previews.add(getPreview());
            if (value === "es") expect(getPreview()).toBe(`${french}<br>La bruma roza el valle que dormita`);
        }
        expect(previews.size).toBe(language.options.length);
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
        await start("telequebec.tv", "words-mode", "A2");
        loadFile("https://site/1.vtt", [cue(1, 2, text)]);
        await wait();
        expect(getShownSubtitles(video)).toEqual([annotated]);
        expect(isSiteSubtitleVisible()).toBe(false);
    });

    test("choosing a level in the popup updates the subtitles", async () => {
        await start("telequebec.tv", "dual-mode");
        loadFile("https://site/1.vtt", [cue(1, 2, text)]);
        await wait();

        await openPopup();
        const levelSetting = document.getElementById("level-setting");
        expect(levelSetting.hidden).toBe(true);
        document.getElementById("words-mode").click();
        expect(levelSetting.hidden).toBe(false);
        const select = document.getElementById("level");
        for (const [level, expected] of [["A2", annotated], ["C1", text], ["A2", annotated]]) {
            select.value = level;
            select.dispatchEvent(new Event("change"));
            await wait();
            expect(getShownSubtitles(video)).toEqual([expected]);
        }
    });

    test("still works in the next episode", async () => {
        await start("telequebec.tv", "words-mode", "A2");
        const nextVideo = createVideo("blob:episode-2");
        video.replaceWith(nextVideo);
        await wait();
        loadFile("https://site/2.vtt", [cue(1, 2, text)]);
        await wait();
        expect(getShownSubtitles(nextVideo)).toEqual([annotated]);
    });
});

test("translates what is about to be shown first", async () => {
    const translator = new SubtitleTranslator(() => 15);
    const order = [];
    const add = (startTime, name) => translator.add(cue(startTime, startTime + 5, name), async () => order.push(name));
    add(0, "past");
    add(100, "later");
    add(20, "next");
    add(12, "now");
    add(100, "later, difficult words");
    add(12, "now, difficult words");
    translator.translator = { translate: async text => text };
    await translator.run();
    expect(order).toEqual(["now", "now, difficult words", "next", "later", "later, difficult words", "past"]);
});

test("Crave: a subtitle file can arrive before the one with the timescale", async () => {
    await start("www.crave.ca");
    const files = [["1", createFile(0, [[2, "Un"]])], ["init", init], ["2", createFile(100, [[2, "Deux"]])]];
    for (const [name, file] of files) {
        globalThis.fetch = jest.fn(async () => ({ ok: true, arrayBuffer: async () => file }));
        chrome.tabs.sendMessage(1, { type: "FETCH_SUBTITLE_FROM_PAGE", url: `https://site/${name}.m4s`, format: "mp4-vtt" });
        await wait();
    }
    expect(getShownSubtitles(video)).toContain("Un\n[en] Un");
});

test("Crave: shows the site's subtitles after switching to another language, and ours after switching back", async () => {
    await start("www.crave.ca");
    const load = async (name, format) => {
        const file = name === "init" ? init : createFile(0, [[2, "Un"]]);
        globalThis.fetch = jest.fn(async () => ({ ok: true, arrayBuffer: async () => file }));
        chrome.tabs.sendMessage(1, { type: "FETCH_SUBTITLE_FROM_PAGE", url: `https://site/${name}.m4s`, format });
        await wait();
    };
    await load("init", "mp4-vtt");
    await load("french", "mp4-vtt");
    expect(getShownSubtitles(video)).toEqual(["Un\n[en] Un"]);
    await load("english", "other-language");
    expect(getShownSubtitles(video)).toEqual([]);
    await load("french", "mp4-vtt");
    expect(getShownSubtitles(video)).toEqual(["Un\n[en] Un"]);
});

test("goes on when Chrome stops the translator, and when one line can't be translated", async () => {
    let hasStopped = false;
    const { create } = Translator;
    await start("www.primevideo.com");
    Translator.create = async languages => {
        const { translate } = await create(languages);
        const isFirst = !hasStopped;
        return {
            translate: async text => {
                if (text === "Deux") hasStopped = true;
                if (text === "♪" || (isFirst && hasStopped)) throw new Error("Other generic failures occurred.");
                return translate(text);
            },
        };
    };
    await chrome.storage.local.set({ language: "es" });
    loadFile("https://site/1.vtt", [cue(1, 2, "♪"), cue(3, 4, "Un"), cue(5, 6, "Deux"), cue(7, 8, "Trois")]);
    await wait();
    expect(getShownSubtitles(video)).toEqual(["♪", "Un\n[es] Un", "Deux\n[es] Deux", "Trois\n[es] Trois"]);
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
        expect(document.getElementById("words-help").hidden).toBe(false);
        expect(document.getElementById("language-setting").hidden).toBe(true);
        expect(document.getElementById("dual-mode").disabled).toBe(false);
    });
});

test("keeps the site's subtitles visible until there are others to show", async () => {
    await start("telequebec.tv");
    expect(isSiteSubtitleVisible()).toBe(true);
    loadFile("https://site/1.vtt", [cue(1, 2, "Un")]);
    await wait();
    expect(isSiteSubtitleVisible()).toBe(false);
    video.currentSrc = "blob:episode-2";
    await wait();
    expect(isSiteSubtitleVisible()).toBe(true);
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

describe("Prime Video", () => {
    const loadTtml = async (name, language, ...lines) => {
        chrome.i18n = { detectLanguage: async () => ({ languages: [{ language, percentage: 98 }] }) };
        // The wrong language on purpose, as in some of the files
        const text = `<tt xmlns="http://www.w3.org/ns/ttml" xml:lang="${language === "fr" ? "en" : "fr"}"><body><div>${
            lines.map(line => `<p begin="00:00:01.000" end="00:00:02.500">${line}</p>`).join("")}</div></body></tt>`;
        globalThis.fetch = async () => ({ ok: true, text: async () => text });
        chrome.tabs.sendMessage(1, { type: "FETCH_SUBTITLE_FROM_PAGE", url: `https://site/${name}.ttml2`, format: "ttml" });
        await wait();
    };

    test("shows the subtitles of a TTML file", async () => {
        await start("www.primevideo.com");
        await loadTtml("fr", "fr", "- Un &amp; deux<br />- <span>Trois</span><br />quatre");
        expect(getShownSubtitles(video)).toEqual(["- Un & deux - Trois quatre\n[en] - Un & deux - Trois quatre"]);
        expect(isSiteSubtitleVisible()).toBe(false);
    });

    test("reads an MP4 file with several TTML documents", async () => {
        await start("www.primevideo.com");
        chrome.i18n = { detectLanguage: async () => ({ languages: [{ language: "fr" }] }) };
        const part = (...cues) => `\0\u0001mdat<?xml version="1.0"?><tt xmlns="http://www.w3.org/ns/ttml"><body><div>${
            cues.map(([start, end, text]) => `<p begin="00:00:0${start}" end="00:00:0${end}">${text}</p>`).join("")
        }</div></body></tt>\0moof\ufffd`;
        const text = part([1, 2, "Un"], [3, 5, "Deux"]) + part([3, 5, "Deux"], [6, 7, "Trois"], [8, 9, "Trois"]);
        globalThis.fetch = async () => ({ ok: true, text: async () => text });
        chrome.tabs.sendMessage(1, { type: "FETCH_SUBTITLE_FROM_PAGE", url: "https://site/1_text_1.mp4", format: "ttml" });
        await wait();
        expect(getShownSubtitles(video)).toEqual(["Un", "Deux", "Trois", "Trois"].map(text => `${text}\n[en] ${text}`));
    });

    test("leaves subtitles in other languages alone, until French is chosen", async () => {
        await start("www.primevideo.com");
        await loadTtml("en", "en", "One");
        expect(getShownSubtitles(video)).toEqual([]);
        expect(isSiteSubtitleVisible()).toBe(true);

        await loadTtml("fr", "fr", "Un");
        expect(getShownSubtitles(video)).toEqual(["Un\n[en] Un"]);
        expect(isSiteSubtitleVisible()).toBe(false);
    });

    test("choosing another French version replaces the subtitles", async () => {
        await start("www.primevideo.com");
        await loadTtml("fr-CA", "fr", "Un char");
        await loadTtml("fr-FR", "fr", "Une voiture");
        expect(getShownSubtitles(video)).toEqual(["Une voiture\n[en] Une voiture"]);
    });

    test("next episode: same <video>, new source", async () => {
        await start("www.primevideo.com");
        await loadTtml("1", "fr", "Un");
        video.currentSrc = "blob:episode-2";
        await loadTtml("2", "fr", "Deux");
        expect(getShownSubtitles(video)).toEqual(["Deux\n[en] Deux"]);
    });

    describe("after an ad in the video", () => {
        const getStart = text => video.textTracks[0].cues.find(cue => cue.text.startsWith(text)).startTime;
        const showSiteSubtitle = async (text, time) => {
            video.currentTime = time;
            document.getElementById("site-subtitles").textContent = text;
            await wait();
        };

        beforeEach(async () => {
            await start("www.primevideo.com");
            jest.spyOn(console, "log").mockImplementation(() => {});
            const cues = [[10, "Un"], [20, "Deux<br />trois"], [30, "[rires]"], [50, "[rires]"]]
                .map(([start, text]) => `<p begin="00:00:${start}.000" end="00:00:${start + 5}.000">${text}</p>`);
            chrome.i18n = { detectLanguage: async () => ({ languages: [{ language: "fr" }] }) };
            globalThis.fetch = async () => ({
                ok: true,
                text: async () => `<tt xmlns="http://www.w3.org/ns/ttml"><body><div>${cues.join("")}</div></body></tt>`,
            });
            chrome.tabs.sendMessage(1, { type: "FETCH_SUBTITLE_FROM_PAGE", url: "https://site/1.ttml2", format: "ttml" });
            await wait();
        });

        test("moves the subtitles to when the site shows them, and back when rewinding", async () => {
            await showSiteSubtitle("Un", 10.1);
            expect(getStart("Un")).toBe(10);
            await showSiteSubtitle("Deuxtrois", 36);
            expect(getStart("Deux")).toBeCloseTo(36);
            expect(getStart("Un")).toBeCloseTo(26);
            await showSiteSubtitle("Un", 10);
            expect(getStart("Un")).toBeCloseTo(10);
        });

        test("doesn't rely on a line that is there twice", async () => {
            await showSiteSubtitle("[rires]", 41);
            expect(getStart("[rires]")).toBe(30);
        });

        test("hides our subtitles while the ad plays", async () => {
            const isHidden = () => /text-track-container \{\s*opacity: 0/.test(document.head.textContent);
            await showSiteSubtitle("Un", 11);
            expect(isHidden()).toBe(false);
            await showSiteSubtitle("", 21);
            expect(isHidden()).toBe(true);
            await showSiteSubtitle("Deux trois", 36);
            expect(isHidden()).toBe(false);
        });
    });

    test("moves the subtitles up while the controls are on the page", async () => {
        await start("www.primevideo.com");
        const getBottom = () => document.head.textContent.match(/translateY\(-(.*?)\)/)[1];
        const button = document.createElement("button");
        button.id = "atvwebplayersdk-play-pause-button";
        document.body.append(button);
        await wait();
        expect(getBottom()).toBe("190px");
        button.remove();
        await wait();
        expect(getBottom()).toBe("5%");
    });
});

describe("review request", () => {
    const getRequest = () => document.getElementById("traditou-review-request");
    const watch = async (adapter, episode, minutes) => {
        video.currentSrc = `blob:${episode}`;
        setPlayerCaptions(video, [cue(1, 2, episode)]);
        await wait();
        for (let i = 0; i < minutes; i++) adapter.countMinute();
        await wait();
    };

    test("comes after five episodes, once", async () => {
        const adapter = await start("ici.tou.tv");
        jest.spyOn(video, "paused", "get").mockReturnValue(false);
        await watch(adapter, "short", 5);
        for (const episode of ["1", "2", "3", "4"]) await watch(adapter, episode, 30);
        await askForReview();
        expect(getRequest()).toBeNull();

        await watch(adapter, "5", 11);
        await askForReview();
        expect(getRequest()).not.toBeNull();
        getRequest().shadowRoot.querySelector("button").click();
        expect(getRequest()).toBeNull();
        await askForReview();
        expect(getRequest()).toBeNull();
    });

    test("doesn't count while Traditou is off or the video is paused", async () => {
        const adapter = await start("ici.tou.tv", "off");
        const isPaused = jest.spyOn(video, "paused", "get").mockReturnValue(false);
        await watch(adapter, "1", 30);
        await chrome.storage.local.set({ mode: "dual-mode" });
        isPaused.mockReturnValue(true);
        await watch(adapter, "2", 30);
        expect((await chrome.storage.local.get()).watchedEpisodes).toBeUndefined();
    });

    test("makes way for a video, and comes back another time", async () => {
        await start("ici.tou.tv");
        await chrome.storage.local.set({ watchedEpisodes: 5 });
        await askForReview();
        video.muted = true;
        video.dispatchEvent(new Event("playing"));
        expect(getRequest()).not.toBeNull();
        video.muted = false;
        video.dispatchEvent(new Event("playing"));
        expect(getRequest()).toBeNull();

        await askForReview();
        expect(getRequest()).not.toBeNull();
        await jest.advanceTimersByTimeAsync(6000);
        document.body.replaceChildren();
        await askForReview();
        expect(getRequest()).toBeNull();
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

    test.each(["telequebec.tv", "www.tvaplus.ca"])("%s: new <video>", async hostname => {
        await start(hostname);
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

describe("while a language is loading", () => {
    const getNotice = () => document.getElementById("traditou-loading")?.shadowRoot.querySelector("button").textContent;
    const getPopupNotice = () => document.getElementById("loading").textContent;

    test("the video and the popup say so", async () => {
        await start("telequebec.tv");
        loadFile("https://site/1.vtt", [cue(1, 2, "Un")]);
        await wait();
        await openPopup();
        expect(getNotice()).toBeUndefined();
        expect(getPopupNotice()).toBe("");

        const waiting = []; // the popup and the page both load the language
        const { create } = Translator;
        Translator.create = async languages => {
            await new Promise(resolve => waiting.push(resolve));
            return create(languages);
        };
        document.getElementById("language").value = "es";
        document.getElementById("language").dispatchEvent(new Event("change"));
        await wait();
        expect(getNotice()).toBe("Loading Español…");
        expect(getPopupNotice()).toBe("Loading…");

        waiting.forEach(finish => finish());
        await wait();
        expect(getNotice()).toBeUndefined();
        expect(getPopupNotice()).toBe("");
        expect(getShownSubtitles(video)).toEqual(["Un\n[es] Un"]);
    });

    test("until the subtitle on the screen is translated", async () => {
        await start("telequebec.tv");
        loadFile("https://site/1.vtt", [cue(0, 2, "Un"), cue(500, 501, "Deux")]);
        await wait();
        const translations = [];
        Translator.create = async () => ({
            translate: text => new Promise(resolve => translations.push(() => resolve(`[es] ${text}`))),
        });
        await chrome.storage.local.set({ language: "es" });
        for (const _ of ["Bonjour", "Un"]) {
            await wait();
            expect(getNotice()).toBe("Loading Español…");
            translations.shift()();
        }
        await wait();
        expect(getNotice()).toBeUndefined();
        expect(getShownSubtitles(video)).toContain("Un\n[es] Un");
    });

    test("the video asks for a click if Chrome needs one", async () => {
        const userActivation = { isActive: false };
        Object.defineProperty(navigator, "userActivation", { value: userActivation, configurable: true });
        await start("telequebec.tv");
        loadFile("https://site/1.vtt", [cue(1, 2, "Un")]);
        await wait();
        Translator.availability = async () => "downloadable";
        await chrome.storage.local.set({ language: "es" });
        await wait();
        expect(getNotice()).toBe("Click here to translate to Español");

        await chrome.storage.local.set({ mode: "french-mode" }); // nothing to translate
        expect(getNotice()).toBeUndefined();
        await chrome.storage.local.set({ mode: "dual-mode" });
        expect(getNotice()).toBe("Click here to translate to Español");

        userActivation.isActive = true;
        document.body.dispatchEvent(new Event("pointerup", { bubbles: true }));
        await wait();
        expect(getNotice()).toBeUndefined();
        expect(getShownSubtitles(video)).toEqual(["Un\n[es] Un"]);
        delete navigator.userActivation;
    });
});

test("fetches each subtitle file once, even though our own request is reported too", async () => {
    await start("telequebec.tv");
    loadFile("https://site/1.vtt", [cue(1, 2, "Un")]);
    chrome.tabs.sendMessage(1, { type: "FETCH_SUBTITLE_FROM_PAGE", url: "https://site/1.vtt", format: "vtt" });
    await wait();
    expect(fetch).toHaveBeenCalledTimes(1);
});
