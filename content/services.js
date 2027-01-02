/**
 * What Traditou needs to know about each streaming site, by hostname.
 *
 * originalSubtitlesSelector  the site's own subtitles, hidden while Traditou is on
 * controlBarSelector         an element of the player's controls
 * controlsHiddenSelector     matches it while the controls are hidden, if it stays on the page
 * controlsHeight             height of the controls in pixels, to keep the subtitles above them
 * hasRollingCaptions         cues repeat the previous lines (see RollingCueMerger)
 * hasEmbeddedCaptions        captions are inside the video, there are no subtitle files
 * hasAdsInVideo              ads are part of the video, so subtitles after them have to be moved
 * hasDelaySetting            the user can move the subtitles in time, so ours have to follow
 * hasPlayerTracks            subtitles inside the video are shown with the browser's own text tracks
 * sendsSubtitles             a script in the page sends us the subtitle files (see stremio/page.js)
 * timesRestartInEachFile     subtitles are cut into short files, see getTimeOffset
 */
export const services = {
    "telequebec.tv": {
        originalSubtitlesSelector: ".vjs-text-track-display",
        controlBarSelector: "[class*='--gutter-y'][class*='from-black']",
        controlsHiddenSelector: ".opacity-0",
        controlsHeight: 110,
        hasRollingCaptions: true,
    },
    "www.tvaplus.ca": {
        originalSubtitlesSelector: ".vjs-text-track-display",
        controlBarSelector: "[class*='before:tw-bg-black/40']",
        controlsHiddenSelector: ".tw-opacity-0",
        controlsHeight: 100,
        hasRollingCaptions: true,
    },
    "ici.tou.tv": {
        originalSubtitlesSelector: ".rc-cues-container",
        controlBarSelector: ".rcplayer-bottom-controller",
        controlsHiddenSelector: ".rcplayer-hidden",
        controlsHeight: 100,
        hasRollingCaptions: true,
        hasEmbeddedCaptions: true,
    },
    "www.tv5plus.ca": {
        originalSubtitlesSelector: ".bmpui-ui-subtitle-label",
        controlBarSelector: ".bmpui-ui-uicontainer",
        controlsHiddenSelector: ".bmpui-controls-hidden",
        controlsHeight: 95,
        hasRollingCaptions: true,
        timesRestartInEachFile: true,
    },
    "www.crave.ca": {
        // Its class names end with random letters
        originalSubtitlesSelector: ".shaka-text-container",
        controlBarSelector: "[class*='webjasper-player-overlay__container']",
        controlsHiddenSelector: "[class*='webjasper-player-overlay__hidden']",
        controlsHeight: 115,
        hasRollingCaptions: true,
    },
    "www.primevideo.com": {
        originalSubtitlesSelector: ".atvwebplayersdk-captions-text",
        controlBarSelector: "#atvwebplayersdk-play-pause-button", // only there while visible
        controlsHeight: 190,
        hasAdsInVideo: true,
    },
    "web.stremio.com": {
        // Its class names end with random letters
        originalSubtitlesSelector: "[class*='video-container'] video ~ div",
        controlBarSelector: "[class*='player-container']",
        controlsHiddenSelector: "[class*='overlayHidden']",
        controlsHeight: 110,
        hasDelaySetting: true,
        hasPlayerTracks: true,
        sendsSubtitles: true,
    },
};
