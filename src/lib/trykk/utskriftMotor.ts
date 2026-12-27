import type { Boks, Samleark } from './utskriftsvalg'
import type { Sidevalg } from './loypePdf'
import type { Georef, Rasterplassering } from '../types'
import type { Kartfarge } from '../fargejustering'
import type { Kartsymbol } from './symboljustering'
import type { Mørkekart } from '../kartmorke'
import type { Kartkropp } from '../kartkropp'
import type { Arkivhjørner } from '../arkivkart'
import { vedArbeiderfeil } from '../nyversjon'
import type { Affin } from '../worldfil'

/** Meldingene til utskriftsarbeideren, se `utskrift.worker.ts`. */
export type Forespørsel =
  | { t: 'kart'; kart: ArrayBuffer; raster?: Rasterplassering; kropp?: Kartkropp | null }
  | {
      t: 'forhånd'
      id: number
      side: Sidevalg
      område: Boks
      piksler: number
      /** Tegn også kartet og layouten hver for seg, se `Forhåndsvisning.lag`. */
      lag?: boolean
    }
  | { t: 'pdf'; id: number; sider: Sidevalg[]; tittel: string; samleark?: Samleark }
  | {
      t: 'forhåndArk'
      id: number
      sider: Sidevalg[]
      samleark: Samleark
      piksler: number
      /** Tegn også kartet og layouten hver for seg, se `Forhåndsvisning.lag`. */
      lag?: boolean
    }
  | { t: 'klokkebilder'; id: number; flate: Klokkeflate; utsnitt: Klokkeutsnitt[] }
  | {
      t: 'klokkefliser'
      id: number
      flate: Klokkeflate
      blokker: Klokkeutsnitt[]
      flis: number
      nett: Klokkerutenett
    }
  | { t: 'garminkart'; id: number; georef: Georef; tittel: string }
  | { t: 'overlegg'; id: number; maksSide: number }
  | { t: 'arkivkart'; id: number; georef: Georef; område: Boks | null; kvalitet: number }
  | { t: 'løypebilde'; id: number; side: Sidevalg | null; georef: Georef; maksPiksler: number }
  | { t: 'bilde'; id: number; format: 'png' | 'jpeg'; dpi: number; relieff?: Kartbilderelieff }
  | { t: 'svg'; id: number; sider: Sidevalg[] }
  | { t: 'arkbilder'; id: number; sider: Sidevalg[]; samleark?: Samleark; format: 'png' | 'jpeg'; dpi: number }
  | { t: 'farger'; id: number }
  | { t: 'symboler'; id: number }
  | { t: 'nordlinjer'; id: number }
  | { t: 'mørke'; id: number }

export type Svar =
  | {
      t: 'forhånd'
      id: number
      ok: true
      bilde: ImageBitmap
      advarsler: string[]
      lag?: { kart: ImageBitmap; layout: ImageBitmap }
    }
  | { t: 'pdf'; id: number; ok: true; pdf: Uint8Array; advarsler: string[][] }
  | { t: 'svg'; id: number; ok: true; svg: string[]; advarsler: string[][] }
  | { t: 'klokkebilder'; id: number; ok: true; bilder: [string, Uint8Array][] }
  | { t: 'klokkefliser'; id: number; ok: true; fliser: [string, Uint8Array][] }
  | { t: 'garminkart'; id: number; ok: true; kmz: Uint8Array; fliser: number; mpp: number }
  | { t: 'overlegg'; id: number; ok: true; png: Uint8Array; område: Boks }
  | { t: 'arkivkart'; id: number; ok: true; bilde: Arkivkartbilde }
  | { t: 'løypebilde'; id: number; ok: true; bilde: Arkivkartbilde }
  | { t: 'bilde'; id: number; ok: true; bilde: Kartbilde }
  | { t: 'arkbilder'; id: number; ok: true; bilder: Arkbilde[]; advarsler: string[][] }
  | { t: 'farger'; id: number; ok: true; farger: Kartfarge[] }
  | { t: 'symboler'; id: number; ok: true; symboler: Kartsymbol[] }
  | { t: 'nordlinjer'; id: number; ok: true; avstand: number | null }
  | { t: 'mørke'; id: number; ok: true; mørke: Mørkekart | null }
  | {
      t:
        | 'forhånd'
        | 'pdf'
        | 'svg'
        | 'klokkebilder'
        | 'klokkefliser'
        | 'garminkart'
        | 'overlegg'
        | 'arkivkart'
        | 'løypebilde'
        | 'bilde'
        | 'arkbilder'
        | 'farger'
        | 'symboler'
        | 'nordlinjer'
        | 'mørke'
      id: number
      ok: false
      feil: string
    }

