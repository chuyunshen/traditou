import { SOURCE_LANGUAGE } from "../../languages";
import { log } from "./logger";

// Google Translate adds this class to <html> while the page is translated
export function isPageTranslated() {
    return /\btranslated-(ltr|rtl)\b/.test(document.documentElement.className);
}

/**
 * Runs translation tasks with Chrome's on-device Translator API (Chrome 138+). Where it isn't
 * supported the tasks never run, and users can translate the page with Google Translate instead.
 */
export class SubtitleTranslator {
    constructor(getCurrentTime) {
        this.getCurrentTime = getCurrentTime;
        this.queue = []; // { cue, task }
        this.translator = null;
        this.isRunning = false;
        this.languages = null;
    }

    async setLanguage(targetLanguage) {
        if (!("Translator" in globalThis)) return;

        const languages = { sourceLanguage: SOURCE_LANGUAGE, targetLanguage };
        this.languages = languages;
        this.translator = null;
        const availability = await Translator.availability(languages);
        log.info(`Built-in translation to ${targetLanguage}: ${availability}`);

        if (availability === "unavailable" || languages !== this.languages) return;
        if (availability === "available" || navigator.userActivation.isActive) {
            await this.createTranslator(languages);
        }
        if (!this.translator && languages === this.languages) this.createOnUserAction(languages);
    }

    // Does nothing if the user has chosen another language in the meantime
    async createTranslator(languages) {
        try {
            const translator = await Translator.create(languages);
            if (languages !== this.languages) return;
            this.translator = translator;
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
            if (languages !== this.languages) return;
            await this.createTranslator(languages);
            if (!this.translator && languages === this.languages) this.createOnUserAction(languages);
        };
        events.forEach(event => document.addEventListener(event, onUserAction, true));
    }

    // Calls task(translate) when it is this cue's turn. translate(text) returns a Promise.
    add(cue, task) {
        this.queue.push({ cue, task });
        this.run();
    }

    clear() {
        this.queue = [];
    }

    // Some sites send the whole episode at once, so start from what is about to be shown. What has
    // already been shown comes last.
    takeNext() {
        const currentTime = this.getCurrentTime();
        const getWait = ({ cue }) => (cue.endTime >= currentTime ? cue.endTime : Infinity);
        let next = 0;
        for (let i = 1; i < this.queue.length; i++) {
            if (getWait(this.queue[i]) < getWait(this.queue[next])) next = i;
        }
        return this.queue.splice(next, 1)[0];
    }

    async run() {
        if (this.isRunning) return;
        this.isRunning = true;
        while (this.translator && this.queue.length > 0) {
            const { cue, task } = this.takeNext();
            const { translator } = this;
            try {
                await task(text => translator.translate(text));
            } catch (error) {
                log.warn("Could not translate subtitle:", cue.text, error);
            }
        }
        this.isRunning = false;
    }
}
