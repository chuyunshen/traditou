import { annotateDifficultWords } from "./content/core/difficultWords";
import { EXAMPLE, translateExample } from "./example";
import { getDefaultLanguage, getLanguageName, LANGUAGES, SOURCE_LANGUAGE } from "./languages";

/**
 * The options, on the popup and on the pages shown after installing or updating. Open video pages
 * notice the changes by themselves (chrome.storage.onChanged).
 */
document.getElementById("options").innerHTML = `
    <div class="options-header">
        <a class="options-title" href="info.html" target="_blank">Traditou</a>
        <input type="checkbox" class="switch" id="power" aria-label="Turn Traditou on or off" checked>
    </div>
    <div class="options-body">
        <div class="preview"><span id="preview"></span></div>
        <div id="language-setting">
            <label class="options-label" for="language">Translate to<span id="loading" role="status"></span></label>
            <div class="has-new"><select id="language"></select><span class="new-tag">new</span></div>
        </div>
        <div class="options-label">Subtitles</div>
        <div class="modes">
            <label><input name="mode" type="radio" id="dual-mode" checked>Original + translated</label>
            <label class="has-new"><input name="mode" type="radio" id="words-mode">Original + difficult words<span class="new-tag">new</span></label>
            <div id="level-setting" hidden>
                <label for="level">My level</label>
                <select id="level">
                    <option value="A1">A1: Absolute beginner</option>
                    <option value="A2">A2: Elementary</option>
                    <option value="B1" selected>B1: Intermediate</option>
                    <option value="B2">B2: Upper intermediate</option>
                    <option value="C1">C1: Advanced</option>
                </select>
            </div>
            <div id="words-help" hidden>Difficult words need Chrome 138 or later</div>
            <label><input name="mode" type="radio" id="french-mode">Original only</label>
            <label><input name="mode" type="radio" id="english-mode">Translated only</label>
        </div>
    </div>`;

const power = document.getElementById("power");
const modes = document.querySelectorAll("input[name=mode]");
const level = document.getElementById("level");
const language = document.getElementById("language");
const hasTranslator = "Translator" in globalThis;

const getMode = () => document.querySelector("input[name=mode]:checked").id;

// ---------------------------------------------------------------- Preview

async function getExample() {
    const mode = getMode();
    if (!power.checked || mode === "french-mode") return EXAMPLE;
    const translate = async text => translateExample(text, language.value || "en");
    if (mode === "words-mode") return annotateDifficultWords(EXAMPLE, level.value, translate);
    const translation = await translate(EXAMPLE);
    return mode === "dual-mode" ? `${EXAMPLE}<br>${translation}` : translation;
}

const PREVIEW_MARGIN = 10;
let lastPreview = 0;

async function showPreview() {
    const preview = ++lastPreview;
    const example = await getExample();
    // The options may have changed again in the meantime
    if (preview !== lastPreview) return;
    document.getElementById("preview").innerHTML = example;
    fitPreview();
}

// Translations can be long, and fonts differ between computers
function fitPreview() {
    const preview = document.getElementById("preview");
    preview.style.zoom = 1;
    const maxWidth = preview.parentElement.clientWidth - 2 * PREVIEW_MARGIN;
    if (maxWidth > 0 && preview.offsetWidth > maxWidth) preview.style.zoom = maxWidth / preview.offsetWidth;
}

// ---------------------------------------------------------------- Loading a language

const LOADING_TEXTS = { loading: "Loading…", click: "Click the video to finish", ready: "" };
const CHECK_INTERVAL_MS = 250;
let downloads = 0;

// Chrome downloads a language the first time it's used. Starting now makes it ready for the videos.
async function downloadLanguage() {
    downloads++;
    showLoading();
    try {
        await Translator.create({ sourceLanguage: SOURCE_LANGUAGE, targetLanguage: language.value });
    } catch {
        // The video page tries again
    }
    downloads--;
}

// The video page loads the language too, after a click if it hasn't used it before
async function getStatus() {
    if (downloads > 0) return "loading";
    try {
        const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
        return await chrome.tabs.sendMessage(tab.id, { type: "GET_TRANSLATION_STATUS" }) ?? "ready";
    } catch {
        return "ready"; // not a video page
    }
}

let loadingTimer = null;

async function showLoading() {
    clearTimeout(loadingTimer);
    const status = await getStatus();
    const loading = document.getElementById("loading");
    loading.className = status;
    loading.textContent = LOADING_TEXTS[status];
    clearTimeout(loadingTimer);
    if (status !== "ready") loadingTimer = setTimeout(showLoading, CHECK_INTERVAL_MS);
}

// ---------------------------------------------------------------- Options

async function isAvailable(targetLanguage) {
    return await Translator.availability({ sourceLanguage: SOURCE_LANGUAGE, targetLanguage }) !== "unavailable";
}

async function showLanguages() {
    const available = await Promise.all(LANGUAGES.map(isAvailable));
    LANGUAGES.filter((_, index) => available[index])
        .map(tag => new Option(getLanguageName(tag), tag))
        .sort((a, b) => a.text.localeCompare(b.text))
        .forEach(option => language.add(option));
}

function update() {
    document.getElementById("options").classList.toggle("is-off", !power.checked);
    document.getElementById("level-setting").hidden = getMode() !== "words-mode";
    showPreview();
}

async function showSettings() {
    const settings = await chrome.storage.local.get(["mode", "lastMode", "level", "language"]);
    power.checked = settings.mode !== "off";
    const mode = power.checked ? settings.mode : settings.lastMode;
    for (const input of modes) {
        if (input.id === mode) input.checked = true;
    }
    if (settings.level) level.value = settings.level;

    // Without built-in translation, the language is chosen in Google Translate. That can't be
    // asked for single words.
    document.getElementById("words-mode").disabled = !hasTranslator;
    document.getElementById("words-help").hidden = hasTranslator;
    document.getElementById("language-setting").hidden = !hasTranslator;
    if (hasTranslator) {
        await showLanguages();
        language.value = settings.language ?? getDefaultLanguage();
        showLoading();
    }
    update();
}

power.addEventListener("change", () => {
    chrome.storage.local.set(power.checked ? { mode: getMode() } : { mode: "off", lastMode: getMode() });
    update();
});

for (const input of modes) {
    input.addEventListener("change", () => {
        power.checked = true;
        chrome.storage.local.set({ mode: input.id });
        update();
    });
}

level.addEventListener("change", () => {
    chrome.storage.local.set({ level: level.value });
    update();
});

language.addEventListener("change", () => {
    chrome.storage.local.set({ language: language.value });
    update();
    downloadLanguage();
});

showSettings();
