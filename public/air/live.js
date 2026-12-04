// @ts-check
import { mountTracker } from "./tracker.js";
export const mount = (root, q, go) => mountTracker(root, q, go, { overview: false });
