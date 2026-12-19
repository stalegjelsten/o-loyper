/**
 * Symbolene i OCAD-kartet slik de skal se ut i utskriften.
 *
 * Kartnormene endrer seg raskere enn kartene tegnes om. Norges innspill til
 * ISOM 2030 foreslår blant annet kortere tagger på stup og skrenter, en
 * tynnere grunnlinje på skrent med tagger, og overtrykk på høydekurvene og
 * myrene, så det som ligger under, synes gjennom. Alt dette kan prøves på
 * papir uten å røre kartfila: symboldefinisjonene skrives om før kartet
 * tegnes (`medSymboljustering`), og resten av tegneren vet ikke om det.
 *
 * På samme måte kan målene redefineres som i symboleditoren i OCAD:
 * stiplingen langs en linje (strekene og mellomrommene, eller avstanden
 * mellom symbolene langs den), rammelinja, kantene og bredden på en
 * dobbeltlinje, skravuren og mønsteret i en flate, og størrelsen på et
 * punktsymbol. Selve tegningen av symbolet endres ikke her.
 *
 * Endringene står per symbolnummer slik det står i fila («201.0»), og er en
 * del av trykket (`Trykkvalg.symboler`), så de deles og lagres med
 * utskriftsinnstillingene. Mål er i kartets millimeter, som i symbolene selv —
 * ved normens målestokk er det millimeterne normen oppgir.
 *
 * Overtrykk er en egenskap ved fargen i en trykt PDF, ikke ved symbolet. Et
 * symbol med overtrykk tegnes derfor i en kopi av fargen sin, som blandes
 * (`Farge.blandes`, `/BM /Multiply` i PDF-en) og står rett over originalen i
 * fargerekkefølgen. Resten av kartet i samme farge dekker som før.
 */
import type { OcadKoordinat } from '../kartsymboler'
import type { OcadElement, OcadSymbol } from './ocadTegner'
import { medTegning, rensTegning, symboldeler, type Symboltegning } from './symboltegning'

/** Endringen for ett symbol. Mål i kartets millimeter, vinkler i grader. */
export interface Symbolendring {
  /** Strekbredden på linja, i kartets millimeter. */
  strek?: number
  /** Lengden på taggene langs linja (som på et stup), i kartets millimeter. */
  tagg?: number
  /** Symbolet blandes med det som ligger under (multiply), framfor å dekke det. */
  overtrykk?: boolean
  /**
   * Taggene på innsiden av en sving står vinkelrett på hovedretningen til
   * linja, ikke på stykket de står på, så de ikke møtes; på utsiden (rundt
   * en knaus) stråler de ut som før (`hovedretning` i bane.ts).
   */
  taggerEtterHovedretning?: boolean

  // Stiplingen langs linja (OCADs A–E, se strekmonster.ts).
  /** A: hovedstreken, eller avstanden mellom symbolene langs linja. */
  hoved?: number
  /** B: streken i hver ende. */
  ende?: number
  /** C: mellomrommet mellom strekene. */
  mellomrom?: number
  /** D: mellomrommet midt i hovedstreken. */
  sekundært?: number
  /** E: mellomrommet midt i endestreken. */
  endemellomrom?: number

  /** Rammelinja under linja (som kanten på en vei). */
  ramme?: number

  // Dobbeltlinja (veier, bekker med to kanter).
  /** Bredden mellom kantene. */
  dobbelBredde?: number
  /** Strekbredden på begge kantene. */
  dobbelKant?: number
  /** Strekene i en stiplet dobbeltlinje. */
  dobbelStrek?: number
  /** Mellomrommene i en stiplet dobbeltlinje. */
  dobbelMellomrom?: number

  // Skravuren i en flate.
  /** Avstanden mellom skravurstrekene. */
  skravurAvstand?: number
  /** Strekbredden på skravuren. */
  skravurStrek?: number
  /** Vinkelen på skravuren, i grader. En kryssende skravur dreies like mye. */
  skravurVinkel?: number

  // Mønsteret i en flate (prikker, symboler i et rutenett).
  /** Avstanden mellom mønstersymbolene på tvers. */
  mønsterBredde?: number
  /** Avstanden mellom radene i mønsteret. */
  mønsterHøyde?: number

  /** Størrelsen på et punktsymbol, i prosent av kartfilas. */
  størrelse?: number

