/**
 * Québec words, which French word lists don't have or only know with another meaning.
 */

// Heard all the time, so never treated as difficult
const COMMON = new Set(`
    asteure astheure ben blonde boutte cellulaire cenne cennes char chars chum chums cool correct
    correcte coudonc crisse criss câlice câlisse déjeuner dîner dépanneur esti estie faque fun gang
    icitte itou job jobs kid kids magasine magasines magasiné magasiner marde maudit maudite moé mononc niaise niaiser niaiseux
    niaiseuse osti ostie pantoute party piasse piasses pis plate poutine puis souper tabarnac
    tabarnak tantôt toune tounes toé tsé tuque youhou
`.trim().split(/\s+/));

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
    return COMMON.has(word);
}

export function getFrenchEquivalent(word) {
    return EQUIVALENTS.find(([pattern]) => pattern.test(word))?.[1] ?? null;
}