/** Hele kartet som ett bilde, se lib/worldfil.ts. */
export interface Kartbilde {
  data: Uint8Array
  /** Bildets utstrekning i kart-mm; øvre venstre piksel er (minX, maxY). */
  område: Boks
  /** Piksler per kartmillimeter. */
  skala: number
  bredde: number
  høyde: number
  /** Om oppløsningen måtte settes ned for at bildet skulle få plass. */
  nedskalert: boolean
  /** Det som ikke ble som bedt om, som høyderelieffet. */
  advarsler?: string[]
}

/**
 * Høyderelieff under hele kartet: arbeideren henter terrengmodellen selv når
 * den vet hvor stort kartet er, se relieff.ts.
 */
export interface Kartbilderelieff {
  styrke: number
  epsg: number
  affin: Affin
}

/**
 * Arkivkartet slik arbeideren tegnet det, se lib/arkivkart.ts, og bildet av
 * en engangsløype (`Utskriftsmotor.løypebilde`). Hjørnene er hjørnene til
 * `område`, og bildet dekker det nøyaktig.
 */
export interface Arkivkartbilde {
  jpeg: Uint8Array
  område: Boks
  bredde: number
  høyde: number
  hjørner: Arkivhjørner
}

/** Ett ark av utskriften som bilde, se `Utskriftsmotor.arkbilder`. */
export interface Arkbilde {
  data: Uint8Array
  bredde: number
  høyde: number
  /** Oppløsningen det ble, i punkter per tomme på arket. */
  dpi: number
  /**
   * Kartet bak bildet, når arket har ett felt: øvre venstre hjørne i
   * kartmillimeter og piksler per kartmillimeter — det world-fila trenger.
   * Mangler for felles ark, der hvert felt viser sin egen bit av kartet.
   */
  kart?: { minX: number; maxY: number; skala: number }
}

/** Kartflaten klokkebildene skjæres ut av, se lib/klokkekart.ts. */
export interface Klokkeflate {
  område: Boks
  /** Piksler per kartmillimeter. */
  skala: number
  bredde: number
  høyde: number
  /** Bildenes side i piksler. */
  side: number
}

/** Flisene som skal med, se `Flisrutenett` i lib/klokkekart.ts. */
export interface Klokkerutenett {
  i0: number
  i1: number
  j0: number
  j1: number
}

/** Ett bilde: posten det hører til, og øvre venstre hjørne i flatens piksler. */
export interface Klokkeutsnitt {
  id: string
  x: number
  y: number
}

/** Et bilde av kartet rundt arket, slik det skrives ut. */
export interface Forhåndsvisning {
  bilde: ImageBitmap
  /** Den delen av kartet bildet viser, i kart-millimeter. */
  område: Boks
  advarsler: string[]
  /**
   * Det samme delt i to, når det er bedt om: kartet med løypa og de hvite
   * feltene som ligger på kartet, og layouten som står på arket, gjennomsiktig
   * rundt. Mens kartet dras under arket, flyttes bare det første.
   */
  lag?: { kart: ImageBitmap; layout: ImageBitmap }
}

/**
 * Det utskriftsmodusen trenger for å tegne: forhåndsvisninger og PDF-er.
 * Byttes ut i tester; ellers gjøres alt i en worker som holder kartet lest.
 */
