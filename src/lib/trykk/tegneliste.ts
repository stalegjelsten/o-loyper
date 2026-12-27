/**
 * Tegnelista: alt som skal på arket, sortert etter farge.
 *
 * Et orienteringskart tegnes ikke i den rekkefølgen objektene ligger i fila.
 * Det er fargetabellen som bestemmer hva som ligger øverst: alt svart ligger
 * over alt brunt, som ligger over alt gult, uansett når det ble tegnet. Slik
 * synes en sti der den krysser åpen mark, og en høydekurve gjennom grønt. Ett
 * objekt kan dessuten ha flere farger — en vei har svarte kanter og brunt fyll
 * — og da havner delene i hvert sitt lag.
 *
 * Lista er derfor et lag per farge, og ingenting annet. Den vet ikke hva OCAD
 * er, og ikke hva PDF er: kartrendreren fyller den, løypepåtrykket kan legges i
 * den samme lista, og PDF-skriveren tømmer den lag for lag.
 */
import type { Bane } from './bane'
import { FLYTT, LINJE, LUKK } from './bane'
import type { Nordlinjegitter } from '../nordlinjer'

/** En farge fra kartets fargetabell. */
export interface Farge {
  /** Nummeret symbolene viser til. */
  nummer: number
  navn: string
  /** Cyan, magenta, gult og svart, hver fra 0 til 1. */
  cmyk: [number, number, number, number]
  /** Plassen i fargetabellen. Den første ligger øverst på arket. */
  orden: number
  /**
   * Fargen blandes med det som ligger under, framfor å dekke det.
   *
   * Slik virker løypepåtrykket på et trykt kart: lilla trykkes oppå, og en sti
   * eller en stein under ringen synes fortsatt gjennom den. Uten dette ville
   * ringen viske ut akkurat det løperen leter etter.
   *
   * Kartets egne farger blandes når fargetabellen i OCAD har overtrykk på dem.
   */
  blandes?: boolean
  /**
   * Fargen er en kopi av kartfargen med dette nummeret, til symboler som har
   * fått overtrykk i utskriften (se symboljustering.ts). Justeringen av
   * kartets farger gjelder kopien som originalen.
   */
  kilde?: number
  /**
   * Fargen er valgt som en skjermfarge (klubbfargene, en logo, layout i egen
   * farge), og `cmyk` er bare regnet rett fram av den. PDF-en skriver den som
   * RGB: skrevet som CMYK ville klubbgrønt blitt blågrønt på arket.
   */
  skjermfarge?: boolean
  /**
   * Hvor mye fargen dekker det som ligger under, fra 0 til 1. Laget tegnes for
   * seg og legges på samlet, så streker som krysser hverandre i det, ikke blir
   * mørkere der. Uten er den 1.
   */
  dekning?: number
}

/** Hvordan en strek avsluttes. Verdiene er PDF-ens egne. */
export const ENDE_BUTT = 0
export const ENDE_RUND = 1

/** Hvordan en strek går rundt et hjørne. Verdiene er PDF-ens egne. */
export const HJØRNE_GJÆRET = 0
export const HJØRNE_RUNDT = 1
export const HJØRNE_SKÅRET = 2

/**
 * Formene kan ha nøkkelen til kartobjektet de kommer fra (`o`), når kartet
 * tegnes for redigering (`medObjekter` i ocadTegner.ts).
 */
export interface Strek {
  t: 'strek'
  o?: number
  bane: Bane
  /** Strekbredde i kart-millimeter. */
  bredde: number
  ende: number
  hjørne: number
}

export interface Fyll {
  t: 'fyll'
  o?: number
  bane: Bane
  /**
   * Hull i flata: et område som er omsluttet to ganger, er utenfor. Uten
   * dette fylles alt innenfor ytterkanten, hull eller ikke.
   */
  jevnOdde: boolean
}

/**
 * Innhold som bare vises innenfor en flate — skravur og mønster, og hele
 * kartet innenfor arbeidsområdet (`klippTil`).
 */
