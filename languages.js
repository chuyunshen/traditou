/** Languages to translate to, for the popup and the content script. */

export const SOURCE_LANGUAGE = "fr";

// What Chrome can translate to: https://developer.chrome.com/docs/ai/translator-api
export const LANGUAGES = [
    "ar", "bg", "bn", "cs", "da", "de", "el", "en", "es", "fi", "he", "hi", "hr", "hu", "id", "it",
    "ja", "kn", "ko", "lt", "mr", "nl", "no", "pl", "pt", "ro", "ru", "sk", "sl", "sv", "ta", "te",
    "th", "tr", "uk", "vi", "zh", "zh-Hant",
];

// Its name in the language itself
export function getLanguageName(tag) {
    const name = new Intl.DisplayNames([tag], { type: "language" }).of(tag);
    return name[0].toLocaleUpperCase(tag) + name.slice(1);
}

// First language of the browser that isn't the one the user is learning
export function getDefaultLanguage() {
    for (const tag of navigator.languages) {
        const locale = new Intl.Locale(tag).maximize();
        const language = { nb: "no", nn: "no", iw: "he" }[locale.language] ?? locale.language;
        // Chrome only tells scripts apart for Chinese: "zh" is simplified, "zh-Hant" is traditional
        if (language === "zh" && locale.script === "Hant") return "zh-Hant";
        if (LANGUAGES.includes(language)) return language;
    }
    return "en";
}
