import { flattenCues, getPlaylistOffsets, getTimeOffset, isThumbnailTrack, parseVtt, shiftCues } from "./cues";
import { log } from "./logger";
import { RollingCueMerger } from "./rollingCueMerger";
import { addTracks, clearCues, getPlayerCues, isTrackShowing, moveCues, setCue, showTrack } from "./subtitleTracks";
import { SubtitleTranslator } from "./translator";
import { convertTTMLtoVTT } from "./ttmlToVtt";

const DEFAULT_MODE = "dual-mode";
const READ_CAPTIONS_INTERVAL_MS = 500;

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
        this.video = null;
        this.videoSrc = "";
        this.nextCueId = 0;
        this.pendingCues = new Map(); // span -> cue, for cues that aren't translated yet
        this.fetchedUrls = new Set();
        this.lastFile = Promise.resolve();
        this.playlistOffsets = new Map();
        this.merger = new RollingCueMerger();
        this.cueLine = "auto";
        this.fontSize = null;

        this.wrapper = document.createElement("div");
        this.wrapper.id = "invisible-translate-wrapper";
        this.wrapper.style.cssText = "position: relative; z-index: 100; opacity: 0;";
        this.styleElement = document.createElement("style");

        this.translator = new SubtitleTranslator(() => this.video?.currentTime ?? 0);
        this.resizeObserver = new ResizeObserver(() => this.updateFontSize());
        this.controlBarObserver = new MutationObserver(() => this.onControlBarChange());
        this.controlBar = null;
    }

    async initialize() {
        this.mode = (await chrome.storage.local.get("mode")).mode ?? DEFAULT_MODE;
        document.head.append(this.styleElement);
        document.body.append(this.wrapper);
        this.updateStyles();

        chrome.runtime.onMessage.addListener(message => this.onMessage(message));
        new MutationObserver(() => this.updateTracks())
            .observe(this.wrapper, { characterData: true, subtree: true, childList: true });
        new MutationObserver(() => this.onPageChange())
            .observe(document.documentElement, { childList: true, subtree: true });

        this.onPageChange();
        this.translator.initialize();
        if (this.config.hasRollingCaptions) {
            setInterval(() => this.readRollingCaptions(), READ_CAPTIONS_INTERVAL_MS);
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

        const controlBar = document.querySelector(this.config.controlBarSelector);
        if (controlBar && controlBar !== this.controlBar) {
            this.controlBar = controlBar;
            this.controlBarObserver.disconnect();
            this.controlBarObserver.observe(controlBar, { attributes: true, attributeFilter: ["class"] });
        }
    }

    setUpVideo(video) {
        log.info("New video", video);
        this.video = video;
        this.resizeObserver.disconnect();
        this.resizeObserver.observe(video);
        // Players sometimes switch our track off, e.g. when their own subtitles are turned on
        video.textTracks.addEventListener("change", () => {
            if (this.mode !== "off" && !isTrackShowing(video, this.mode)) showTrack(video, this.mode);
        });
    }

    // Move the subtitles up while the player's controls are visible
    onControlBarChange() {
        const { classList } = this.controlBar;
        if (classList.contains(this.config.controlsShownClass)) {
            this.setCueLine(this.config.lineAboveControls);
        } else if (classList.contains(this.config.controlsHiddenClass) && !this.video.paused) {
            this.setCueLine("auto");
        }
    }

    setCueLine(line) {
        if (line === this.cueLine) return;
        this.cueLine = line;
        moveCues(this.video, line);
    }

    // ---------------------------------------------------------------- Messages

    onMessage(message) {
        if (message.type === "mode") {
            this.setMode(message.mode);
        } else if (message.type === "FETCH_SUBTITLE_FROM_PAGE") {
            this.fetchSubtitles(message);
        }
    }

    setMode(mode) {
        this.mode = mode;
        this.updateStyles();
        if (this.video) showTrack(this.video, mode);
    }

    fetchSubtitles({ url, format }) {
        // Our own request is reported by the background script too, so remember the URL before
        // making it. Otherwise this would loop forever.
        if (this.fetchedUrls.has(url)) return;
        this.onPageChange(); // clears the previous episode, if this file is for a new one
        this.fetchedUrls.add(url);

        // Captions roll on from one file to the next, so add the files in order
        const { videoSrc, lastFile } = this;
        const file = this.fetchText(url);
        this.lastFile = (async () => {
            await lastFile;
            try {
                const text = await file;
                if (format === "playlist") {
                    this.playlistOffsets = getPlaylistOffsets(text);
                    return;
                }
                const cues = await this.parseCues(url, format, text);
                if (videoSrc !== this.videoSrc) return; // another episode has started
                this.addCues(this.config.hasRollingCaptions ? this.merger.add(cues) : flattenCues(cues));
            } catch (error) {
                log.error("Could not load subtitles:", url, error);
            }
        })();
    }

    async fetchText(url) {
        const response = await fetch(url);
        if (!response.ok) throw new Error(`HTTP status ${response.status}`);
        return response.text();
    }

    async parseCues(url, format, text) {
        const cues = await parseVtt(format === "ttml" ? convertTTMLtoVTT(text) : text);
        log.info(`${cues.length} cues in ${url}`);
        if (isThumbnailTrack(cues)) return [];
        const offset = this.config.timesRestartInEachFile
            ? getTimeOffset(text)
            : this.playlistOffsets.get(url.split("?")[0]) ?? 0;
        return shiftCues(cues, offset);
    }

    readRollingCaptions() {
        if (!this.video) return;
        this.onPageChange();
        if (this.config.hasEmbeddedCaptions) this.addCues(this.merger.add(getPlayerCues(this.video)));
        this.addCues(this.merger.takeDue(this.video.currentTime));
    }

    // ---------------------------------------------------------------- Subtitles

    addCues(cues) {
        if (cues.length === 0) return;
        if (!this.wrapper.isConnected) document.body.append(this.wrapper);

        const newCues = new Map();
        for (const cue of cues) {
            cue.id = String(this.nextCueId++);
            const span = document.createElement("span");
            span.style.cssText = "position: absolute; width: 0; height: 0; overflow: hidden; font-size: 0;";
            span.translate = true;
            span.textContent = cue.text;
            this.wrapper.append(span);
            newCues.set(span, cue);
            this.pendingCues.set(span, cue);
        }
        this.translator.add(newCues);
    }

    // Runs when spans are added or translated
    updateTracks() {
        if (!this.video) return;
        addTracks(this.video, this.mode);
        for (const [span, cue] of this.pendingCues) {
            const text = span.textContent.trim();
            const english = text === cue.text ? null : text;
            setCue(this.video, cue, english, this.cueLine);
            if (english) this.pendingCues.delete(span);
        }
    }

    removeAllCues() {
        this.pendingCues.clear();
        this.fetchedUrls.clear();
        this.merger = new RollingCueMerger();
        this.wrapper.replaceChildren();
        clearCues(this.video);
    }

    // ---------------------------------------------------------------- Styles

    updateFontSize() {
        const fontSize = Math.floor(this.video.parentElement?.offsetWidth * 0.02);
        if (!fontSize || fontSize === this.fontSize) return;
        this.fontSize = fontSize;
        this.updateStyles();
    }

    updateStyles() {
        // Apple devices ignore the background, it's set in their accessibility settings
        this.styleElement.textContent = `
            video::cue {
                background: transparent;
                color: white;
                font-weight: bold;
                ${this.fontSize ? `font-size: ${this.fontSize}px;` : ""}
            }
            ${this.mode === "off" ? "" : `${this.config.originalSubtitlesSelector} { display: none !important; }`}
        `;
    }
}