  /** Elementene tegnet på nytt i symboltegneren, i stedet for filas (`symboltegning.ts`). */
  tegning?: Symboltegning
}

/** Målene i `Symbolendring` som er millimeter, og som forstørres med kartets symboler. */
export const MM_MÅL = [
  'strek',
  'tagg',
  'hoved',
  'ende',
  'mellomrom',
  'sekundært',
  'endemellomrom',
  'ramme',
  'dobbelBredde',
  'dobbelKant',
  'dobbelStrek',
  'dobbelMellomrom',
  'skravurAvstand',
  'skravurStrek',
  'mønsterBredde',
  'mønsterHøyde',
] as const satisfies readonly (keyof Symbolendring)[]
export type MmMål = (typeof MM_MÅL)[number]

/** Endringene per symbolnummer, slik nummeret står i kartfila. */
export type Symboljustering = Record<string, Symbolendring>

/** Et symbol i kartet, slik panelet viser det: målene kartfila har, i millimeter. */
export interface Kartsymbol {
  nummer: string
  navn: string
  /** 1 punkt, 2 linje, 3 flate. */
  type: number
  /** Strekbredden på en linje, i millimeter. */
  strek?: number
  /** Lengden på taggene, når linja har tagger. */
  tagg?: number
  /** Stiplingen, når linja har streker eller symboler langs seg. */
  stipling?: { hoved: number; ende: number; mellomrom: number; sekundært: number; endemellomrom: number }
  /** Rammelinja, når linja har en. */
  ramme?: number
  /** Dobbeltlinja, når linja har en; `strek` og `mellomrom` når den er stiplet. */
  dobbel?: { bredde: number; kant: number; strek?: number; mellomrom?: number }
  /** Skravuren i en flate. */
  skravur?: { avstand: number; strek: number; vinkel: number }
  /** Mønsteret i en flate. */
  mønster?: { bredde: number; høyde: number }
  /** Delene med elementer som kan tegnes på nytt, slik fila har dem. */
  deler?: Symboltegning
}

/** Fargenummeret til kopien av en farge med overtrykk. */
export const OVERTRYKK_FRA = 1_000_000
export const overtrykksfarge = (farge: number) => OVERTRYKK_FRA + farge

const tall = (v: unknown, min: number, maks: number): number | undefined =>
  typeof v === 'number' && Number.isFinite(v) && v >= min && v <= maks ? Math.round(v * 1000) / 1000 : undefined

/** Justeringen uten det som ikke gjør noe, eller `undefined` når ingenting er endret. */
export function rensSymboljustering(v: unknown): Symboljustering | undefined {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return undefined
  const ut: Symboljustering = {}
  for (const [nr, e] of Object.entries(v as Record<string, unknown>)) {
    if (!nr || !e || typeof e !== 'object') continue
    const x = e as Record<string, unknown>
    const ny: Symbolendring = {}
    for (const n of MM_MÅL) {
      const t = tall(x[n], 0, 20)
      if (t !== undefined) ny[n] = t
    }
    const vinkel = tall(x.skravurVinkel, -360, 360)
    if (vinkel !== undefined) ny.skravurVinkel = vinkel
    const størrelse = tall(x.størrelse, 10, 500)
    if (størrelse !== undefined) ny.størrelse = størrelse
    if (x.overtrykk === true) ny.overtrykk = true
    if (x.taggerEtterHovedretning === true) ny.taggerEtterHovedretning = true
    const tegning = rensTegning(x.tegning)
    if (tegning) ny.tegning = tegning
    if (Object.keys(ny).length > 0) ut[nr] = ny
  }
  return Object.keys(ut).length > 0 ? ut : undefined
}

// --- Taggene ---------------------------------------------------------------------

/** Elementene langs en linje som kan være tagger. */
const langsLinja = (s: OcadSymbol): (keyof OcadSymbol)[] =>
  (['primSymElements', 'secSymElements', 'cornerSymElements', 'startSymElements', 'endSymElements'] as const).filter(
    (n) => (s[n] as OcadElement[] | undefined)?.length,
  )

/**
 * En tagg er en strek i et symbol langs linja som går på tvers av den: i
 * symbolet er x framover langs linja, så taggen går langs y. Lengden er det
 * streken går på tvers, i hundredels millimeter.
 */
