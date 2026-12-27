/**
 * Det i en OCAD-fil som ocad2geojson ikke tegner på skjermkartet, men som
 * trykket (`trykk/ocadTegner.ts`) tegner:
 *
 * - **Grafikkobjekter**, objekter uten symbol (negativt symbolnummer). OCAD
 *   tegner dem med fargen og strekbredden som står på objektet selv. Noen kart
 *   har hele veier tegnet slik.
 * - **Kantlinja til en flate** (`borderOn`, `borderSym`), som den svarte
 *   konturen rundt «Bygning». Biblioteket fyller bare flata.
 * - **Ramma rundt en linje** (`frWidth`, `frColor`): en hel strek under linja.
 *   Sprintkartene legger den i «Overliggende brun» rundt stiene, så kantene
 *   til stier som møtes, dekkes og krysset blir rent.
 * - **Symbolet i starten og slutten av en linje**, som vingene på en bru.
 *   Biblioteket lager objektene, men stilen har ikke noe lag for dem.
 * - **Dobbeltlinjer med en kant slått av** på noen stykker (flagget på punktet
 *   stykket begynner i). Skjermen tegner kantene med forskyvning fra midtlinja,
 *   og kunne bare ha dem hele veien.
 *
 * Alt legges inn som vanlige objekter med symboler biblioteket kjenner, før
 * stilen og GeoJSON-en lages: linjer, flater og punkter, med symboler laget for
 * formålet (`Skjermsymboler`). De nye objektene har objektnøkkelen til det de
 * kommer fra, så de skjules og tegnes på nytt sammen med det i
 * kartredigereren.
 */
import TdPolyTabell from 'ocad2geojson/src/ocad-reader/td-poly'

type Koordinat = number[] & { xFlags: number; yFlags: number }

const TdPoly = TdPolyTabell as unknown as new (
  x: number,
  y: number,
  xFlags: number,
  yFlags: number,
) => Koordinat

/** OCADs objekt- og symboltyper. */
const PUNKT = 1
const LINJE = 2
const FLATE = 3

/** Flagget på første punkt i et hull (y), og på kontrollpunktene i en kurve (x). */
const HULLSTART = 0x02
const KONTROLLPUNKT = 0x03
/** Stykket som begynner i punktet, har ingen venstre (x) eller høyre (y) kant. */
const UTEN_KANT = 0x04

/**
 * Symbolnumrene de lagde symbolene får. OCADs egne er symbolnummeret ganger
 * tusen (521.1 er 521001), så de når aldri hit.
 */
export const LAGET_SYMBOL_FRA = 1_000_000_000

export interface Skjermobjekt {
  sym: number
  objType: number
  otp?: number
  ang?: number
  col?: number
  lineWidth?: number
  coordinates: Koordinat[]
  objIndex?: unknown
}

interface Dobbeltlinje {
  dblMode: number
  dblFlags: number
  dblLeftWidth: number
  dblRightWidth: number
  [felt: string]: unknown
}

/** Det som leses av et symbol i fila. */
export interface Filsymbol {
  symNum: number
  type: number
  status?: number
  isHidden?: () => boolean
  // Flate
  borderOn?: boolean
  borderSym?: number
  // Linje
  lineWidth?: number
  frWidth?: number
  frColor?: number
  frStyle?: number
  doubleLine?: Dobbeltlinje | null
  startSymElements?: unknown[]
  endSymElements?: unknown[]
  [felt: string]: unknown
}

/** Et symbol laget for skjermen, med det biblioteket og stilen leser. */
export interface LagetSymbol {
  symNum: number
  number: string
  description: string
  type: number
  status: number
  isHidden: () => boolean
  colors: number[]
  [felt: string]: unknown
}

const skjult = (s: Filsymbol) => Boolean(s.isHidden?.()) || ((s.status ?? 0) & 2) !== 0

const linjesymbol = (symNum: number, farge: number, bredde: number): LagetSymbol => ({
  symNum,
  number: '',
  description: 'Skjerm',
  type: LINJE,
  status: 0,
  isHidden: () => false,
  colors: [farge],
  lineColor: farge,
  lineWidth: bredde,
  mainLength: 0,
  mainGap: 0,
  primSymElements: [],
  secSymElements: [],
  cornerSymElements: [],
  startSymElements: [],
  endSymElements: [],
})

/**
 * Ett objekt av hvert synlige symbol som ikke er i bruk, så stilen får lag for
 * dem også. Objektene er bare til stilen, og skal aldri tegnes.
 */
export function prøveobjekter(symboler: Filsymbol[], iBruk: ReadonlySet<number>): Skjermobjekt[] {
  return symboler
    .filter((s) => (s.type === PUNKT || s.type === LINJE || s.type === FLATE) && !skjult(s) && !iBruk.has(s.symNum))
    .map((s) => ({
      sym: s.symNum,
      objType: s.type,
      otp: s.type,
      ang: 0,
      coordinates: ([[0, 0], [1000, 0], [1000, 1000]] as const)
        .slice(0, s.type)
        .map(([x, y]) => new TdPoly(x, y, 0, 0)),
    }))
}

