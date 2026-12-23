/**
 * Detaljen en post står på, ut fra postbeskrivelsen fra løpet: steg 3 i
 * «Legg postene på merkene» (lib/postforslag.ts).
 *
 * Forslaget fra sporet bommer gjerne noen meter: GPS-en henger etter, og
 * løperen stempler ved siden av detaljen. Når beskrivelsen fra løpet sier
 * hva posten står på (kolonne D), letes det i kartindeksen rundt forslaget og
 * merkene (der sporet var på stemplingstiden) etter stedene der kartet selv
 * ville foreslått den detaljen (`foreslaBeskrivelse`). Hvert sammenhengende
 * område med treff er én detalj, og posten står midt på den, slik en
 * løypelegger setter den: midt på steinen, kollen eller stupet
 * (`detaljensMidt`). Er detaljen ikke ett objekt i kartet (søkk, nese), går
 * posten fra det nærmeste treffet steg for steg dit kartet er sikrest.
 *
 * Detaljen velges etter avstanden, og der står beskrivelsen til hjelp:
 * kolonne G med retning («nordøstre fot», «sørsiden») sier hvilken side av
 * detaljen løperen var på, så detaljen ligger motsatt vei fra merket; kolonne
 * C («vestre») sier hvilken av flere like detaljer like ved. Står to like
 * detaljer fortsatt omtrent like godt, er det sporet som må avgjøre, og
 * posten blir stående. Ringen står om detaljen, ikke ved foten eller siden;
 * bare «del» («søndre del») flytter den litt den veien.
 *
 * Modulen er ren.
 */
import { detaljensMidt, foreslaBeskrivelse, type Kartindeks } from './kartgjenkjenning.ts'
import type { DescriptionEntry, Punkt } from './types.ts'

/** Hvor langt fra forslaget det letes, i meter i terrenget. */
export const SØKERADIUS_M = 35
/** Avstanden mellom punktene som prøves, i kartmillimeter. */
const STEG_MM = 0.25
/**
 * Påslaget for avstanden til forslaget (roligste punkt) når det også er merker:
 * merket er der løperen var på stemplingstiden, og går foran når de to peker på
 * hver sin like detalj (kartmillimeter).
 */
const FORSLAG_PÅSLAG_MM = 1.0
/** Største påslag for en detalj som ligger på feil side etter kolonne G (kartmillimeter). */
const SIDE_PÅSLAG_MM = 2.0
/** Hvor langt posten flyttes mot delen kolonne G nevner («søndre del»), i kartmillimeter. */
const DEL_SKYV_MM = 0.3
/** Like detaljer høyst så mye dårligere enn den beste er med når kolonne C velger (kartmillimeter). */
const C_SPENN_MM = 2.0
/** En annen detalj som er høyst så mye dårligere enn den beste, gjør valget usikkert (kartmillimeter). */
const TVIL_MM = 0.5

export interface Detaljvalg {
  /** Kartets målestokk (10 000 for 1:10 000), så søkeradien blir meter i terrenget. */
  målestokk: number
  /** Radien til postringen i kartmillimeter. */
  ringRadius?: number
}

interface Treff {
  i: number
  j: number
  x: number
  y: number
  /** Avstanden til nærmeste anker, med påslaget for forslaget. */
  avstand: number
  /** Ankeret avstanden er målt fra. */
  anker: Punkt
  poeng: number
}

interface Detalj {
  /** Der kartet er sikrest på detaljen. */
  topp: Treff
  /** Avstanden med påslaget for kolonne G. */
  kost: number
  /** Der posten settes: midt på detaljen. */
  plass: Punkt
}

const RETNING: Record<string, [number, number]> = {
  N: [0, 1],
  NE: [Math.SQRT1_2, Math.SQRT1_2],
  E: [1, 0],
  SE: [Math.SQRT1_2, -Math.SQRT1_2],
  S: [0, -1],
  SW: [-Math.SQRT1_2, -Math.SQRT1_2],
  W: [-1, 0],
  NW: [-Math.SQRT1_2, Math.SQRT1_2],
}

/** Retningen i en kode som «12.12NE» eller «0.1W», som enhetsvektor (y nordover), eller null. */
function retningI(ref: string | undefined): [number, number] | null {
  const m = ref?.match(/^\d{1,2}\.\d{1,2}([NSEW]{1,2})$/)
  return (m && RETNING[m[1]!]) ?? null
}

/**
 * Stedet posten trolig står på, nær ett av `ankere` (kartmillimeter: forslaget
 * fra sporet først, så merkene), når kartet har detaljen i kolonne D av
 * `beskrivelse`. `null` når ingen detalj passer, eller flere passer like godt.
 */
