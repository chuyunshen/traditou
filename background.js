function getFormat(url) {
  if (url.includes("ttml2")) return "ttml";
  // Prime Video sometimes puts its TTML inside an MP4 file, e.g. with an ad blocker
  if (/_text_\d+\.mp4/.test(url)) return "ttml";
  // TV5+ puts the WebVTT of copy-protected shows inside MP4 files
  if (/\/SUB\d+_\w+\.(mp4|m4s)/.test(url)) return "mp4-vtt";
  // Crave does this too, and has its subtitles in several languages
  if (/\/textbox-[^/]*french[^?]*\.(mp4|m4s)/.test(url)) return "mp4-vtt";
  if (/\/textbox-[^?]*\.m4s/.test(url)) return "other-language";
  if (url.includes(".vtt")) return "vtt";
  if (/subtitle.*\.m3u8/.test(url)) return "playlist";
  return null;
}

// Watch for subtitle files and tell the page's content script to fetch them.
// Chrome only reports requests to hosts listed in manifest.json host_permissions,
// so a new streaming service needs its subtitle host added there.
chrome.webRequest.onCompleted.addListener((details) => {
  const { url, tabId } = details;

  if (tabId <= 0) return;

  const format = getFormat(url);
  if (!format) return;

  chrome.tabs.sendMessage(tabId, {
    type: "FETCH_SUBTITLE_FROM_PAGE",
    url: url,
    format: format
  }, () => {
    if (chrome.runtime.lastError) {
      // Suppress logging when tabs are updating/dead
    }
  });
}, { urls: ["<all_urls>"] });

chrome.runtime.onInstalled.addListener((details) => {
  if (details.reason == "install"){
    chrome.tabs.create({ url: chrome.runtime.getURL("info.html")});
  }
  if (details.reason == "update"){
    chrome.tabs.create({ url: chrome.runtime.getURL("update.html") });
  }
});