/**
 * Symbolene laget for skjermen, ett for hver slags ting. Det samme objektet
 * brukes når kartet leses og når kartredigereren tegner et endret objekt, så
 * like ting får samme symbol — og laget som alt står i stilen.
 */
export class Skjermsymboler {
  private readonly laget = new Map<string, LagetSymbol>()
  private nye: LagetSymbol[] = []
  private readonly etterNummer: Map<number, Filsymbol>

  constructor(
    symboler: Filsymbol[],
    private readonly farger: readonly unknown[],
  ) {
    this.etterNummer = new Map(symboler.map((s) => [s.symNum, s]))
  }

  /** Symbolene som er laget siden sist, til å legges i fila før stilen lages. */
  tømNye(): LagetSymbol[] {
    const ut = this.nye
    this.nye = []
    return ut
  }

  private symbol(nøkkel: string, lag: (symNum: number) => LagetSymbol): LagetSymbol {
    let s = this.laget.get(nøkkel)
    if (!s) {
      s = lag(LAGET_SYMBOL_FRA + this.laget.size)
      this.laget.set(nøkkel, s)
      this.nye.push(s)
    }
    return s
  }

  private harFarge(farge: number | undefined): farge is number {
    return farge !== undefined && farge >= 0 && Boolean(this.farger[farge])
  }

  /**
   * Gjør objektene klare for skjermen: bytter symbolet der det trengs, på
   * plass, og gir tilbake objektene som må legges til.
   */
  utvid<O extends Skjermobjekt>(objekter: O[]): O[] {
    for (const o of objekter) this.grafikk(o)
    const ekstra: O[] = []
    for (const o of objekter) ekstra.push(...this.kanter(o))
    const linjer = [...objekter, ...ekstra]
    for (const o of linjer) {
      if (o.objType !== LINJE) continue
      const s = this.etterNummer.get(o.sym)
      if (!s || s.type !== LINJE || skjult(s)) continue
      ekstra.push(...this.ramme(o, s), ...this.endesymboler(o, s), ...this.kantstykker(o, s))
    }
    return ekstra
  }

  /** Et grafikkobjekt får et symbol for typen, fargen og strekbredden. */
  private grafikk(o: Skjermobjekt): void {
    if (o.sym >= 0) return
    if (o.objType !== LINJE && o.objType !== FLATE) return
    const farge = o.col
    if (!this.harFarge(farge)) return
    if (o.objType === LINJE) {
      const bredde = o.lineWidth ?? 0
      if (bredde <= 0) return
      o.sym = this.symbol(`grafikk|linje|${farge}|${bredde}`, (n) =>
        linjesymbol(n, farge, bredde),
      ).symNum
    } else {
      o.sym = this.symbol(`grafikk|flate|${farge}`, (symNum) => ({
        symNum,
        number: '',
        description: 'Skjerm',
        type: FLATE,
        status: 0,
        isHidden: () => false,
        colors: [farge],
        fillOn: true,
        fillColor: farge,
        hatchMode: 0,
        structMode: 0,
        elements: [],
      })).symNum
    }
  }

  /** Kantlinja til en flate, ett linjeobjekt per ring. */
  private kanter<O extends Skjermobjekt>(o: O): O[] {
    if (o.objType !== FLATE) return []
    const s = this.etterNummer.get(o.sym)
    if (!s || s.type !== FLATE || !s.borderOn || !s.borderSym) return []
    const kant = this.etterNummer.get(s.borderSym)
    if (!kant || kant.type !== LINJE || skjult(kant)) return []
    return flateringer(o.coordinates).map((ring) => ({
      ...o,
      sym: kant.symNum,
      objType: LINJE,
      otp: LINJE,
      coordinates: ring,
    }))
  }

  /** Ramma: en hel strek langs linja, i rammefargen og -bredden. */
  private ramme<O extends Skjermobjekt>(o: O, s: Filsymbol): O[] {
    const bredde = s.frWidth ?? 0
    const farge = s.frColor
    if (bredde <= 0 || !this.harFarge(farge)) return []
    const r = this.symbol(`ramme|${farge}|${bredde}`, (n) => linjesymbol(n, farge, bredde))
    return [{ ...o, sym: r.symNum, otp: LINJE }]
  }

  /** Symbolene i starten og slutten, som punkter dreid langs linja. */
  private endesymboler<O extends Skjermobjekt>(o: O, s: Filsymbol): O[] {
    const c = o.coordinates
    if (c.length < 2) return []
    const ut: O[] = []
    const legg = (navn: string, elementer: unknown[] | undefined, fra: Koordinat, til: Koordinat, ved: Koordinat) => {
      if (!elementer || elementer.length === 0) return
      const p = this.symbol(`${navn}|${s.symNum}`, (symNum) => ({
        symNum,
        number: '',
        description: 'Skjerm',
        type: PUNKT,
        status: 0,
        isHidden: () => false,
        colors: [],
        elements: elementer,
      }))
      const vinkel = Math.atan2(til[1]! - fra[1]!, til[0]! - fra[0]!)
      ut.push({
        ...o,
        sym: p.symNum,
        objType: PUNKT,
        otp: PUNKT,
        // Tidels grader, som OCAD.
        ang: (vinkel * 1800) / Math.PI,
        coordinates: [new TdPoly(ved[0]!, ved[1]!, 0, 0)],
      })
    }
    legg('start', s.startSymElements, c[0]!, c[1]!, c[0]!)
    legg('slutt', s.endSymElements, c[c.length - 2]!, c[c.length - 1]!, c[c.length - 1]!)
    return ut
  }

