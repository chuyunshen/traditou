import { log } from "./logger"

const SOURCE_LANGUAGE = "fr";

// First language the user prefers that isn't the one they are learning
function getTargetLanguage() {
    const languages = navigator.languages.map(language => new Intl.Locale(language));
    const target = languages.find(({ language }) => language !== SOURCE_LANGUAGE);
    if (!target) return "en";
    // Chrome only tells scripts apart for Chinese: "zh" is simplified, "zh-Hant" is traditional
    if (target.language === "zh" && target.maximize().script === "Hant") return "zh-Hant";
    return target.language;
}

// Google Translate adds this class to <html> while the page is translated
function isPageTranslated() {
    return /\btranslated-(ltr|rtl)\b/.test(document.documentElement.className);
}

/**
 * Translates the hidden subtitle spans with Chrome's on-device Translator API (Chrome 138+).
 * Where it isn't supported, or if the user translates the page themselves, the spans are left
 * for Google Translate, which is how Traditou worked before.
 */
export class SubtitleTranslator {
    constructor(getCurrentTime) {
        this.getCurrentTime = getCurrentTime;
        this.queue = []; // [span, cue]
        this.translator = null;
        this.isRunning = false;
    }

    async initialize() {
        if (!("Translator" in globalThis)) return;

        const languages = { sourceLanguage: SOURCE_LANGUAGE, targetLanguage: getTargetLanguage() };
        const availability = await Translator.availability(languages);
        log.info(`Built-in translation to ${languages.targetLanguage}: ${availability}`);

        if (availability === "unavailable") return;
        if (availability === "available" || navigator.userActivation.isActive) {
            await this.createTranslator(languages);
        }
        if (!this.translator) this.createOnUserAction(languages);
    }

    async createTranslator(languages) {
        try {
            this.translator = await Translator.create(languages);
            this.run();
        } catch (error) {
            log.warn("Built-in translation could not start:", error);
        }
    }

    // Chrome only downloads the language model after a click or key press, e.g. on the play button
    createOnUserAction(languages) {
        const events = ["pointerup", "keydown"];
        const onUserAction = async () => {
            if (!navigator.userActivation.isActive) return;
            events.forEach(event => document.removeEventListener(event, onUserAction, true));
            await this.createTranslator(languages);
            if (!this.translator) this.createOnUserAction(languages);
        };
        events.forEach(event => document.addEventListener(event, onUserAction, true));
    }

    // cues: Map of span -> cue
    add(cues) {
        this.queue.push(...cues);
        this.run();
    }

    // Some sites send the whole episode at once, so start from what is about to be shown
    takeNext() {
        const currentTime = this.getCurrentTime();
        const index = this.queue.findIndex(([, cue]) => cue.endTime >= currentTime);
        return this.queue.splice(Math.max(index, 0), 1)[0];
    }

    async run() {
        if (!this.translator || this.isRunning) return;
        this.isRunning = true;
        while (this.queue.length > 0) {
            const [span, cue] = this.takeNext();
            // The span is gone if a new episode has started
            if (!span.isConnected || isPageTranslated()) continue;
            try {
                const translation = await this.translator.translate(cue.text);
                if (!isPageTranslated()) span.textContent = translation;
            } catch (error) {
                log.warn("Could not translate subtitle:", cue.text, error);
            }
        }
        this.isRunning = false;
    }
}
