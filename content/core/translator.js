import { SOURCE_LANGUAGE } from "../../languages";
import { log } from "./logger";

// Google Translate adds this class to <html> while the page is translated
export function isPageTranslated() {
    return /\btranslated-(ltr|rtl)\b/.test(document.documentElement.className);
}

// Subtitles that start this soon should be translated
const DUE_SECONDS = 2;

// Chrome stops the translators in use when it has finished downloading another language
async function canTranslate(translator) {
    try {
        await translator.translate("Bonjour");
        return true;
    } catch {
        return false;
    }
}

/**
 * Runs translation tasks with Chrome's on-device Translator API (Chrome 138+). Where it isn't
 * supported the tasks never run, and users can translate the page with Google Translate instead.
 */
export class SubtitleTranslator {
    constructor(getCurrentTime, onStatusChange = () => {}) {
        this.getCurrentTime = getCurrentTime;
        this.onStatusChange = onStatusChange;
        this.status = "ready"; // or "loading", or "click" while Chrome waits for one, see createOnUserAction
        this.queue = []; // { cue, task }
        this.translator = null;
        this.isRunning = false;
        this.languages = null;
    }

    setStatus(status) {
        this.status = status;
        this.onStatusChange();
    }

    async setLanguage(targetLanguage) {
        if (!("Translator" in globalThis)) return;

        const languages = { sourceLanguage: SOURCE_LANGUAGE, targetLanguage };
        this.languages = languages;
        this.translator = null;
        this.setStatus("loading");
        const availability = await Translator.availability(languages);
        log.info(`Built-in translation to ${targetLanguage}: ${availability}`);

        if (languages !== this.languages) return;
        if (availability === "unavailable") {
            this.setStatus("ready");
            return;
        }
        if (availability === "available" || navigator.userActivation.isActive) {
            await this.createTranslator(languages);
        }
        if (!this.translator && languages === this.languages) this.createOnUserAction(languages);
    }

    // Does nothing if the user has chosen another language in the meantime
    async createTranslator(languages) {
        this.setStatus("loading");
        try {
            const translator = await Translator.create(languages);
            // The first translation can be slow, since Chrome still has to load the language
            await translator.translate("Bonjour");
            if (languages !== this.languages) return;
            this.translator = translator;
            this.run();
        } catch (error) {
            log.warn("Built-in translation could not start:", error);
        }
    }

    // Chrome only downloads the language model after a click or key press, e.g. on the play button
    createOnUserAction(languages) {
        this.setStatus("click");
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

    hasDueTasks() {
        const currentTime = this.getCurrentTime();
        return this.queue.some(({ cue }) =>
            cue.startTime <= currentTime + DUE_SECONDS && cue.endTime >= currentTime);
    }

    // Loading is over once the viewer can see a translation
    updateStatus() {
        if (this.translator && this.status !== "ready" && !this.hasDueTasks()) this.setStatus("ready");
    }

    // Replaces a translator that has stopped working, and tries the failed task again
    restart(failed) {
        this.queue.push(failed);
        this.setLanguage(this.languages.targetLanguage);
    }

    async run() {
        if (this.isRunning) return;
        this.isRunning = true;
        while (this.translator && this.queue.length > 0) {
            this.updateStatus();
            const { cue, task } = this.takeNext();
            const { translator } = this;
            try {
                await task(text => translator.translate(text));
            } catch (error) {
                log.warn("Could not translate subtitle:", cue.text, error);
                const hasStopped = !await canTranslate(translator);
                // The user may have chosen another language in the meantime
                if (hasStopped && translator === this.translator) this.restart({ cue, task });
            }
        }
        this.isRunning = false;
        this.updateStatus();
    }
}
