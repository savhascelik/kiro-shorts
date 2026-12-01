// Props shared by every set of the animated shots.
import type { Palette } from "../palette";
export interface SetProps {
  /** Frame local to the beat; drives the ambient motion. */
  frame: number;
  /** The narrator's palette: every set is tinted by it. */
  palette: Palette;
  /** Seeds the placement of set dressing (the script seed). */
  seed: string;
}
