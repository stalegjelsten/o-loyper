/**
 * Kart som alt er regnet ut, husket på enheten til neste gang de åpnes.
 *
 * Å gjøre en OCAD-fil om til trekanter (karttrekanter.ts) er det som tar tid
 * når et arrangement åpnes, og det som bruker mest minne: flere ganger så mye
 * som trekantene selv. Resultatet er det samme hver gang, så det lagres, og
 * neste åpning leser det rett inn. Det samme gjelder mørket bak postnumrene
 * (kartmorke.ts), som ellers leser hele kartfila en gang til.
 *
 * Dette er bare en hurtigbuffer. Kartfila ligger som før i `db.ts`, urørt, og
 * den brukes til redigering, utskrift og eksport — og her når noe mangler.
 * Derfor ligger det i en egen base, og enhver feil betyr at kartet leses av fila.
 *
 * - `avtrykk` har byggnummeret, så en ny versjon av appen aldri viser et kart
 *   en eldre har tegnet. Ingen trenger å huske å høyne et tall.
 * - En kartversjon har høyst tre: hele kartet, utsnittet og mørket.
 * - **En låst kartfil (kartfilrett.ts) skal aldri hit**: trekantene er kartet i
 *   ny form. Den som kaller, sjekker `erLåst`, også rett før det lagres
 *   (`fortsatt`), og `ryddKartfilerEtterRett` tar bort det som ble lagret før
 *   retten ble borte.
 */
import { openDB, type DBSchema, type IDBPDatabase } from 'idb'
import type { Mørkekart } from './kartmorke'
import type { ClipBox, OcadMapResult } from './ocadMap'
import { trekantvalg } from './karttegner'
import type { Kartgeometri } from './karttrekanter'

type Slag = 'hele' | 'utsnitt' | 'mørke'

/** Det som trengs for å velge og rydde, uten å lese innholdet. */
interface Oversiktsrad {
  nøkkel: string
  /** Id-en til kartversjonen. */
  kart: string
  avtrykk: string
  bygg: string
  /**
   * Id-en bitene står under i `innhold`, ny for hver lagring, så to som lagrer
   * det samme kartet samtidig (to faner), aldri blander bitene.
   */
  innhold: string
  byte: number
  /** Når det sist ble brukt (ms), til å velge hva som må vike. */
  brukt: number
}

interface Ferdigkartbase extends DBSchema {
  oversikt: { key: string; value: Oversiktsrad }
  /** Hodet på plass 0, så bitene av bufferne i rekkefølge. */
  innhold: { key: [id: string, plass: number]; value: Hode | ArrayBuffer }
}

/** Det som ikke er store buffere, og hvor lange de er. */
interface Hode {
  verdi: unknown
  lengder: number[]
}

const BASE = 'o-loyper-ferdigkart'
/** Så mye får de ferdige kartene ta til sammen, og ett av dem. */
export const MAKS_TOTALT = 200e6
export const MAKS_ETT = 120e6
/**
 * Bufferne lagres i biter på så mange byte. Nettleseren kopierer det som
 * lagres, på hovedtråden: et stort kart i ett ville fått en svak telefon til å
 * henge i over et halvt sekund.
 */
export const BIT = 4e6
/** Så lenge ventes det på basen før kartet leses av fila i stedet. */
const FRIST_MS = 3000
/** Kartet skal stå på skjermen før det lagres. */
const VENT_MS = 800

/** Under utvikling endres koden uten at byggnummeret gjør det. */
const I_BRUK = import.meta.env.MODE !== 'development'

let åpning: Promise<IDBPDatabase<Ferdigkartbase>> | null = null

function base(): Promise<IDBPDatabase<Ferdigkartbase>> {
  åpning ??= openDB<Ferdigkartbase>(BASE, 1, {
    upgrade(b) {
      b.createObjectStore('oversikt', { keyPath: 'nøkkel' })
      b.createObjectStore('innhold')
    },
  }).catch((feil: unknown) => {
    åpning = null
    throw feil
  })
  return åpning
}

function innenFristen<T>(p: Promise<T>): Promise<T> {
  return new Promise((ok, feil) => {
    const t = setTimeout(() => feil(new Error('Basen svarte ikke.')), FRIST_MS)
    p.then(ok, feil).finally(() => clearTimeout(t))
  })
}

const nøkkelFor = (kart: string, slag: Slag) => `${kart}|${slag}`

/** Hodet og alle bitene til et kart. */
const altTil = (id: string) => IDBKeyRange.bound([id], [id, []])

