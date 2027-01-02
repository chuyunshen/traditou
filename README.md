# Traditou

Learn French with the shows you watch. Traditou shows the French subtitles of streaming websites together with a translation, or translates only the words that are difficult for your level.

Find it on the [Chrome Web Store](https://chrome.google.com/webstore/detail/traditou/bkjdjjgheofjpchhfpbnfcaklcboaoob).

![The same subtitle with each option of Traditou](screenshots/options.webp)

![A subtitle with a translated difficult word](screenshots/difficult-words.jpg)

### Features

- **Original + translated subtitles**, only one of the two, or **only the difficult words** translated, for French levels A1 to C1.
- Translates automatically into more than 30 languages. Translation happens on your computer.
- Turns TV-style rolling captions, which are difficult to follow, into subtitles that are easier to read.
- Free and open source.

### Where it works

| Website | |
| --- | --- |
| [Tou.tv](https://ici.tou.tv/) | Works |
| [TeleQuebec](https://telequebec.tv/) | Works |
| [TVA+](https://www.tvaplus.ca) | Works, except for live TV and the episodes that are only on illico+ |
| [TV5Plus](https://www.tv5plus.ca) | Works |
| [Crave](https://www.crave.ca) | Works, also with the shows of Noovo. Turn on closed captions, in French. |
| [Prime Video](https://primevideo.com) | Works |
| [Stremio](https://web.stremio.com) | Works in the browser, with French subtitles. Not in its apps, which can't have extensions. |

| Browser | |
| --- | --- |
| Chrome 138 or later | Works |
| Older Chrome | Translate the page with Google Translate. Translating only difficult words isn't possible. |
| Edge | Works in Edge 159. In Edge 150, automatic translation didn't start. |
| Chromium | The websites themselves can't play their videos in it. |

It also works with an ad blocker (tested with uBlock Origin Lite).

### Quick start

```
npm install
npm run build
npm test
```

To try it, open `chrome://extensions`, turn on Developer mode, select "Load unpacked" and choose this folder.

### Documentation

- [How Traditou works](docs/ARCHITECTURE.md), and how to add a website
- [Testing and releasing](docs/RELEASING.md)
- [Chrome Web Store text](docs/STORE_LISTING.md)

### Ideas

- Turn on the website's own subtitles automatically
- Different colours for the French and translated subtitles
- French version of the instructions
- Dark mode for the popup and the instructions

### Credits

Word forms and frequencies are from [Lexique 3.83](http://www.lexique.org) by Boris New and Christophe Pallier, [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). `data/wordLevels.txt` is derived from it and has the same license.
