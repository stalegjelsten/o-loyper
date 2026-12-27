/**
 * Bygger GeoJSON, MapLibre-lag og detaljindeks (`Kartindeks`) fra et
 * OpenOrienteering Mapper-kart (.omap / .xmap) — helt uten `ocad2geojson`.
 *
 * Hvert fargelag i OOMappers fargetabell får sine egne `fill`- og `line`-lag
 * sortert etter `prioritet` (høyest nederst, 0 øverst), med fysisk
 * strekbredde i kartmillimeter som skalerer proporsjonalt med zoomnivået.
 */
import type { Feature, FeatureCollection, Position } from 'geojson'
import type { LayerSpecification } from 'maplibre-gl'
import { mmToWorld, pikslerPerKartmmVedZoom0, type MapCrs } from './geo'
import { byggKartindeks, type IndeksObjekt, type IndeksSymbol, type Kartindeks } from './kartgjenkjenning'
import type {
  OmapFarge,
  OmapFlateMønster,
  OmapFlateSymbol,
  OmapKart,
  OmapLinjeKant,
  OmapLinjeSymbol,
  OmapObjekt,
  OmapPunkt,
  OmapPunktSymbol,
  OmapSymbol,
} from './omapLes'
import {
  HJØRNE,
  SEKSJON,
  forskyv,
  innenfor,
  polylinje,
  punktVed,
  type Polylinje,
} from './trykk/bane'
import { omapPolylinjer } from './trykk/omapTegner'
import { linjestreker, strekmønster, type Mønstermål } from './trykk/strekmonster'
import type { Punkt } from './types'

/** Toleranse ved oppdeling av kurver for skjermvisning (mm på papiret). */
const SKJERM_KURVETOLERANSE = 0.025

/** Maks antall mønsterelementer per flate på skjerm. */
const MAKS_MØNSTER = 12_000

/** Forenklet batch-samler per (farge, bredde, ende) så punkt- og mønstergeometri blir kompakt. */
class FeatureSamler {
  readonly flater = new Map<number, Position[][][]>()
  readonly linjer = new Map<string, { c: number; w: number; k: number; deler: Position[][] }>()

  leggFlate(farge: number, ringer: Position[][]): void {
    if (ringer.length === 0) return
    let liste = this.flater.get(farge)
    if (!liste) {
      liste = []
      this.flater.set(farge, liste)
    }
    liste.push(ringer)
  }

  leggLinje(farge: number, bredde: number, cap: number, pts: Position[]): void {
    if (pts.length < 2 || bredde <= 0) return
    // Avrund bredden til tusendels mm så like streker samles i samme MultiLineString.
    const w = Math.round(bredde * 1000) / 1000
    const nøkkel = `${farge}/${w}/${cap}`
    let oppf = this.linjer.get(nøkkel)
    if (!oppf) {
      oppf = { c: farge, w, k: cap, deler: [] }
      this.linjer.set(nøkkel, oppf)
    }
    oppf.deler.push(pts)
  }

  tømTil(ut: Feature[]): void {
    for (const [c, polys] of this.flater) {
      if (polys.length === 1) {
        ut.push({
          type: 'Feature',
          properties: { c },
          geometry: { type: 'Polygon', coordinates: polys[0]! },
        })
      } else if (polys.length > 1) {
        ut.push({
          type: 'Feature',
          properties: { c },
          geometry: { type: 'MultiPolygon', coordinates: polys },
        })
      }
    }
    for (const { c, w, k, deler } of this.linjer.values()) {
      if (deler.length === 1) {
        ut.push({
          type: 'Feature',
          properties: { c, w, k },
          geometry: { type: 'LineString', coordinates: deler[0]! },
        })
      } else if (deler.length > 1) {
        ut.push({
          type: 'Feature',
          properties: { c, w, k },
          geometry: { type: 'MultiLineString', coordinates: deler },
        })
      }
    }
  }
}

interface Byggekontekst {
  kart: OmapKart
  farger: Set<number>
  tilWorld: (x: number, y: number) => Position
  ut: Feature[]
  brukteFyll: Set<number>
  brukteLinjer: Set<string>
}

const mapCap = (ende: number): number => (ende === 1 ? 1 : ende === 2 ? 2 : 0)

function merkFyll(k: Byggekontekst, farge: number): void {
  k.brukteFyll.add(farge)
}

function merkLinje(k: Byggekontekst, farge: number, cap: number): void {
  k.brukteLinjer.add(`${farge}/${cap}`)
}

