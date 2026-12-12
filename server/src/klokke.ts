import { createHash, randomInt } from 'node:crypto'
import { førUtført } from '../../src/lib/annen.ts'
import { kortKode, posisjon, spesialnumre } from '../../src/lib/control.ts'
import { describeControl } from '../../src/lib/iof.ts'
import type { Annotation } from '../../src/lib/annotations.ts'
import { erStatus, type Klokkeoppsett } from '../../src/lib/klokke.ts'
import {
  gpsTilMm,
  type Klokkemerke,
  kommentarFraKlokke,
  type Passpunkt,
} from '../../src/lib/klokkemerke.ts'
import type { Klokkekart } from '../../src/lib/klokkekart.ts'
import { forTrinn, type Oppgave, ryddAvkryssinger } from '../../src/lib/oppgaver.ts'
import type { CourseRevision } from '../../src/lib/revisions.ts'
import { stempleEndring } from '../../src/lib/statusflett.ts'
import type { ControlState, ControlStatus, Utført } from '../../src/lib/types.ts'

/**
 * Serverens halvdel av Garmin-klokka.
 *
 * Klokka snakker ikke med appen på telefonen — Connect IQ slipper bare til
 * mobilapper bygget med Garmins eget SDK, ikke en nettleserapp. Det den kan, er
 * å gjøre HTTPS-kall gjennom Garmin Connect på telefonen. Serveren er derfor
 * det eneste stedet de to møtes: klokka henter postene herfra, og sender
 * avkryssingene hit, der de flettes inn som fra en hvilken som helst telefon.
 *
 * Tre ting bor her: engangskodene som kobler en klokke til et arrangement,
 * pakka klokka henter, og oversettelsen av det klokka melder til en
 * `ControlStatus`. Posisjonene kommer fra telefonen, se `src/lib/klokke.ts`.
 */

// --- Kobling -----------------------------------------------------------------

/** Hvor lenge en koblingskode gjelder. Lenge nok til å finne fram klokka. */
export const KODE_LEVETID_MS = 10 * 60_000

interface Kobling {
  shareCode: string
  navn: string
  utløper: number
}

/**
 * Engangskodene som kobler en klokke til et arrangement.
 *
 * Delingsnøkkelen er seksten tegn, og klokka har fem knapper. Appen ber derfor
 * om en kode på seks sifre, som tastes på klokka og byttes mot en varig
 * klokkenøkkel (se `Portvakt.nyKlokkenøkkel`). Koden gjelder i ti minutter og
 * bare én gang.
 *
 * Bare i minnet, av samme grunn som posisjonene: en omstart som glemmer en
 * kode koster ett trykk til i appen, og det som aldri ble skrevet til disk kan
 * ikke bli liggende der.
 */
export class Klokkekoder {
  #koder = new Map<string, Kobling>()
  #nå: () => number

  constructor(nå: () => number = Date.now) {
    this.#nå = nå
  }

  /** Om koden er gitt bort og ikke brukt eller gått ut. */
  har(kode: string): boolean {
    this.#rydd()
    return this.#koder.has(kode)
  }

  /**
   * Lager en kode for arrangementet. `opptatt` sier om en kode alt er tatt
   * andre steder — av et klokkeløp, som tastes i det samme feltet på klokka.
   */
  ny(
    shareCode: string,
    navn: string,
    opptatt: (kode: string) => boolean = () => false,
  ): { kode: string; utløper: string } {
    this.#rydd()
    let kode: string
    do {
      kode = String(randomInt(0, 1_000_000)).padStart(6, '0')
    } while (this.#koder.has(kode) || opptatt(kode))

    const utløper = this.#nå() + KODE_LEVETID_MS
    this.#koder.set(kode, { shareCode, navn, utløper })
    return { kode, utløper: new Date(utløper).toISOString() }
  }

  /** Bytter koden mot det den gjelder, og bruker den opp. */
  løsInn(kode: string): { shareCode: string; navn: string } | null {
    this.#rydd()
    const kobling = this.#koder.get(kode)
    if (!kobling) return null
    this.#koder.delete(kode)
    return { shareCode: kobling.shareCode, navn: kobling.navn }
  }

  #rydd() {
    const nå = this.#nå()
    for (const [kode, kobling] of this.#koder) {
      if (kobling.utløper <= nå) this.#koder.delete(kode)
    }
  }
}

