/**
 * Veivalgene på et strekk: de appen foreslår ut fra kartet, og veien gjennom
 * punktene løypeleggeren har satt. De søkes i de samme rutene av hindre som
 * korteste lovlige vei (hinderkart.ts), men med underlaget: løperne velger
 * asfalt før sti, sti før gress og gress før skog (lopesok.ts). Lengdene er
 * ekte meter langs veien.
 *
 * **Forslagene.** Kartet utforskes fra begge postene, så hver rute vet hva den
 * beste veien gjennom den koster. En rute der veien fra den ene posten fortsetter
 * rett inn i veien til den andre, ligger på en vei som ikke kan bli bedre uten å
 * gå på en annen side av noe. De beste av dem, som skiller seg fra hverandre, er
 * forslagene. Det løypeleggeren er ute etter, er valget løperen må ta ut fra
 * posten, så de som skiller lag tidlig, velges først. En vei som er den samme et
 * stykke ut i strekket, er bare med når resten av den er helt ulik og omtrent
 * like god (`erEgetValg`).
 *
 * **Veien gjennom et punkt** (`finnVeiGjennom`) er det løypeleggeren tegner: et
 * trykk i smuget er nok, og veien strammes rundt hjørnene etterpå. Den holder seg
 * på den sida av hindrene punktet sier, så det er den samme veien når en post
 * flyttes. Forslagene har et slikt punkt, de også.
 *
 * Modulen er ren og kjøres i veivalgsarbeideren (veivalg.worker.ts).
 */
import {
  boksRundt,
  ellipseboks,
  henterNett,
  klippBoks,
  nettgrenser,
  rommer,
  standplass,
  veipunkter,
  type Hinderkart,
  type Lovligvei,
  type Løpenett,
  type Løypehindre,
  type Netthenter,
  type Veiende,
} from './hinderkart'
import { banelengde } from './legs'
import { rettUt, stramGjennom, søkFra, veikost, veiTil, type Løpefelt } from './lopesok'
import { midtAvRute } from './rutesok'
import { avstandTilBane, prøver } from './veilikhet'
import type { Boks, Punkt } from './types'

export interface Veiforslag extends Lovligvei {
  /** Punktet som holder veien på riktig side av hindrene når den regnes på nytt. */
  via: Punkt[]
}

/** Så mye lengre og tyngre enn den beste et forslag kan være: mer enn det velger ingen. */
const DÅRLIGST = 1.15
const DÅRLIGST_TILLEGG_M = 8
/**
 * Hva som skal til for at en vei er et eget valg ved siden av en annen: så stor
 * del av den går et annet sted, og så mye dårligere kan den være, som andel av
 * det stykket som er ulikt. Skiller de lag i den første tredelen, er det et valg
 * løperen tar ut fra posten. Gjør de det senere, er det bare en variant, med
 * mindre den er helt ulik resten av veien og omtrent like god.
 */
const TIDLIG = 1 / 3
const EGET_VALG = {
  tidlig: { andel: 0.2, omvei: 0.35 },
  sent: { andel: 0.45, omvei: 0.1 },
}
/** Så mange veier ses det på før letingen gir seg. */
const MAKS_SETT = 400
/** Så langt et punkt kan gi etter når veien strammes, i meter. */
export const SLAKK_M = 10

/** Så langt fra punktet løypeleggeren satte, veien kan gå når punktet er på et hinder. */
const VIAPLASS_MM = 3

const rundet = (p: Punkt): Punkt => ({ x: Math.round(p.x * 100) / 100, y: Math.round(p.y * 100) / 100 })

/** En vei som er sett på, med det som trengs for å sammenligne den. */
interface Kandidat {
  bane: Punkt[]
  kost: number
}

