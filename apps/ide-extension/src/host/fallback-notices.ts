// One-line notices of a template short that stands in for an AI short.
import type { FallbackReason } from "../shared/storyboard";
export const FALLBACK_NOTICES: Readonly<Record<FallbackReason, string | null>> = Object.freeze({
  "no-ai": null,
  "cli-missing": "Kiro CLI was not found, so the template narrator wrote this short.",
  "signed-out": "Kiro CLI is not signed in, so the template narrator wrote this short.",
  timeout: "The narrator took too long, so the template narrator wrote this short.",
  failed: "The narrator run failed, so the template narrator wrote this short.",
  "invalid-output": "The narrator reply was not usable, so the template narrator wrote this short.",
  restricted: "Restricted Mode: the template narrator wrote this short.",
  "lm-missing": "The IDE language model is not available, so the template narrator wrote this short.",
});
