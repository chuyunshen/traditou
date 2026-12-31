/**
 * What Traditou needs to know about each streaming site, by hostname.
 *
 * originalSubtitlesSelector  the site's own subtitles, hidden while Traditou is on
 * controlBarSelector         element whose class changes when the player's controls show or hide
 * controlsHiddenClass        class it has while the controls are hidden
 * controlsHeight             height of the controls in pixels, to keep the subtitles above them
 * hasRollingCaptions         cues repeat the previous lines (see RollingCueMerger)
 * hasEmbeddedCaptions        captions are inside the video, there are no subtitle files
 * timesRestartInEachFile     subtitles are cut into short files, see getTimeOffset
 */
export const services = {
    "telequebec.tv": {
        originalSubtitlesSelector: ".vjs-text-track-display",
        controlBarSelector: "[class*='--gutter-y'][class*='from-black']",
        controlsHiddenClass: "opacity-0",
        controlsHeight: 110,
        hasRollingCaptions: true,
    },
    "ici.tou.tv": {
        originalSubtitlesSelector: ".rc-cues-container",
        controlBarSelector: ".rcplayer-bottom-controller",
        controlsHiddenClass: "rcplayer-hidden",
        controlsHeight: 100,
        hasRollingCaptions: true,
        hasEmbeddedCaptions: true,
    },
    "www.tv5plus.ca": {
        originalSubtitlesSelector: ".bmpui-ui-subtitle-label",
        controlBarSelector: ".bmpui-ui-uicontainer",
        controlsHiddenClass: "bmpui-controls-hidden",
        controlsHeight: 95,
        hasRollingCaptions: true,
        timesRestartInEachFile: true,
    },
    "www.primevideo.com": {
        originalSubtitlesSelector: ".atvwebplayersdk-captions-overlay",
    },
};