  /**
   * En dobbeltlinje der en kant er slått av på noen stykker: linja selv tegnes
   * uten kanter, og hver kant for seg der den er på.
   */
  private kantstykker<O extends Skjermobjekt>(o: O, s: Filsymbol): O[] {
    const d = s.doubleLine
    if (!d || d.dblMode <= 0) return []
    const venstre = kantløp(o.coordinates, 'x')
    const høyre = kantløp(o.coordinates, 'y')
    if (!venstre && !høyre) return []
    const variant = (navn: string, endre: (k: LagetSymbol) => void) =>
      this.symbol(`dobbel|${navn}|${s.symNum}`, (symNum) => {
        const k: LagetSymbol = {
          ...(s as Record<string, unknown>),
          symNum,
          number: '',
          description: 'Skjerm',
          type: LINJE,
          status: 0,
          isHidden: () => false,
          colors: (s.colors as number[] | undefined) ?? [],
          doubleLine: { ...d },
        }
        endre(k)
        return k
      })
    const dbl = (k: LagetSymbol) => k.doubleLine as Dobbeltlinje
    /** Bare kantene: ingen hovedlinje, fyll, ramme eller symboler. */
    const bareKant = (k: LagetSymbol) => {
      k.lineWidth = 0
      k.mainLength = 0
      k.frWidth = 0
      dbl(k).dblFlags = 0
      for (const f of ['primSymElements', 'secSymElements', 'cornerSymElements', 'startSymElements', 'endSymElements']) {
        k[f] = []
      }
    }
    const ut: O[] = []
    const kantVenstre = variant('venstre', (k) => {
      bareKant(k)
      dbl(k).dblRightWidth = 0
    })
    const kantHøyre = variant('høyre', (k) => {
      bareKant(k)
      dbl(k).dblLeftWidth = 0
    })
    for (const løp of venstre ?? [o.coordinates]) {
      ut.push({ ...o, sym: kantVenstre.symNum, otp: LINJE, coordinates: løp })
    }
    for (const løp of høyre ?? [o.coordinates]) {
      ut.push({ ...o, sym: kantHøyre.symNum, otp: LINJE, coordinates: løp })
    }
    o.sym = variant('uten', (k) => {
      dbl(k).dblLeftWidth = 0
      dbl(k).dblRightWidth = 0
    }).symNum
    return ut
  }
}

/**
 * Bitene av linja der en kant er på (`x` venstre, `y` høyre), eller `null`
 * når den er på hele veien. Flagget står på punktet stykket begynner i.
 */
export function kantløp(coords: Koordinat[], side: 'x' | 'y'): Koordinat[][] | null {
  const ankre: number[] = []
  coords.forEach((c, i) => {
    if ((c.xFlags & KONTROLLPUNKT) === 0) ankre.push(i)
  })
  const av = (i: number) => ((side === 'x' ? coords[i]!.xFlags : coords[i]!.yFlags) & UTEN_KANT) !== 0
  if (!ankre.slice(0, -1).some(av)) return null
  const løp: Koordinat[][] = []
  let nå: Koordinat[] | null = null
  for (let j = 0; j + 1 < ankre.length; j++) {
    const a = ankre[j]!
    const b = ankre[j + 1]!
    if (av(a)) {
      nå = null
      continue
    }
    if (!nå) {
      nå = [coords[a]!]
      løp.push(nå)
    }
    for (let i = a + 1; i <= b; i++) nå.push(coords[i]!)
  }
  return løp
}

/**
 * Ringene i en flate som linjer: ytterkanten og hvert hull for seg, lukket
 * tilbake til der ringen begynte.
 */
export function flateringer(coords: Koordinat[]): Koordinat[][] {
  const ringer: Koordinat[][] = []
  let ring: Koordinat[] = []
  for (const c of coords) {
    if (ring.length > 0 && c.yFlags & HULLSTART) {
      ringer.push(ring)
      ring = []
    }
    ring.push(c)
  }
  if (ring.length > 0) ringer.push(ring)

  return ringer
    .filter((r) => r.length >= 2)
    .map((r) => {
      const første = r[0]!
      const siste = r[r.length - 1]!
      // Punktet som begynner et hull, er ikke et hullpunkt i en linje.
      const start = new TdPoly(
        første[0]!,
        første[1]!,
        første.xFlags & ~KONTROLLPUNKT,
        første.yFlags & ~HULLSTART,
      )
      const linje = [start, ...r.slice(1)]
      if (siste[0] !== første[0] || siste[1] !== første[1]) {
        linje.push(new TdPoly(første[0]!, første[1]!, 0, 0))
      }
      return linje
    })
}