/** Veivalgene appen foreslår på et strekk, det korteste først. Tom når det ikke finnes noen lovlig vei. */
export function finnVeiforslag(
  kart: Hinderkart,
  fra: Veiende,
  til: Veiende,
  løype: Løypehindre,
  meterPerMm: number,
  antall = 4,
  hentNett: Netthenter = henterNett(),
): Veiforslag[] {
  const slakk = SLAKK_M / meterPerMm
  const best = løpevei(kart, fra, [], til, løype, slakk, hentNett)
  if (!best) return []
  const a = fra.punkt
  const b = til.punkt
  const alene = [{ punkter: best.punkter, mm: best.mm, via: [] }]
  if (best.mm < 0.01) return alene
  const maksMm = best.kost * DÅRLIGST + DÅRLIGST_TILLEGG_M / meterPerMm
  const maksLengde = best.mm * DÅRLIGST + DÅRLIGST_TILLEGG_M / meterPerMm
  const { ytterst, medPapiret } = nettgrenser(kart, [a, b])
  const nett = hentNett(kart, klippBoks(ellipseboks(a, b, maksMm), ytterst), løype, medPapiret)
  const s = standplass(nett, a, fra.side)
  const t = standplass(nett, b, til.side)
  if (s < 0 || t < 0 || s === t) return alene
  const maks = maksMm / nett.rute
  const fraA = søkFra(nett, s, t, maks)
  const fraB = søkFra(nett, t, s, maks)

  /** Så langt fra hverandre to veier må gå for ikke å være på samme sted: omtrent bredden av et hus. */
  const avstand = Math.min(15, Math.max(8, best.mm * meterPerMm * 0.06)) / meterPerMm
  const valgt: (Kandidat & { ruter: number[]; sum: number })[] = []
  const nær = new Uint8Array(nett.stengt.length)
  const ta = (k: Kandidat, ruter: number[], sum: number) => {
    valgt.push({ ...k, ruter, sum })
    // Det som ligger inntil en vei som er valgt, er ikke en annen vei.
    merkRundt(nett, nær, ruter, avstand / nett.rute)
  }
  ta({ bane: [a, ...best.punkter, b], kost: best.kost }, veiTil(fraA, t), fraA.g[t]!)

  const kandidater = strammeRuter(nett, fraA, fraB, maks)
  for (const når of ['tidlig', 'sent'] as const) {
    const sett = new Uint8Array(nett.stengt.length)
    let antallSett = 0
    for (const v of kandidater) {
      if (valgt.length >= antall || antallSett >= MAKS_SETT) break
      if (nær[v] || sett[v]) continue
      antallSett++
      const [inn, ut] = [veiTil(fraA, v), veiTil(fraB, v).reverse()]
      const ruter = [...inn, ...ut.slice(1)]
      merkRundt(nett, sett, ruter, 2)
      const sum = fraA.g[v]! + fraB.g[v]!
      const rå = { bane: [a, ...ruter.filter((_, i) => i % 6 === 3).map((i) => midtAvRute(nett, i)), b], kost: sum * nett.rute }
      if (!erEgetValg(rå, valgt, avstand, når)) continue
      const stramt = stramGjennom(nett, [...rettUt(nett, inn), ...rettUt(nett, ut).slice(1)])
      const vei = { bane: [a, ...veipunkter(nett, stramt, a, b).punkter, b], kost: veikost(nett, stramt) * nett.rute }
      if (vei.kost > maksMm || banelengde(vei.bane) > maksLengde || !erEgetValg(vei, valgt, avstand, når)) continue
      ta(vei, ruter, sum)
    }
  }
  if (valgt.length === 1) return alene
  return valgt
    .map((v): Veiforslag => {
      const andre = valgt.filter((w) => w !== v).map((w) => w.bane)
      const via = [holdepunkt(nett, fraA, fraB, v, andre)]
      // Det som vises, er det samme som når veien regnes på nytt senere.
      const vei = finnVeiGjennom(kart, fra, via, til, løype, slakk, hentNett)
      return vei ? { ...vei, via } : { punkter: v.bane.slice(1, -1).map(rundet), mm: banelengde(v.bane), via }
    })
    .sort((p, q) => p.mm - q.mm)
}