function sirkelRing(
  cx: number,
  cy: number,
  r: number,
  tilWorld: (x: number, y: number) => Position,
): Position[] {
  const n = Math.max(10, Math.min(24, Math.ceil(r * 24)))
  const ring: Position[] = []
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2
    ring.push(tilWorld(cx + Math.cos(a) * r, cy + Math.sin(a) * r))
  }
  // En kopi, ikke det samme punktet: arbeideren regner om punktene på plass, og
  // et delt punkt ble regnet om to ganger og havnet langt utenfor kartet.
  ring.push([...ring[0]!])
  return ring
}

function transformerPunkter(
  punkter: OmapPunkt[],
  cx: number,
  cy: number,
  vinkel: number,
): OmapPunkt[] {
  if (vinkel === 0) {
    return punkter.map((p) => ({ x: p.x + cx, y: p.y + cy, flagg: p.flagg }))
  }
  const cos = Math.cos(vinkel)
  const sin = Math.sin(vinkel)
  return punkter.map((p) => ({
    x: p.x * cos - p.y * sin + cx,
    y: p.x * sin + p.y * cos + cy,
    flagg: p.flagg,
  }))
}

function harSynligPunkt(s: OmapPunktSymbol | undefined): s is OmapPunktSymbol {
  return Boolean(
    s &&
      ((s.indreFarge >= 0 && s.indreRadius > 0) ||
        (s.ytreFarge >= 0 && s.ytreBredde > 0) ||
        s.elementer.length > 0),
  )
}

function leggPunktSymbol(
  k: Byggekontekst,
  samler: FeatureSamler,
  s: OmapPunktSymbol,
  cx: number,
  cy: number,
  vinkel: number,
): void {
  if (s.indreFarge >= 0 && s.indreRadius > 0 && k.farger.has(s.indreFarge)) {
    merkFyll(k, s.indreFarge)
    samler.leggFlate(s.indreFarge, [sirkelRing(cx, cy, s.indreRadius, k.tilWorld)])
  }
  if (s.ytreFarge >= 0 && s.ytreBredde > 0 && k.farger.has(s.ytreFarge)) {
    const r = s.indreRadius + s.ytreBredde / 2
    if (r > 0) {
      merkLinje(k, s.ytreFarge, 0)
      samler.leggLinje(s.ytreFarge, s.ytreBredde, 0, sirkelRing(cx, cy, r, k.tilWorld))
    }
  }
  for (const el of s.elementer) {
    const sym = el.symbol
    const pts = transformerPunkter(el.punkter, cx, cy, vinkel)
    if (pts.length === 0) continue
    if (sym.type === 1) {
      const p = pts[0]!
      leggPunktSymbol(k, samler, sym, p.x, p.y, vinkel + el.rotasjon)
    } else if (sym.type === 2 && sym.farge >= 0 && sym.bredde > 0 && k.farger.has(sym.farge)) {
      const cap = mapCap(sym.ende)
      merkLinje(k, sym.farge, cap)
      for (const pl of omapPolylinjer(pts, false, SKJERM_KURVETOLERANSE)) {
        samler.leggLinje(sym.farge, sym.bredde, cap, polylinjeTilPos(pl, k.tilWorld))
      }
    } else if (sym.type === 4 && sym.farge >= 0 && k.farger.has(sym.farge)) {
      const ringer = omapPolylinjer(pts, true, SKJERM_KURVETOLERANSE)
      if (ringer.length > 0) {
        merkFyll(k, sym.farge)
        for (const poly of ringerTilPolygoner(ringer, k.tilWorld)) {
          samler.leggFlate(sym.farge, poly)
        }
      }
    }
  }
}

function polylinjeTilPos(p: Polylinje, tilWorld: (x: number, y: number) => Position): Position[] {
  const ut: Position[] = new Array(p.x.length)
  for (let i = 0; i < p.x.length; i++) ut[i] = tilWorld(p.x[i]!, p.y[i]!)
  return ut
}

function utdragPos(
  p: Polylinje,
  fra: number,
  til: number,
  tilWorld: (x: number, y: number) => Position,
): Position[] {
  const total = p.s[p.s.length - 1]!
  const a = Math.max(fra, 0)
  const b = Math.min(til, total)
  if (b <= a) return []
  const ut: Position[] = []
  const s0 = punktVed(p, a)
  ut.push(tilWorld(s0.x, s0.y))
  for (let i = 0; i < p.s.length; i++) {
    if (p.s[i]! > a && p.s[i]! < b) ut.push(tilWorld(p.x[i]!, p.y[i]!))
  }
  const s1 = punktVed(p, b)
  ut.push(tilWorld(s1.x, s1.y))
  return ut
}

