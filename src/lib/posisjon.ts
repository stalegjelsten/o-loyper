import { lesRolle, type Rolle } from './rolle.ts'

/**
 * Hvor de andre i laget er, akkurat nå.
 *
 * Delingen er **av til du slår den på**, per arrangement og per enhet, og
 * slår seg av igjen ved midnatt, se `delerIDag`. En
 * posisjon er noe annet enn en avkrysning: den sier hvor du er også når du
 * ikke gjør noe, og det skal ingen få vite uten at du har bedt om det.
 *
 * Det som deles er ferskvare. Serveren holder posisjonene i minnet og glemmer
 * dem etter `MAKS_ALDER_MS` — ingen base, ingenting å rydde. Spørsmålet
 * delingen svarer på er «hvem er nærmest post 34 nå».
 *
 * Ved siden av holder serveren et loggspor per enhet: punktene den har delt
 * i dag, så laget kan se hvor de andre har gått — hvilke poster som er gått
 * til, og hvor ingen har vært. Sporet skrives også til disk (se `Sporlagring`),
 * så det overlever at serveren starter på nytt midt i en dag i skogen — men
 * det glemmes når det er `SPOR_MAKS_MS` gammelt, både i minnet og på disk, så
 * «hvor gikk Kari i går» fortsatt ikke kan besvares. Sporet består bare av det som ble delt: den som ikke slår på
 * delingen, har heller ikke noe spor.
 *
 * Fila deles med serveren, som leser `lesPosisjon` for å vaske det som kommer
 * inn. Derfor importerer den med `.ts`-endelser, se server/tsconfig.json.
 */

/** En posisjon slik serveren tar imot den fra en enhet. */
export interface Posisjonsmelding {
  navn: string
  rolle?: Rolle
  lat: number
  lon: number
  /** Nøyaktigheten GPS-en oppga, i meter. */
  nøyaktighet: number
}

/** En posisjon slik serveren gir den ut: med enheten og når den kom. */
export interface DeltPosisjon extends Posisjonsmelding {
  /** Tilfeldig id for enheten, se `nyEnhetId`. Ikke navnet: to Kari-er finnes. */
  enhet: string
  /** Når serveren fikk den, ISO. Serverens klokke, så telefonene slipper å være enige. */
  tid: string
}

/**
 * Hvor lenge en posisjon står før den glemmes.
 *
 * Et kvarter er lenge nok til å overleve et dekningshull, og kort nok til at
 * den som har dratt hjem forsvinner fra kartet av seg selv.
 */
export const MAKS_ALDER_MS = 15 * 60_000

/** Eldre enn dette tegnes posisjonen blek: den er der, men stol ikke blindt på den. */
export const GAMMEL_MS = 3 * 60_000

/** Hvor ofte appen sender når den står stille — et livstegn. */
export const LIVSTEGN_MS = 60_000

/** Hvor langt du må ha flyttet deg før en ny posisjon er verdt å sende. */
export const FLYTT_M = 15

/**
 * Dagen i dag som ÅÅÅÅ-MM-DD, i enhetens egen tidssone.
 *
 * Lokal tid, ikke UTC: «ut dagen» betyr til midnatt der du står, ikke til
 * klokka ett om natta norsk sommertid.
 */
export function dagensDato(nå: Date = new Date()): string {
  const m = String(nå.getMonth() + 1).padStart(2, '0')
  const d = String(nå.getDate()).padStart(2, '0')
  return `${nå.getFullYear()}-${m}-${d}`
}

/**
 * Om delingen som ble slått på, fortsatt gjelder.
 *
 * Delingen varer **ut dagen den ble slått på**, og ikke lenger. Den som slo
 * den på i går og glemte å slå den av, skal ikke vise fram hvor hen bor i dag
 * — og en bryter som må slås på igjen hver morgen er en liten pris for det.
 * Verdien er datoen den ble slått på; alt annet, også `true` fra en eldre
 * utgave av appen, regnes som av.
 */