export interface Klipp {
  t: 'klipp'
  o?: number
  klipp: Bane
  innhold: Primitiv[]
}

export interface Tekst {
  t: 'tekst'
  /** Venstre ende av grunnlinja til første linje, før justering. */
  x: number
  y: number
  /** Dreining i radianer, mot klokka. */
  vinkel: number
  /** Skriftstørrelse i kart-millimeter. */
  størrelse: number
  /** Avstanden mellom grunnlinjene, i kart-millimeter. */
  linjeavstand: number
  linjer: string[]
  fet: boolean
  kursiv: boolean
  juster: 'venstre' | 'midt' | 'høyre'
  /**
   * Hvor smal skriften er mot Helvetica, som andel (Arial Narrow er 0,82).
   * Bokstavene trykkes sammen på tvers. Uten er den 1.
   */
  smal?: number
  /** Luft lagt til etter hver bokstav, i kart-millimeter. */
  bokstavrom?: number
  /** Luft lagt til i hvert mellomrom, i tillegg til bokstavrommet (kart-millimeter). */
  ordrom?: number
  /**
   * Tegn bare kanten av bokstavene, med en strek så bred (kart-millimeter,
   * runde hjørner), framfor å fylle dem. Slik blir det hvite omrisset rundt
   * postnumrene: samme tekst som kant i et hvitt lag rett under tallet.
   */
  omriss?: number
}

/**
 * Et bilde, slik det ligger i fila — bare JPEG, som PDF kan ta inn uendret.
 *
 * Bildet har sine egne farger, og hører ikke til noen farge i tabellen. Det
 * ligger likevel i et lag, for det er laget som bestemmer hva det ligger over
 * og under.
 */
export interface Bilde {
  t: 'bilde'
  /** Nedre venstre hjørne, bredde og høyde, i kart-millimeter. */
  x: number
  y: number
  bredde: number
  høyde: number
  /**
   * Plasseringen som matrise, når bildet ikke står rett: enhetskvadratet
   * strekkes ut til et parallellogram. Går foran x, y, bredde og høyde.
   */
  matrise?: [number, number, number, number, number, number]
  /** JPEG-fila, som legges uendret i PDF-en. */
  jpeg?: Uint8Array
  /**
   * Et bilde som ikke er JPEG: fila slik den er, som skjermen leser, og
   * pikslene, som PDF-skriveren pakker — fargene og dekningen hver for seg.
   */
  png?: { fil: Uint8Array; farger: Uint8Array; alfa?: Uint8Array }
  /** Bildets størrelse i piksler, og antall fargekanaler: 1 grå, 3 RGB, 4 CMYK. */
  piksler: { bredde: number; høyde: number; kanaler: number }
}

export type Primitiv = Strek | Fyll | Klipp | Tekst | Bilde

export class Tegneliste {
  /** Det som skal tegnes, per fargenummer. */
  readonly lag = new Map<number, Primitiv[]>()
  /**
   * Nordlinjene i kartet som rutenett, se lib/nordlinjer.ts. Et hvitt felt
   * kan slippe dem gjennom (`Kartobjekt.nordlinjer`): da tegnes hele linjer
   * oppå feltet, der de skulle stått.
   */
  nordlinjegitter: Nordlinjegitter | null = null
  /** Objektet formene som legges til nå, hører til. */
  objekt: number | undefined

  private merket<T extends Strek | Fyll | Klipp>(p: T): T {
    if (this.objekt !== undefined) p.o = this.objekt
    return p
  }

  private laget(farge: number): Primitiv[] {
    let lag = this.lag.get(farge)
    if (!lag) {
      lag = []
      this.lag.set(farge, lag)
    }
    return lag
  }

  strek(farge: number, bane: Bane, bredde: number, ende: number, hjørne: number): void {
    if (bane.length === 0 || bredde <= 0) return
    this.laget(farge).push(this.merket({ t: 'strek', bane, bredde, ende, hjørne }))
  }

