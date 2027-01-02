import { flattenCues, getLines, getPlaylistOffsets, getTimeOffset, isThumbnailTrack, shiftCues } from "../content/core/cues";
import { RollingCueMerger } from "../content/core/rollingCueMerger";

const cue = (startTime, endTime, ...lines) => ({ startTime, endTime, text: lines.join("\n") });

// From Télé-Québec
const rollingCues = [
    cue(1, 2.1, "<b>-C'est bien beau manger trois</b>"),
    cue(2.1, 3.2, "<b>-C'est bien beau manger trois</b>", "<b>fois par jour, mais c'est encore</b>"),
    cue(3.2, 4.3, "<b>-C'est bien beau manger trois</b>", "<b>fois par jour, mais c'est encore</b>", "<b>mieux quand on peut partager</b>"),
    cue(4.3, 5.4, "<b>fois par jour, mais c'est encore</b>", "<b>mieux quand on peut partager</b>", "<b>ces moments avec des gens qu'on</b>"),
    cue(5.4, 7, "<b>mieux quand on peut partager</b>", "<b>ces moments avec des gens qu'on</b>", "<b>aime.</b>"),
];

test("strips tags and extra spaces, and skips empty lines", () => {
    expect(getLines(cue(0, 1, "<c.white.bg_black>puis ils  sont</c>", " ", "<b>toujours</b> forts")))
        .toEqual(["puis ils sont", "toujours forts"]);
});

test("merges rolling cues without repeating lines", () => {
    const merger = new RollingCueMerger();
    expect(merger.add(rollingCues)).toEqual([
        { startTime: 1, endTime: 4.3, text: "-C'est bien beau manger trois fois par jour, mais c'est encore mieux quand on peut partager" },
    ]);
    expect(merger.takeDue(0)).toEqual([]);
    expect(merger.takeDue(3)).toEqual([
        { startTime: 4.3, endTime: 7, text: "ces moments avec des gens qu'on aime." },
    ]);
    expect(merger.takeDue(3)).toEqual([]);
});

test("gives the same result when cues arrive one by one or more than once", () => {
    const merger = new RollingCueMerger();
    const oneByOne = rollingCues.flatMap((_, i) => merger.add(rollingCues.slice(0, i + 1)));
    expect(oneByOne).toEqual(new RollingCueMerger().add(rollingCues));
});

test("keeps showing a subtitle that was shown before its last cue arrived", () => {
    const merger = new RollingCueMerger();
    merger.add([cue(1, 2, "Bonjour", "tout le monde")]);
    merger.takeDue(1);
    expect(merger.add([cue(2, 3, "Bonjour", "tout le monde")]))
        .toEqual([{ startTime: 2, endTime: 3, text: "Bonjour tout le monde" }]);
    expect(merger.add([cue(3, 4, " ")])).toEqual([]);
});

test("waits for the whole line when captions appear a few letters at a time", () => {
    const merger = new RollingCueMerger();
    // From Crave
    expect(merger.add([
        cue(40, 40.5, "J'ai toutes mes dents."),
        cue(40.5, 41, "J'ai toutes mes dents.", "Avec moi, y aura pas de temps"),
        cue(41, 41.1, "J'ai toutes mes dents.", "Avec moi, y aura pas de temps", "mort."),
        cue(41.1, 41.2, "J'ai toutes mes dents.", "Avec moi, y aura pas de temps", "mort. Je s"),
        cue(41.2, 41.9, "J'ai toutes mes dents.", "Avec moi, y aura pas de temps", "mort. Je suis un hyperactif."),
        cue(41.9, 42, "Avec moi, y aura pas de temps", "mort. Je suis un hyperactif.", "Je"),
    ])).toEqual([{
        startTime: 40,
        endTime: 41.9,
        text: "J'ai toutes mes dents. Avec moi, y aura pas de temps mort. Je suis un hyperactif.",
    }]);
    // The next file goes on in the middle of a word
    merger.add([cue(42, 43, "Avec moi, y aura pas de temps", "mort. Je suis un hyperactif.", "Je suis pas venu ici")]);
    expect(merger.takeDue(41)).toEqual([{ startTime: 41.9, endTime: 43, text: "Je suis pas venu ici" }]);
});

