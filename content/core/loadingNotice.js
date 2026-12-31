/** Tells the viewer, on the video, that the translation is loading or that it needs a click first. */

const TEXTS = {
    loading: language => `Loading ${language}…`,
    click: language => `Click here to translate to ${language}`,
};
const TOP = 24; // distance from the top of the video, in pixels

export class LoadingNotice {
    constructor() {
        // In a shadow root, so that the styles of the site don't change it
        this.element = document.createElement("div");
        this.element.id = "traditou-loading";
        this.element.translate = false;
        this.element.attachShadow({ mode: "open" }).innerHTML = `
            <style>
                button {
                    position: fixed;
                    z-index: 2147483647;
                    transform: translateX(-50%);
                    display: flex;
                    align-items: center;
                    gap: 10px;
                    padding: 8px 18px;
                    font: 18px/1.35 "Crimson Text", Georgia, serif;
                    white-space: nowrap;
                    color: black;
                    background-color: white;
                    border: none;
                    border-radius: 10px;
                    box-shadow: 0 0 0 1px rgba(0, 0, 0, 0.15), 0 8px 28px rgba(0, 0, 0, 0.4);
                    cursor: pointer;
                }
                .loading { cursor: default; }
                .loading::before {
                    content: "";
                    width: 14px;
                    height: 14px;
                    border: 2px solid #d9d9d9;
                    border-top-color: #af7835;
                    border-radius: 50%;
                    animation: turn 0.8s linear infinite;
                }
                @keyframes turn { to { transform: rotate(360deg); } }
            </style>
            <button role="status"></button>`;
        this.button = this.element.shadowRoot.querySelector("button");
    }

    // Status: "loading" or "click"
    show(status, language, video) {
        const { left, top, width } = video.getBoundingClientRect();
        this.button.className = status;
        this.button.textContent = TEXTS[status](language);
        this.button.style.left = `${left + width / 2}px`;
        this.button.style.top = `${Math.max(top, 0) + TOP}px`;
        // Only what is inside the fullscreen element can be seen
        const parent = document.fullscreenElement ?? document.body;
        if (this.element.parentElement !== parent) parent.append(this.element);
    }

    hide() {
        this.element.remove();
    }
}