export function delerIDag(verdi: unknown, nå: Date = new Date()): boolean {
  return typeof verdi === 'string' && verdi === dagensDato(nå)
}

/** Millisekunder til neste midnatt, lokal tid. */
export function tilMidnatt(nå: Date = new Date()): number {
  const midnatt = new Date(nå)
  midnatt.setHours(24, 0, 0, 0)
  return midnatt.getTime() - nå.getTime()
}

/**
 * Hvor lenge et punkt i loggsporet står.
 *
 * Et halvt døgn holder for en dag i skogen, fra morgen til kveld, og et spor
 * fra i går er borte når laget møtes neste morgen.
 */
export const SPOR_MAKS_MS = 12 * 60 * 60_000

/** Flere punkter enn dette per enhet, og de eldste faller ut. */
export const SPOR_MAKS_PUNKTER = 5000

/** Nærmere enn dette det forrige punktet, og punktet er bare støy. */
export const SPOR_MIN_M = 5

/** Et loggspor slik serveren gir det ut. */
export interface Loggspor {
  enhet: string
  navn: string
  rolle?: Rolle
  /** `[lat, lon, tid]`, eldste først. Tiden i millisekunder, serverens klokke. */
  punkter: [number, number, number][]
}

/** Ett punkt i et spor, slik det står på disk. */
export interface Sporpunktrad {
  arrangement: string
  enhet: string
  navn: string
  rolle?: Rolle
  lat: number
  lon: number
  tid: number
}

/**
 * Der sporene skrives, så de overlever en omstart. Serveren gir `Store`.
 *
 * Ett punkt per rad framfor hele sporet som én verdi: en ny posisjon er da én
 * liten innsetting, ikke tusen punkter skrevet på nytt til SD-kortet hvert
 * kvarte minutt.
 */
export interface Sporlagring {
  /** Alle punkter nyere enn `etter`, eldste først. */
  hentSporpunkter(etter: number): Sporpunktrad[]
  leggTilSporpunkt(rad: Sporpunktrad): void
  /** Står enheten stille, flyttes bare tiden på det siste punktet. */
  flyttSistePunkt(arrangement: string, enhet: string, tid: number): void
  slettSpor(arrangement: string, enhet: string): void
  /** Sletter punkter eldre enn `før`. */
  ryddSpor(før: number): void
  /** Samler flere sporskrivinger i én transaksjon når lagringen støtter det. */
  iTransaksjon?<T>(fn: () => T): T
}

/** Flere punkter enn dette i én sending fra klokka, og resten kastes. */
const KLOKKESPOR_MAKS = 200

/**
 * Leser sporpunktene klokka sender med spørringen etter postene.
 *
 * Formen er `sek,lat,lon;sek,lat,lon;…`, eldste først, der `sek` er hvor
 * mange sekunder siden punktet ble tatt da klokka sendte det. Klokka og
 * serveren trenger da ikke være enige om hva klokka er. Et punkt som ikke
 * kan leses, hoppes over; resten står seg uten det.
 */
export function lesKlokkespor(
  rå: string | null,
  nå: number,
): [number, number, number][] {
  if (!rå) return []
  const punkter: [number, number, number][] = []
  for (const del of rå.split(';').slice(0, KLOKKESPOR_MAKS)) {
    const [s, la, lo] = del.split(',').map(Number)
    if (
      !Number.isFinite(s) ||
      s < 0 ||
      s > SPOR_MAKS_MS / 1000 ||
      !Number.isFinite(la) ||
      Math.abs(la) > 90 ||
      !Number.isFinite(lo) ||
      Math.abs(lo) > 180
    ) {
      continue
    }
    punkter.push([la, lo, nå - Math.round(s * 1000)])
  }
  return punkter.sort((a, b) => a[2] - b[2])
}

/** Hvor ofte de gamle punktene slettes fra disk. */
const RYDD_MS = 10 * 60_000

