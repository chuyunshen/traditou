/** The example in the preview, translated by hand so that it changes at once with the language. */

// Its words are of different levels, so that it changes with the level
export const EXAMPLE = "La brume effleure la vallée qui sommeille";
const WORDS = ["brume", "effleure", "vallée", "qui", "sommeille"];

// The sentence, then each of WORDS ("" if the language has no such word)
const TRANSLATIONS = {
    ar: ["الضباب يلامس الوادي الغافي", "ضباب", "يلامس", "وادي", "الذي", "يغفو"],
    bg: ["Мъглата леко докосва дремещата долина", "мъгла", "леко докосва", "долина", "която", "дреме"],
    bn: ["কুয়াশা ঘুমন্ত উপত্যকাকে ছুঁয়ে যায়", "কুয়াশা", "ছুঁয়ে যায়", "উপত্যকা", "যে", "ঘুমায়"],
    cs: ["Mlha se lehce dotýká dřímajícího údolí", "mlha", "lehce se dotýká", "údolí", "které", "dříme"],
    da: ["Tågen strejfer den slumrende dal", "tåge", "strejfer", "dal", "som", "slumrer"],
    de: ["Der Nebel streift das schlummernde Tal", "Nebel", "streift", "Tal", "das", "schlummert"],
    el: ["Η ομίχλη αγγίζει απαλά την κοιμισμένη κοιλάδα", "ομίχλη", "αγγίζει απαλά", "κοιλάδα", "που", "κοιμάται"],
    en: ["The mist brushes the slumbering valley", "mist", "brushes", "valley", "that", "slumbers"],
    es: ["La bruma roza el valle que dormita", "bruma", "roza", "valle", "que", "dormita"],
    fi: ["Usva hipaisee uinuvaa laaksoa", "usva", "hipaisee", "laakso", "joka", "uinuu"],
    he: ["הערפל נוגע קלות בעמק המנמנם", "ערפל", "נוגע קלות", "עמק", "אשר", "מנמנם"],
    hi: ["धुंध सोती हुई घाटी को हल्के से छूती है", "धुंध", "छूती है", "घाटी", "जो", "सोती है"],
    hr: ["Magla dotiče usnulu dolinu", "magla", "dotiče", "dolina", "koja", "drijema"],
    hu: ["A köd lágyan érinti a szunnyadó völgyet", "köd", "érinti", "völgy", "amely", "szunnyad"],
    id: ["Kabut menyentuh lembut lembah yang terlelap", "kabut", "menyentuh lembut", "lembah", "yang", "terlelap"],
    it: ["La bruma sfiora la valle che sonnecchia", "bruma", "sfiora", "valle", "che", "sonnecchia"],
    ja: ["霧がまどろむ谷をそっとなでる", "霧", "そっとなでる", "谷", "", "まどろむ"],
    kn: ["ಮಂಜು ನಿದ್ರಿಸುತ್ತಿರುವ ಕಣಿವೆಯನ್ನು ಸ್ಪರ್ಶಿಸುತ್ತದೆ", "ಮಂಜು", "ಸ್ಪರ್ಶಿಸುತ್ತದೆ", "ಕಣಿವೆ", "", "ನಿದ್ರಿಸುತ್ತದೆ"],
    ko: ["안개가 잠든 골짜기를 스친다", "안개", "스친다", "골짜기", "", "잠들어 있다"],
    lt: ["Migla švelniai paliečia snaudžiantį slėnį", "migla", "paliečia", "slėnis", "kuris", "snaudžia"],
    mr: ["धुके झोपलेल्या दरीला हळुवार स्पर्श करते", "धुके", "स्पर्श करते", "दरी", "जी", "झोपली आहे"],
    nl: ["De nevel strijkt langs de sluimerende vallei", "nevel", "strijkt langs", "vallei", "die", "sluimert"],
    no: ["Tåken stryker over den slumrende dalen", "tåke", "stryker over", "dal", "som", "slumrer"],
    pl: ["Mgła muska drzemiącą dolinę", "mgła", "muska", "dolina", "która", "drzemie"],
    pt: ["A bruma roça o vale que dormita", "bruma", "roça", "vale", "que", "dormita"],
    ro: ["Ceața atinge ușor valea care dormitează", "ceață", "atinge ușor", "vale", "care", "dormitează"],
    ru: ["Туман касается дремлющей долины", "туман", "касается", "долина", "которая", "дремлет"],
    sk: ["Hmla sa zľahka dotýka driemajúceho údolia", "hmla", "zľahka sa dotýka", "údolie", "ktoré", "drieme"],
    sl: ["Meglica se rahlo dotika dremajoče doline", "meglica", "rahlo se dotika", "dolina", "ki", "drema"],
    sv: ["Dimman smeker den slumrande dalen", "dimma", "smeker", "dal", "som", "slumrar"],
    ta: ["மூடுபனி உறங்கும் பள்ளத்தாக்கைத் தொடுகிறது", "மூடுபனி", "தொடுகிறது", "பள்ளத்தாக்கு", "", "உறங்குகிறது"],
    te: ["పొగమంచు నిద్రిస్తున్న లోయను తాకుతుంది", "పొగమంచు", "తాకుతుంది", "లోయ", "", "నిద్రిస్తుంది"],
    th: ["สายหมอกสัมผัสหุบเขาที่หลับใหล", "หมอก", "สัมผัส", "หุบเขา", "ที่", "หลับใหล"],
    tr: ["Sis, uyuklayan vadiyi okşuyor", "sis", "okşuyor", "vadi", "", "uyukluyor"],
    uk: ["Туман торкається долини, що дрімає", "туман", "торкається", "долина", "що", "дрімає"],
    vi: ["Màn sương khẽ chạm thung lũng say ngủ", "sương", "khẽ chạm", "thung lũng", "", "say ngủ"],
    zh: ["薄雾轻拂沉睡的山谷", "薄雾", "轻拂", "山谷", "", "沉睡"],
    "zh-Hant": ["薄霧輕拂沉睡的山谷", "薄霧", "輕拂", "山谷", "", "沉睡"],
};

/** Translates the example, or one of its words. */
export function translateExample(text, language) {
    const [sentence, ...words] = TRANSLATIONS[language];
    return text === EXAMPLE ? sentence : words[WORDS.indexOf(text)] ?? "";
}