export interface Utskriftsmotor {
  /** Tegner området rundt arket, `piksler` på den lengste leden. */
  forhåndsvis(side: Sidevalg, område: Boks, piksler: number, lag?: boolean): Promise<Forhåndsvisning>
  /**
   * Det første felles arket løypene fyller, slik det står i PDF-en, `piksler`
   * på den lengste leden. Området er arket i millimeter, med y oppover.
   */
  forhåndsvisArk?(sider: Sidevalg[], samleark: Samleark, piksler: number, lag?: boolean): Promise<Forhåndsvisning>
  /** Én PDF med en side per løype, eller med løypene i felt på felles ark. */
  lagPdf(
    sider: Sidevalg[],
    tittel: string,
    samleark?: Samleark,
  ): Promise<{ pdf: Uint8Array; advarsler: string[][] }>
  /** Én SVG per side, til løypetrykket uten kart, se svgSkriver.ts. */
  lagSvg?(sider: Sidevalg[]): Promise<{ svg: string[]; advarsler: string[][] }>
  /** Grunnkartet rundt hver post, som PNG — til Garmin-klokka. */
  klokkebilder(flate: Klokkeflate, utsnitt: Klokkeutsnitt[]): Promise<Map<string, Uint8Array>>
  /**
   * Kartflisene til klokka, som PNG etter navnet `i_j`: blokker på
   * `flate.side` piksler skåret i fliser på `flis`. Tomme fliser er ikke med.
   */
  klokkefliser(
    flate: Klokkeflate,
    blokker: Klokkeutsnitt[],
    flis: number,
    nett: Klokkerutenett,
  ): Promise<Map<string, Uint8Array>>
  /** Hele kartet som Garmin Custom Map (KMZ), se lib/garminkart.ts. */
  garminkart(georef: Georef, tittel: string): Promise<{ kmz: Uint8Array; fliser: number; mpp: number }>
  /**
   * Hele kartet som én PNG med gjennomsiktig papir, til å legge oppå et
   * flyfoto, se lib/overlegg.ts. `område` er bildets utstrekning i kart-mm.
   */
  overlegg(maksSide: number): Promise<{ png: Uint8Array; område: Boks }>
  /**
   * Arkivkartet, se lib/arkivkart.ts: `område` (kart-mm), eller hele kartet
   * når det er `null`, uten løypetrykk, på hvit bunn, som JPEG.
   */
  arkivkart?(georef: Georef, område: Boks | null, kvalitet: number): Promise<Arkivkartbilde>
  /**
   * Bildet av en engangsløype, se lib/trykk/engangsbilder.ts: kartfeltet i
   * `side.utsnitt` med løypetrykket slik utskriften tegner det, uten arket
   * rundt, eller hele kartet uten løypetrykk når `side` er `null`. JPEG i
   * `ENGANGSBILDE_PX_PER_MM`, tynnere når bildet ellers ville fått mer enn
   * `maksPiksler` piksler eller en side over `ENGANGSBILDE_MAKS_SIDE`.
   * Har `side` et `papir`, tegnes hele arket i `ARKBILDE_DPI` (løypebildene,
   * lib/loypebilder.ts), med hjørnene til arket.
   */
  løypebilde?(side: Sidevalg | null, georef: Georef, maksPiksler: number): Promise<Arkivkartbilde>
  /**
   * Utskriften som bilder framfor PDF, ett per ark: det samme som `lagPdf`
   * legger på hver side.
   */
  arkbilder?(
    sider: Sidevalg[],
    format: 'png' | 'jpeg',
    dpi: number,
    samleark?: Samleark,
  ): Promise<{ bilder: Arkbilde[]; advarsler: string[][] }>
  /** Hele kartet, uten løypetrykk, som PNG eller JPEG i `dpi` på papiret. */
  kartbilde?(format: 'png' | 'jpeg', dpi: number, relieff?: Kartbilderelieff): Promise<Kartbilde>
  /** Fargetabellen i OCAD-kartet. Tom for et bildekart, som ikke har noen. */
  kartfarger?(): Promise<Kartfarge[]>
  /** Symbolene i OCAD-kartet, se symboljustering.ts. Tom for andre kart. */
  kartsymboler?(): Promise<Kartsymbol[]>
  /** Avstanden mellom nordlinjene i kartet, i kartets millimeter, eller null uten nordlinjer. */
  nordlinjeavstand?(): Promise<number | null>
  /**
   * Hvor mørkt kartet er, til plasseringen av postnumrene på skjermen — det
   * samme rutenettet PDF-en bruker, se `lib/kartmorke.ts`. Null for bildekart.
   */
  mørkekart?(): Promise<Mørkekart | null>
  avslutt(): void
}

/** Det som venter på en arbeider som avsluttes med vilje, får denne feilen. */
class Avsluttet extends Error {
  constructor() {
    super('Utskriften ble lukket.')
  }
}

interface Arbeider {
  spør(lag: (id: number) => Forespørsel): Promise<Svar>
  avslutt(): void
}

/**
 * Én arbeider med kartet lest. Feiler kartet eller arbeideren, er den død: alt
 * den blir spurt om etterpå, får den samme feilen.
 */