function taggspenn(e: OcadElement): number {
  if (e.type !== 1 || e.coords.length < 2) return 0
  let minX = Infinity, maksX = -Infinity, minY = Infinity, maksY = -Infinity
  for (const c of e.coords) {
    minX = Math.min(minX, c[0]!)
    maksX = Math.max(maksX, c[0]!)
    minY = Math.min(minY, c[1]!)
    maksY = Math.max(maksY, c[1]!)
  }
  const dy = maksY - minY
  return dy > maksX - minX ? dy : 0
}

/** Enden av taggen nærmest linja: avstanden fra midten av linja, med fortegn. */
function indreEnde(e: OcadElement): number {
  let indre = e.coords[0]![1]!
  for (const c of e.coords) if (Math.abs(c[1]!) < Math.abs(indre)) indre = c[1]!
  return indre
}

/**
 * Den delen av taggen som ligger inne i grunnlinja, i hundredels millimeter.
 * Taggene i et OCAD-symbol begynner gjerne midt i linja; normens mål er
 * lengden utenfor den.
 */
const iLinja = (e: OcadElement, linjebredde: number) => Math.max(0, linjebredde / 2 - Math.abs(indreEnde(e)))

/**
 * Den lengste taggen i symbolet, målt fra kanten av grunnlinja, i
 * millimeter, eller `undefined` uten tagger.
 */
export function tagglengde(s: OcadSymbol): number | undefined {
  if (s.type !== 2) return undefined
  let lengst = 0
  for (const n of langsLinja(s)) {
    for (const e of s[n] as OcadElement[]) {
      const spenn = taggspenn(e)
      if (spenn > 0) lengst = Math.max(lengst, spenn - iLinja(e, s.lineWidth ?? 0))
    }
  }
  return lengst > 0 ? lengst / 100 : undefined
}

const medKoordinat = (c: OcadKoordinat, y: number): OcadKoordinat => {
  const ny = [c[0]!, y, ...c.slice(2)] as OcadKoordinat
  if (c.xFlags !== undefined) ny.xFlags = c.xFlags
  if (c.yFlags !== undefined) ny.yFlags = c.yFlags
  return ny
}

/**
 * Taggene med den lengste `lengde` (hundredels mm) utenfor en grunnlinje så
 * bred, og de andre kortet like mye inn. Enden nærmest linja står fast, så
 * taggen fortsatt henger i grunnlinja.
 */
function medTagger(elementer: OcadElement[], lengde: number, linjebredde: number, nå: number): OcadElement[] {
  const faktor = nå > 0 ? lengde / nå : 1
  return elementer.map((e) => {
    const spenn = taggspenn(e)
    if (spenn <= 0) return e
    const inne = iLinja(e, linjebredde)
    const ny = Math.max(0, (spenn - iLinja(e, linjebredde)) * faktor) + inne
    const indre = indreEnde(e)
    return { ...e, coords: e.coords.map((c) => medKoordinat(c, indre + ((c[1]! - indre) * ny) / spenn)) }
  })
}

// --- Symbolene i kartet ----------------------------------------------------------

/** Symbolene panelet kan endre: linjer, flater og punkter, i nummerrekkefølge. */
export function kartsymboler(symboler: readonly OcadSymbol[]): Kartsymbol[] {
  const mm = (v: number | undefined) => (v ?? 0) / 100
  return symboler
    .filter((s) => s.type >= 1 && s.type <= 3 && !(s.status & 2))
    .map((s) => {
      const ut: Kartsymbol = { nummer: s.number, navn: s.description, type: s.type }
      if (s.type === 2) {
        ut.strek = mm(s.lineWidth)
        const tagg = tagglengde(s)
        if (tagg !== undefined) ut.tagg = tagg
        if (mm(s.mainLength) > 0) {
          ut.stipling = {
            hoved: mm(s.mainLength),
            ende: mm(s.endLength),
            mellomrom: mm(s.mainGap),
            sekundært: mm(s.secGap),
            endemellomrom: mm(s.endGap),
          }
        }
        if (mm(s.frWidth) > 0) ut.ramme = mm(s.frWidth)
        const d = s.doubleLine
        if (d && d.dblMode > 0) {
          ut.dobbel = {
            bredde: mm(d.dblWidth),
            kant: Math.max(mm(d.dblLeftWidth), mm(d.dblRightWidth)),
            ...(d.dblMode >= 2 && mm(d.dblLength) > 0 ? { strek: mm(d.dblLength), mellomrom: mm(d.dblGap) } : {}),
          }
        }
      }
      const deler = symboldeler(s)
      if (Object.keys(deler).length > 0) ut.deler = deler
      if (s.type === 3) {
        if ((s.hatchMode ?? 0) > 0) {
          ut.skravur = { avstand: mm(s.hatchDist), strek: mm(s.hatchLineWidth), vinkel: (s.hatchAngle1 ?? 0) / 10 }
        }
        if ((s.structMode ?? 0) > 0 && (s.elements?.length ?? 0) > 0) {
          ut.mønster = { bredde: mm(s.structWidth), høyde: mm(s.structHeight) }
        }
      }
      return ut
    })
    .sort((a, b) => a.nummer.localeCompare(b.nummer, 'nb', { numeric: true }))
}