/** Formen enhets-id-en må ha, så den kan stå i en sti uten å vaskes. */
const ENHET = /^[0-9a-z-]{8,64}$/i

export function erGyldigEnhet(id: string): boolean {
  return ENHET.test(id)
}

export function nyEnhetId(): string {
  return crypto.randomUUID()
}

/**
 * Vasker en posisjon som kommer utenfra, eller sier nei med `null`.
 *
 * Navnet kuttes; alt annet må være tall i riktig område. En posisjon med
 * breddegrad 200 er ikke en posisjon, og skal ikke tegnes som en.
 */
export function lesPosisjon(rå: unknown): Posisjonsmelding | null {
  if (!rå || typeof rå !== 'object') return null
  const v = rå as Record<string, unknown>
  const { lat, lon, nøyaktighet } = v
  if (typeof v.navn !== 'string' || !v.navn.trim()) return null
  if (typeof lat !== 'number' || !Number.isFinite(lat) || Math.abs(lat) > 90) {
    return null
  }
  if (typeof lon !== 'number' || !Number.isFinite(lon) || Math.abs(lon) > 180) {
    return null
  }
  const n =
    typeof nøyaktighet === 'number' &&
    Number.isFinite(nøyaktighet) &&
    nøyaktighet >= 0
      ? nøyaktighet
      : 0
  const rolle = lesRolle(v.rolle)
  return {
    navn: v.navn.trim().slice(0, 60),
    ...(rolle ? { rolle } : {}),
    lat,
    lon,
    nøyaktighet: Math.round(n),
  }
}

/** Avstand i meter mellom to punkter, nok til å avgjøre om du har flyttet deg. */
export function avstandM(
  a: { lat: number; lon: number },
  b: { lat: number; lon: number },
) {
  const R = 6_371_000
  const rad = Math.PI / 180
  const dLat = (b.lat - a.lat) * rad
  const dLon = (b.lon - a.lon) * rad
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLon / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(Math.min(1, h)))
}

/**
 * Om en ny posisjon er verdt å sende.
 *
 * GPS-en melder fra flere ganger i sekundet når den vil. Å sende hver av dem
 * ville tappet batteriet og dekningen til ingen nytte: den som står ved en post
 * og henger opp en enhet, flytter seg ikke. Derfor sendes det når du har gått
 * et stykke, og ellers bare et livstegn i minuttet, så du ikke forsvinner fra
 * kartet mens du står stille.
 */
export function skalSende(
  forrige: { lat: number; lon: number; tid: number } | null,
  ny: { lat: number; lon: number },
  nå: number,
): boolean {
  if (!forrige) return true
  if (nå - forrige.tid >= LIVSTEGN_MS) return true
  return avstandM(forrige, ny) >= FLYTT_M
}

/** Posisjonene som ikke er for gamle, uten din egen. */
export function andres(
  liste: DeltPosisjon[],
  egenEnhet: string | undefined,
  nå: number,
): DeltPosisjon[] {
  return liste.filter(
    (p) => p.enhet !== egenEnhet && nå - Date.parse(p.tid) < MAKS_ALDER_MS,
  )
}

/** «nå», «2 min siden» — til etiketten i kartet. */
export function alderTekst(tid: string, nå: number): string {
  const min = Math.floor((nå - Date.parse(tid)) / 60_000)
  if (min < 1) return 'nå'
  return `${min} min siden`
}

/**
 * Posisjonene til ett arrangement, i minnet på serveren.
 *
 * Bor her framfor i serveren så testene kan ta den uten en HTTP-server. Den
 * rydder etter seg når den leses, så ingenting blir liggende lenger enn
 * `MAKS_ALDER_MS` uansett hvor sjelden noen spør.
 */
export class Posisjonslager {
  #per = new Map<string, Map<string, DeltPosisjon>>()
  #spor = new Map<string, Map<string, Loggspor>>()
  #lagring: Sporlagring | undefined
  #rydda = 0

