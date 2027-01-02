import { flattenCues, getPlaylistOffsets, getTimeOffset, isFrench, isThumbnailTrack, parseVtt, shiftCues, srtToVtt } from "./cues";
import { getDefaultLanguage, getLanguageName } from "../../languages";
import { annotateDifficultWords, DEFAULT_LEVEL } from "./difficultWords";
import { LoadingNotice } from "./loadingNotice";
import { log } from "./logger";
import { getTimescale, parseMp4Vtt } from "./mp4Vtt";
import { getOriginalText, getShift } from "./originalSubtitles";
import { EpisodeCounter } from "./reviewRequest";
import { RollingCueMerger } from "./rollingCueMerger";
import {
    addTracks, clearCues, getPlayerCues, getPlayerTrack, hasActiveCue, isFrenchTrack, isTrackShowing, setCue,
    shiftTrackCues, showTrack, showTrackOver,
} from "./subtitleTracks";
import { isPageTranslated, SubtitleTranslator } from "./translator";
import { parseTtml } from "./ttml";
import { SUBTITLES_EVENT } from "../stremio/subtitlesEvent";

const DEFAULT_MODE = "dual-mode";
const READ_CAPTIONS_INTERVAL_MS = 500;
const FOLLOW_ORIGINALS_INTERVAL_MS = 100;
const AD_AFTER_MS = 300;
// A bigger change of time in FOLLOW_ORIGINALS_INTERVAL_MS means the user has skipped in the video
const SKIP_SECONDS = 0.5;
const SAME_DELAY_SECONDS = 0.2;
const MINUTE_MS = 60_000;
// Keeps the subtitles off the bottom edge of the video
const BOTTOM_MARGIN = "5%";

/**
 * Adds translated subtitles to a streaming site's video player. What differs between sites is in
 * their config, see services.js.
 *
 * Subtitles come from the site's subtitle files or from the player's own caption track. Each one
 * is put in a hidden <span>, where the built-in translator or Google Translate translates it. The
 * result is then copied to the text tracks Traditou adds to the video.
 */
export class VideoPlayerAdapter {
    constructor(config) {
        this.config = config;
        this.mode = DEFAULT_MODE;
        this.level = DEFAULT_LEVEL;
        this.language = getDefaultLanguage();
        this.video = null;
        this.videoSrc = "";
        this.nextCueId = 0;
        this.cues = new Map(); // cue -> span, for all cues of this episode
        this.pendingCues = new Map(); // span -> cue, for cues that aren't translated yet
        this.fetchedUrls = new Set();
        this.lastFile = Promise.resolve();
        this.playlistOffsets = new Map();
        this.mp4Timescale = null;
        this.earlyMp4Files = []; // the ones that arrived before the timescale
        this.playerTrack = null;
        this.playerCues = new Set();
        this.merger = new RollingCueMerger();
        this.episodeCounter = new EpisodeCounter();
        this.areControlsShown = false;
        this.originalText = "";
        this.originalTextTime = 0;
        this.lastTime = 0;
        this.lastDelay = 0;
        this.isAdPlaying = false;
        this.fontSize = null;

        this.wrapper = document.createElement("div");
        this.wrapper.id = "invisible-translate-wrapper";
        this.wrapper.style.cssText = "position: relative; z-index: 100; opacity: 0;";
        this.styleElement = document.createElement("style");

        this.loadingNotice = new LoadingNotice();
        this.translator = new SubtitleTranslator(() => this.video?.currentTime ?? 0, () => this.updateLoadingNotice());
        this.resizeObserver = new ResizeObserver(() => this.updateFontSize());
        this.controlBarObserver = new MutationObserver(() => this.updateControls());
        this.controlBar = null;
    }

    async initialize() {
        const settings = await chrome.storage.local.get(["mode", "level", "language"]);
        this.mode = settings.mode ?? DEFAULT_MODE;
        this.level = settings.level ?? DEFAULT_LEVEL;
        this.language = settings.language ?? this.language;
        document.head.append(this.styleElement);
        document.body.append(this.wrapper);
        this.updateStyles();

        chrome.runtime.onMessage.addListener((message, _, sendResponse) => this.onMessage(message, sendResponse));
        chrome.storage.onChanged.addListener(changes => this.onSettingsChange(changes));
        new MutationObserver(() => this.updateTracks())
            .observe(this.wrapper, { characterData: true, subtree: true, childList: true });
        new MutationObserver(() => this.onPageChange())
            .observe(document.documentElement, { childList: true, subtree: true });
        if (this.config.sendsSubtitles) {
            document.addEventListener(SUBTITLES_EVENT, ({ detail }) => this.replaceSubtitles(detail));
        }
        document.addEventListener("fullscreenchange", () => this.updateLoadingNotice());

        this.onPageChange();
        this.translator.setLanguage(this.language);
        setInterval(() => this.countMinute(), MINUTE_MS);
        if (this.config.hasRollingCaptions) {
            setInterval(() => this.readRollingCaptions(), READ_CAPTIONS_INTERVAL_MS);
        }
        if (this.config.hasPlayerTracks) {
            setInterval(() => this.readPlayerTrack(), READ_CAPTIONS_INTERVAL_MS);
        }
        if (this.config.hasAdsInVideo || this.config.hasDelaySetting) {
            setInterval(() => this.followOriginals(), FOLLOW_ORIGINALS_INTERVAL_MS);
        }
    }

