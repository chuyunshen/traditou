# Releasing Traditou

## 1. Test

Run `npm test`. It covers the options, languages, difficult words, episode changes and subtitle position with a simulated player.

Then check on Télé-Québec, TVA+, Tou.tv, TV5+, Crave, Prime Video and Stremio (web.stremio.com), because the sites change without notice:

- [ ] Each option in the popup shows the right subtitles.
- [ ] The switch in the popup brings back the site's own subtitles.
- [ ] The options are kept after reloading the page.
- [ ] Changing the level or the language updates the subtitles that are on the screen.
- [ ] Choosing a language for the first time shows "Loading" in the popup and on the video, until there are translations.
- [ ] The preview fits in its box in every language and at every level.
- [ ] Subtitles appear at the same time as the site's own, also after skipping ahead and after an ad.
- [ ] Next episode: let an episode end, or use the player's next button. The new episode has translated subtitles, and none from the previous one. On TV5+, also close the player and open another episode.
- [ ] Position: subtitles don't touch the bottom of the screen, and stay above the player's controls when these are visible.
- [ ] Tou.tv: subtitles also work when the site's own are turned off.
- [ ] TV5+: a copy-protected show (Désordres) and another one (L'anneau). Their subtitles come in different files.
- [ ] Crave, with closed captions on: Survivor Québec (captioned live) and a film with subtitles in French and English. Switch between the two languages.
- [ ] Prime Video: English subtitles are left alone, and choosing French afterwards works. Subtitles are still at the right time after an ad.
- [ ] Stremio: subtitles from an add-on and subtitles inside the video. Switch between French, English and off, and change the delay. Our tracks ("dual-mode") aren't in its menu.
- [ ] With an ad blocker (uBlock Origin Lite). Check Prime Video too: it sends its subtitles in another way.
- [ ] In each browser: Chrome, Edge and Chromium.

Never click on ads while testing. Some shows have no subtitles, for example Mystery Road: les origines on Tou.tv.

## 2. Update the text and images

- [ ] `version` in `manifest.json`
- [ ] `update.html`: what is new
- [ ] `info.html`: the instructions still match the extension
- [ ] `screenshots/`: use shows with artistic scenery, like La vie au cœur de la forêt on Télé-Québec. Avoid player controls and cookie banners. The Web Store images are in `docs/store/`: a browser window with a shadow on a white background, without titles.
- [ ] The text in [STORE_LISTING.md](STORE_LISTING.md)

## 3. Publish

```
npm install
npm run build
npm run package
```

Upload `traditou.zip` in the [Chrome Web Store dashboard](https://chrome.google.com/webstore/devconsole).

If `permissions` or `host_permissions` changed, Chrome may turn the extension off until the user accepts the new ones. Mention it in the description of the release.

## Between releases

Sites change without notice, so Traditou can stop working at any time. Once a month, play one episode on each site, and look at the reviews in the Web Store dashboard.
