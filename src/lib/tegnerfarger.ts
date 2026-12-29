/**
 * Fargene de andre får i kartet, så man ser hvem som holder på hvor.
 *
 * De må synes på et orienteringskart og ikke forveksles med det som alt betyr noe
 * der: lilla er løypene, klart blått brukerens eget valg, og oransje den andre
 * utgaven i en konflikt. Navnet står alltid ved siden av, så fargen er aldri det
 * eneste som skiller to.
 */
export const TEGNERFARGER = ['#1b7a2b', '#c8102e', '#00718f', '#4b3fa8', '#37474f', '#8a5200']

/**
 * Gir hvert navn en farge. Den samme personen får helst den samme hos alle, og
 * beholder den så lenge tildelingen lever; to som er der samtidig, får ulike så
 * lenge fargene rekker.
 */
export function nyFargetildeling(): (navn: string) => string {
  const gitt = new Map<string, string>()
  return (navn) => {
    const har = gitt.get(navn)
    if (har) return har
    let sum = 0
    for (const tegn of navn) sum = (sum * 31 + tegn.codePointAt(0)!) >>> 0
    const brukt = new Set(gitt.values())
    const n = TEGNERFARGER.length
    let farge = TEGNERFARGER[sum % n]!
    for (let i = 0; i < n && brukt.has(farge) && brukt.size < n; i++) farge = TEGNERFARGER[(sum + i + 1) % n]!
    gitt.set(navn, farge)
    return farge
  }
}

/** Fargene i denne økta: den samme personen har den samme i Kart, Løyper, Poster og lista. */
export const tegnerfarge = nyFargetildeling()

/** «KN» av «Kari Nordmann», til den lille brikka på telefon. */
export function initialer(navn: string): string {
  const deler = navn.split(/\s+/).filter(Boolean)
  const første = deler[0]?.[0] ?? '?'
  const siste = deler.length > 1 ? deler[deler.length - 1]![0]! : ''
  return (første + siste).toUpperCase()
}
