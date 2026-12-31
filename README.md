# Traditou

Learn French with the shows you watch. Traditou shows the French subtitles of streaming websites together with a translation, or translates only the words that are difficult for your level.

Find it on the [Chrome Web Store](https://chrome.google.com/webstore/detail/traditou/bkjdjjgheofjpchhfpbnfcaklcboaoob).

![French subtitles with their English translation](screenshots/translated-subtitles.jpg)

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
| [TV5Plus](https://www.tv5plus.ca) | Works |
| [Prime Video](https://primevideo.com) | Not tested recently |

Noovo is now part of Crave, which is not supported.

| Browser | |
| --- | --- |
| Chrome 138 or later | Works |
| Older Chrome | Translate the page with Google Translate. Translating only difficult words isn't possible. |
| Edge | Subtitles work. Automatic translation failed in our test (Edge 150 on a Mac, where Edge's own translator didn't start). Translating the page may work instead. |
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

- Test Prime Video again
- Turn on the website's own subtitles automatically
- Different colours for the French and translated subtitles
- French version of the instructions
- Dark mode for the popup and the instructions

### Credits

Word frequencies are from [Lexique 3.83](http://www.lexique.org) by Boris New and Christophe Pallier, [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). `data/wordLevels.txt` is derived from it and has the same license.
