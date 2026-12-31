import { annotateDifficultWords } from "./content/core/difficultWords";
import { getDefaultLanguage, LANGUAGES, SOURCE_LANGUAGE } from "./languages";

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
            <label class="options-label" for="language">Translate to</label>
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

// Its words are of different levels, so that it changes with the level
const EXAMPLE = "La brume effleure la vallée qui sommeille";
// Shown at once, without waiting for the built-in translator
const EXAMPLE_IN_ENGLISH = {
    [EXAMPLE]: "The mist brushes the slumbering valley",
    brume: "mist",
    effleure: "brushes",
    qui: "that",
    sommeille: "slumbers",
    vallée: "valley",
};
const translators = { en: async text => EXAMPLE_IN_ENGLISH[text] ?? "" };

async function loadTranslator(targetLanguage) {
    if (translators[targetLanguage]) return;
    const languages = { sourceLanguage: SOURCE_LANGUAGE, targetLanguage };
    // Chrome only downloads a language after a click
    if (await Translator.availability(languages) !== "available" && !navigator.userActivation?.isActive) return;
    const translator = await Translator.create(languages);
    translators[targetLanguage] = text => translator.translate(text);
}

async function getExample(mode, translate) {
    if (!power.checked || mode === "french-mode") return EXAMPLE;
    if (mode === "words-mode") return translate ? annotateDifficultWords(EXAMPLE, level.value, translate) : EXAMPLE;
    const translation = translate ? await translate(EXAMPLE) : "…";
    return mode === "dual-mode" ? `${EXAMPLE}<br>${translation}` : translation;
}

let lastPreview = 0;

async function showPreview() {
    const preview = ++lastPreview;
    const target = language.value || "en";
    const show = async () => {
        const example = await getExample(getMode(), translators[target]);
        if (preview === lastPreview) document.getElementById("preview").innerHTML = example;
    };
    await show();
    if (translators[target]) return;
    await loadTranslator(target);
    await show();
}

// ---------------------------------------------------------------- Options

function getLanguageName(tag) {
    const name = new Intl.DisplayNames([tag], { type: "language" }).of(tag);
    return name[0].toLocaleUpperCase(tag) + name.slice(1);
}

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
});

showSettings();