function trimPolylinje(p: Polylinje, fra: number, til: number): Polylinje | null {
  if (til <= fra) return null
  const x: number[] = []
  const y: number[] = []
  const fl: number[] = []
  const s0 = punktVed(p, fra)
  x.push(s0.x)
  y.push(s0.y)
  fl.push(0)
  for (let i = 0; i < p.s.length; i++) {
    if (p.s[i]! > fra && p.s[i]! < til) {
      x.push(p.x[i]!)
      y.push(p.y[i]!)
      fl.push(p.flagg[i]!)
    }
  }
  const s1 = punktVed(p, til)
  x.push(s1.x)
  y.push(s1.y)
  fl.push(0)
  return polylinje(x, y, fl)
}

function delStrekGruppe(
  a: number,
  b: number,
  strekerIGruppe: number,
  gruppeMellomrom: number,
): [number, number][] {
  if (strekerIGruppe <= 1 || gruppeMellomrom <= 0) return [[a, b]]
  const lengde = b - a
  const totalMellom = (strekerIGruppe - 1) * gruppeMellomrom
  if (lengde <= totalMellom + 1e-4) return [[a, b]]
  const del = (lengde - totalMellom) / strekerIGruppe
  const ut: [number, number][] = []
  let pos = a
  for (let i = 0; i < strekerIGruppe; i++) {
    ut.push([pos, pos + del])
    pos += del + gruppeMellomrom
  }
  return ut
}

function lukketRing(p: Polylinje, tilWorld: (x: number, y: number) => Position): Position[] | null {
  if (p.x.length < 3) return null
  const pts = polylinjeTilPos(p, tilWorld)
  const første = pts[0]!
  const siste = pts[pts.length - 1]!
  if (første[0] !== siste[0] || første[1] !== siste[1]) pts.push(første)
  return pts.length >= 4 ? pts : null
}

/**
 * Grupperer delbanene til en flate som GeoJSON-polygoner `[ytre, ...hull]`.
 *
 * I OOMapper er ring 0 vanligvis ytre ring og ring 1..k hull. Hvis en senere
 * ring ikke ligger inne i den første, behandles den som en egen ytre ring.
 */
function ringerTilPolygoner(
  ringer: Polylinje[],
  tilWorld: (x: number, y: number) => Position,
): Position[][][] {
  const gyldige: { pl: Polylinje; pos: Position[] }[] = []
  for (const r of ringer) {
    const pos = lukketRing(r, tilWorld)
    if (pos) gyldige.push({ pl: r, pos })
  }
  if (gyldige.length === 0) return []
  if (gyldige.length === 1) return [[gyldige[0]!.pos]]

  const ytre = gyldige[0]!
  const hoved: Position[][] = [ytre.pos]
  const ekstra: Position[][][] = []
  for (let i = 1; i < gyldige.length; i++) {
    const r = gyldige[i]!
    if (innenfor([ytre.pl], r.pl.x[0]!, r.pl.y[0]!)) {
      hoved.push(r.pos)
    } else {
      ekstra.push([r.pos])
    }
  }
  return [hoved, ...ekstra]
}

function leggLinjeKant(
  k: Byggekontekst,
  samler: FeatureSamler,
  kant: OmapLinjeKant,
  hovedBredde: number,
  p: Polylinje,
  side: 1 | -1,
): void {
  if (kant.bredde <= 0 || !k.farger.has(kant.farge)) return
  const o = forskyv(p, side * (hovedBredde / 2 + kant.forskyvning))
  if (o.x.length < 2) return
  const kantLinje = polylinje(o.x, o.y)
  const lengde = kantLinje.s[kantLinje.s.length - 1]!
  if (lengde <= 0) return
  merkLinje(k, kant.farge, 0)

  if (kant.stiplet && kant.streklengde > 0 && kant.mellomrom > 0) {
    const m = strekmønster(lengde, {
      hoved: kant.streklengde,
      ende: kant.streklengde,
      mellomrom: kant.mellomrom,
      sekundært: 0,
      endemellomrom: 0,
      minst: 0,
    })
    if (m.hel) {
      samler.leggLinje(kant.farge, kant.bredde, 0, polylinjeTilPos(kantLinje, k.tilWorld))
    } else {
      for (const [a, b] of m.streker) {
        samler.leggLinje(kant.farge, kant.bredde, 0, utdragPos(kantLinje, a, b, k.tilWorld))
      }
    }
  } else {
    samler.leggLinje(kant.farge, kant.bredde, 0, polylinjeTilPos(kantLinje, k.tilWorld))
  }
}