    // ---------------------------------------------------------------- Video

    /**
     * Some players insert a new <video> for the next episode, so use the last one. Skip the ones
     * Google's ad player adds, so that the episode keeps its subtitles during an ad.
     */
    findVideo() {
        return [...document.querySelectorAll("video:not([title='Advertisement'])")].at(-1) ?? null;
    }

    onPageChange() {
        const video = this.findVideo();
        if (!video) return;

        if (video !== this.video) this.setUpVideo(video);
        if (video.currentSrc && video.currentSrc !== this.videoSrc) {
            if (this.videoSrc) this.removeAllCues();
            this.videoSrc = video.currentSrc;
        }

        const { controlBarSelector } = this.config;
        const controlBar = document.querySelector(controlBarSelector);
        if (controlBar !== this.controlBar) {
            this.controlBar = controlBar;
            this.controlBarObserver.disconnect();
            if (controlBar) {
                this.controlBarObserver.observe(controlBar, { attributes: true, attributeFilter: ["class"] });
            }
            this.updateControls();
        }
    }

    setUpVideo(video) {
        log.info("New video", video);
        this.video = video;
        this.resizeObserver.disconnect();
        this.resizeObserver.observe(video);
        // Players sometimes switch our track off, e.g. when their own subtitles are turned on
        video.textTracks.addEventListener("change", () => {
            if (this.mode !== "off" && !isTrackShowing(video, this.mode)) this.showTrack();
        });
    }

    // Move the subtitles up while the player's controls are visible
    updateControls() {
        const areControlsShown = !!this.controlBar
            && !this.controlBar.matches(this.config.controlsHiddenSelector ?? ":not(*)");
        if (areControlsShown === this.areControlsShown) return;
        this.areControlsShown = areControlsShown;
        this.updateStyles();
    }

    // ---------------------------------------------------------------- Settings and messages

    onMessage(message, sendResponse) {
        if (message.type === "FETCH_SUBTITLE_FROM_PAGE") {
            if (this.config.sendsSubtitles) return;
            if (message.format === "other-language") this.leaveSubtitlesAlone();
            else this.fetchSubtitles(message);
        } else if (message.type === "GET_TRANSLATION_STATUS") {
            sendResponse(this.translator.status);
        }
    }

    // The popup saves the settings, which reaches every open tab
    onSettingsChange({ mode, level, language }) {
        if (mode) {
            this.mode = mode.newValue ?? DEFAULT_MODE;
            this.updateStyles();
            this.updateLoadingNotice();
            if (this.video) this.showTrack();
        }
        if (level) this.level = level.newValue ?? DEFAULT_LEVEL;
        if (language) {
            this.language = language.newValue ?? getDefaultLanguage();
            this.translator.clear();
            this.translator.setLanguage(this.language);
            for (const cue of this.cues.keys()) this.translate(cue);
        }
        for (const cue of this.cues.keys()) {
            if (level || language) cue.annotated = null;
            this.annotate(cue);
        }
    }

    fetchSubtitles({ url, format }) {
        // Our own request is reported by the background script too, so remember the URL before
        // making it. Otherwise this would loop forever.
        if (this.fetchedUrls.has(url)) return;
        this.onPageChange(); // clears the previous episode, if this file is for a new one
        this.fetchedUrls.add(url);

        // Captions roll on from one file to the next, so add the files in order
        const { videoSrc, lastFile } = this;
        const file = this.fetchFile(url, format);
        this.lastFile = (async () => {
            await lastFile;
            try {
                const content = await file;
                if (format === "playlist") {
                    this.playlistOffsets = getPlaylistOffsets(content);
                    return;
                }
                const cues = await this.parseCues(url, format, content);
                const isOtherLanguage = format === "ttml" && !await isFrench(cues);
                if (videoSrc !== this.videoSrc) return; // another episode has started
                if (isOtherLanguage) {
                    log.info("Leaving subtitles alone that aren't in French");
                    return;
                }
                if (format === "ttml") {
                    // The file has all subtitles of the video, and there can be several French versions
                    this.clearSubtitles();
                    this.addCues(flattenCues(cues));
                    return;
                }
                this.addCues(this.config.hasRollingCaptions ? this.merger.add(cues) : flattenCues(cues));
            } catch (error) {
                log.error("Could not load subtitles:", url, error);
            }
        })();
    }

