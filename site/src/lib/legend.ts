// Toggles `key` in `hidden`, refusing to hide the last visible item out of
// `totalCount` so a chart can never end up with nothing plotted.
export function toggleLegendItem(
  hidden: ReadonlySet<string>,
  key: string,
  totalCount: number,
): ReadonlySet<string> {
  const wouldHideAll = !hidden.has(key) && hidden.size === totalCount - 1
  if (wouldHideAll) return hidden

  const next = new Set(hidden)
  if (next.has(key)) {
    next.delete(key)
  } else {
    next.add(key)
  }
  return next
}
