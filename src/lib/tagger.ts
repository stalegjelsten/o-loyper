/**
 * Tagger på postene: «Hardt underlag», «Trenger fot», «Meldepost», «Postvakt».
 *
 * En tagg er et merke som sier noe om posten som gjelder flere poster, og som
 * den som setter ut eller kontrollerer, trenger å vite før hen kommer dit: at
 * bakken er for hard for en bukk, at enheten må stripses til et gjerde, at det
 * skal sitte en postvakt der. Sjekkpunkter kan gjelde bare poster med en tagg
 * (`Oppgave.tagg` i lib/oppgaver.ts), så sjekklista blir ulik fra post til post.
 *
 * **Taggen er navnet.** Det finnes ingen egen liste over tagger som må
 * opprettes og deles: en tagg finnes når den står på en post eller et
 * sjekkpunkt viser til den, og forslagene under står alltid framme. Da trenger
 * ikke serveren vite om dem, og to telefoner som lager «Meldepost» hver for
 * seg, får den samme taggen. Navnene sammenliknes uten store og små bokstaver.
 *
 * **Taggene ligger på poststatusen** (`ControlStatus.tagger`), nøklet på navnet
 * med hvem og når, som avkryssingene. Statusen flettes oppføring for oppføring
 * (se lib/statusflett.ts), så Kari kan tagge post 31 «Hardt underlag» mens
 * Ståle tagger den «Meldepost», uten at den ene visker ut den andre.
 *
 * Modulen er ren og importeres av serveren.
 */
import type { ControlStatus, Utført } from './types.ts'

/**
 * Taggene som står framme før noen har laget sine egne.
 *
 * Det er de samme tingene som går igjen fra løp til løp. Meldepost og
 * postvakt står først: de er ikke utstyr, men noe løpet selv er bygget rundt.
 */
export const FORSLAG_TAGGER = [
  'Meldepost',
  'Postvakt',
  'Hardt underlag',
  'Trenger spesiell bukk',
  'Trenger fot',
  'Stripses til gjerde',
] as const

/**
 * Taggene som er viktige nok til å stå uthevet: de sier noe om hvordan løpet
 * gjennomføres, ikke bare om hvordan posten henges opp.
 */
const VIKTIGE = new Set(['meldepost', 'postvakt'])

/** Navnet slik det sammenliknes: uten luft rundt og uten store bokstaver. */
export function taggNøkkel(navn: string): string {
  return navn.trim().replace(/\s+/g, ' ').toLocaleLowerCase('nb')
}

/** Navnet slik det lagres: uten luft rundt og med ett mellomrom mellom ordene. */
export function rensTagg(navn: string): string {
  return navn.trim().replace(/\s+/g, ' ')
}

/** Om taggen skal stå uthevet, se `VIKTIGE`. */
export function erViktigTagg(navn: string): boolean {
  return VIKTIGE.has(taggNøkkel(navn))
}

/** Taggene på posten, i den rekkefølgen de ble satt. */
export function taggerPå(status: ControlStatus | undefined): string[] {
  const t = status?.tagger
  if (!t) return []
  return Object.entries(t)
    .sort(([a, x], [b, y]) => x.at.localeCompare(y.at) || a.localeCompare(b))
    .map(([navn]) => navn)
}

/** Om posten har taggen. */
export function harTagg(tagger: readonly string[] | undefined, navn: string): boolean {
  if (!tagger || tagger.length === 0) return false
  const n = taggNøkkel(navn)
  return tagger.some((t) => taggNøkkel(t) === n)
}

/**
 * `tagger` etter at én tagg er satt på posten eller tatt av.
 *
 * Står taggen der fra før med andre bokstaver («meldepost»), blir den stående
 * som den er framfor å få en tvilling.
 */
export function medTagg(
  status: ControlStatus | undefined,
  navn: string,
  på: boolean,
  signatur: string | undefined,
  nå: string,
): Record<string, Utført> | undefined {
  const rein = rensTagg(navn)
  const n = taggNøkkel(rein)
  const fra = { ...(status?.tagger ?? {}) }
  const finnes = Object.keys(fra).filter((k) => taggNøkkel(k) === n)
  if (på) {
    if (rein && finnes.length === 0) fra[rein] = { by: signatur ?? '', at: nå }
  } else {
    for (const k of finnes) delete fra[k]
  }
  return Object.keys(fra).length > 0 ? fra : undefined
}

/**
 * Taggene som er kjent i arrangementet: forslagene, de som står på en post, og
 * de sjekkpunktene viser til. Uten tvillinger; skrivemåten som er i bruk på
 * postene, går foran forslagets.
 */
export function kjenteTagger(
  statuser: Iterable<ControlStatus>,
  fraSjekkpunkter: Iterable<string | undefined> = [],
): string[] {
  const ut = new Map<string, string>()
  const legg = (navn: string | undefined) => {
    if (!navn?.trim()) return
    const n = taggNøkkel(navn)
    if (!ut.has(n)) ut.set(n, rensTagg(navn))
  }
  const iBruk: string[] = []
  for (const s of statuser) iBruk.push(...taggerPå(s))
  for (const t of iBruk) legg(t)
  for (const t of fraSjekkpunkter) legg(t)
  for (const t of FORSLAG_TAGGER) legg(t)
  // Forslagene i sin egen rekkefølge først, så resten etter alfabetet: lista
  // skal stå likt fra post til post, ikke stokke seg etter hva som ble brukt.
  const forslag = new Set(FORSLAG_TAGGER.map(taggNøkkel))
  const egne = [...ut.entries()]
    .filter(([n]) => !forslag.has(n))
    .map(([, navn]) => navn)
    .sort((a, b) => a.localeCompare(b, 'nb'))
  return [...FORSLAG_TAGGER.map((t) => ut.get(taggNøkkel(t))!), ...egne]
}

/** Hvor mange poster hver tagg står på, og hvilke. Bare tagger som er i bruk. */
export function posterPerTagg(
  statuser: Iterable<ControlStatus>,
  innenfor?: ReadonlySet<string>,
): { navn: string; poster: string[] }[] {
  const ut = new Map<string, { navn: string; poster: string[] }>()
  for (const s of statuser) {
    if (innenfor && !innenfor.has(s.controlId)) continue
    for (const navn of taggerPå(s)) {
      const n = taggNøkkel(navn)
      const rad = ut.get(n) ?? { navn, poster: [] }
      rad.poster.push(s.controlId)
      ut.set(n, rad)
    }
  }
  return [...ut.values()].sort(
    (a, b) =>
      Number(erViktigTagg(b.navn)) - Number(erViktigTagg(a.navn)) ||
      a.navn.localeCompare(b.navn, 'nb'),
  )
}