function plasserMid(
  k: Byggekontekst,
  samler: FeatureSamler,
  s: OmapLinjeSymbol,
  p: Polylinje,
  senter: number,
): void {
  if (!s.midSymbol) return
  const antall = Math.max(1, s.midSymbolerPerSted)
  const avstand = s.midSymbolAvstand
  const total = p.s[p.s.length - 1]!
  for (let j = 0; j < antall; j++) {
    const pos = senter + (j - (antall - 1) / 2) * avstand
    if (pos < -1e-6 || pos > total + 1e-6) continue
    const sted = punktVed(p, pos)
    leggPunktSymbol(k, samler, s.midSymbol, sted.x, sted.y, sted.vinkel)
  }
}

function leggLinjeObjekt(
  k: Byggekontekst,
  s: OmapLinjeSymbol,
  punkter: OmapPunkt[],
  lukket: boolean,
): void {
  if (punkter.length < 2) return
  const polylinjer = omapPolylinjer(punkter, lukket, SKJERM_KURVETOLERANSE)
  if (polylinjer.length === 0) return

  const samler = new FeatureSamler()
  const harFarge = s.farge >= 0 && k.farger.has(s.farge) && s.bredde > 0
  const cap = mapCap(s.ende)
  const harMid = harSynligPunkt(s.midSymbol) && s.midSymbolerPerSted > 0 && s.midSymbolPlassering !== 99
  const harStart = harSynligPunkt(s.startSymbol)
  const harSlutt = harSynligPunkt(s.sluttSymbol)
  const harDash = harSynligPunkt(s.dashSymbol)
  const harKanter = Boolean(
    (s.venstreKant && s.venstreKant.farge >= 0 && s.venstreKant.bredde > 0) ||
      (s.høyreKant && s.høyreKant.farge >= 0 && s.høyreKant.bredde > 0),
  )

  for (const p of polylinjer) {
    const total = p.s[p.s.length - 1]!
    if (total <= 0) continue
    const erLukket =
      lukket ||
      (p.x.length > 2 && p.x[0] === p.x[p.x.length - 1] && p.y[0] === p.y[p.y.length - 1])
    const fraStart = erLukket ? 0 : Math.min(s.startForskyvning, total)
    const tilSlutt = erLukket ? total : Math.max(fraStart, total - s.sluttForskyvning)
    const effektiv =
      fraStart > 0 || tilSlutt < total ? trimPolylinje(p, fraStart, tilSlutt) : p
    const effTotal = effektiv ? effektiv.s[effektiv.s.length - 1]! : 0

    if (harKanter && effektiv && effTotal > 0) {
      if (s.venstreKant) leggLinjeKant(k, samler, s.venstreKant, s.bredde, effektiv, 1)
      if (s.høyreKant) leggLinjeKant(k, samler, s.høyreKant, s.bredde, effektiv, -1)
    }

    if (effektiv && effTotal > 0) {
      if (s.stiplet && s.streklengde > 0 && s.mellomrom > 0) {
        const gruppeLengde =
          s.strekerIGruppe * s.streklengde + (s.strekerIGruppe - 1) * s.gruppeMellomrom
        const mål: Mønstermål = {
          hoved: gruppeLengde,
          ende: s.halvEndestrek ? gruppeLengde / 2 : gruppeLengde,
          mellomrom: s.mellomrom,
          sekundært: 0,
          endemellomrom: 0,
          minst: 0,
        }
        const { streker, seksjoner } = linjestreker(effektiv, mål)
        if (harFarge) merkLinje(k, s.farge, cap)
        for (const [a, b] of streker) {
          const biter = delStrekGruppe(a, b, s.strekerIGruppe, s.gruppeMellomrom)
          if (harFarge) {
            for (const [ba, bb] of biter) {
              samler.leggLinje(s.farge, s.bredde, cap, utdragPos(effektiv, ba, bb, k.tilWorld))
            }
          }
          if (harMid && (s.midSymbolPlassering === 0 || s.midSymbolPlassering === 1)) {
            if (s.midSymbolPlassering === 1) {
              plasserMid(k, samler, s, effektiv, (a + b) / 2)
            } else {
              for (const [ba, bb] of biter) plasserMid(k, samler, s, effektiv, (ba + bb) / 2)
            }
          }
        }
        if (harMid && s.midSymbolPlassering === 2) {
          for (const { fra, mønster: m } of seksjoner) {
            for (let i = 0; i + 1 < m.streker.length; i++) {
              const midt = fra + (m.streker[i]![1] + m.streker[i + 1]![0]) / 2
              plasserMid(k, samler, s, effektiv, midt)
            }
          }
        }
      } else {
        if (harFarge) {
          merkLinje(k, s.farge, cap)
          samler.leggLinje(s.farge, s.bredde, cap, polylinjeTilPos(effektiv, k.tilWorld))
        }
        if (harMid && s.segmentLengde > 0) {
          const brudd: number[] = [0]
          for (let i = 1; i < effektiv.x.length - 1; i++) {
            if (effektiv.flagg[i]! & SEKSJON) brudd.push(effektiv.s[i]!)
          }
          brudd.push(effTotal)
          const minst = erLukket ? s.minMidSymbolerLukket : s.minMidSymboler
          for (let bi = 0; bi + 1 < brudd.length; bi++) {
            const fra = brudd[bi]!
            const til = brudd[bi + 1]!
            const lengde = til - fra
            if (lengde <= 0) continue
            const ende = s.endeLengde > 0 ? s.endeLengde : s.segmentLengde / 2
            let n = Math.floor((lengde - 2 * ende) / s.segmentLengde) + 1
            if (n < minst) n = minst
            if (n < 1 && s.visMinstEttSymbol) n = 1
            if (n <= 0) continue
            if (n === 1) {
              plasserMid(k, samler, s, effektiv, fra + lengde / 2)
            } else {
              const indre = Math.max(0, lengde - 2 * ende)
              const steg = indre / (n - 1)
              const start = (lengde - indre) / 2
              for (let i = 0; i < n; i++) {
                plasserMid(k, samler, s, effektiv, fra + start + i * steg)
              }
            }
          }
        }
      }
    }

    if (harDash && s.dashSymbol) {
      const startIdx = s.skjulDashVedEnder ? 1 : 0
      const sluttIdx = s.skjulDashVedEnder ? p.x.length - 1 : p.x.length
      for (let i = startIdx; i < sluttIdx; i++) {
        if (!(p.flagg[i]! & HJØRNE)) continue
        let vinkel = 0
        if (i > 0 && i < p.x.length - 1) {
          const inn = Math.atan2(p.y[i]! - p.y[i - 1]!, p.x[i]! - p.x[i - 1]!)
          const ut = Math.atan2(p.y[i + 1]! - p.y[i]!, p.x[i + 1]! - p.x[i]!)
          vinkel = Math.atan2(Math.sin(inn) + Math.sin(ut), Math.cos(inn) + Math.cos(ut))
        } else if (i === 0 && p.x.length > 1) {
          vinkel = Math.atan2(p.y[1]! - p.y[0]!, p.x[1]! - p.x[0]!)
        } else if (i === p.x.length - 1 && p.x.length > 1) {
          vinkel = Math.atan2(p.y[i]! - p.y[i - 1]!, p.x[i]! - p.x[i - 1]!)
        }
        leggPunktSymbol(k, samler, s.dashSymbol, p.x[i]!, p.y[i]!, vinkel)
      }
    }

    if (harStart && s.startSymbol) {
      const sted = punktVed(p, 0)
      leggPunktSymbol(k, samler, s.startSymbol, sted.x, sted.y, sted.vinkel)
    }
    if (harSlutt && s.sluttSymbol) {
      const sted = punktVed(p, total)
      leggPunktSymbol(k, samler, s.sluttSymbol, sted.x, sted.y, sted.vinkel)
    }
  }

  samler.tømTil(k.ut)
}