function startArbeider(
  hentKart: () => Promise<ArrayBuffer>,
  raster?: Rasterplassering,
  kropp?: Kartkropp | null,
): Arbeider {
  const worker = new Worker(new URL('./utskrift.worker.ts', import.meta.url), { type: 'module' })
  let neste = 1
  const venter = new Map<number, { resolve: (s: Svar) => void; reject: (e: Error) => void }>()
  let kartFeil: Error | null = null

  worker.onmessage = (ev: MessageEvent<Svar>) => {
    const v = venter.get(ev.data.id)
    if (!v) return
    venter.delete(ev.data.id)
    if (ev.data.ok) v.resolve(ev.data)
    else v.reject(new Error(ev.data.feil))
  }
  const stoppAlle = (feil: Error) => {
    if (!kartFeil) kartFeil = feil
    for (const v of venter.values()) v.reject(feil)
    venter.clear()
  }
  worker.onerror = (ev) => {
    vedArbeiderfeil(ev)
    stoppAlle(new Error(ev.message || 'Utskriften stoppet.'))
  }
  worker.onmessageerror = () => {
    stoppAlle(new Error('Utskriften ga et uleselig svar.'))
  }

  const kartet = hentKart().then(
    (kart) => {
      if (kartFeil) return
      worker.postMessage({ t: 'kart', kart, raster, ...(kropp ? { kropp } : {}) } satisfies Forespørsel, [kart])
    },
    (err: unknown) => {
      stoppAlle(err instanceof Error ? err : new Error('Fant ikke kartfila.'))
    },
  )

  return {
    async spør(lag) {
      await kartet
      if (kartFeil) throw kartFeil
      const id = neste++
      return new Promise((resolve, reject) => {
        venter.set(id, { resolve, reject })
        worker.postMessage(lag(id))
      })
    },
    avslutt() {
      stoppAlle(new Avsluttet())
      worker.terminate()
    },
  }
}

/**
 * Pausen før en ny arbeider startes. Mister iOS forbindelsen til databasen,
 * får `db.ts` vite det like etter at lesingen feilet, og åpner den da på nytt.
 */
const PAUSE_FØR_NYTT_FORSØK_MS = 250

/**
 * En arbeider som byttes ut når den feiler, så det som ble spurt om, prøves én
 * gang til før feilen kommer ut. Den nye starter med tomt minne og leser kartet
 * på nytt, så det som skyldtes minnet på en telefon eller en lesing som glapp,
 * kan gå da. Det andre som ventet på den gamle, spør den nye uten at det teller
 * som et forsøk.
 */
function medNyttForsøk(start: () => Arbeider): Arbeider {
  let arbeider = start()
  let klar = Promise.resolve()
  let bytter = false
  let lukket = false

  const bytt = () => {
    bytter = true
    arbeider.avslutt()
    klar = new Promise<void>((ferdig) => setTimeout(ferdig, PAUSE_FØR_NYTT_FORSØK_MS)).then(() => {
      if (!lukket) arbeider = start()
      bytter = false
    })
  }

  return {
    async spør(lag) {
      let harFeilet = false
      for (;;) {
        await klar
        if (lukket) throw new Avsluttet()
        const brukt = arbeider
        try {
          return await brukt.spør(lag)
        } catch (feil) {
          if (lukket) throw feil
          if (!(feil instanceof Avsluttet)) {
            if (harFeilet) throw feil
            harFeilet = true
            console.warn('[utskrift] prøver på nytt med en ny arbeider:', feil)
          }
          if (brukt === arbeider && !bytter) bytt()
        }
      }
    },
    avslutt() {
      lukket = true
      arbeider.avslutt()
    },
  }
}

/**
 * En motor som kjører i en worker. Kartet hentes og leses der, én gang. Med
 * `kropp` (arbeidsområdet) tegnes bare kartet innenfor, i utskriften og i
 * bildet av hele kartet. Med `nyttForsøk` prøves det som feiler, én gang til i
 * en ny arbeider; `hentKart` må da gi en ny buffer hver gang.
 */