/** Merker rutene innenfor `radius` ruter fra veien. */
function merkRundt(nett: Løpenett, lag: Uint8Array, vei: readonly number[], radius: number): void {
  const { bredde, høyde } = nett
  const r = Math.floor(radius)
  // Skivene overlapper, så det holder med en for hver halve radius.
  const steg = Math.max(1, Math.floor(r / 2))
  for (let k = 0; k < vei.length; k = k === vei.length - 1 ? k + 1 : Math.min(vei.length - 1, k + steg)) {
    const cx = vei[k]! % bredde
    const cy = Math.floor(vei[k]! / bredde)
    for (let dy = -r; dy <= r; dy++) {
      const y = cy + dy
      if (y < 0 || y >= høyde) continue
      const w = Math.floor(Math.sqrt(r * r - dy * dy))
      lag.fill(1, y * bredde + Math.max(0, cx - w), y * bredde + Math.min(bredde - 1, cx + w) + 1)
    }
  }
}

/**
 * Om veien er et annet valg enn alle som er valgt. Med `tidlig` må den skille lag
 * med hver av dem tidlig i strekket; med `sent` holder det at den er helt ulik
 * etterpå.
 */
function erEgetValg(vei: Kandidat, valgt: readonly Kandidat[], avstand: number, når: 'tidlig' | 'sent'): boolean {
  const punkter = prøver(vei.bane, Math.max(0.3, avstand / 3))
  return valgt.every((v) => {
    const utenom = punkter.map((p) => avstandTilBane(v.bane, p) > avstand)
    const ulik = utenom.filter(Boolean).length / punkter.length
    if (ulik === 0) return false
    const tidlig = utenom.indexOf(true) <= TIDLIG * punkter.length
    if (når === 'tidlig' && !tidlig) return false
    const { andel, omvei } = EGET_VALG[tidlig ? 'tidlig' : 'sent']
    return ulik >= andel && Math.abs(vei.kost - v.kost) <= omvei * ulik * vei.kost
  })
}

/** Så langt til hver side retningen gjennom en rute måles, i ruter langs veien. */
const RETNINGSLENGDE = 10

/** Rutene der veien fra den ene posten går rett videre til den andre, den beste først. */
function strammeRuter(nett: Løpenett, fraA: Løpefelt, fraB: Løpefelt, maks: number): number[] {
  const { bredde, høyde } = nett
  const tilbake = (felt: Løpefelt, i: number) => {
    for (let k = 0; k < RETNINGSLENGDE; k++) i = felt.forelder[i]!
    return i
  }
  const ut: { v: number; sum: number }[] = []
  // Annenhver rute er nok: ingen passasje er smalere enn det.
  for (let y = 0; y < høyde; y += 2) {
    for (let x = 0; x < bredde; x += 2) {
      const v = y * bredde + x
      if (!fraA.ferdig[v] || !fraB.ferdig[v]) continue
      const sum = fraA.g[v]! + fraB.g[v]!
      if (sum > maks) continue
      const p = tilbake(fraA, v)
      const q = tilbake(fraB, v)
      const [ax, ay] = [x - (p % bredde), y - Math.floor(p / bredde)]
      const [bx, by] = [(q % bredde) - x, Math.floor(q / bredde) - y]
      const l = Math.hypot(ax, ay) * Math.hypot(bx, by)
      if (l > 0 && (ax * bx + ay * by) / l < 0.9) continue
      ut.push({ v, sum })
    }
  }
  return ut.sort((p, q) => p.sum - q.sum).map((k) => k.v)
}

/**
 * Punktet på veien som er lengst fra de andre: der er det tydeligst hvilken vei
 * det er. Det må ligge der den beste veien gjennom punktet er nettopp denne,
 * ellers ble det en annen når den regnes på nytt.
 */
function holdepunkt(
  nett: Løpenett,
  fraA: Løpefelt,
  fraB: Løpefelt,
  vei: { ruter: readonly number[]; sum: number },
  andre: readonly Punkt[][],
): Punkt {
  let best = { p: midtAvRute(nett, vei.ruter[Math.floor(vei.ruter.length / 2)]!), avstand: -1 }
  for (let k = 0; k < vei.ruter.length; k += 4) {
    const i = vei.ruter[k]!
    if (!fraA.ferdig[i] || !fraB.ferdig[i] || Math.abs(fraA.g[i]! + fraB.g[i]! - vei.sum) > 0.5) continue
    const p = midtAvRute(nett, i)
    const avstand = Math.min(...andre.map((b) => avstandTilBane(b, p)))
    if (avstand > best.avstand) best = { p, avstand }
  }
  return rundet(best.p)
}

