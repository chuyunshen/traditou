const bundle = (input, output) => ({ input, output: { file: `dist/${output}`, format: "iife" } });

export default [
    bundle("content/main.js", "content_bundle.js"),
    bundle("content/stremio/page.js", "stremio_bundle.js"),
    bundle("settings.js", "settings_bundle.js"),
];