// --- Pakka klokka henter -------------------------------------------------------

/**
 * Én post slik klokka får den: id, kode, breddegrad, lengdegrad, status,
 * postbeskrivelse — og valgfritt utstyrskrav (antall enheter / stativ) bakerst
 * når posten trenger mer enn én vanlig enhet.
 *
 * En liste framfor et objekt med navn på feltene. Monkey C holder hvert
 * oppslag som en egen hashtabell, og seksti poster med seks nøkler hver er
 * minne en klokke ikke har å gi bort. Rekkefølgen er derfor en kontrakt: nye
 * felt legges til bakerst.
 */
export type Klokkepost =
  | [
      id: string,
      kode: string,
      lat: number,
      lon: number,
      status: ControlState,
      beskrivelse: string,
    ]
  | [
      id: string,
      kode: string,
      lat: number,
      lon: number,
      status: ControlState,
      beskrivelse: string,
      utstyr: string,
    ]

export interface Klokkepakke {
  /** Arrangementets navn. */
  t: string
  /** Løypeversjonen laget bruker. */
  v: number
  /** Trinnene arrangementet bruker, i rekkefølge. */
  s: ControlState[]
  p: Klokkepost[]
  /**
   * Merket for innholdet. Klokka sender det tilbake neste gang den spør, og får
   * et svar på noen få byte når ingenting er endret — se `/api/klokke/pakke`.
   */
  m: string
  /**
   * Merket for alt som sjelden endrer seg (geometri, koder, beskrivelser,
   * utstyr og trinn). Når bare statuser er endret, kan serveren svare med en
   * kompakt statusstreng i stedet for hele postlista over Bluetooth.
   */
  gm: string
  /** Indekser (i `p`) til poster denne brukeren selv har satt ut. */
  eu?: number[]
  /** Indekser (i `p`) til poster tildelt denne brukeren, per trinn. */
  tm?: Partial<Record<ControlState, number[]>>
  /**
   * Kartbildene rundt postene, når telefonen har tegnet dem — se
   * src/lib/klokkekart.ts. Bildet til en post hentes fra
   * `/api/klokke/kart/<k.v>/<post-id>`.
   */
  k?: Klokkekart
  /**
   * Sjekkpunktene (`Oppgave` i koden) på trinnene arrangementet bruker:
   * id, trinn og tekst, i den rekkefølgen lista leses. Klokka viser dem for
   * trinnet den står i, når en post bekreftes — se lib/oppgaver.ts. Punkter
   * som bare gjelder start eller mål, er ikke med.
   */
  o?: Klokkesjekk[]
  /**
   * Hakkene som står på postene: `[postindeks, sjekkindeks, …]`, der
   * sjekkindeksen peker i `o`. Bare poster med minst ett hakk er med.
   */
  ak?: number[][]
}

/** Ett sjekkpunkt slik klokka får det: id, trinn og tekst. */
export type Klokkesjekk = [id: string, trinn: ControlState, tekst: string]

/**
 * Lengste sjekkpunkt klokka får. Klokka bryter teksten over flere linjer, så
 * grensen er bare et vern mot en roman som tar minnet.
 */
const MAKS_SJEKKPUNKT = 120

/** Kompakt statusoppdatering når bare statuser (ikke geometri) har endret seg. */
export interface Klokkedelta {
  m: string
  gm: string
  /** Ett tegn per post i `p`, i samme rekkefølge — se `STATUS_TEGN`. */
  st: string
  eu?: number[]
  tm?: Partial<Record<ControlState, number[]>>
  ak?: number[][]
}

/**
 * Lengste postbeskrivelse serveren sender til klokka. Å kappe her sparer
 * Bluetooth-trafikk framfor å sende full tekst som klokka likevel kaster.
 */
const MAKS_BESKRIVELSE = 60

/** Fem desimaler er om lag 1,1 meter — mer enn godt nok for GPS på en klokke. */
const rund5 = (grader: number) => Math.round(grader * 1e5) / 1e5

