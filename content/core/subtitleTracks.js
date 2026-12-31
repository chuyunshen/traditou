/**
 * The text tracks Traditou adds to the video, one per subtitle mode. The labels are also the
 * mode names used by the popup.
 */
const TRACK_TEXT = {
    "dual-mode": (french, english) => (english ? `${french}\n${english}` : french),
    "english-mode": (french, english) => english || french,
    "french-mode": (french) => french,
};

function isTraditouTrack(track) {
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

// Shows the track for this mode and hides every other one. "off" hides them all.
export function showTrack(video, mode) {
    for (const track of video.textTracks) {
        const trackMode = track.label === mode ? "showing" : "hidden";
        // Setting the same mode again makes the subtitles flicker
        if (track.mode !== trackMode) track.mode = trackMode;
    }
}

export function addTracks(video, mode) {
    if (getTracks(video).length > 0) return;
    for (const label of Object.keys(TRACK_TEXT)) {
        video.addTextTrack("captions", label);
    }
    showTrack(video, mode);
}

// Adds the cue to each track, or updates it. `english` is null until it has been translated.
export function setCue(video, cue, english, line) {
    for (const track of getTracks(video)) {
        const text = TRACK_TEXT[track.label](cue.text, english);
        let trackCue = track.cues.getCueById(cue.id);
        if (!trackCue) {
            trackCue = new VTTCue(cue.startTime, cue.endTime, text);
            trackCue.id = cue.id;
            trackCue.line = line;
            track.addCue(trackCue);
        } else if (trackCue.text !== text) {
            trackCue.text = text;
        }
    }
}

export function moveCues(video, line) {
    for (const track of getTracks(video)) {
        for (const cue of track.cues) cue.line = line;
    }
}

export function clearCues(video) {
    for (const track of getTracks(video)) {
        for (const cue of [...track.cues]) track.removeCue(cue);
    }
}
