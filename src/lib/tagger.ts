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
 * **Noen tagger er gjøremål.** «Hardt underlag» er en opplysning, mens
 * «Trenger bukk» og «Må bygges» er noe som skal være ordnet før løpet. Et
 * gjøremål kan merkes som ordnet på hver post (`Taggføring.ordnet`), og
 * postoversikten viser hvor mange som står igjen. Taggen blir stående når det
 * er ordnet: det som er bygget, skal også rives.
 *
 * Modulen er ren og importeres av serveren.
 */
import type { ControlStatus, Taggføring, Utført } from './types.ts'

/**
 * Taggene som står framme før noen har laget sine egne.
 *
 * Det er de samme tingene som går igjen fra løp til løp. Meldepost og
 * postvakt står først: de er ikke utstyr, men noe løpet selv er bygget rundt.
 */
export const FORSLAG_TAGGER = [
  'Meldepost',
  'Postvakt',
  'Trenger bukk',
  'Trenger spesiell bukk',
  'Trenger fot',
  'Må bygges',
  'Hardt underlag',
  'Stripses til gjerde',
] as const

/**
 * Taggene som er gjøremål uten at noen har sagt det. Andre blir det når de
 * lages med «Må ordnes», se `Taggføring.ordnes`.
 */
const GJØREMÅL = ['trenger bukk', 'trenger spesiell bukk', 'trenger fot', 'må bygges']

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
  /** Taggen er et gjøremål. Trengs bare for dem appen ikke kjenner igjen på navnet. */
  ordnes = false,
): Record<string, Taggføring> | undefined {
  const rein = rensTagg(navn)
  const n = taggNøkkel(rein)
  const fra = { ...(status?.tagger ?? {}) }
  const finnes = Object.keys(fra).filter((k) => taggNøkkel(k) === n)
  if (på) {
    if (rein && finnes.length === 0) {
      fra[rein] = {
        by: signatur ?? '',
        at: nå,
        ...(ordnes && !GJØREMÅL.includes(n) ? { ordnes: true } : {}),
      }
    }
  } else {
    for (const k of finnes) delete fra[k]
  }
  return Object.keys(fra).length > 0 ? fra : undefined
}

/**
 * Nøklene (`taggNøkkel`) til taggene som er gjøremål i arrangementet.
 *
 * Er taggen satt som gjøremål på én post, er den det på alle: «Må lånes strøm»
 * kan ikke være noe som skal ordnes på post 31 og en opplysning på post 32.
 */
export function gjøremålstagger(statuser: Iterable<ControlStatus>): ReadonlySet<string> {
  const ut = new Set(GJØREMÅL)
  for (const s of statuser) {
    for (const [navn, føring] of Object.entries(s.tagger ?? {})) {
      if (føring.ordnes) ut.add(taggNøkkel(navn))
    }
  }
  return ut
}

/** Et gjøremål på en post, og hvem som ordnet det. Uten `ordnet` gjenstår det. */
export interface Gjøremål {
  navn: string
  ordnet?: Utført
}

/** Gjøremålene på posten, i den rekkefølgen de ble satt. Se `gjøremålstagger`. */
export function gjøremålPå(
  status: ControlStatus | undefined,
  gjøremål: ReadonlySet<string>,
): Gjøremål[] {
  return taggerPå(status)
    .filter((navn) => gjøremål.has(taggNøkkel(navn)))
    .map((navn) => ({ navn, ordnet: status?.tagger?.[navn]?.ordnet }))
}

/**
 * `tagger` etter at et gjøremål er merket som ordnet på posten, eller åpnet
 * igjen. En post uten taggen er urørt: det er ingenting å ordne der.
 */
export function medOrdnet(
  status: ControlStatus | undefined,
  navn: string,
  ordnet: boolean,
  signatur: string | undefined,
  nå: string,
): Record<string, Taggføring> | undefined {
  const n = taggNøkkel(navn)
  const fra = status?.tagger
  if (!fra) return undefined
  return Object.fromEntries(
    Object.entries(fra).map(([k, føring]): [string, Taggføring] => {
      if (taggNøkkel(k) !== n || Boolean(føring.ordnet) === ordnet) return [k, føring]
      const { ordnet: _borte, ...uten } = føring
      return [k, ordnet ? { ...uten, ordnet: { by: signatur ?? '', at: nå } } : uten]
    }),
  )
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