/** Ett ASCII-tegn per `ControlState`, til kompakt delta-synk. */
export const STATUS_TEGN: Record<ControlState, string> = {
  planlagt: 'p',
  sjekket: 's',
  merket: 'm',
  'merke-kontrollert': 'M',
  utsatt: 'u',
  kontrollert: 'k',
  prøveløpt: 'r',
  innhentet: 'i',
  problem: '!',
}

function kortTekst(tekst: string, maks: number): string {
  if (tekst.length <= maks) return tekst
  return `${tekst.slice(0, maks - 3)}...`
}

function kortBeskrivelse(tekst: string): string {
  return kortTekst(tekst, MAKS_BESKRIVELSE)
}

function utstyrTekst(status: ControlStatus | undefined): string | undefined {
  if (!status) return undefined
  const deler: string[] = []
  if (status.enheter && status.enheter > 1) {
    deler.push(`${status.enheter} enh.`)
  }
  if (status.stativ) {
    deler.push('stativ')
  }
  return deler.length > 0 ? deler.join(' + ') : undefined
}

/**
 * Setter sammen pakka: løypeversjonen, posisjonene fra telefonen, og statusen
 * slik den står akkurat nå.
 *
 * Bare poster som har en posisjon kommer med. En post telefonen ikke har
 * regnet ut, kan klokka uansett ikke vise vei til.
 */
export function byggKlokkepakke(
  tittel: string,
  revisjon: CourseRevision,
  statuser: ControlStatus[],
  oppsett: Klokkeoppsett,
  navn?: string,
  kart?: Klokkekart | null,
  oppgaver: Oppgave[] = [],
): Klokkepakke {
  const status = new Map(statuser.map((s) => [s.controlId, s]))
  // Klokka har én liste per trinn, ikke per post, så den får punktene som
  // gjelder vanlige poster. Det som bare gjelder start eller mål
  // (`Oppgave.gjelder`), hukes av i appen.
  const sjekk: Klokkesjekk[] = oppsett.steg.flatMap((trinn) =>
    forTrinn(oppgaver, trinn, 'normal').map(
      (o): Klokkesjekk => [o.id, trinn, kortTekst(o.tekst.trim(), MAKS_SJEKKPUNKT)],
    ),
  )
  const sjekkIndeks = new Map(sjekk.map((o, i) => [o[0], i]))
  const hakk: number[][] = []
  const punkt = new Map(oppsett.punkter.map((p) => [p.id, p]))
  const numre = spesialnumre(revisjon.event.controls)

  const poster: Klokkepost[] = []
  const geometri: unknown[] = []
  const egenUtsatt: number[] = []
  const tildeltMeg: Partial<Record<ControlState, number[]>> = {}
  const bruker = navn?.trim().toLowerCase() || null

  for (const control of revisjon.event.controls) {
    const p = punkt.get(control.id)
    if (!p) continue
    const s = status.get(control.id)
    const idx = poster.length
    const kode = kortKode(control, s, numre.get(control.id))
    const lat = rund5(p.lat)
    const lon = rund5(p.lon)
    const tilstand: ControlState = s?.state ?? 'planlagt'
    const beskrivelse = kortBeskrivelse(
      describeControl(s?.descriptions ?? control.descriptions, control.kind),
    )
    const utstyr = utstyrTekst(s)

    poster.push(
      utstyr
        ? [control.id, kode, lat, lon, tilstand, beskrivelse, utstyr]
        : [control.id, kode, lat, lon, tilstand, beskrivelse],
    )
    geometri.push([control.id, kode, lat, lon, beskrivelse, utstyr ?? ''])

    if (s?.avkrysset && sjekk.length > 0) {
      const på = Object.keys(s.avkrysset)
        .map((id) => sjekkIndeks.get(id))
        .filter((i): i is number => i !== undefined)
        .sort((a, b) => a - b)
      if (på.length > 0) hakk.push([idx, ...på])
    }

    if (bruker && s) {
      if (s.utført?.utsatt?.by?.trim().toLowerCase() === bruker) {
        egenUtsatt.push(idx)
      }
      if (s.tildelt) {
        for (const [trinn, hvem] of Object.entries(s.tildelt)) {
          if (hvem && hvem.trim().toLowerCase() === bruker) {
            const steg = trinn as ControlState
            ;(tildeltMeg[steg] ??= []).push(idx)
          }
        }
      }
    }
  }

  const harTildelt = Object.keys(tildeltMeg).length > 0
  const gm = createHash('sha256')
    .update(
      JSON.stringify({
        t: tittel,
        v: revisjon.n,
        s: oppsett.steg,
        g: geometri,
        k: kart ?? null,
        o: sjekk,
      }),
    )
    .digest('base64url')
    .slice(0, 12)

  const innhold = {
    t: tittel,
    v: revisjon.n,
    s: oppsett.steg,
    p: poster,
    ...(egenUtsatt.length > 0 ? { eu: egenUtsatt } : {}),
    ...(harTildelt ? { tm: tildeltMeg } : {}),
    ...(kart ? { k: kart } : {}),
    ...(sjekk.length > 0 ? { o: sjekk } : {}),
    ...(hakk.length > 0 ? { ak: hakk } : {}),
  }
  const m = createHash('sha256')
    .update(JSON.stringify(innhold))
    .digest('base64url')
    .slice(0, 12)
  return { ...innhold, m, gm }
}

