const IS_DEV = true; 

export const log = {
    info: (...args) => { if (IS_DEV) console.log("[Traditou]:", ...args); },
    warn: (...args) => { if (IS_DEV) console.warn("[Traditou]:", ...args); },
    error: (...args) => { console.error("[Traditou]:", ...args); } // Always log critical crashes
};