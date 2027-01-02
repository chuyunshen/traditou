/**
 * The text tracks Traditou adds to the video, one per subtitle mode. The labels are also the
 * mode names used by the popup. "english-mode" shows only the translation, in any language: users
 * have this name in their saved settings.
 */
const TRACK_TEXT = {
    "dual-mode": ({ text, translation }) => (translation ? `${text}\n${translation}` : text),
    "english-mode": ({ text, translation }) => translation ?? text,
    "french-mode": ({ text }) => text,
    "words-mode": ({ text, annotated }) => annotated ?? text,
};

export function isTraditouTrack(track) {
    return track.label in TRACK_TEXT;
}

function getTracks(video) {
    const tracks = [...video.textTracks].filter(isTraditouTrack);
    for (const track of tracks) {
        // The cues of a disabled track can't be read or changed
        if (track.mode === "disabled") track.mode = "hidden";
    }
    return tracks;
}

export function isTrackShowing(video, mode) {
    return getTracks(video).some(track => track.label === mode && track.mode === "showing");
}

// Captions the player has decoded itself, usually a few seconds ahead
export function getPlayerCues(video) {
    const track = [...video.textTracks].find(track => !isTraditouTrack(track) && track.cues?.length > 0);
    return track ? [...track.cues] : [];
}

// The player's own subtitles that are on, if any. lastTrack is the one we may have hidden ourselves.
export function getPlayerTrack(video, lastTrack) {
    return [...video.textTracks].find(track => !isTraditouTrack(track) && track.mode === "showing")
        ?? (lastTrack?.mode === "hidden" ? lastTrack : null);
}

export function isFrenchTrack({ language, label }) {
    return /\bfr/i.test(`${language} ${label}`);
}

// Shows the track for this mode and hides every other one. "off" hides them all.
export function showTrack(video, mode) {
    for (const track of video.textTracks) {
        const trackMode = track.label === mode ? "showing" : "hidden";
        // Setting the same mode again makes the subtitles flicker
        if (track.mode !== trackMode) track.mode = trackMode;
    }
}

/**
 * For players that show their own subtitles with text tracks too. Only touches the one that is on:
 * the modes of the others tell the player which one the user has chosen.
 */
export function showTrackOver(playerTrack, video, mode) {
    for (const track of video.textTracks) {
        const isPlayerTrackOn = track === playerTrack && track.mode !== "disabled";
        if (!isTraditouTrack(track) && !isPlayerTrackOn) continue;
        const isShown = track === playerTrack ? mode === "off" : track.label === mode;
        const trackMode = isShown ? "showing" : "hidden";
        if (track.mode !== trackMode) track.mode = trackMode;
    }
}

// Returns whether they weren't there yet
export function addTracks(video) {
    if (getTracks(video).length > 0) return false;
    for (const label of Object.keys(TRACK_TEXT)) {
        video.addTextTrack("captions", label);
    }
    return true;
}

/**
 * Adds the cue to each track, or updates it. Once translated, a cue has `translation` (the whole
 * text) and `annotated` (see annotateDifficultWords).
 */
export function setCue(video, cue) {
    for (const track of getTracks(video)) {
        const text = TRACK_TEXT[track.label](cue);
        let trackCue = track.cues.getCueById(cue.id);
        if (!trackCue) {
            trackCue = new VTTCue(cue.startTime, cue.endTime, text);
            trackCue.id = cue.id;
            track.addCue(trackCue);
        } else if (trackCue.text !== text) {
            trackCue.text = text;
        }
    }
}

// Moves all cues in time
export function shiftTrackCues(video, seconds) {
    for (const track of getTracks(video)) {
        for (const cue of [...track.cues]) {
            cue.startTime += seconds;
            cue.endTime += seconds;
        }
    }
}

export function hasActiveCue(video) {
    return getTracks(video).some(track => track.activeCues?.length > 0);
}

export function clearCues(video) {
    for (const track of getTracks(video)) {
        for (const cue of [...track.cues]) track.removeCue(cue);
        // Chrome can keep drawing the last subtitle when the video changes at the same time
        const { mode } = track;
        track.mode = "hidden";
        track.mode = mode;
    }
}