    // The player has started to load subtitles that aren't in French, so show those
    leaveSubtitlesAlone() {
        const { lastFile } = this;
        this.lastFile = (async () => {
            await lastFile;
            if (this.fetchedUrls.size > 0) this.removeAllCues();
        })();
    }

    // For a file with all subtitles of the video, that the player has just started to show
    replaceSubtitles(content) {
        this.onPageChange();
        const { lastFile } = this;
        this.lastFile = (async () => {
            await lastFile;
            try {
                const cues = flattenCues(await parseVtt(srtToVtt(content)));
                const isInFrench = await isFrench(cues);
                this.clearSubtitles();
                if (isInFrench) this.addCues(cues);
                else log.info("Leaving subtitles alone that aren't in French");
            } catch (error) {
                log.error("Could not read subtitles:", error);
            }
        })();
    }

    async fetchFile(url, format) {
        const response = await fetch(url);
        if (!response.ok) throw new Error(`HTTP status ${response.status}`);
        return format === "mp4-vtt" ? response.arrayBuffer() : response.text();
    }

    async parseCues(url, format, content) {
        if (format === "ttml") return parseTtml(content);
        if (format === "mp4-vtt") {
            const timescale = getTimescale(content);
            if (timescale) this.mp4Timescale = timescale;
            else this.earlyMp4Files.push(content);
            if (!this.mp4Timescale) return [];
            const files = this.earlyMp4Files;
            this.earlyMp4Files = [];
            return files.flatMap(file => parseMp4Vtt(file, this.mp4Timescale));
        }

        const cues = await parseVtt(content);
        log.info(`${cues.length} cues in ${url}`);
        if (isThumbnailTrack(cues)) return [];
        const offset = this.config.timesRestartInEachFile
            ? getTimeOffset(content)
            : this.playlistOffsets.get(url.split("?")[0]) ?? 0;
        return shiftCues(cues, offset);
    }

    readRollingCaptions() {
        if (!this.video) return;
        this.onPageChange();
        if (this.config.hasEmbeddedCaptions) this.addCues(this.merger.add(getPlayerCues(this.video)));
        this.addCues(this.merger.takeDue(this.video.currentTime));
    }

    // Takes over the subtitles inside the video. The player adds them as it loads the video.
    readPlayerTrack() {
        if (!this.video) return;
        this.onPageChange();
        const track = getPlayerTrack(this.video, this.playerTrack);
        if (track !== this.playerTrack) { // the user has chosen other subtitles
            this.clearSubtitles();
            this.playerTrack = track;
        }
        if (track && isFrenchTrack(track)) {
            const getKey = cue => `${cue.startTime} ${cue.text}`;
            const cues = [...track.cues ?? []].filter(cue => !this.playerCues.has(getKey(cue)));
            for (const cue of cues) this.playerCues.add(getKey(cue));
            this.addCues(flattenCues(cues));
        }
        this.showTrack();
    }

    // Shows our subtitles when the site shows its own, see originalSubtitles.js
    followOriginals() {
        if (!this.video || this.video.seeking || this.cues.size === 0) return;

        const { currentTime } = this.video;
        const isPlayingOn = Math.abs(currentTime - this.lastTime) < SKIP_SECONDS;
        this.lastTime = currentTime;

        const text = getOriginalText(this.config.originalSubtitlesSelector, this.playerTrack);
        if (text) this.originalTextTime = performance.now();
        if (text && text !== this.originalText && !this.playerTrack) { // the times of a track are always right
            const cues = [...this.cues.keys()];
            let shift = getShift(text, cues, currentTime);
            if (!shift && this.config.hasDelaySetting && isPlayingOn) {
                // The user may have switched the subtitles on in the middle of a line, so wait for
                // a second line with the same delay
                const delay = getShift(text, cues, currentTime, true);
                if (Math.abs(delay - this.lastDelay) < SAME_DELAY_SECONDS) shift = delay;
                this.lastDelay = delay;
            }
            if (shift) this.shiftSubtitles(shift);
        }
        this.originalText = text;

        // We have a subtitle for this moment, but the site doesn't show any
        const isAdPlaying = hasActiveCue(this.video) && performance.now() - this.originalTextTime > AD_AFTER_MS;
        if (isAdPlaying === this.isAdPlaying) return;
        this.isAdPlaying = isAdPlaying;
        this.updateStyles();
    }

    countMinute() {
        const isWatching = this.video && !this.video.paused && this.cues.size > 0 && this.mode !== "off";
        if (isWatching) this.episodeCounter.addMinute(this.videoSrc);
    }

    // ---------------------------------------------------------------- Subtitles