// --- Flater med skravur og punktmønster på skjerm ---------------------------

function dreiRinger(
  ringer: Polylinje[],
  vinkel: number,
  opprinnelse: { x: number; y: number },
): { u: number[][]; v: number[][]; minV: number; maxV: number; cos: number; sin: number } {
  const cos = Math.cos(vinkel)
  const sin = Math.sin(vinkel)
  const u: number[][] = []
  const v: number[][] = []
  let minV = Infinity
  let maxV = -Infinity
  for (const r of ringer) {
    const ru: number[] = []
    const rv: number[] = []
    for (let i = 0; i < r.x.length; i++) {
      const dx = r.x[i]! - opprinnelse.x
      const dy = r.y[i]! - opprinnelse.y
      const pu = dx * cos + dy * sin
      const pv = -dx * sin + dy * cos
      ru.push(pu)
      rv.push(pv)
      if (pv < minV) minV = pv
      if (pv > maxV) maxV = pv
    }
    u.push(ru)
    v.push(rv)
  }
  return { u, v, minV, maxV, cos, sin }
}

function kryss(d: { u: number[][]; v: number[][] }, v: number): number[] {
  const ut: number[] = []
  for (let r = 0; r < d.u.length; r++) {
    const us = d.u[r]!
    const vs = d.v[r]!
    for (let i = 0, j = us.length - 1; i < us.length; j = i++) {
      const vi = vs[i]!
      const vj = vs[j]!
      if (vi > v !== vj > v) {
        ut.push(us[i]! + ((v - vi) * (us[j]! - us[i]!)) / (vj - vi))
      }
    }
  }
  return ut.sort((a, b) => a - b)
}