export function finnDetaljen(
  indeks: Kartindeks | undefined,
  ankere: readonly Punkt[],
  beskrivelse: readonly DescriptionEntry[],
  valg: Detaljvalg,
): Punkt | null {
  const d = beskrivelse.find((e) => e.box === 'D')?.ref
  const p = ankere[0]
  if (!indeks || !d || !p || !(valg.målestokk > 0)) return null
  const radius = (SØKERADIUS_M * 1000) / valg.målestokk
  const påslag = ankere.length > 1 ? FORSLAG_PÅSLAG_MM : 0

  // Treffene på et rutenett som står fast om det første ankeret.
  const treff = new Map<string, Treff>()
  const prøvd = new Set<string>()
  const n = Math.ceil(radius / STEG_MM)
  for (const a of ankere) {
    const i0 = Math.round((a.x - p.x) / STEG_MM)
    const j0 = Math.round((a.y - p.y) / STEG_MM)
    for (let i = i0 - n; i <= i0 + n; i++) {
      for (let j = j0 - n; j <= j0 + n; j++) {
        const nøkkel = `${i},${j}`
        if (prøvd.has(nøkkel)) continue
        const x = p.x + i * STEG_MM
        const y = p.y + j * STEG_MM
        let avstand = Infinity
        let anker = p
        ankere.forEach((b, k) => {
          const v = Math.hypot(x - b.x, y - b.y) + (k === 0 ? påslag : 0)
          if (v < avstand) {
            avstand = v
            anker = b
          }
        })
        if (avstand > radius + påslag) continue
        prøvd.add(nøkkel)
        let poeng = -Infinity
        for (const f of foreslaBeskrivelse(indeks, { x, y }, 3, { ringRadius: valg.ringRadius })) {
          if (f.entries.some((e) => e.box === 'D' && e.ref === d)) poeng = Math.max(poeng, f.poeng)
        }
        if (poeng > -Infinity) treff.set(nøkkel, { i, j, x, y, avstand, anker, poeng })
      }
    }
  }

  // Sammenhengende områder med treff: hvert er én detalj.
  const naboer = (t: Treff) => {
    const ut: Treff[] = []
    for (let di = -1; di <= 1; di++) {
      for (let dj = -1; dj <= 1; dj++) {
        const b = treff.get(`${t.i + di},${t.j + dj}`)
        if (b && b !== t) ut.push(b)
      }
    }
    return ut
  }
  const sett = new Set<Treff>()
  const detaljer: Detalj[] = []
  const side = retningI(beskrivelse.find((e) => e.box === 'G')?.ref)
  for (const t of treff.values()) {
    if (sett.has(t)) continue
    let nærmest = t
    const kø = [t]
    sett.add(t)
    while (kø.length > 0) {
      const a = kø.pop()!
      if (a.avstand < nærmest.avstand) nærmest = a
      for (const b of naboer(a)) {
        if (!sett.has(b)) {
          sett.add(b)
          kø.push(b)
        }
      }
    }
    // Fra det nærmeste treffet: steg for steg dit kartet er sikrere på beskrivelsen.
    let topp = nærmest
    for (;;) {
      let neste = topp
      for (const b of naboer(topp)) {
        if (b.poeng > neste.poeng || (b.poeng === neste.poeng && b.avstand < neste.avstand)) neste = b
      }
      if (neste === topp) break
      topp = neste
    }
    // Posten står midt på detaljen: midt på kollen, stupet, steinen. Er detaljen ikke
    // ett objekt i kartet (søkk, nese …), står den der kartet er sikrest. Kolonne G
    // med «del» (søndre del) flytter den litt mot den delen; «fot» og «side» gjør ikke
    // det, for løypeleggeren setter ringen om detaljen.
    let plass: Punkt = detaljensMidt(indeks, d, topp) ?? { x: topp.x, y: topp.y }
    const del = beskrivelse.find((e) => e.box === 'G')?.ref?.startsWith('12.3') ? side : null
    if (del) plass = { x: plass.x + del[0] * DEL_SKYV_MM, y: plass.y + del[1] * DEL_SKYV_MM }
    // Kolonne G: løperen var på den siden av detaljen, så merket ligger den veien fra toppen.
    let kost = nærmest.avstand
    if (side) {
      const dx = nærmest.anker.x - topp.x
      const dy = nærmest.anker.y - topp.y
      const l = Math.hypot(dx, dy)
      if (l > STEG_MM) kost += ((1 - (dx * side[0] + dy * side[1]) / l) / 2) * SIDE_PÅSLAG_MM
    }
    detaljer.push({ topp, kost, plass })
  }
  if (detaljer.length === 0) return null
  detaljer.sort((a, b) => a.kost - b.kost)

  // Kolonne C: den av de like detaljene like ved som ligger lengst den veien.
  const hvilken = retningI(beskrivelse.find((e) => e.box === 'C')?.ref)
  if (hvilken) {
    const mål = (x: Detalj) => x.plass.x * hvilken[0] + x.plass.y * hvilken[1]
    const med = detaljer.filter((x) => x.kost - detaljer[0]!.kost <= C_SPENN_MM)
    const lengst = med.reduce((a, b) => (mål(b) > mål(a) ? b : a))
    return lengst.plass
  }

  // En annen detalj av samme slag nesten like god: sporet må avgjøre.
  if (detaljer.length > 1 && detaljer[1]!.kost - detaljer[0]!.kost < TVIL_MM) return null
  return detaljer[0]!.plass
}