/** Elementene forstørret om symbolets midtpunkt. */
function forstørret(elementer: OcadElement[], f: number): OcadElement[] {
  return elementer.map((e) => ({
    ...e,
    lineWidth: Math.round(e.lineWidth * f),
    diameter: Math.round(e.diameter * f),
    coords: e.coords.map((c) => {
      const ny = [c[0]! * f, c[1]! * f, ...c.slice(2)] as OcadKoordinat
      if (c.xFlags !== undefined) ny.xFlags = c.xFlags
      if (c.yFlags !== undefined) ny.yFlags = c.yFlags
      return ny
    }),
  }))
}

/**
 * Målene i endringen lagt på symbolet: stiplingen, rammelinja, dobbeltlinja,
 * skravuren, mønsteret og størrelsen. Det som ikke passer symbolet, hoppes over.
 */
function medMål(s: OcadSymbol, e: Symbolendring): OcadSymbol {
  const h = (v: number) => Math.round(v * 100)
  let ny: OcadSymbol = s
  const sett = (felt: Partial<OcadSymbol>) => (ny = { ...ny, ...felt })
  if (s.type === 2) {
    if (e.hoved !== undefined) sett({ mainLength: h(e.hoved) })
    if (e.ende !== undefined) sett({ endLength: h(e.ende) })
    if (e.mellomrom !== undefined) sett({ mainGap: h(e.mellomrom) })
    if (e.sekundært !== undefined) sett({ secGap: h(e.sekundært) })
    if (e.endemellomrom !== undefined) sett({ endGap: h(e.endemellomrom) })
    if (e.ramme !== undefined && (s.frWidth ?? 0) > 0) sett({ frWidth: h(e.ramme) })
    const d = s.doubleLine
    if (d && d.dblMode > 0) {
      const dbl = { ...d }
      if (e.dobbelBredde !== undefined) dbl.dblWidth = h(e.dobbelBredde)
      if (e.dobbelKant !== undefined) {
        if (dbl.dblLeftWidth > 0) dbl.dblLeftWidth = h(e.dobbelKant)
        if (dbl.dblRightWidth > 0) dbl.dblRightWidth = h(e.dobbelKant)
      }
      if (e.dobbelStrek !== undefined) dbl.dblLength = h(e.dobbelStrek)
      if (e.dobbelMellomrom !== undefined) dbl.dblGap = h(e.dobbelMellomrom)
      sett({ doubleLine: dbl })
    }
  }
  if (s.type === 3) {
    if ((s.hatchMode ?? 0) > 0) {
      if (e.skravurAvstand !== undefined) sett({ hatchDist: h(e.skravurAvstand) })
      if (e.skravurStrek !== undefined) sett({ hatchLineWidth: h(e.skravurStrek) })
      if (e.skravurVinkel !== undefined) {
        const før = s.hatchAngle1 ?? 0
        const nå = Math.round(e.skravurVinkel * 10)
        sett({ hatchAngle1: nå, hatchAngle2: (s.hatchAngle2 ?? 0) + nå - før })
      }
    }
    if ((s.structMode ?? 0) > 0) {
      if (e.mønsterBredde !== undefined) sett({ structWidth: h(e.mønsterBredde) })
      if (e.mønsterHøyde !== undefined) sett({ structHeight: h(e.mønsterHøyde) })
    }
  }
  if (s.type === 1 && e.størrelse !== undefined && e.størrelse !== 100 && s.elements) {
    sett({ elements: forstørret(s.elements, e.størrelse / 100) })
  }
  return ny
}

