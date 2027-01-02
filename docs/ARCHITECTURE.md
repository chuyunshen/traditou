# How Traditou works

Traditou replaces the French subtitles of a streaming site with its own, which can be translated. Everything happens in the browser: there is no server.

```mermaid
flowchart TD
    site["Streaming site"] -- "subtitle file" --> background["background.js"]
    background -- "its address" --> adapter["VideoPlayerAdapter.js"]
    site -- "captions inside the video (Tou.tv)" --> adapter
    adapter -- "rolling captions" --> merger["rollingCueMerger.js"]
    merger -- "whole subtitles" --> adapter
    adapter -- "subtitles" --> translator["translator.js"]
    adapter -- "difficult words" --> words["difficultWords.js"]
    words --> translator
    translator --> tracks["subtitleTracks.js"]
    tracks --> video["Text tracks on the video"]
    popup["settings.js (popup)"] -- "chrome.storage" --> adapter
```

## Steps

1. **Finding the subtitles.** `background.js` watches the network with `chrome.webRequest` and tells the page when a subtitle file is loaded. The page fetches the file again to read it. Tou.tv has no subtitle files: its captions are inside the video, so they are read from the player's own text track.
2. **Merging.** TV captions roll: each one repeats the previous lines. `rollingCueMerger.js` turns them into subtitles that don't repeat. Captions that don't roll are only merged in the middle of a sentence.
3. **Translating.** Each subtitle goes into a hidden `<span>`, which `translator.js` fills with the translation from Chrome's built-in [Translator](https://developer.chrome.com/docs/ai/translator-api). While a language is loading, or when Chrome needs a click first, the video and the popup say so. If the browser doesn't have the translator, the user can translate the page with Google Translate, which translates the same spans.
4. **Showing.** `subtitleTracks.js` adds one text track per mode to the video, and shows the one the user has chosen. The site's own subtitles are hidden with CSS.

## Files

| File | What it does |
| --- | --- |
| `background.js` | Detects subtitle files. Opens the welcome and update pages. |
| `content/main.js` | Starts Traditou on a page. |
| `content/services.js` | What is different about each site. |
| `content/stremio/page.js` | Runs as part of Stremio's page. Passes on the subtitle files that Stremio loads, and hides our text tracks from it. |
| `content/core/VideoPlayerAdapter.js` | Connects everything: videos, episodes, settings, styles. |
| `content/core/cues.js` | Reads subtitle files and corrects their times. |
| `content/core/mp4Vtt.js` | Reads subtitles inside MP4 files, for Crave and the copy-protected shows of TV5+. |
| `content/core/rollingCueMerger.js` | Merges rolling captions. |
| `content/core/translator.js` | Queue for the built-in translator. What is shown next goes first. |
| `content/core/loadingNotice.js` | The notice on the video while a language is loading, or when Chrome needs a click. |
| `content/core/difficultWords.js` | Finds and translates the words above the user's level. |
| `content/core/quebecWords.js` | Québec words and their standard French equivalents, which Chrome translates better. |
| `content/core/subtitleTracks.js` | The text tracks on the video. |
| `content/core/ttml.js` | Reads Prime Video's subtitle format. |
| `content/core/originalSubtitles.js` | Keeps our subtitles in step with the site's own ones, for Prime Video and Stremio. |
| `content/core/reviewRequest.js` | Asks for a review once, after five episodes. |
| `content/core/logger.js` | Messages in the page's console, for finding problems. |
| `languages.js` | Languages to translate to, and their names. |
| `settings.js` | The options and their preview, on the popup, the welcome page and the update page. |
| `example.js` | The example in the preview, translated to every language. |
| `_locales/` | The name and summary in the Web Store, in English, French and Spanish. |
| `scripts/taughtWords.txt` | The words that French courses teach at each level. |
| `data/wordLevels.txt` | French words by level. Made by `scripts/buildWordLevels.js` from `scripts/taughtWords.txt`. |

`npm run build` bundles `content/` into `dist/content_bundle.js`, `content/stremio/page.js` into `dist/stremio_bundle.js` and `settings.js` into `dist/settings_bundle.js`, which is what the extension loads.

## Differences between the sites

As of December 2026:

