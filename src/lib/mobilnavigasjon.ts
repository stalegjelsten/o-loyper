/**
 * Hvilke områder som står fast nederst på en telefon.
 *
 * Seks faner på 375 punkter ga 62 punkter til hver, med navn i den minste
 * skriften i appen. Fire faste og «Mer» gir plass til å treffe, og det som
 * havner bak «Mer», er det man gjør etter løpet eller én gang: eksporten, så
 * sporene. Har arrangementet få nok områder (modulene, eller et kart uten
 * løp), står alle framme.
 */
export const MAKS_FANER = 4

/** Det som flyttes bak «Mer» først, når det blir for mange. */
const BAK_MER_FØRST = ['eksport', 'spor', 'kart', 'layout']

export function fordelOmråder<T extends string>(
  områder: readonly T[],
  maks = MAKS_FANER,
): { faste: T[]; bakMer: T[] } {
  const bakMer = new Set<T>()
  for (const id of BAK_MER_FØRST) {
    if (områder.length - bakMer.size <= maks) break
    if (områder.includes(id as T)) bakMer.add(id as T)
  }
  return {
    faste: områder.filter((o) => !bakMer.has(o)),
    bakMer: områder.filter((o) => bakMer.has(o)),
  }
}
