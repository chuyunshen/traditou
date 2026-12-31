/**
 * Québec words, which French word lists don't have or only know with another meaning.
 */

// Heard all the time, so only difficult for a beginner (A1 or A2)
const COMMON = [
    // [words, standard French equivalent that Chrome translates well]
    ["asteure astheure", "maintenant"],
    ["blonde", "copine"],
    ["boutte", "bout"],
    ["cellulaire", "téléphone portable"],
    ["cenne cennes", "centimes"],
    ["char", "voiture"],
    ["chars", "voitures"],
    ["chum", "copain"],
    ["chums", "ami"],
    ["correct correcte", "d'accord"],
    ["coudonc", "au fait"],
    ["crisse criss câlice câlisse esti estie osti ostie tabarnac tabarnak", "bon sang"],
    ["dépanneur", "magasin de quartier"],
    ["faque", "alors"],
    ["fun", "amusant"],
    ["gang", "groupe"],
    ["icitte", "ici"],
    ["itou", "aussi"],
    ["job jobs", "travail"],
    ["kid", "enfant"],
    ["kids", "enfants"],
    ["magasine magasines magasiné magasiner", "faire des achats"],
    ["marde", "merde"],
    ["maudit maudite", "fichu"],
    ["moé", "moi"],
    ["mononc", "oncle"],
    ["niaise niaiseux niaiseuse", "stupide"],
    ["niaiser", "plaisanter"],
    ["pantoute", "pas du tout"],
    ["piasse piasses", "dollar"],
    ["pis", "et"],
    ["plate", "ennuyeux"],
    ["souper", "repas du soir"],
    ["tantôt", "plus tard"],
    ["toé", "toi"],
    ["toune", "chanson"],
    ["tounes", "chansons"],
    ["tsé", "tu sais"],
    ["tuque", "chapeau"],
    ["cool party puis", null], // translates well by itself
];
const COMMON_WORDS = new Map(COMMON.flatMap(([words, equivalent]) => words.split(" ").map(word => [word, equivalent])));

// Never translated. "Déjeuner" is breakfast in Québec and lunch in France, "dîner" is lunch and
// dinner, and the shows come from both. Chrome makes "Putin" of "poutine", and
// a water well of "ben" in Chinese.
const UNTRANSLATABLE = new Set(["ben", "déjeuner", "dîner", "poutine", "youhou"]);

// Less common ones, with a standard French equivalent that translates well. Leave out words that
// mean something else in France ("gosses"), since the shows also come from there.
const EQUIVALENTS = [
    [/^achal(er|e|es|ent|é|ée|és|ées|ait|ant)$/, "déranger"],
    [/^barr(er|é|ée|és|ées)$/, "verrouiller"],
    [/^bébelles?$/, "jouet"],
    [/^bibittes?$/, "insecte"],
    [/^bobettes?$/, "sous-vêtement"],
    [/^broue$/, "mousse"],
    [/^capot(er|e|es|ent|ait|ant)$/, "paniquer"],
    [/^capoté(e|s|es)?$/, "fou"],
    [/^chicanes?$/, "dispute"],
    [/^chicaner$/, "disputer"],
    [/^chialer?$/, "se plaindre"],
    [/^débarr(er|e|es|ent|é|ée|és|ées)$/, "déverrouiller"],
    [/^enfirouaper$/, "tromper"],
    [/^flos?$/, "enfant"],
    [/^fru(s|stré|strée)?$/, "frustré"],
    [/^garrocher?$/, "lancer"],
    [/^gosser$/, "bricoler"],
    [/^gougounes?$/, "sandale de plage"],
    [/^gratteux$/, "billet à gratter"],
    [/^jas(er|e|es|ent|é|ait|ant)$/, "bavarder"],
    [/^maganée?s?$/, "abîmé"],
    [/^mitaines?$/, "moufle"],
    [/^moumounes?$/, "peureux"],
    [/^patentes?$/, "truc"],
    [/^placoter?$/, "bavarder"],
    [/^pogn(er|e|es|ent|ait|ant)$/, "attraper"],
    [/^pogné(e|s|es)?$/, "attrapé"],
    [/^quétaines?$/, "ringard"],
    [/^sacoches?$/, "sac à main"],
    [/^smatt?e?s?$/, "gentil"],
    [/^tann(er|e|es|ent|ant)$/, "agacer"],
    [/^tanné(e|s|es)?$/, "fatigué"],
    [/^traîneries?$/, "désordre"],
    [/^vidanges$/, "ordures"],
];

export function isCommonInQuebec(word) {
    return COMMON_WORDS.has(word);
}

export function isUntranslatable(word) {
    return UNTRANSLATABLE.has(word);
}

export function getFrenchEquivalent(word) {
    if (COMMON_WORDS.has(word)) return COMMON_WORDS.get(word);
    return EQUIVALENTS.find(([pattern]) => pattern.test(word))?.[1] ?? null;
}