/** Kompakt statusstreng for delta-synk over Bluetooth. */
export function byggKlokkedelta(pakke: Klokkepakke): Klokkedelta {
  const st = pakke.p.map((post) => STATUS_TEGN[post[4]] ?? 'p').join('')
  return {
    m: pakke.m,
    gm: pakke.gm,
    st,
    ...(pakke.eu ? { eu: pakke.eu } : {}),
    ...(pakke.tm ? { tm: pakke.tm } : {}),
    ...(pakke.ak ? { ak: pakke.ak } : {}),
  }
}

// --- Det klokka melder ---------------------------------------------------------

/** Én avkryssing fra klokka. */
export interface Klokkemelding {
  /** Postens id, slik den sto i pakka. */
  id: string
  /** Statusen posten er tatt til. */
  s: ControlState
  /** Koden som faktisk henger der, når den er en annen enn pakka sa. */
  k?: string
  /**
   * Når det skjedde, i sekunder siden 1970. Et tall framfor en ISO-tekst:
   * klokka har tallet for hånden, og en dato satt sammen for hånd i Monkey C
   * er en feilkilde ingen trenger.
   */
  t: number
  /** Der klokka sto: breddegrad, lengdegrad og nøyaktighet i meter. */
  g?: [number, number, number]
  /**
   * Sjekkpunktene på trinnet `s` som er huket av på posten, etter at den som
   * sto der gikk gjennom lista. Et sjekkpunkt på trinnet som mangler her, er
   * ikke huket av. Utelatt når klokka ikke viste noen liste.
   */
  a?: string[]
}

/** Flere meldinger enn en klokke rekker å samle uten dekning. */
const MAKS_MELDINGER = 500

/** Meldingene fra en kropp. Det som ikke er en gyldig melding, hoppes over. */
export function lesKlokkemeldinger(rå: unknown): Klokkemelding[] | null {
  if (!Array.isArray(rå) || rå.length > MAKS_MELDINGER) return null

  const lest: Klokkemelding[] = []
  for (const m of rå as unknown[]) {
    if (!m || typeof m !== 'object') continue
    const { id, s, k, t, g, a } = m as Record<string, unknown>
    if (typeof id !== 'string' || !id) continue
    if (!erStatus(s)) continue
    if (typeof t !== 'number' || !Number.isFinite(t) || t <= 0) continue

    const kode = typeof k === 'string' ? k.trim().slice(0, 20) : ''
    const gps =
      Array.isArray(g) &&
      g.length === 3 &&
      g.every((v) => typeof v === 'number' && Number.isFinite(v))
        ? (g as [number, number, number])
        : undefined
    const hakk = Array.isArray(a)
      ? a.filter((x): x is string => typeof x === 'string' && x.length > 0).slice(0, 100)
      : undefined
    lest.push({
      id,
      s,
      t,
      ...(kode ? { k: kode } : {}),
      ...(gps ? { g: gps } : {}),
      ...(hakk ? { a: hakk } : {}),
    })
  }
  return lest
}