  fyll(farge: number, bane: Bane, jevnOdde = false): void {
    if (bane.length === 0) return
    this.laget(farge).push(this.merket({ t: 'fyll', bane, jevnOdde }))
  }

  klipp(farge: number, klipp: Bane, innhold: Primitiv[]): void {
    if (innhold.length === 0) return
    this.laget(farge).push(this.merket({ t: 'klipp', klipp, innhold }))
  }

  tekst(farge: number, tekst: Omit<Tekst, 't'>): void {
    if (tekst.linjer.length === 0) return
    this.laget(farge).push({ t: 'tekst', ...tekst })
  }

  bilde(farge: number, bilde: Omit<Bilde, 't'>): void {
    this.laget(farge).push({ t: 'bilde', ...bilde })
  }

  /** Antall primitiver i alt, klipp regnet som én. */
  get antall(): number {
    let n = 0
    for (const lag of this.lag.values()) n += lag.length
    return n
  }

  /** Grunn kopi av fargelagene, så løypepåtrykk kan legges på uten å endre grunnkartet. */
  kopi(): Tegneliste {
    const ut = new Tegneliste()
    for (const [farge, biter] of this.lag) ut.lag.set(farge, biter.slice())
    ut.nordlinjegitter = this.nordlinjegitter
    return ut
  }
}

/**
 * Samler småbiter i samme farge og stil til én primitiv.
 *
 * Et prikkmønster over en åpen flate kan være tusenvis av prikker, og taggene
 * langs en skrent like mange streker. Én primitiv per prikk ville tatt mer
 * plass i minnet og i PDF-en enn resten av kartet til sammen; samlet er de én
 * bane med mange delbaner.
 */
export class Samler {
  private readonly streker = new Map<string, Strek & { farge: number }>()
  private readonly flater = new Map<number, Bane>()

  strek(farge: number, bredde: number, ende: number, hjørne: number): Bane {
    const nøkkel = `${farge}/${bredde}/${ende}/${hjørne}`
    let s = this.streker.get(nøkkel)
    if (!s) {
      s = { t: 'strek', bane: [], bredde, ende, hjørne, farge }
      this.streker.set(nøkkel, s)
    }
    return s.bane
  }

  fyll(farge: number): Bane {
    let bane = this.flater.get(farge)
    if (!bane) {
      bane = []
      this.flater.set(farge, bane)
    }
    return bane
  }

  /** Det som er samlet, per farge. */
  perFarge(): Map<number, (Strek | Fyll)[]> {
    const ut = new Map<number, (Strek | Fyll)[]>()
    const legg = (farge: number, p: Strek | Fyll) => {
      if (p.bane.length === 0) return
      const liste = ut.get(farge)
      if (liste) liste.push(p)
      else ut.set(farge, [p])
    }
    for (const [farge, bane] of this.flater) legg(farge, { t: 'fyll', bane, jevnOdde: false })
    for (const s of this.streker.values()) {
      legg(s.farge, { t: 'strek', bane: s.bane, bredde: s.bredde, ende: s.ende, hjørne: s.hjørne })
    }
    return ut
  }
}

/**
 * Klipper alt i lista til et rektangel, i kart-millimeter: hvert fargelag
 * legges i ett klipp. Slik holdes kartet innenfor arbeidsområdet
 * (`StoredEvent.kartkropp`) på papiret og i forhåndsvisningen, mens kartfila
 * forblir urørt.
 */
export function klippTil(
  liste: Tegneliste,
  boks: { minX: number; minY: number; maxX: number; maxY: number },
): void {
  const rektangel: Bane = [
    FLYTT, boks.minX, boks.minY,
    LINJE, boks.maxX, boks.minY,
    LINJE, boks.maxX, boks.maxY,
    LINJE, boks.minX, boks.maxY,
    LUKK,
  ]
  for (const [farge, lag] of liste.lag) {
    if (lag.length > 0) liste.lag.set(farge, [{ t: 'klipp', klipp: rektangel, innhold: lag }])
  }
}
