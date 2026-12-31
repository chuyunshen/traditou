# Traditou

Find it on the <a href="https://chrome.google.com/webstore/detail/traditou/bkjdjjgheofjpchhfpbnfcaklcboaoob" target="_blank">Chrome Web Store</a>.

It reads the original subtitles of the website and displays them along with auto-translated subtitles on the bottom. Translation is done by Chrome itself (version 138 and later), or by Google Translate if you translate the page.

This extension can be used with a number of streaming websites: [Prime Video](https://primevideo.com), [Tou.tv](https://ici.tou.tv/), [TeleQuebec](https://telequebec.tv/), [TV5Plus](https://www.tv5plus.ca) with the goal of language learning in mind.

Noovo.ca is now part of Crave, which is not supported.

Traditou not only matches words closely, it also transforms TV-style rolling captions (which are visually difficult to follow) into more readable streaming service style subtitles.

<img src="https://imgur.com/R6AOQa5.png">
<img src="https://imgur.com/nTPqK7e.gif" style="margin-left:20px">

### Quick Start
```
cd traditou
```
To install all the dependencies, simply do
 ```
npm install
```

To compile the content script:

```
npm run build
```

To run the tests:

```
npm test
```

To test the extension locally, go to Chrome extensions -> Manage Extensions -> Load unpacked.

Prepare for another Chrome Web Store release:
First cd out of the traditou directory and then
```
rm traditou.zip & zip -r traditou.zip traditou  -x "**/node_modules/*" -x "**/.git/*" -x "**/.DS_Store" -x "**/content/*" -x "**/tests/*" -x "**/package.json" -x "**/package-lock.json" -x "**/.gitignore" -x "**/rollup.config.js" -x "**/images/*"
```

### How it works

1. `background.js` notices subtitle files being loaded and tells the page. Tou.tv has no subtitle files, so the captions are read from its player instead.
2. `rollingCueMerger.js` merges rolling captions into subtitles that don't repeat.
3. Each subtitle goes into a hidden `<span>`, which `translator.js` or Google Translate translates.
4. `subtitleTracks.js` shows the result on the video. `VideoPlayerAdapter.js` connects all of this.

To add a website, describe its player in `content/services.js`, then add its address to `content_scripts` and the server its subtitles come from to `host_permissions` in `manifest.json`.

### TODO list

- Add instructions for Windows and Linux for adjusting subtitle appearances in settings
- Add comments to code
- Make the subtitle button always enabled, so subtitles will be sent from the server
- Test on Chromium
- Look into differentiating French and English subtitle colours
- Translate the info page to french
- Dark mode for the popup panel and the info page
- Tooltips for select options on the popup

### Testing steps before new release:

`npm test` covers the popup options and episode changes with a simulated player. The websites change over time, so also check these on Télé-Québec, Tou.tv and TV5+:

- Each popup option shows the right subtitles. "Turn Traditou off" brings back the website's own subtitles.
- The chosen option is kept after reloading the page.
- Subtitles appear at the same time as the website's own (compare by turning Traditou off), also after skipping ahead and after an ad.
- Next episode: let an episode end, or use the player's next button. The new episode has translated subtitles, and none from the previous one. On TV5+, also close the player and open another episode.
- Tou.tv: subtitles also work when the website's own are turned off.
- Test on Chrome, Edge, and Chromium.

How each website changes episode, as of December 2026:

| Website | Next episode | Ads |
| --- | --- | --- |
| Télé-Québec | new `<video>` | part of the video, so subtitle times have to be shifted |
| Tou.tv | same `<video>`, new source | |
| TV5+ | new `<video>` | separate `<video title="Advertisement">` |

Built-in translation needs one click on the page the first time, to download the language model. Some shows have no subtitles at all, for example Mystery Road: les origines on Tou.tv.