/**
 * Statusen en melding fra klokka gir, bygget på den som sto.
 *
 * Gjør det samme som `settStatusPå` i appen: trinnet flyttes, den som flyttet
 * det føres opp, og hakk på trinn som forlates ryddes bort. Til slutt stemples
 * det som faktisk ble endret, så flettingen ser at klokka rørte trinnet og
 * ikke tildelingen noen gjorde hjemme i mellomtiden — se `stempleEndring`.
 *
 * Et tidspunkt fram i tid settes til nå. En klokke med feil dato ville ellers
 * vunnet over alt laget gjorde etterpå, til datoen var innhentet.
 */
export function statusFraKlokke(
  før: ControlStatus | undefined,
  melding: Klokkemelding,
  navn: string,
  steg: ControlState[],
  oppgaver: Oppgave[],
  nå: number = Date.now(),
): ControlStatus {
  const at = new Date(Math.min(melding.t * 1000, nå)).toISOString()
  const etter: ControlStatus = {
    ...(før ?? { controlId: melding.id }),
    controlId: melding.id,
    state: melding.s,
    utført: førUtført(før, melding.s, steg, navn, at),
    avkrysset: medHakkFraKlokke(
      ryddAvkryssinger(før, melding.s, oppgaver),
      melding,
      oppgaver,
      navn,
      at,
    ),
    ...(melding.k ? { code: melding.k } : {}),
    // Stedfestes bare når posten settes ut, som i appen: det er posisjonen til
    // enheten i skogen som er verdt å ha, ikke hvor noen sto da de angret.
    ...(melding.g && melding.s === 'utsatt'
      ? { gps: { lat: melding.g[0], lon: melding.g[1], accuracy: melding.g[2] } }
      : {}),
    at,
    by: navn,
  }
  return stempleEndring(før, etter)
}

/**
 * Hakkene etter at klokka har gått gjennom sjekklista for trinnet.
 *
 * Bare sjekkpunktene på trinnet meldingen gjelder, røres: de som er med i
 * `a`, er huket av (et hakk som sto fra før, beholder den som satte det), og
 * de som mangler, er det ikke. Hakk på andre trinn, og sjekkpunkter klokka
 * ikke kjente, blir stående.
 */
function medHakkFraKlokke(
  fra: Record<string, Utført> | undefined,
  melding: Klokkemelding,
  oppgaver: Oppgave[],
  navn: string,
  at: string,
): Record<string, Utført> | undefined {
  if (!melding.a || melding.s === 'problem') return fra
  const på = new Set(melding.a)
  const ut = { ...(fra ?? {}) }
  // Bare punktene klokka fikk: et hakk satt i appen på et punkt for start
  // eller mål, skal ikke forsvinne fordi klokka ikke kjenner det.
  for (const o of forTrinn(oppgaver, melding.s, 'normal')) {
    if (på.has(o.id)) ut[o.id] ??= { by: navn, at }
    else delete ut[o.id]
  }
  return Object.keys(ut).length > 0 ? ut : undefined
}

// --- Punktene markert på klokka ----------------------------------------------

/**
 * Kommentarene markeringene fra klokka blir til, stedfestet med postene.
 *
 * Passpunktene er postene som finnes både i løypa og i klokkeoppsettet: der
 * løypa (eller en ring dratt på plass i felt) har dem i kartmillimeter, og der
 * telefonen regnet ut at de står på bakken. Se `gpsTilMm`. Er det for få av
 * dem, blir lista tom.
 */
export function kommentarerFraKlokke(
  merker: Klokkemerke[],
  revisjon: CourseRevision,
  oppsett: Klokkeoppsett,
  statuser: ControlStatus[],
  navn: string,
  eventId: string,
  nå: number = Date.now(),
): Annotation[] {
  const status = new Map(statuser.map((s) => [s.controlId, s]))
  const punkt = new Map(oppsett.punkter.map((p) => [p.id, p]))
  const pass: Passpunkt[] = []
  for (const control of revisjon.event.controls) {
    const p = punkt.get(control.id)
    if (!p) continue
    const { x, y } = posisjon(control, status.get(control.id))
    pass.push({ x, y, lat: p.lat, lon: p.lon })
  }
  const tilMm = gpsTilMm(pass)
  if (!tilMm) return []
  return merker.map((m) => kommentarFraKlokke(m, navn, eventId, tilMm, revisjon.id, nå))
}
