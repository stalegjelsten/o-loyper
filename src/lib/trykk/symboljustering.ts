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

/** Endringen for ett symbol. */
export interface Symbolendring {
  /** Strekbredden på linja, i kartets millimeter. */
  strek?: number
  /** Lengden på taggene langs linja (som på et stup), i kartets millimeter. */
  tagg?: number
  /** Symbolet blandes med det som ligger under (multiply), framfor å dekke det. */
  overtrykk?: boolean
}

/** Endringene per symbolnummer, slik nummeret står i kartfila. */
export type Symboljustering = Record<string, Symbolendring>

/** Et symbol i kartet, slik panelet viser det. */
export interface Kartsymbol {
  nummer: string
  navn: string
  /** 1 punkt, 2 linje, 3 flate. */
  type: number
  /** Strekbredden på en linje, i millimeter. */
  strek?: number
  /** Lengden på taggene, når linja har tagger. */
  tagg?: number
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
    const strek = tall(x.strek, 0, 5)
    const tagg = tall(x.tagg, 0, 5)
    const ny: Symbolendring = {
      ...(strek !== undefined ? { strek } : {}),
      ...(tagg !== undefined ? { tagg } : {}),
      ...(x.overtrykk === true ? { overtrykk: true } : {}),
    }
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
  return symboler
    .filter((s) => s.type >= 1 && s.type <= 3 && !(s.status & 2))
    .map((s) => {
      const tagg = tagglengde(s)
      return {
        nummer: s.number,
        navn: s.description,
        type: s.type,
        ...(s.type === 2 ? { strek: (s.lineWidth ?? 0) / 100 } : {}),
        ...(tagg !== undefined ? { tagg } : {}),
      }
    })
    .sort((a, b) => a.nummer.localeCompare(b.nummer, 'nb', { numeric: true }))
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
    let ny: OcadSymbol = s
    if (s.type === 2 && e.strek !== undefined) ny = { ...ny, lineWidth: Math.round(e.strek * 100) }
    if (s.type === 2 && e.tagg !== undefined) {
      // Målt mot grunnlinja slik den blir, med en ny strekbredde.
      const bredde = ny.lineWidth ?? 0
      const nå = tagglengde({ ...s, lineWidth: bredde })
      if (nå && nå > 0) {
        const kopi: OcadSymbol = { ...ny }
        for (const n of langsLinja(s)) {
          ;(kopi as unknown as Record<string, unknown>)[n] = medTagger(s[n] as OcadElement[], e.tagg * 100, bredde, nå * 100)
        }
        ny = kopi
      }
    }
    if (e.overtrykk) {
      const egne = [...symbolfarger(s)].filter((c) => !blandes.has(c))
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
