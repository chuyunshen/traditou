import { askForReview } from "./core/reviewRequest";
import { VideoPlayerAdapter } from "./core/VideoPlayerAdapter";
import { services } from "./services";

new VideoPlayerAdapter(services[location.hostname]).initialize();
askForReview();