/** Fargene symbolet tegnes med. */
function symbolfarger(s: OcadSymbol): Set<number> {
  const ut = new Set<number>()
  const legg = (c: number | undefined) => c !== undefined && c >= 0 && ut.add(c)
  for (const e of s.elements ?? []) legg(e.color)
  for (const n of langsLinja(s)) for (const e of s[n] as OcadElement[]) legg(e.color)
  if ((s.lineWidth ?? 0) > 0) legg(s.lineColor)
  if ((s.frWidth ?? 0) > 0) legg(s.frColor)
  if (s.doubleLine && s.doubleLine.dblMode > 0) {
    const d = s.doubleLine
    if (d.dblFlags & 1) legg(d.dblFillColor)
    if (d.dblLeftWidth > 0) legg(d.dblLeftColor)
    if (d.dblRightWidth > 0) legg(d.dblRightColor)
  }
  if (s.type === 3) {
    if (s.fillOn) legg(s.fillColor)
    if ((s.hatchMode ?? 0) > 0) legg(s.hatchColor)
  }
  return ut
}

/** Symbolet tegnet i overtrykkskopiene av fargene sine (eller i andre farger). */
export function iKopiene(s: OcadSymbol, kopi: (c: number) => number): OcadSymbol {
  const k = (c: number | undefined) => (c === undefined || c < 0 ? c : kopi(c))
  const el = (l: OcadElement[] | undefined) => l?.map((e) => ({ ...e, color: k(e.color)! }))
  const ut: OcadSymbol = { ...s }
  if (s.elements) ut.elements = el(s.elements)
  for (const n of langsLinja(s)) (ut as unknown as Record<string, unknown>)[n] = el(s[n] as OcadElement[])
  if (s.lineColor !== undefined) ut.lineColor = k(s.lineColor)
  if (s.frColor !== undefined) ut.frColor = k(s.frColor)
  if (s.fillColor !== undefined) ut.fillColor = k(s.fillColor)
  if (s.hatchColor !== undefined) ut.hatchColor = k(s.hatchColor)
  if (s.fontColor !== undefined) ut.fontColor = k(s.fontColor)
  if (s.doubleLine) {
    ut.doubleLine = {
      ...s.doubleLine,
      dblFillColor: k(s.doubleLine.dblFillColor)!,
      dblLeftColor: k(s.doubleLine.dblLeftColor)!,
      dblRightColor: k(s.doubleLine.dblRightColor)!,
    }
  }
  return ut
}

/**
 * Symbolene med endringene lagt på, og fargene som trenger en kopi med
 * overtrykk. `blandes` er fargene som alt har overtrykk i fargetabellen: et
 * symbol i dem tegnes i fargen selv, uten kopi.
 */
export function medSymboljustering(
  symboler: readonly OcadSymbol[],
  justering: Symboljustering | undefined,
  blandes: ReadonlySet<number> = new Set(),
): { symboler: OcadSymbol[]; kopier: Set<number> } {
  const kopier = new Set<number>()
  if (!justering || Object.keys(justering).length === 0) return { symboler: [...symboler], kopier }
  const ut = symboler.map((s) => {
    const e = justering[s.number]
    if (!e) return s
    // Først tegningen, så målene (størrelsen forstørrer den nye tegningen).
    let ny: OcadSymbol = medMål(medTegning(s, e.tegning), e)
    if (s.type === 2 && e.strek !== undefined) ny = { ...ny, lineWidth: Math.round(e.strek * 100) }
    if (s.type === 2 && e.tagg !== undefined) {
      // Målt mot grunnlinja slik den blir, med en ny strekbredde.
      const bredde = ny.lineWidth ?? 0
      const nå = tagglengde(ny)
      if (nå && nå > 0) {
        const kopi: OcadSymbol = { ...ny }
        for (const n of langsLinja(ny)) {
          ;(kopi as unknown as Record<string, unknown>)[n] = medTagger(ny[n] as OcadElement[], e.tagg * 100, bredde, nå * 100)
        }
        ny = kopi
      }
    }
    if (s.type === 2 && e.taggerEtterHovedretning) ny = { ...ny, etterHovedretning: true }
    if (e.overtrykk) {
      const egne = [...symbolfarger(ny)].filter((c) => !blandes.has(c))
      if (egne.length > 0) {
        for (const c of egne) kopier.add(c)
        const sett = new Set(egne)
        ny = iKopiene(ny, (c) => (sett.has(c) ? overtrykksfarge(c) : c))
      }
    }
    return ny
  })
  return { symboler: ut, kopier }
}