function leggFlateMønster(
  k: Byggekontekst,
  samler: FeatureSamler,
  m: OmapFlateMønster,
  ringer: Polylinje[],
  vinkel: number,
  opprinnelse: { x: number; y: number },
): void {
  if (m.linjeAvstand <= 0) return
  const d = dreiRinger(ringer, vinkel, opprinnelse)
  const { cos, sin } = d
  const fra = Math.ceil((d.minV - m.linjeForskyvning) / m.linjeAvstand)
  const til = Math.floor((d.maxV - m.linjeForskyvning) / m.linjeAvstand)
  if (til < fra || til - fra > MAKS_MØNSTER) return

  if (m.type === 1) {
    if (m.farge < 0 || m.linjeBredde <= 0 || !k.farger.has(m.farge)) return
    merkLinje(k, m.farge, 0)
    for (let j = fra; j <= til; j++) {
      const v = j * m.linjeAvstand + m.linjeForskyvning
      const ks = kryss(d, v)
      for (let i = 0; i + 1 < ks.length; i += 2) {
        const u0 = ks[i]!
        const u1 = ks[i + 1]!
        if (u1 - u0 <= 0) continue
        samler.leggLinje(m.farge, m.linjeBredde, 0, [
          k.tilWorld(opprinnelse.x + u0 * cos - v * sin, opprinnelse.y + u0 * sin + v * cos),
          k.tilWorld(opprinnelse.x + u1 * cos - v * sin, opprinnelse.y + u1 * sin + v * cos),
        ])
      }
    }
  } else if (m.type === 2 && m.punktAvstand > 0 && harSynligPunkt(m.punktSymbol)) {
    let antall = 0
    for (let j = fra; j <= til; j++) {
      const v = j * m.linjeAvstand + m.linjeForskyvning
      const ks = kryss(d, v)
      if (ks.length < 2) continue
      let stykke = 0
      const kolFra = Math.ceil((ks[0]! - m.langsForskyvning) / m.punktAvstand)
      const kolTil = Math.floor((ks[ks.length - 1]! - m.langsForskyvning) / m.punktAvstand)
      for (let i = kolFra; i <= kolTil; i++) {
        const u = i * m.punktAvstand + m.langsForskyvning
        while (stykke < ks.length && ks[stykke]! <= u) stykke++
        if (stykke % 2 === 0) continue
        const x = opprinnelse.x + u * cos - v * sin
        const y = opprinnelse.y + u * sin + v * cos
        leggPunktSymbol(k, samler, m.punktSymbol, x, y, m.roterbar ? vinkel : 0)
        if (++antall >= MAKS_MØNSTER) return
      }
    }
  }
}

function leggFlateObjekt(k: Byggekontekst, s: OmapFlateSymbol, o: OmapObjekt): void {
  if (o.punkter.length < 3) return
  const ringer = omapPolylinjer(o.punkter, true, SKJERM_KURVETOLERANSE)
  if (ringer.length === 0) return

  const samler = new FeatureSamler()
  if (s.farge >= 0 && k.farger.has(s.farge)) {
    merkFyll(k, s.farge)
    for (const poly of ringerTilPolygoner(ringer, k.tilWorld)) {
      samler.leggFlate(s.farge, poly)
    }
  }

  for (const m of s.mønstre) {
    const vinkel = m.vinkel + (m.roterbar ? o.rotasjon : 0)
    const opprinnelse = m.roterbar && o.mønsterOpprinnelse ? o.mønsterOpprinnelse : { x: 0, y: 0 }
    leggFlateMønster(k, samler, m, ringer, vinkel, opprinnelse)
  }

  samler.tømTil(k.ut)
}