    addCues(cues) {
        if (cues.length === 0) return;
        if (!this.wrapper.isConnected) document.body.append(this.wrapper);

        for (const cue of cues) {
            cue.id = String(this.nextCueId++);
            const span = document.createElement("span");
            span.style.cssText = "position: absolute; width: 0; height: 0; overflow: hidden; font-size: 0;";
            span.translate = true;
            this.wrapper.append(span);
            this.cues.set(cue, span);
            this.translate(cue);
            this.annotate(cue);
        }
        if (this.cues.size === cues.length) { // the first ones
            this.updateStyles();
            this.updateLoadingNotice();
        }
    }

    // Translates the whole cue
    translate(cue) {
        const span = this.cues.get(cue);
        cue.translation = null;
        span.textContent = cue.text;
        this.pendingCues.set(span, cue);
        this.translator.add(cue, async translate => {
            const { language } = this;
            if (isPageTranslated()) return;
            const translation = await translate(cue.text);
            if (language === this.language && !isPageTranslated()) span.textContent = translation;
        });
    }

    // Translates the difficult words of a cue, if the user wants that
    annotate(cue) {
        if (this.mode !== "words-mode" || cue.annotated) return;
        this.translator.add(cue, async translate => {
            const { level, language } = this;
            if (this.mode !== "words-mode" || cue.annotated) return;
            const annotated = await annotateDifficultWords(cue.text, level, translate);
            // The settings or the episode may have changed in the meantime
            if (level !== this.level || language !== this.language || !this.cues.has(cue)) return;
            cue.annotated = annotated;
            setCue(this.video, cue);
        });
    }

    // Runs when spans are added or translated
    updateTracks() {
        if (!this.video) return;
        if (addTracks(this.video)) this.showTrack();
        for (const [span, cue] of this.pendingCues) {
            const text = span.textContent.trim();
            if (text !== cue.text) {
                cue.translation = text;
                this.pendingCues.delete(span);
            }
            setCue(this.video, cue);
        }
    }

    updateLoadingNotice() {
        const { status } = this.translator;
        const needsTranslation = !["off", "french-mode"].includes(this.mode) && !isPageTranslated();
        if (status !== "ready" && needsTranslation && this.cues.size > 0) {
            this.loadingNotice.show(status, getLanguageName(this.language), this.video);
        } else {
            this.loadingNotice.hide();
        }
    }

    showTrack() {
        if (this.config.hasPlayerTracks) {
            // Without subtitles of our own, leave the player's visible
            showTrackOver(this.playerTrack, this.video, this.cues.size > 0 ? this.mode : "off");
        } else {
            showTrack(this.video, this.mode);
        }
    }

    shiftSubtitles(seconds) {
        log.info(`Moving the subtitles by ${seconds.toFixed(1)} s`);
        for (const cue of this.cues.keys()) {
            cue.startTime += seconds;
            cue.endTime += seconds;
        }
        shiftTrackCues(this.video, seconds);
    }

    // Prepares for another episode
    removeAllCues() {
        this.clearSubtitles();
        this.fetchedUrls.clear();
        this.earlyMp4Files = [];
        this.merger = new RollingCueMerger();
    }

    clearSubtitles() {
        this.cues.clear();
        this.pendingCues.clear();
        this.playerTrack = null;
        this.playerCues.clear();
        this.translator.clear();
        this.wrapper.replaceChildren();
        clearCues(this.video);
        this.updateStyles();
        this.updateLoadingNotice();
    }

    // ---------------------------------------------------------------- Styles

    updateFontSize() {
        const fontSize = Math.floor(this.video.parentElement?.offsetWidth * 0.02);
        if (!fontSize || fontSize === this.fontSize) return;
        this.fontSize = fontSize;
        this.updateStyles();
    }

    updateStyles() {
        // Without subtitles of our own, e.g. because the site has changed, leave the site's visible
        const areOriginalsHidden = this.mode !== "off" && this.cues.size > 0;
        // Don't use "display: none" for the site's subtitles: Tou.tv measures them before showing them,
        // so they would stay hidden after turning Traditou off.
        // Apple devices ignore the background, it's set in their accessibility settings
        this.styleElement.textContent = `
            video {
                ruby-position: under;
                ruby-align: center;
            }
            video::-webkit-media-text-track-container {
                ${this.isAdPlaying ? "opacity: 0;" : ""}
                transform: translateY(-${this.areControlsShown ? `${this.config.controlsHeight}px` : BOTTOM_MARGIN});
            }
            video::cue(rt) {
                font-size: 85%;
                color: #ffd54a;
            }
            video::cue {
                background: transparent;
                color: white;
                font-weight: bold;
                ${this.fontSize ? `font-size: ${this.fontSize}px;` : ""}
            }
            ${areOriginalsHidden ? `${this.config.originalSubtitlesSelector} { opacity: 0 !important; }` : ""}
        `;
    }
}
