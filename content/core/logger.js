// Only the version from the Chrome Web Store has an update_url, so this is on during development
const IS_DEV = !globalThis.chrome?.runtime?.getManifest?.().update_url;

export const log = {
    info: (...args) => { if (IS_DEV) console.log("[Traditou]:", ...args); },
    warn: (...args) => { if (IS_DEV) console.warn("[Traditou]:", ...args); },
    error: (...args) => { console.error("[Traditou]:", ...args); } // Always log critical crashes
};