function leggObjekt(k: Byggekontekst, s: OmapSymbol, o: OmapObjekt, dybde: number): void {
  if (dybde > 8 || s.skjult) return
  switch (s.type) {
    case 1: {
      const p = o.punkter[0]
      if (!p) return
      const samler = new FeatureSamler()
      leggPunktSymbol(k, samler, s, p.x, p.y, s.roterbar ? o.rotasjon : 0)
      samler.tømTil(k.ut)
      return
    }
    case 2:
      leggLinjeObjekt(k, s, o.punkter, false)
      return
    case 4:
      leggFlateObjekt(k, s, o)
      return
    case 8:
      // Tekstlag utelates i skjermkartet (offline uten ekstern glyph-server).
      return
    case 16: {
      const harFlate = s.deler.some((d) => {
        const del = 'privat' in d ? d.privat : k.kart.symboler.get(d.symbolId)
        return del?.type === 4
      })
      for (const d of s.deler) {
        const del = 'privat' in d ? d.privat : k.kart.symboler.get(d.symbolId)
        if (!del || del.skjult) continue
        if (del.type === 2 && harFlate) {
          leggLinjeObjekt(k, del, o.punkter, true)
        } else {
          leggObjekt(k, del, o, dybde + 1)
        }
      }
    }
  }
}

// --- Offentlige funksjoner --------------------------------------------------

export interface OmapGeoJsonDel {
  geojson: FeatureCollection
  brukteFyll: Set<number>
  brukteLinjer: Set<string>
}

/** Konverterer et utvalg OOMapper-objekter til GeoJSON i kartets verdensmeter (`mmToWorld`). */
export function omapObjekterTilGeoJson(
  kart: OmapKart,
  objekter: OmapObjekt[],
  crs: MapCrs = kart.crs,
): OmapGeoJsonDel {
  const farger = new Set(kart.farger.map((f) => f.prioritet))
  const ut: Feature[] = []
  const brukteFyll = new Set<number>()
  const brukteLinjer = new Set<string>()
  const k: Byggekontekst = {
    kart,
    farger,
    tilWorld: (x, y) => mmToWorld(x, y, crs),
    ut,
    brukteFyll,
    brukteLinjer,
  }

  for (const o of objekter) {
    const s = kart.symboler.get(o.symbol)
    if (!s || s.skjult) continue
    leggObjekt(k, s, o, 0)
  }

  return {
    geojson: { type: 'FeatureCollection', features: ut },
    brukteFyll,
    brukteLinjer,
  }
}

function cssRgb(f: OmapFarge): string {
  const k = (v: number) => Math.max(0, Math.min(255, Math.round(v * 255)))
  return `rgb(${k(f.rgb[0])}, ${k(f.rgb[1])}, ${k(f.rgb[2])})`
}

/**
 * Bygger MapLibre-lag for et OpenOrienteering Mapper-kart, sortert etter
 * fargeprioritet (høyest prioritet nederst, 0 øverst).
 */
