// Piecewise linear interpolation for frame-driven animation. Pure.
/** Behaviour outside the input range: hold the end value or keep the slope. */
export type ExtrapolateType = "clamp" | "extend";
export interface InterpolateOptions {
  /** Below `inputRange[0]`; defaults to `extend`. */
  extrapolateLeft?: ExtrapolateType;
  /** Above the last input value; defaults to `extend`. */
  extrapolateRight?: ExtrapolateType;
}
function check(inputRange: readonly number[], outputRange: readonly number[]): void {
  if (inputRange.length < 2 || inputRange.length !== outputRange.length) {
    throw new Error("interpolate() needs input and output ranges of the same length, at least 2");
  }
  for (let i = 1; i < inputRange.length; i += 1) {
    if (!((inputRange[i] ?? Number.NaN) > (inputRange[i - 1] ?? Number.NaN))) {
      throw new Error("interpolate() needs a strictly increasing input range");
    }
  }
}
/**
 * Maps `input` through the piecewise linear function given by `inputRange`
 * and `outputRange`. Outside the input range the first or last segment is
 * extended, or the end value is held with `clamp`.
 */
export function interpolate(
  input: number,
  inputRange: readonly number[],
  outputRange: readonly number[],
  options: InterpolateOptions = {},
): number {
  check(inputRange, outputRange);
  const last = inputRange.length - 1;
  const firstIn = inputRange[0] as number;
  const lastIn = inputRange[last] as number;
  if (input < firstIn && options.extrapolateLeft === "clamp") return outputRange[0] as number;
  if (input > lastIn && options.extrapolateRight === "clamp") return outputRange[last] as number;
  let segment = 0;
  while (segment < last - 1 && input > (inputRange[segment + 1] as number)) segment += 1;
  const x0 = inputRange[segment] as number;
  const x1 = inputRange[segment + 1] as number;
  const y0 = outputRange[segment] as number;
  const y1 = outputRange[segment + 1] as number;
  return y0 + ((input - x0) / (x1 - x0)) * (y1 - y0);
}
