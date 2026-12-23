/**
 * Én tegning i bakgrunnen om gangen: arkivkartet og løypebildene tegnes hver i
 * sin utskriftsarbeider, med hele kartfila lest inn, og to på en gang kan bli
 * for mye for en telefon.
 */
let kø: Promise<unknown> = Promise.resolve()

/** Kjører jobben når den forrige er ferdig (også om den feilet). */
export function iTegnekø<T>(jobb: () => Promise<T>): Promise<T> {
  const neste = kø.then(jobb, jobb)
  kø = neste.catch(() => undefined)
  return neste
}
