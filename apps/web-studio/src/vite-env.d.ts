/// <reference types="vite/client" />

// `virtual:self-feed`, provided by build/self-feed-plugin.ts: this repository's
// history as a redacted, serialized Reel feed, or `null` when unavailable.
declare module "virtual:self-feed" {
  import type { SelfFeedPayload } from "./feed/self-feed-payload";

  const payload: SelfFeedPayload | null;
  export default payload;
}
