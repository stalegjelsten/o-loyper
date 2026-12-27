import type { LayerSpecification } from 'maplibre-gl'
import type { MapCrs } from './geo'
import type { Kartdeler } from './kartdeler'
import type { Kartindeks } from './kartgjenkjenning'
import type { Feature } from 'geojson'
import type { Kartobjekt, Kartutkast } from './kartobjekt'
import type { Strekmål } from './minstemal'
import { vedArbeiderfeil } from './nyversjon'
import { trekantvalg } from './karttegner'
import type { Kartgeometri } from './karttrekanter'

import type { Nordlinjegitter } from './nordlinjer'

/** Området løypene dekker, i kartmillimeter. */
export interface ClipBox {
  minX: number
  minY: number
  maxX: number
  maxY: number
  /** Hvor mye terreng utenfor løypene som skal beholdes, i meter. */
  marginM: number
}

export interface OcadWorkerRequest {
  buffer: ArrayBuffer
  /**
   * Leser kartet for redigering: hvert tegnet objekt får nøkkelen sin med
   * (`o`), objektene og symbolene følger svaret, og arbeideren blir stående
   * for å tegne endrede objekter. Se `åpneKartredigering`.
   */
  rediger?: boolean
  /**
   * Begrenser kartet til løypeområdet. Et fullt orienteringskart er gjerne
   * flere ganger større enn løypene, og alt utenfor koster bare minne.
   */
  clip?: ClipBox
  /** Kartet som trekanter til den raske tegneren, i stedet for kartdata til MapLibre. */
  trekanter?: { kanter: boolean } | null
}

/**
 * Ett bilde i kartet, med hjørnene i det syntetiske rommet: øverst til venstre,
 * øverst til høyre, nederst til høyre, nederst til venstre.
 */
export interface Kartbilde {
  blob: Blob
  hjørner: [[number, number], [number, number], [number, number], [number, number]]
}

/**
 * Et kart lest inn og klart til å tegnes.
 *
 * Navnet er fra den tida alle kart var OCAD. Et bildekart (PNG eller JPEG)
 * leveres i samme form, med tomme kartdata og bildet i `bilder` — da trenger
 * ikke resten av appen å vite hva slags fil kartet kom fra. Se lib/rasterkart.ts.
 */
export interface OcadMapResult {
  /** Kartdata som JSON-blob. Tom når kartet er delt i ruter (`deler`). */
  data: Blob
  /**
   * Oppdelte, komprimerte kartruter for store kart. Bare rutene i synsfeltet
   * lastes inn i MapLibre om gangen — se `lib/kartdeler.ts`.
   */
  deler?: Kartdeler
  /**
   * Kartet som trekanter, når den raske tegneren er slått på (karttegner.ts).
   * Da er `data`, `deler` og `style` tomme. Se karttegnelag.ts.
   */
  geometri?: Kartgeometri
  /** Ferdig genererte MapLibre-lag som gjengir OCAD-symbolene. */
  style: LayerSpecification[]
  crs: MapCrs
  /** Utstrekning i syntetiske grader: [vest, sør, øst, nord]. */
  bounds: [number, number, number, number]
  objectCount: number
  /** Hvor mange kartobjekter som ble beholdt etter klipping. */
  keptCount: number
  /** Kartbildet, delt i ruter, når kartet er et bilde framfor en vektorfil. */
  bilder?: Kartbilde[]
  /** Hvilket filformat kartet ble lest fra. Utelatt regnes som `'ocad'` (eller `'raster'` ved `bilder`). */
  format?: 'ocad' | 'omap' | 'raster'
  /**
   * Kompakt romlig indeks over kartdetaljene i kartmillimeter, til automatiske
   * forslag for postbeskrivelse. Mangler for bildekart.
   */
  indeks?: Kartindeks
  /**
   * Nordlinjene i kartet som rutenett, til hvite felt som slipper dem
   * gjennom (`Kartobjekt.nordlinjer`, lib/nordlinjer.ts).
   */
  nordlinjer?: Nordlinjegitter
}

/** Et symbol i kartfila, slik redigeringen trenger å kjenne det. */
export interface Kartsymbol {
  /** Symbolnummeret slik objektene viser til det: 101.0 er 101000. */
  sym: number
  /** Nummeret slik det står i symbolboksen: «101.0». */
  nummer: string
  navn: string
  /** 1 punkt, 2 linje, 3 flate. Tekst og andre typer er ikke med. */
  type: number
  /** Hvor langt symbolet rekker ut fra punktet, i hundredels millimeter. */
  utstrekning: number
  /** Hovedfargen, som CSS-farge. */
  farge: string
  /** Strekbredden til en linje, i hundredels millimeter. */
  linjebredde?: number
  /** Strekene i en stiplet linje, i hundredels millimeter (se `Strekmål`). */
  streker?: Strekmål
}

/** Noen objekter tegnet for seg: kartdata til MapLibre, eller trekanter til den raske tegneren. */
export interface TegnedeObjekter {
  features: Feature[]
  geometri: Kartgeometri | null
}

/** En åpen kartfil under redigering. */
export interface Kartredigering {
  mapData: OcadMapResult
  objekter: Kartobjekt[]
  symboler: Kartsymbol[]
  /** Tegner objektene slik kartet ville tegnet dem. */
  tegn: (objekter: Kartobjekt[]) => Promise<TegnedeObjekter>
  /** Tegner symbolene som ikoner, `px` piksler i kvadrat, som PNG etter symbolnummer. */
  ikoner: (symboler: Kartsymbol[], px: number) => Promise<Record<number, Blob>>
  /** Skriver utkastet inn i en kopi av originalfila på arbeidertråden. */
  skriv: (utkast: Kartutkast) => Promise<ArrayBuffer>
  lukk: () => void
}

