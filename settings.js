import { getDefaultLanguage, LANGUAGES, SOURCE_LANGUAGE } from "./languages.js";

/**
 * The subtitle options, on the popup and on the pages shown after installing or updating. Open
 * video pages notice the changes by themselves (chrome.storage.onChanged).
 */
const modes = document.querySelectorAll("input[name=mode]");
const level = document.getElementById("level");
const language = document.getElementById("language");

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

async function showSettings() {
    const settings = await chrome.storage.local.get(["mode", "level", "language"]);
    for (const input of modes) {
        if (input.id === settings.mode) input.checked = true;
    }
    if (settings.level) level.value = settings.level;

    // Without built-in translation, the language is chosen in Google Translate. That can't be
    // asked for single words.
    if (!("Translator" in globalThis)) {
        document.getElementById("words-mode").disabled = true;
        level.disabled = true;
        document.getElementById("level-help").textContent = "Translating only difficult words needs Chrome 138 or later.";
        document.getElementById("language-setting").hidden = true;
        return;
    }
    await showLanguages();
    language.value = settings.language ?? getDefaultLanguage();
}

for (const input of modes) {
    input.addEventListener("change", () => chrome.storage.local.set({ mode: input.id }));
}

// Someone who sets their level wants to see the difficult words
level.addEventListener("change", () => {
    document.getElementById("words-mode").checked = true;
    chrome.storage.local.set({ mode: "words-mode", level: level.value });
});

language.addEventListener("change", () => chrome.storage.local.set({ language: language.value }));

showSettings();
