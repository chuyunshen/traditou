# Chrome Web Store text

Copy this to the [dashboard](https://chrome.google.com/webstore/devconsole) when releasing.

## Description

Learn French with the shows you watch.

Traditou shows the French subtitles of streaming websites together with a translation. You can also choose your French level and have only the difficult words translated, right under the word.

WHAT YOU CAN SEE
• Original + translated subtitles
• Original subtitles + difficult words (new)
• Original subtitles only
• Translated subtitles only

WHERE IT WORKS
Tou.tv, TeleQuebec.tv, TV5Plus.ca and Prime Video.

HOW TO USE IT
1. Turn on the French subtitles in the video player.
2. Play the video. Subtitles are translated automatically.
3. Click the Traditou icon to choose what to see, your French level and your language.

If only French shows up, click the video page once. The first time, Chrome downloads a small language model.

Automatic translation needs Chrome 138 or later. In older versions, translate the page with Google Translate.

Subtitles are translated on your computer, and Traditou doesn't collect any data. It is free and open source: https://github.com/chuyunshen/traditou

## What's new in 1.4.0

• Translate only the words above your French level
• Automatic translation: no need to translate the page yourself
• Choose the language to translate to
• Prime Video, Tou.tv, TeleQuebec and TV5Plus work again, also in the next episode
• Subtitles stay clear of the video controls and the edge of the screen

## Reasons for the permissions

- **storage:** remembers the chosen option, French level and language.
- **webRequest:** notices when the video player loads a subtitle file, so that Traditou can show and translate it. Requests are not changed or stored.
- **Host permissions:** the streaming websites, and the servers they load their subtitles from.

## Images

Use the ones in `docs/store/`: four screenshots (1280 × 800) and the small promo tile (440 × 280).