export function byggOmapStil(
  kart: OmapKart,
  brukteFyll?: Set<number>,
  brukteLinjer?: Set<string>,
): LayerSpecification[] {
  const z0 = pikslerPerKartmmVedZoom0(kart.crs.scale || 10000)
  const z24 = z0 * 16_777_216 // 2^24
  // Sorter nedenfra og opp: høyest prioritet først (tegnes nederst).
  const farger = [...kart.farger].sort((a, b) => b.prioritet - a.prioritet)
  const lag: LayerSpecification[] = []

  const capNavn = ['butt', 'round', 'square'] as const
  const joinNavn = ['miter', 'round', 'miter'] as const

  for (const f of farger) {
    const css = cssRgb(f)
    const op = Number.isFinite(f.opacity) && f.opacity < 1 ? Math.max(0, f.opacity) : undefined

    if (!brukteFyll || brukteFyll.has(f.prioritet)) {
      lag.push({
        id: `omap-f-${f.prioritet}`,
        type: 'fill',
        source: 'kart',
        filter: ['all', ['==', ['geometry-type'], 'Polygon'], ['==', ['get', 'c'], f.prioritet]],
        paint: {
          'fill-color': css,
          ...(op !== undefined ? { 'fill-opacity': op } : {}),
        },
      } as LayerSpecification)
    }

    for (let cap = 0; cap <= 2; cap++) {
      if (brukteLinjer && !brukteLinjer.has(`${f.prioritet}/${cap}`)) continue
      lag.push({
        id: `omap-l-${f.prioritet}-${cap}`,
        type: 'line',
        source: 'kart',
        filter: [
          'all',
          ['==', ['geometry-type'], 'LineString'],
          ['==', ['get', 'c'], f.prioritet],
          ['==', ['get', 'k'], cap],
        ],
        layout: {
          'line-cap': capNavn[cap],
          'line-join': joinNavn[cap],
        },
        paint: {
          'line-color': css,
          'line-width': [
            'interpolate',
            ['exponential', 2],
            ['zoom'],
            0,
            ['*', ['get', 'w'], z0],
            24,
            ['*', ['get', 'w'], z24],
          ],
          ...(op !== undefined ? { 'line-opacity': op } : {}),
        },
      } as LayerSpecification)
    }
  }

  return lag
}

// --- Detaljindeks (postbeskrivelsesforslag) ---------------------------------

/** Konverterer OOMapper-symbolkode (f.eks. "101", "304.1", "505.0.1") til ISOM-heltall (`304001`). */
function kodeTilSymNum(kode: string): number {
  const m = kode.trim().match(/^(\d+)(?:\.(\d+))?/)
  if (!m) return 0
  const major = Number(m[1])
  const minor = m[2] ? Number(m[2]) : 0
  if (!Number.isFinite(major)) return 0
  return major * 1000 + (Number.isFinite(minor) ? minor : 0)
}

/** Bestemmer effektiv geometritype (1 punkt, 2 linje, 3 flate) for et OOMapper-symbol. */
function indeksType(kart: OmapKart, s: OmapSymbol): number | undefined {
  if (s.type === 1) return 1
  if (s.type === 2) return 2
  if (s.type === 4) return 3
  if (s.type === 16) {
    const harFlate = s.deler.some((d) => {
      const del = 'privat' in d ? d.privat : kart.symboler.get(d.symbolId)
      return del?.type === 4
    })
    return harFlate ? 3 : 2
  }
  return undefined
}

/** Bygger romlig detaljindeks (`Kartindeks`) til automatiske postbeskrivelsesforslag. */
export function byggOmapIndeks(kart: OmapKart): Kartindeks | undefined {
  // Gir hvert OOMapper-symbol et unikt syntetisk symNum basert på ISOM-koden;
  // ved duplikatkode får duplikaten samme symNum (samme IOF-klassifisering).
  const idTilSymNum = new Map<number, number>()
  const indeksSymboler: IndeksSymbol[] = []
  const sett = new Set<number>()

  for (const s of kart.symboler.values()) {
    if (s.skjult) continue
    const type = indeksType(kart, s)
    if (!type) continue
    const symNum = kodeTilSymNum(s.kode)
    if (symNum < 100000 || symNum >= 600000) continue
    idTilSymNum.set(s.id, symNum)
    if (!sett.has(symNum)) {
      sett.add(symNum)
      indeksSymboler.push({ symNum, type, description: s.navn })
    }
  }

  const indeksObjekter: IndeksObjekt[] = []
  for (const o of kart.objekter) {
    const symNum = idTilSymNum.get(o.symbol)
    if (symNum === undefined || o.punkter.length === 0) continue
    const s = kart.symboler.get(o.symbol)
    if (!s) continue
    const type = indeksType(kart, s)
    if (type === 1) {
      const p = o.punkter[0]!
      indeksObjekter.push({ sym: symNum, objType: 1, ringer: [[{ x: p.x, y: p.y }]] })
    } else if (type === 2 || type === 3) {
      const ringer: Punkt[][] = omapPolylinjer(o.punkter, type === 3, 0.05).map((pl) =>
        pl.x.map((x, i) => ({ x, y: pl.y[i]! })),
      )
      if (ringer.length > 0) {
        indeksObjekter.push({ sym: symNum, objType: type, ringer })
      }
    }
  }

  return byggKartindeks(indeksObjekter, indeksSymboler)
}
