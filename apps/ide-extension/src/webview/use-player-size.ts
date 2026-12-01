// Size of the 9:16 player inside its stage: as large as fits both the
// stage's width and its height, following resizes of the side bar.
import { useEffect, useState, type RefObject } from "react";
export interface PlayerSize {
  width: number;
  height: number;
}
/** The fitted player and the height of the stage it sits in. */
export interface StageSize extends PlayerSize {
  stageHeight: number;
}
/** The largest 9:16 box that fits `width` x `height`. */
export function fitPlayer(width: number, height: number): PlayerSize {
  const fitted = Math.max(0, Math.floor(Math.min(width, (height * 9) / 16)));
  return { width: fitted, height: Math.round((fitted * 16) / 9) };
}
/** The fitted player size for the element behind `ref`, and that element's height. */
export function usePlayerSize(ref: RefObject<HTMLElement | null>): StageSize {
  const [box, setBox] = useState({ width: 0, height: 0 });
  useEffect(() => {
    const element = ref.current;
    if (element === null) return;
    const measure = (): void => setBox({ width: element.clientWidth, height: element.clientHeight });
    measure();
    window.addEventListener("resize", measure);
    if (typeof ResizeObserver === "undefined") return () => window.removeEventListener("resize", measure);
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [ref]);
  return { ...fitPlayer(box.width, box.height), stageHeight: box.height };
}