/** Svaret på en `rediger`-forespørsel. */
export interface RedigerSvar {
  result: OcadMapResult
  objekter: Kartobjekt[]
  symboler: Kartsymbol[]
}

/**
 * Leser en OCAD-kartfil for redigering. Arbeideren blir stående til `lukk`
 * kalles, så endrede objekter kan tegnes uten å lese fila på nytt.
 */
export function åpneKartredigering(
  buffer: ArrayBuffer,
  clip?: ClipBox,
): Promise<Kartredigering> {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./ocadMap.worker.ts', import.meta.url), {
      type: 'module',
    })
    let neste = 1
    let lastet = false
    let avsluttet: Error | null = null
    const venter = new Map<number, { ok: (f: TegnedeObjekter) => void; feil: (e: Error) => void }>()
    const venterIkoner = new Map<
      number,
      { ok: (b: Record<number, Blob>) => void; feil: (e: Error) => void }
    >()
    const venterSkriv = new Map<
      number,
      { ok: (b: ArrayBuffer) => void; feil: (e: Error) => void }
    >()

    const stoppAlle = (feil: Error) => {
      if (!avsluttet) avsluttet = feil
      for (const p of venter.values()) p.feil(feil)
      venter.clear()
      for (const p of venterIkoner.values()) p.feil(feil)
      venterIkoner.clear()
      for (const p of venterSkriv.values()) p.feil(feil)
      venterSkriv.clear()
    }

    worker.onmessage = (
      ev: MessageEvent<
        | ({ ok: true } & RedigerSvar)
        | { ok: false; error: string }
        | ({ tegnet: number } & TegnedeObjekter)
        | { ikonene: number; bilder: Record<number, Blob> }
        | { skrevet: number; ok: true; buffer: ArrayBuffer }
        | { skrevet: number; ok: false; error: string }
      >,
    ) => {
      const d = ev.data
      if ('skrevet' in d) {
        const p = venterSkriv.get(d.skrevet)
        venterSkriv.delete(d.skrevet)
        if (p) {
          if (d.ok) p.ok(d.buffer)
          else p.feil(new Error(d.error))
        }
        return
      }
      if ('ikonene' in d) {
        const p = venterIkoner.get(d.ikonene)
        venterIkoner.delete(d.ikonene)
        p?.ok(d.bilder)
        return
      }
      if ('tegnet' in d) {
        const p = venter.get(d.tegnet)
        venter.delete(d.tegnet)
        p?.ok({ features: d.features, geometri: d.geometri })
        return
      }
      if (!d.ok) {
        worker.terminate()
        reject(new Error(d.error))
        return
      }
      lastet = true
      resolve({
        mapData: d.result,
        objekter: d.objekter,
        symboler: d.symboler,
        tegn: (objekter) =>
          new Promise((ok, feil) => {
            if (avsluttet) return feil(avsluttet)
            const id = neste++
            venter.set(id, { ok, feil })
            worker.postMessage({ tegn: objekter, id })
          }),
        ikoner: (symboler, px) =>
          new Promise((ok, feil) => {
            if (avsluttet) return feil(avsluttet)
            const id = neste++
            venterIkoner.set(id, { ok, feil })
            worker.postMessage({ ikoner: symboler, px, id })
          }),
        skriv: (utkast) =>
          new Promise((ok, feil) => {
            if (avsluttet) return feil(avsluttet)
            const id = neste++
            venterSkriv.set(id, { ok, feil })
            worker.postMessage({ skriv: utkast, id })
          }),
        lukk: () => {
          stoppAlle(new Error('Kartredigereren ble lukket.'))
          worker.terminate()
        },
      })
    }
    worker.onerror = (ev) => {
      vedArbeiderfeil(ev)
      const feil = new Error(ev.message || 'Klarte ikke å lese kartfila.')
      stoppAlle(feil)
      worker.terminate()
      if (!lastet) reject(feil)
    }
    worker.onmessageerror = () => {
      const feil = new Error('Kartredigereren ga et uleselig svar.')
      stoppAlle(feil)
      worker.terminate()
      if (!lastet) reject(feil)
    }
    worker.postMessage(
      { buffer, rediger: true, clip, trekanter: trekantvalg() } satisfies OcadWorkerRequest,
      [buffer],
    )
  })
}

type WorkerReply =
  | { ok: true; result: OcadMapResult }
  | { ok: false; error: string }

/**
 * Leser en OCAD-kartfil til ferdig projiserte kartdata og MapLibre-lag.
 *
 * Jobben gjøres i en worker: et orienteringskart har lett titusenvis av
 * objekter, og parsingen ville ellers fryse grensesnittet i flere sekunder.
 */
export function loadOcadMap(
  buffer: ArrayBuffer,
  clip?: ClipBox,
): Promise<OcadMapResult> {
  return new Promise((resolve, reject) => {
    const worker = new Worker(
      new URL('./ocadMap.worker.ts', import.meta.url),
      { type: 'module' },
    )

    worker.onmessage = (ev: MessageEvent<WorkerReply>) => {
      worker.terminate()
      if (ev.data.ok) resolve(ev.data.result)
      else reject(new Error(ev.data.error))
    }
    worker.onerror = (ev) => {
      vedArbeiderfeil(ev)
      worker.terminate()
      reject(new Error(ev.message || 'Klarte ikke å lese kartfila.'))
    }

    // Bufferet overføres framfor å kopieres; det kan være mange megabyte.
    worker.postMessage(
      { buffer, clip, trekanter: trekantvalg() } satisfies OcadWorkerRequest,
      [buffer],
    )
  })
}