/** Bitene bufferne deles i: hvilken buffer, og hvor i den. */
function biter(lengder: readonly number[]): { buffer: number; fra: number; til: number }[] {
  return lengder.flatMap((lengde, buffer) =>
    Array.from({ length: Math.ceil(lengde / BIT) }, (_, i) => ({
      buffer,
      fra: i * BIT,
      til: Math.min(lengde, (i + 1) * BIT),
    })),
  )
}

async function finn<T>(
  kart: string,
  slag: Slag,
  avtrykk: string,
): Promise<{ verdi: T; buffere: ArrayBuffer[] } | null> {
  if (!I_BRUK) return null
  try {
    const b = await innenFristen(base())
    const rad = await innenFristen(b.get('oversikt', nøkkelFor(kart, slag)))
    if (rad?.avtrykk !== avtrykk) return null
    const lager = b.transaction('innhold').store
    const hode = (await lager.get([rad.innhold, 0])) as Hode | undefined
    if (!hode) return null
    const buffere = hode.lengder.map((n) => new ArrayBuffer(n))
    const hele = await Promise.all(
      biter(hode.lengder).map(async ({ buffer, fra, til }, i) => {
        const bit = await lager.get([rad.innhold, i + 1])
        if (!(bit instanceof ArrayBuffer) || bit.byteLength !== til - fra) return false
        new Uint8Array(buffere[buffer]!).set(new Uint8Array(bit), fra)
        return true
      }),
    )
    if (hele.includes(false)) return null
    void b.put('oversikt', { ...rad, brukt: Date.now() }).catch(() => undefined)
    return { verdi: hode.verdi as T, buffere }
  } catch (feil) {
    console.warn('[ferdigkart] leser kartfila i stedet:', feil)
    return null
  }
}

/** Om enheten har god plass. Uten et svar regnes det som ja; da avgjør `put`. */
async function harPlass(byte: number): Promise<boolean> {
  try {
    const { quota, usage } = (await navigator.storage?.estimate?.()) ?? {}
    return quota === undefined || usage === undefined || quota - usage > 3 * byte
  } catch {
    return true
  }
}

/**
 * Lagrer et kart, og lar de som er brukt for lengst siden vike. Raden i
 * oversikten skrives til slutt: avbrytes lagringen, finnes ikke kartet.
 */
async function husk(
  kart: string,
  slag: Slag,
  avtrykk: string,
  verdi: unknown,
  buffere: ArrayBuffer[],
  /** Det `verdi` tar, omtrent. */
  verdibyte = 0,
): Promise<void> {
  const byte = verdibyte + buffere.reduce((s, x) => s + x.byteLength, 0)
  if (!I_BRUK || byte > MAKS_ETT || !(await harPlass(byte))) return
  const nøkkel = nøkkelFor(kart, slag)
  const b = await base()
  const rader = await b.getAll('oversikt')
  const andre = rader.filter((r) => r.nøkkel !== nøkkel).sort((x, y) => x.brukt - y.brukt)
  let sum = byte + andre.reduce((s, r) => s + r.byte, 0)
  const vik = rader.filter((r) => r.nøkkel === nøkkel)
  for (const r of andre) {
    if (sum <= MAKS_TOTALT) break
    sum -= r.byte
    vik.push(r)
  }
  await slett(b, vik)

  const innhold = crypto.randomUUID()
  const lengder = buffere.map((x) => x.byteLength)
  await b.put('innhold', { verdi, lengder }, [innhold, 0])
  for (const [i, { buffer, fra, til }] of biter(lengder).entries()) {
    await pust()
    await b.put('innhold', buffere[buffer]!.slice(fra, til), [innhold, i + 1])
  }
  await b.put('oversikt', { nøkkel, kart, avtrykk, bygg: __BUILD_ID__, innhold, byte, brukt: Date.now() })
}

async function slett(
  b: IDBPDatabase<Ferdigkartbase>,
  rader: readonly Oversiktsrad[],
  løseBiter: readonly string[] = [],
): Promise<void> {
  if (rader.length === 0 && løseBiter.length === 0) return
  const tx = b.transaction(['oversikt', 'innhold'], 'readwrite')
  for (const r of rader) void tx.objectStore('oversikt').delete(r.nøkkel)
  for (const id of [...rader.map((r) => r.innhold), ...løseBiter]) void tx.objectStore('innhold').delete(altTil(id))
  await tx.done
}

/** Slipper til det brukeren gjør, mellom to biter. */
const pust = () => new Promise<void>((r) => setTimeout(r, 0))

/** Til kartet står på skjermen og nettleseren har et ledig øyeblikk. */
function ledig(): Promise<void> {
  return new Promise((r) =>
    setTimeout(() => {
      if (typeof requestIdleCallback === 'function') requestIdleCallback(() => r(), { timeout: 2000 })
      else r()
    }, VENT_MS),
  )
}

// --- Kartet ------------------------------------------------------------------