  /**
   * Med `lagring` hentes sporene fra disk når lageret lages, og alt som
   * endres skrives dit. Uten holdes alt i minnet, som i testene.
   */
  constructor(lagring?: Sporlagring, nå: number = Date.now()) {
    this.#lagring = lagring
    if (!lagring) return
    const rader = this.#skriv(() => lagring.hentSporpunkter(nå - SPOR_MAKS_MS)) ?? []
    for (const r of rader) {
      const spor = this.#sporFor(r.arrangement, r.enhet, r.navn)
      spor.navn = r.navn
      if (r.rolle) spor.rolle = r.rolle
      else delete spor.rolle
      spor.punkter.push([r.lat, r.lon, r.tid])
    }
    for (const alle of this.#spor.values()) {
      for (const s of alle.values()) {
        if (s.punkter.length > SPOR_MAKS_PUNKTER) {
          s.punkter.splice(0, s.punkter.length - SPOR_MAKS_PUNKTER)
        }
      }
    }
  }

  /**
   * Kaller lagringen, og lar en feil der bli en loggmelding. En full disk
   * skal ikke stoppe posisjonsdelingen: sporet i minnet virker fortsatt.
   */
  #skriv<T>(gjør: () => T): T | undefined {
    try {
      return gjør()
    } catch (feil) {
      console.error('[spor] fikk ikke skrevet til disk:', feil)
      return undefined
    }
  }

  #sporFor(arrangement: string, enhet: string, navn: string): Loggspor {
    let alle = this.#spor.get(arrangement)
    if (!alle) {
      alle = new Map()
      this.#spor.set(arrangement, alle)
    }
    let spor = alle.get(enhet)
    if (!spor) {
      spor = { enhet, navn, punkter: [] }
      alle.set(enhet, spor)
    }
    return spor
  }

  /**
   * Setter posisjonen enheten har nå.
   *
   * `iSpor: false` lar sporet være: klokka sender sporpunktene sine for seg,
   * se `leggTilSpor`, og posisjonen nå er da allerede med der.
   */
  sett(
    arrangement: string,
    enhet: string,
    melding: Posisjonsmelding,
    nå: number,
    iSpor = true,
  ) {
    let liste = this.#per.get(arrangement)
    if (!liste) {
      liste = new Map()
      this.#per.set(arrangement, liste)
    }
    liste.set(enhet, { ...melding, enhet, tid: new Date(nå).toISOString() })
    if (iSpor) this.#leggTilSpor(arrangement, enhet, melding, nå)
  }

  /**
   * Legger punkter enheten har samlet opp, inn i sporet, eldste først.
   *
   * Punkter som ikke er nyere enn det siste i sporet hoppes over: klokka
   * sender det samme på nytt når svaret ble borte på veien, og sporet skal
   * ikke gå fram og tilbake i tid.
   */
  leggTilSpor(
    arrangement: string,
    enhet: string,
    hvem: { navn: string; rolle?: Rolle },
    punkter: readonly [number, number, number][],
  ) {
    const kjør = () => {
      for (const [lat, lon, tid] of punkter) {
        const siste = this.#spor.get(arrangement)?.get(enhet)?.punkter.at(-1)
        if (siste && tid <= siste[2]) continue
        this.#leggTilSpor(
          arrangement,
          enhet,
          { ...hvem, lat, lon, nøyaktighet: 0 },
          tid,
        )
      }
    }
    if (this.#lagring?.iTransaksjon && punkter.length > 1) {
      this.#skriv(() => this.#lagring!.iTransaksjon!(kjør))
    } else {
      kjør()
    }
  }

  #leggTilSpor(
    arrangement: string,
    enhet: string,
    melding: Posisjonsmelding,
    nå: number,
  ) {
    const spor = this.#sporFor(arrangement, enhet, melding.navn)
    // Navnet og rollen følger den siste meldingen: det er slik hen heter nå.
    spor.navn = melding.navn
    if (melding.rolle) spor.rolle = melding.rolle
    else delete spor.rolle
    const siste = spor.punkter.at(-1)
    if (
      siste &&
      avstandM({ lat: siste[0], lon: siste[1] }, melding) < SPOR_MIN_M
    ) {
      // Står du stille, flyttes bare tiden: sporet blir ikke en klump av
      // punkter oppå hverandre.
      siste[2] = nå
      const lagring = this.#lagring
      if (lagring) this.#skriv(() => lagring.flyttSistePunkt(arrangement, enhet, nå))
      return
    }
    spor.punkter.push([melding.lat, melding.lon, nå])
    const lagring = this.#lagring
    if (lagring) {
      this.#skriv(() =>
        lagring.leggTilSporpunkt({
          arrangement,
          enhet,
          navn: melding.navn,
          ...(melding.rolle ? { rolle: melding.rolle } : {}),
          lat: melding.lat,
          lon: melding.lon,
          tid: nå,
        }),
      )
    }
    if (spor.punkter.length > SPOR_MAKS_PUNKTER) {
      spor.punkter.splice(0, spor.punkter.length - SPOR_MAKS_PUNKTER)
    }
  }

  /**
   * Loggsporene til ett arrangement, uten punkter eldre enn `SPOR_MAKS_MS`.
   *
   * Sporet står igjen når enheten slutter å dele: å slå av delingen er å
   * slutte å vise hvor du er, ikke å viske ut hvor laget så deg gå. Det
   * glemmes uansett av seg selv — eller når du sletter det, se `fjernSpor`.
   */
  /**
   * Sletter sporet til én enhet, når den som gikk det ber om det.
   *
   * Deler enheten fortsatt, begynner et nytt spor med neste posisjon.
   */
  fjernSpor(arrangement: string, enhet: string) {
    const alle = this.#spor.get(arrangement)
    alle?.delete(enhet)
    if (alle?.size === 0) this.#spor.delete(arrangement)
    const lagring = this.#lagring
    if (lagring) this.#skriv(() => lagring.slettSpor(arrangement, enhet))
  }

  hentSpor(arrangement: string, nå: number): Loggspor[] {
    // Disken ryddes for alle arrangementene samtidig, men ikke ved hver
    // henting: telefonene spør hvert halve minutt.
    const lagring = this.#lagring
    if (lagring && nå - this.#rydda >= RYDD_MS) {
      this.#rydda = nå
      this.#skriv(() => lagring.ryddSpor(nå - SPOR_MAKS_MS))
    }
    const alle = this.#spor.get(arrangement)
    if (!alle) return []
    for (const [enhet, spor] of alle) {
      const første = spor.punkter.findIndex((p) => nå - p[2] < SPOR_MAKS_MS)
      if (første === -1) alle.delete(enhet)
      else if (første > 0) spor.punkter.splice(0, første)
    }
    if (alle.size === 0) this.#spor.delete(arrangement)
    return [...alle.values()]
  }

  fjern(arrangement: string, enhet: string) {
    const liste = this.#per.get(arrangement)
    liste?.delete(enhet)
    if (liste?.size === 0) this.#per.delete(arrangement)
  }

  hent(arrangement: string, nå: number): DeltPosisjon[] {
    if (this.#per.size > 100) {
      for (const [arr, l] of this.#per) {
        for (const [enhet, p] of l) {
          if (nå - Date.parse(p.tid) >= MAKS_ALDER_MS) l.delete(enhet)
        }
        if (l.size === 0) this.#per.delete(arr)
      }
    }
    const liste = this.#per.get(arrangement)
    if (!liste) return []
    for (const [enhet, p] of liste) {
      if (nå - Date.parse(p.tid) >= MAKS_ALDER_MS) liste.delete(enhet)
    }
    if (liste.size === 0) this.#per.delete(arrangement)
    return [...liste.values()]
  }
}
