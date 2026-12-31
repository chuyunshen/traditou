/** Asks once for a review, after the viewer has watched several episodes with Traditou. */

const EPISODES_BEFORE_ASKING = 5;
const MINUTES_PER_EPISODE = 10; // watching this long counts as an episode
const NOTICE_TIME_MS = 5000; // long enough to have seen the request
const REVIEW_URL = "https://chromewebstore.google.com/detail/bkjdjjgheofjpchhfpbnfcaklcboaoob/reviews";

export class EpisodeCounter {
    constructor() {
        this.videoSrc = "";
        this.minutes = 0;
    }

    async addMinute(videoSrc) {
        if (videoSrc !== this.videoSrc) {
            this.videoSrc = videoSrc;
            this.minutes = 0;
        }
        this.minutes++;
        if (this.minutes !== MINUTES_PER_EPISODE) return;

        const { watchedEpisodes = 0 } = await chrome.storage.local.get("watchedEpisodes");
        if (watchedEpisodes < EPISODES_BEFORE_ASKING) {
            await chrome.storage.local.set({ watchedEpisodes: watchedEpisodes + 1 });
        }
    }
}

// Runs when a page is opened, so that it doesn't interrupt an episode
export async function askForReview() {
    const { watchedEpisodes = 0, hasAskedForReview } =
        await chrome.storage.local.get(["watchedEpisodes", "hasAskedForReview"]);
    if (hasAskedForReview || watchedEpisodes < EPISODES_BEFORE_ASKING) return;

    const request = createRequest();
    const close = () => {
        request.remove();
        document.removeEventListener("playing", onPlaying, true);
    };
    const finish = () => {
        close();
        chrome.storage.local.set({ hasAskedForReview: true });
    };
    // Muted videos are previews
    const onPlaying = ({ target }) => target.muted || close();

    document.addEventListener("playing", onPlaying, true);
    request.shadowRoot.querySelector("a").addEventListener("click", finish);
    request.shadowRoot.querySelector("button").addEventListener("click", finish);
    document.body.append(request);
    setTimeout(() => {
        if (request.isConnected) chrome.storage.local.set({ hasAskedForReview: true });
    }, NOTICE_TIME_MS);
}

// In a shadow root, so that the styles of the site don't change it
function createRequest() {
    const request = document.createElement("div");
    request.id = "traditou-review-request";
    request.attachShadow({ mode: "open" }).innerHTML = `
        <style>
            div {
                position: fixed;
                z-index: 2147483647;
                right: 24px;
                bottom: 24px;
                width: 270px;
                padding: 18px 22px;
                font: 17px/1.35 "Crimson Text", Georgia, serif;
                color: black;
                background-color: white;
                border-radius: 10px;
                box-shadow: 0 0 0 1px rgba(0, 0, 0, 0.15), 0 12px 40px rgba(0, 0, 0, 0.4);
            }
            p { margin: 0 0 14px; }
            a, button {
                display: inline-block;
                margin-right: 8px;
                padding: 4px 12px;
                font: inherit;
                color: black;
                text-decoration: none;
                background-color: white;
                border: 1px solid grey;
                border-radius: 5px;
                cursor: pointer;
            }
            a, button:hover { color: white; background-color: black; }
        </style>
        <div role="dialog" aria-label="Traditou">
            <p><b>Enjoying Traditou?</b><br>A short review helps other learners find it.</p>
            <a href="${REVIEW_URL}" target="_blank">Write a review</a><button>No thanks</button>
        </div>`;
    return request;
}