/** Alt trekantene er regnet av, bortsett fra kartfila selv, som er fast for en kartversjon. */
const kartavtrykk = (utsnitt: ClipBox | undefined, kanter: boolean) =>
  JSON.stringify([
    __BUILD_ID__,
    kanter,
    utsnitt ? [utsnitt.minX, utsnitt.minY, utsnitt.maxX, utsnitt.maxY, utsnitt.marginM] : null,
  ])

const slagFor = (utsnitt: ClipBox | undefined): Slag => (utsnitt ? 'utsnitt' : 'hele')

/** Kartet uten de store bufferne, og uten den tomme `data`, som lages igjen. */
type Kartverdi = Omit<OcadMapResult, 'data' | 'geometri'> & {
  geometri: Omit<Kartgeometri, 'hjørner' | 'indekser'>
}

/** Kartet slik det ble regnet ut sist, eller `null` når kartfila må leses. */
export async function finnFerdigkart(kart: string, utsnitt: ClipBox | undefined): Promise<OcadMapResult | null> {
  const valg = trekantvalg()
  if (!valg) return null
  const funnet = await finn<Kartverdi>(kart, slagFor(utsnitt), kartavtrykk(utsnitt, valg.kanter))
  const [hjørner, indekser] = funnet?.buffere ?? []
  if (!funnet || !hjørner?.byteLength || !indekser?.byteLength) return null
  const { geometri, ...resten } = funnet.verdi
  return { ...resten, geometri: { ...geometri, hjørner, indekser }, data: new Blob([]) }
}

/**
 * Husker kartet til neste gang, når det er ro på skjermen. `fortsatt` spørres
 * rett før det lagres: i mellomtiden kan arrangementet være slettet, eller
 * retten til kartfila borte.
 */
export async function huskFerdigkart(
  kart: string,
  utsnitt: ClipBox | undefined,
  resultat: OcadMapResult,
  fortsatt: () => Promise<boolean>,
): Promise<void> {
  const valg = trekantvalg()
  if (!valg || !resultat.geometri) return
  const { data: _data, geometri, ...resten } = resultat
  const { hjørner, indekser, ...former } = geometri
  const verdi: Kartverdi = { ...resten, geometri: former }
  const indeksbyte = Object.values(resten.indeks ?? {}).reduce<number>(
    (s, v) => s + (ArrayBuffer.isView(v) ? v.byteLength : 0),
    0,
  )
  try {
    await ledig()
    if (!(await fortsatt())) return
    await husk(kart, slagFor(utsnitt), kartavtrykk(utsnitt, valg.kanter), verdi, [hjørner, indekser], indeksbyte)
    // Retten kan ha blitt borte mens bitene ble lagret.
    if (!(await fortsatt())) await glemFerdigkart([kart])
  } catch (feil) {
    console.warn('[ferdigkart] kartet ble ikke husket:', feil)
  }
}

// --- Mørket bak postnumrene --------------------------------------------------

export async function finnFerdigMørke(kart: string): Promise<Mørkekart | null> {
  return (await finn<Mørkekart>(kart, 'mørke', __BUILD_ID__))?.verdi ?? null
}

export async function huskFerdigMørke(
  kart: string,
  mørke: Mørkekart,
  fortsatt: () => Promise<boolean>,
): Promise<void> {
  try {
    if (await fortsatt()) await husk(kart, 'mørke', __BUILD_ID__, mørke, [], mørke.verdi.byteLength)
    if (!(await fortsatt())) await glemFerdigkart([kart])
  } catch (feil) {
    console.warn('[ferdigkart] mørket ble ikke husket:', feil)
  }
}

// --- Opprydding --------------------------------------------------------------

/** Sletter det som er husket av kartversjonene. */
export async function glemFerdigkart(kart: Iterable<string>): Promise<void> {
  const bort = new Set(kart)
  if (bort.size === 0) return
  const b = await base()
  await slett(b, (await b.getAll('oversikt')).filter((r) => bort.has(r.kart)))
}

/**
 * Ved oppstart: tar bort det en eldre versjon av appen laget, kart enheten ikke
 * lenger har, og biter fra en lagring som ble avbrutt.
 */
export async function ryddFerdigkart(finnes: ReadonlySet<string>): Promise<void> {
  const b = await base()
  const [rader, nøkler] = await Promise.all([b.getAll('oversikt'), b.getAllKeys('innhold')])
  const kjente = new Set(rader.map((r) => r.innhold))
  await slett(
    b,
    rader.filter((r) => r.bygg !== __BUILD_ID__ || !finnes.has(r.kart)),
    [...new Set(nøkler.map((n) => n[0]))].filter((id) => !kjente.has(id)),
  )
}