/**
 * Den beste veien innom punktene, i rekkefølge, eller `null` når kartet ikke
 * viser noen lovlig. Punktene sier hvilken vei det er, ikke nøyaktig hvor den
 * går: hvert av dem kan gi etter `slakk` millimeter når veien strammes, men aldri
 * til en annen side av et hinder.
 */
export function finnVeiGjennom(
  kart: Hinderkart,
  fra: Veiende,
  via: readonly Punkt[],
  til: Veiende,
  løype: Løypehindre,
  slakk: number,
  hentNett: Netthenter = henterNett(),
): Lovligvei | null {
  const vei = løpevei(kart, fra, via, til, løype, slakk, hentNett)
  return vei && { punkter: vei.punkter, mm: vei.mm }
}

function løpevei(
  kart: Hinderkart,
  fra: Veiende,
  via: readonly Punkt[],
  til: Veiende,
  løype: Løypehindre,
  slakk: number,
  hentNett: Netthenter,
): (Lovligvei & { kost: number }) | null {
  const ender: Veiende[] = [fra, ...via.map((punkt) => ({ punkt })), til]
  const punkter = ender.map((e) => e.punkt)
  if (banelengde(punkter) < 0.01) return { punkter: [], mm: 0, kost: 0 }
  const { ytterst, medPapiret } = nettgrenser(kart, punkter)
  let boks = klippBoks(boksRundt([punkter], Math.max(6, banelengde(punkter) * 0.15)), ytterst)
  for (let forsøk = 0; ; forsøk++) {
    const nett = hentNett(kart, boks, løype, medPapiret)
    const plasser = ender.map((e, i) =>
      i === 0 || i === ender.length - 1 ? standplass(nett, e.punkt, e.side) : standplass(nett, e.punkt, undefined, VIAPLASS_MM),
    )
    if (plasser.some((p) => p < 0)) return null
    const heltUte = rommer(boks, ytterst) || forsøk > 6
    const ruter = [plasser[0]!]
    const faste = new Set<number>()
    let trengs = boks
    let stengt = false
    for (let i = 1; i < plasser.length && !stengt; i++) {
      const [a, b] = [plasser[i - 1]!, plasser[i]!]
      if (a !== b) {
        const felt = søkFra(nett, a, b)
        if (!felt.ferdig[b]) {
          // Kom søket ikke ut til kanten, finnes det ingen vei i et større vindu heller.
          if (heltUte || !felt.vedKant) return null
          stengt = true
          break
        }
        ruter.push(...rettUt(nett, veiTil(felt, b)).slice(1))
        trengs = samlet(trengs, klippBoks(ellipseboks(punkter[i - 1]!, punkter[i]!, felt.g[b]! * nett.rute), ytterst))
      }
      if (i < plasser.length - 1) faste.add(ruter.length - 1)
    }
    if (stengt) {
      const margin = Math.max(boks.maxX - boks.minX, boks.maxY - boks.minY) * 0.6
      boks = klippBoks(boksRundt([[{ x: boks.minX, y: boks.minY }, { x: boks.maxX, y: boks.maxY }]], margin), ytterst)
      continue
    }
    // Den beste veien kan gå utenfor vinduet bare når den er dårligere enn rett fram på asfalt.
    if (!heltUte && forsøk < 2 && !rommer(boksRundt([[{ x: boks.minX, y: boks.minY }, { x: boks.maxX, y: boks.maxY }]], 1), trengs)) {
      boks = trengs
      continue
    }
    const stramt = stramGjennom(nett, ruter, faste, slakk / nett.rute)
    const { punkter: inne, mm } = veipunkter(nett, stramt, fra.punkt, til.punkt)
    return { punkter: inne.map(rundet), mm, kost: veikost(nett, stramt) * nett.rute }
  }
}

const samlet = (a: Boks, b: Boks): Boks => ({
  minX: Math.min(a.minX, b.minX),
  minY: Math.min(a.minY, b.minY),
  maxX: Math.max(a.maxX, b.maxX),
  maxY: Math.max(a.maxY, b.maxY),
})