export function workerMotor(
  hentKart: () => Promise<ArrayBuffer>,
  raster?: Rasterplassering,
  kropp?: Kartkropp | null,
  { nyttForsøk = false }: { nyttForsøk?: boolean } = {},
): Utskriftsmotor {
  const start = () => startArbeider(hentKart, raster, kropp)
  const arbeider = nyttForsøk ? medNyttForsøk(start) : start()
  const send = arbeider.spør

  return {
    async forhåndsvis(side, område, piksler, lag) {
      const s = await send((id) => ({ t: 'forhånd', id, side, område, piksler, ...(lag ? { lag } : {}) }))
      if (s.t !== 'forhånd' || !s.ok) throw new Error('Uventet svar.')
      return { bilde: s.bilde, område, advarsler: s.advarsler, ...(s.lag ? { lag: s.lag } : {}) }
    },
    async forhåndsvisArk(sider, samleark, piksler, lag) {
      const s = await send((id) => ({ t: 'forhåndArk', id, sider, samleark, piksler, ...(lag ? { lag } : {}) }))
      if (s.t !== 'forhånd' || !s.ok) throw new Error('Uventet svar.')
      return {
        bilde: s.bilde,
        område: { minX: 0, minY: 0, maxX: samleark.bredde, maxY: samleark.høyde },
        advarsler: s.advarsler,
        ...(s.lag ? { lag: s.lag } : {}),
      }
    },
    async lagPdf(sider, tittel, samleark) {
      const s = await send((id) => ({ t: 'pdf', id, sider, tittel, ...(samleark ? { samleark } : {}) }))
      if (s.t !== 'pdf' || !s.ok) throw new Error('Uventet svar.')
      return { pdf: s.pdf, advarsler: s.advarsler }
    },
    async lagSvg(sider) {
      const s = await send((id) => ({ t: 'svg', id, sider }))
      if (s.t !== 'svg' || !s.ok) throw new Error('Uventet svar.')
      return { svg: s.svg, advarsler: s.advarsler }
    },
    async klokkebilder(flate, utsnitt) {
      const s = await send((id) => ({ t: 'klokkebilder', id, flate, utsnitt }))
      if (s.t !== 'klokkebilder' || !s.ok) throw new Error('Uventet svar.')
      return new Map(s.bilder)
    },
    async klokkefliser(flate, blokker, flis, nett) {
      const s = await send((id) => ({ t: 'klokkefliser', id, flate, blokker, flis, nett }))
      if (s.t !== 'klokkefliser' || !s.ok) throw new Error('Uventet svar.')
      return new Map(s.fliser)
    },
    async garminkart(georef, tittel) {
      const s = await send((id) => ({ t: 'garminkart', id, georef, tittel }))
      if (s.t !== 'garminkart' || !s.ok) throw new Error('Uventet svar.')
      return { kmz: s.kmz, fliser: s.fliser, mpp: s.mpp }
    },
    async overlegg(maksSide) {
      const s = await send((id) => ({ t: 'overlegg', id, maksSide }))
      if (s.t !== 'overlegg' || !s.ok) throw new Error('Uventet svar.')
      return { png: s.png, område: s.område }
    },
    async arkivkart(georef, område, kvalitet) {
      const s = await send((id) => ({ t: 'arkivkart', id, georef, område, kvalitet }))
      if (s.t !== 'arkivkart' || !s.ok) throw new Error('Uventet svar.')
      return s.bilde
    },
    async løypebilde(side, georef, maksPiksler) {
      const s = await send((id) => ({ t: 'løypebilde', id, side, georef, maksPiksler }))
      if (s.t !== 'løypebilde' || !s.ok) throw new Error('Uventet svar.')
      return s.bilde
    },
    async arkbilder(sider, format, dpi, samleark) {
      const s = await send((id) => ({ t: 'arkbilder', id, sider, format, dpi, ...(samleark ? { samleark } : {}) }))
      if (s.t !== 'arkbilder' || !s.ok) throw new Error('Uventet svar.')
      return { bilder: s.bilder, advarsler: s.advarsler }
    },
    async kartbilde(format, dpi, relieff) {
      const s = await send((id) => ({ t: 'bilde', id, format, dpi, ...(relieff ? { relieff } : {}) }))
      if (s.t !== 'bilde' || !s.ok) throw new Error('Uventet svar.')
      return s.bilde
    },
    async kartfarger() {
      const s = await send((id) => ({ t: 'farger', id }))
      if (s.t !== 'farger' || !s.ok) throw new Error('Uventet svar.')
      return s.farger
    },
    async kartsymboler() {
      const s = await send((id) => ({ t: 'symboler', id }))
      if (s.t !== 'symboler' || !s.ok) throw new Error('Uventet svar.')
      return s.symboler
    },
    async nordlinjeavstand() {
      const s = await send((id) => ({ t: 'nordlinjer', id }))
      if (s.t !== 'nordlinjer' || !s.ok) throw new Error('Uventet svar.')
      return s.avstand
    },
    async mørkekart() {
      const s = await send((id) => ({ t: 'mørke', id }))
      if (s.t !== 'mørke' || !s.ok) throw new Error('Uventet svar.')
      return s.mørke
    },
    avslutt: arbeider.avslutt,
  }
}
