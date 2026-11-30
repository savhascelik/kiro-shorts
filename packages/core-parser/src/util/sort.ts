/**
 * Locale-independent string ordering (Code_Unit_Order, Requirement 1.8).
 *
 * The `<` and `>` operators on strings compare UTF-16 code units, so the
 * result never depends on the host locale. `localeCompare` is banned in
 * `src/` (Requirement 1.4); every string sort in the engine goes through
 * these helpers instead.
 */

/**
 * Compare two strings by UTF-16 code units.
 *
 * @returns `-1` when `a` sorts first, `1` when `b` sorts first, `0` when equal
 */
export function compareCodeUnits(a: string, b: string): -1 | 0 | 1 {
  if (a < b) {
    return -1;
  }
  if (a > b) {
    return 1;
  }
  return 0;
}

/** Sort strings in Code_Unit_Order. Returns a new array; the input is not mutated. */
export function sortByCodeUnits(items: readonly string[]): string[];
/**
 * Stable sort of `items` by a string key in Code_Unit_Order. Items with
 * equal keys keep their input order. Returns a new array; the input is not
 * mutated.
 */
export function sortByCodeUnits<T>(
  items: readonly T[],
  key: (item: T) => string,
): T[];
export function sortByCodeUnits<T>(
  items: readonly T[],
  key?: (item: T) => string,
): T[] {
  const keyOf = key ?? ((item: T): string => String(item));
  // Decorate with key and original index so ties resolve by input position,
  // making stability explicit rather than relying on the engine's sort.
  const decorated = items.map((item, index) => ({
    item,
    index,
    sortKey: keyOf(item),
  }));
  decorated.sort(
    (left, right) =>
      compareCodeUnits(left.sortKey, right.sortKey) || left.index - right.index,
  );
  return decorated.map((entry) => entry.item);
}
