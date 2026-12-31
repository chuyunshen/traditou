/**
 * What Traditou needs to know about each streaming site, by hostname.
 *
 * originalSubtitlesSelector  the site's own subtitles, hidden while Traditou is on
 * controlBarSelector         element whose class changes when the player's controls show or hide
 * controlsShownClass         class it has while the controls are visible
 * controlsHiddenClass        class it has while they are hidden
 * lineAboveControls          subtitle line that is clear of the controls, counted from the bottom
 * hasRollingCaptions         cues repeat the previous lines (see RollingCueMerger)
 * hasEmbeddedCaptions        captions are inside the video, there are no subtitle files
 * timesRestartInEachFile     subtitles are cut into short files, see getTimeOffset
 */
export const services = {
    "telequebec.tv": {
        originalSubtitlesSelector: ".vjs-text-track-display",
        controlBarSelector: "video-js",
        controlsShownClass: "vjs-user-active",
        controlsHiddenClass: "vjs-user-inactive",
        lineAboveControls: -5,
        hasRollingCaptions: true,
    },
    "ici.tou.tv": {
        originalSubtitlesSelector: ".rc-cues-container",
        controlBarSelector: ".rcplayer-bottom-controller",
        controlsShownClass: "rcplayer-show",
        controlsHiddenClass: "rcplayer-hidden",
        lineAboveControls: -6,
        hasRollingCaptions: true,
        hasEmbeddedCaptions: true,
    },
    "www.tv5plus.ca": {
        originalSubtitlesSelector: ".bmpui-ui-subtitle-label",
        controlBarSelector: ".bmpui-ui-uicontainer",
        controlsShownClass: "bmpui-controls-shown",
        controlsHiddenClass: "bmpui-controls-hidden",
        lineAboveControls: -5,
        hasRollingCaptions: true,
        timesRestartInEachFile: true,
    },
    "www.primevideo.com": {
        originalSubtitlesSelector: ".atvwebplayersdk-captions-overlay",
        controlBarSelector: ".atvwebplayersdk-overlays-container",
        lineAboveControls: -6,
    },
};