test("a dash that appears alone belongs to the new line, not to an earlier line with a dash", () => {
    const merger = new RollingCueMerger();
    merger.add([
        cue(1, 2, "- Go!", "(♪)"),
        cue(2, 2.1, "- Go!", "(♪)", "-"),
        cue(2.1, 4, "- Go!", "(♪)", "- Et déjà, le premier obstacle"),
    ]);
    expect(merger.takeDue(1)).toEqual([{ startTime: 1, endTime: 4, text: "- Go! (♪) - Et déjà, le premier obstacle" }]);
});

test("does not merge across a skip in the video", () => {
    const merger = new RollingCueMerger();
    merger.add([cue(1, 2, "Bonjour")]);
    expect(merger.add([cue(400, 401, "Au revoir")])).toEqual([{ startTime: 1, endTime: 2, text: "Bonjour" }]);
});

test("shows a line again when it comes back later", () => {
    const merger = new RollingCueMerger();
    merger.add([cue(25, 27, "(vibration)"), cue(28, 31, "(signal sonore)")]);
    merger.takeDue(25);
    expect(merger.add([cue(51, 53, "(vibration)")])).toEqual([]);
    expect(merger.takeDue(50)).toEqual([{ startTime: 51, endTime: 53, text: "(vibration)" }]);
    expect(merger.add([cue(60, 61, "Oui."), cue(70, 71, "Oui.")])).toEqual([{ startTime: 60, endTime: 61, text: "Oui." }]);
    expect(merger.takeDue(70)).toEqual([{ startTime: 70, endTime: 71, text: "Oui." }]);
});

test("places cues from files that start from zero, and joins cues cut between files", () => {
    const vtt = "WEBVTT\nX-TIMESTAMP-MAP=LOCAL:00:00:00.000,MPEGTS:368640\n";
    expect(getTimeOffset(vtt)).toBeCloseTo(4.096);
    expect(getTimeOffset("WEBVTT\n")).toBe(0);
    const merger = new RollingCueMerger();
    merger.add([cue(2.5, 4.096, "-L.Luyat: 13 candidats,", "une aventure hors norme.")]);
    merger.add(shiftCues([
        cue(0, 2.5, "-L.Luyat: 13 candidats,", "une aventure hors norme."),
        cue(2.5, 4.096, "À 2500 m d'altitude,", "dans le froid, dans la neige,"),
    ], getTimeOffset(vtt)));
    const [subtitle] = merger.add([
        cue(8.192, 10.7, "À 2500 m d'altitude,", "dans le froid, dans la neige,"),
        cue(10.7, 12, "dans l'inconnu,"),
    ]);
    expect(subtitle).toBeUndefined(); // the sentence isn't finished yet
    expect(merger.takeDue(9)).toEqual([
        { startTime: 6.596, endTime: 12, text: "À 2500 m d'altitude, dans le froid, dans la neige, dans l'inconnu," },
    ]);
});

test("puts other cues on one line", () => {
    expect(flattenCues([cue(1, 2, "<i>Bonjour</i>", "tout le monde")]))
        .toEqual([{ startTime: 1, endTime: 2, text: "Bonjour tout le monde" }]);
});

test("recognizes seek bar thumbnails", () => {
    expect(isThumbnailTrack([cue(0, 5, "https://example.com/image/1")])).toBe(true);
    expect(isThumbnailTrack([cue(0, 5, "sprite.jpg#xywh=0,0,160,90")])).toBe(true);
    expect(isThumbnailTrack(rollingCues)).toBe(false);
    expect(isThumbnailTrack([])).toBe(false);
});

test("finds how far ads push back each subtitle file", () => {
    const base = "https://example.com/15af7477";
    const playlist = [
        "#EXTM3U", "#EXTINF:15.048,", `${base}/0/0/0/segment0.vtt?token=a`,
        "#EXT-X-DISCONTINUITY", "#EXTINF:30.000,", `${base}/0/30000/0/segment1.vtt?token=b`,
        "#EXT-X-DISCONTINUITY", "#EXTINF:20.000,", `${base}/0/0/0/segment2.vtt?token=c`,
        "#EXT-X-DISCONTINUITY", "#EXTINF:30.000,", `${base}/30000/60000/0/segment3.vtt?token=d`,
    ].join("\n");
    const offsets = getPlaylistOffsets(playlist);
    expect(offsets.get(`${base}/0/30000/0/segment1.vtt`)).toBeCloseTo(15.048);
    expect(offsets.get(`${base}/30000/60000/0/segment3.vtt`)).toBeCloseTo(35.048);
});