// --- Forslaget til ISOM 2030 -----------------------------------------------------

const hel = (nummer: string) => Number.parseInt(nummer, 10)

/** Høydekurver, tellekurver og hjelpekurver. */
export const erHøydekurve = (s: Kartsymbol) =>
  s.type === 2 &&
  (/(høyde|telle|hjelpe|form)kurve|^kurve|contour|form ?line|formlinje|höjdkurva|stödkurva|hjälpkurva/i.test(s.navn) ||
    (hel(s.nummer) >= 101 && hel(s.nummer) <= 103 && !/skrent|bank|grøft|wall|mur/i.test(s.navn)))

/** Myrer av alle slag, som linjer og flater. */
export const erMyr = (s: Kartsymbol) =>
  (s.type === 2 || s.type === 3) &&
  (/myr|marsh|sank|kärr|våtmark/i.test(s.navn) || (/^30[789]$|^310$/.test(String(hel(s.nummer))) && !s.navn))

/** Stup og skrenter, med eller uten tagger. */
const erStupEllerSkrent = (s: Kartsymbol) =>
  s.type === 2 &&
  (hel(s.nummer) === 201 ||
    hel(s.nummer) === 202 ||
    (/stup|skrent|cliff|rock face|brant|bergvägg|klippe/i.test(s.navn) &&
      !/jord|earth|bank|vall/i.test(s.navn) &&
      !(hel(s.nummer) < 200 || hel(s.nummer) >= 300)))

const erStup = (s: Kartsymbol) =>
  /stup|impassable|upasserbar|oframkomlig|uncrossable/i.test(s.navn) || hel(s.nummer) === 201

/** Det Norges innspill til ISOM 2030 foreslår, i millimeter ved 1:15 000. */
export const ISOM2030_NORGE = {
  /** Den korteste taggen på stup og skrenter. */
  tagg: 0.33,
  /** Grunnlinja på skrent (202) med tagger. */
  skrentMedTagger: 0.18,
}

/**
 * Endringene forslaget gir for symbolene i dette kartet: kortere tagger på
 * stup og skrenter (bare der de er lengre), tynnere grunnlinje på skrent med
 * tagger, og overtrykk på høydekurver og myr. Målene skaleres med `skala`,
 * forholdet mellom kartets symboler og normens (1,5 for et kart som er
 * forstørret til 1:10 000).
 */
export function isom2030Norge(symboler: readonly Kartsymbol[], skala = 1): Symboljustering {
  const ut: Symboljustering = {}
  const mm = (v: number) => Math.round(v * skala * 1000) / 1000
  for (const s of symboler) {
    const e: Symbolendring = {}
    if (erHøydekurve(s) || erMyr(s)) e.overtrykk = true
    if (erStupEllerSkrent(s) && s.tagg !== undefined) {
      if (s.tagg > mm(ISOM2030_NORGE.tagg) + 1e-9) e.tagg = mm(ISOM2030_NORGE.tagg)
      if (!erStup(s) && hel(s.nummer) !== 203 && s.strek !== undefined && s.strek > mm(ISOM2030_NORGE.skrentMedTagger) + 1e-9) {
        e.strek = mm(ISOM2030_NORGE.skrentMedTagger)
      }
    }
    if (Object.keys(e).length > 0) ut[s.nummer] = e
  }
  return ut
}

/**
 * Hvor mye kartets symboler er forstørret i forhold til normen, lest av den
 * vanlige høydekurven (0,14 mm i ISOM), som i lib/minstemal.ts.
 */
export function symbolskala(symboler: readonly Kartsymbol[]): number {
  const kurve = symboler.find(
    (s) => erHøydekurve(s) && !/telle|index|hjelpe|form|stöd|hjälp/i.test(s.navn) && (s.strek ?? 0) > 0,
  )
  if (!kurve) return 1
  const r = kurve.strek! / 0.14
  // Bare de vanlige forstørrelsene; et kart med egne strekbredder får normens mål.
  return Math.abs(r - 1.5) < 0.15 ? 1.5 : 1
}