| Site | Subtitles | Next episode | Ads |
| --- | --- | --- | --- |
| Télé-Québec | files | new `<video>` | Part of the video, but not counted in the subtitle times. The playlist has the real position of each file. |
| TVA+ | files, also when its own subtitles are off. The same player as Télé-Québec (Brightcove). | new `<video>` | Separate `<video title="Advertisement">`, which is ignored. |
| Tou.tv | inside the video | same `<video>`, new source | |
| TV5+ | many short files that each start from zero. The header (`X-TIMESTAMP-MAP`) has the real time. Copy-protected shows, like Désordres, have MP4 files instead, with the real time inside. | new `<video>` | Separate `<video title="Advertisement">`, which is ignored. |
| Crave | MP4 files of 6 seconds, only while closed captions are on. The one with the timescale can arrive after the first subtitles. Shows that were captioned live, like Survivor Québec, have rolling captions that grow a few letters at a time. | same `<video>`, new source | Not seen yet. Subscriptions with ads are untested. |
| Prime Video | one TTML file per language, for the whole episode | same `<video>`, new source | Part of the video, and not counted in the subtitle times. Nothing says where they are, so we compare with the site's own subtitles, which are hidden but still on the page: when one appears and ours isn't due, all are moved. |
| Stremio | one SRT or WebVTT file, from any website. Videos can also have subtitles inside, which Stremio shows with the browser's text tracks. | new `<video>` | |

When the source of the video changes, all subtitles are removed, and files of the previous episode that arrive late are ignored.

## Difficult words

- **Level of a word.** What French courses have usually taught by the end of A2, B1 and B2 is in `scripts/taughtWords.txt`. Edit it and run `scripts/buildWordLevels.js` if a word has the wrong level. When in doubt, choose the higher level: an extra translation is better than making someone feel bad about their level. How common a word is says little about this, since slang is common but not taught. Only C1 is estimated from it, with [Lexique 3.83](http://www.lexique.org) (CC BY-SA 4.0), which also has the forms of each word. An absolute beginner (A1) gets nearly every word. We compared the lists with a graded word list, FLELex, which can't be included because its license is non-commercial.
- **Which words are translated.** Words above the user's level, and words that aren't in the list. Not names, very common Québec words, or words that look like their translation ("célébrer", "celebrate"). At A1 and A2, the common Québec words are translated too, and only words that are the same in both languages are left out. Words are compared with the language that is translated to, so nothing is left out for Chinese because it looks like English.
- **Translation in context.** The whole subtitle is translated with the word in brackets, `Je veux un [avocat] dans ma salade`, and the translation is what is in the brackets: "avocado", not "lawyer". This gave better results than translating the word alone, and than tags or quotes.
- **Showing it.** The words are WebVTT `<ruby>` text, which Chrome can show under the word.

## Things to know

- The built-in translator needs a click or key press on the page before it downloads a language for the first time. The page has to be visible. This is separate for each website, so the page can need a click even if the popup has already downloaded the language.
- A language isn't ready when `Translator.create` finishes: the first translation can still be slow. So the loading notice stays until the subtitle on the screen is translated.
- When Chrome has finished downloading a language, it stops the translators that are in use, also those for other languages. All their translations fail from then on, so `translator.js` starts a new one.
- Don't hide the site's subtitles with `display: none`. Tou.tv measures them before showing them, so they would stay hidden after turning Traditou off.
- Chrome only reports requests to servers listed in `host_permissions`.
- Setting a text track to the mode it already has makes the subtitles flicker.
- Chrome can keep drawing a subtitle that was removed while the source of the video changed. `clearCues` turns the track off and on to prevent it.
- Prime Video has subtitles in several languages, and some French files say they are English. So the language is detected from the text, and subtitles that aren't French are left alone.
- Crave has its subtitles in several languages too, with the language in the URL. When it loads those in another language, ours are removed so that its own are shown.
- Prime Video sends its subtitles as a `.ttml2` file, or as an MP4 file with the same TTML inside. We have seen the second one with an ad blocker.
- The site's subtitles are only hidden once there are others to show. If a site changes, viewers still have the original ones.
- Stremio's add-ons can have their subtitles on any website. We don't want to ask for access to all of them, so `content/stremio/page.js` reads the files when Stremio does.
- In Stremio, the user can delay the subtitles. We notice this when two lines in a row start later or earlier than ours, and move ours too.
- Stremio takes text tracks on the video for its own, and a disabled track means that the user hasn't chosen it. So our tracks are hidden from it, and we only touch the track that is on.
- Stremio can show subtitles in the ASS format with their own fonts and positions. We leave those alone.
- Prime Video removes its controls from the page when they fade out. On the other sites they get a class.

## Adding a site

1. Describe its player in `content/services.js`. The options are explained at the top of the file.
2. In `manifest.json`, add the site to `content_scripts` and `web_accessible_resources`, and the server its subtitles come from to `host_permissions`.
3. Go through the checklist in [RELEASING.md](RELEASING.md).
