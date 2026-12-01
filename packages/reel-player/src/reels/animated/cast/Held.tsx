// The small item a cast member holds in the front hand for some actions:
// a book to read, a bubbling flask to mix and a shovel to dig with.
import type { Action } from "@kiro-shorts/scene-script";
import { num, wrap } from "../motion";
import { alpha } from "../palette";
export interface HeldProps {
  action: Action;
  accent: string;
  frame: number;
}
export function Held({ action, accent, frame }: HeldProps) {
  switch (action) {
    case "read":
      return (
        <g data-held="book" transform="translate(-10 -20)">
          <path d="M 0 0 L -56 -14 L -56 40 L 0 52 Z" fill="#f3ead2" stroke="#5a4a30" strokeWidth={3} />
          <path d="M 0 0 L 56 -14 L 56 40 L 0 52 Z" fill="#e9dcbc" stroke="#5a4a30" strokeWidth={3} />
          <line x1={-44} y1={4} x2={-10} y2={12} stroke={alpha(accent, 0.8)} strokeWidth={3} />
          <line x1={-44} y1={18} x2={-10} y2={26} stroke={alpha(accent, 0.8)} strokeWidth={3} />
        </g>
      );
    case "mix": {
      const rise = wrap(frame * 2, 40);
      return (
        <g data-held="flask" transform="translate(0 -30)">
          <path d="M -10 -50 L -10 -20 L -32 24 Q -34 34 -24 34 L 24 34 Q 34 34 32 24 L 10 -20 L 10 -50 Z" fill={alpha("#dff6ff", 0.2)} stroke={alpha("#dff6ff", 0.8)} strokeWidth={4} />
          <path d="M -24 6 L 24 6 L 30 26 Q 30 32 24 32 L -24 32 Q -30 32 -30 26 Z" fill={accent} />
          <circle cx={num(Math.sin(frame / 5) * 6)} cy={num(4 - rise)} r={5} fill={alpha("#ffffff", Math.max(0, 0.8 - rise / 50))} />
        </g>
      );
    }
    case "dig":
      return (
        <g data-held="shovel">
          <line x1={0} y1={-60} x2={0} y2={110} stroke="#6a4a2a" strokeWidth={10} strokeLinecap="round" />
          <path d="M -26 110 L 26 110 L 18 160 Q 0 176 -18 160 Z" fill="#9aa2ac" stroke="#3a3f46" strokeWidth={4} />
        </g>
      );
    default:
      return null;
  }
}
