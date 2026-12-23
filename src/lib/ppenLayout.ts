/**
 * Layouten i .ppen-fila slik appen viser den i hver løype, for Purple Pen.
 *
 * Purple Pen tegner et layoutobjekt på samme sted i alle løypene det står i.
 * Appen gjør mer: layouten følger arket i hver løype (`layoutPåArket`), så
 * ramma, tittelfeltet og de hvite feltene står der arket står; en
 * postbeskrivelse løypa har fått for seg selv, går foran den felles
 * (`objekterIVisningen`); og teksten kan ha plassholdere bare appen kjenner,
 * som `$(MapBlock)`. Fila som lastes ned til Purple Pen, får derfor layouten
 * slik den står i hver løype: et objekt som havner ulikt i to løyper, blir
 * ett objekt per plassering, med løypene det står slik i. Kretsens
 * godkjenningsmerke får året skrevet inn, og er ikke med når kartet ikke er
 * merket som godkjent. Appens egen fil er urørt.
 */
import { merkeMedÅr } from './godkjenningsmerke'
import type { Kartinfo } from './kartinfo'
import { forLøype, type Paatrykk } from './kartnorm'
import { gjeldendeArkplass } from './trykk/utskriftsvalg'
import { layoutmålestokk, layoutPåArket } from './layoutPaArket'
import { ALLE_POSTER, erstattTekstmakroer, iVisningen, MAKRO, objekterIVisningen } from './layoutverktoy'
import { SIFFERHØYDE, tekstoppsett } from './tekstoppsett'
import { parsePpen, skrivLøyperPpen } from './ppen'
import type { EventData, Kartobjekt } from './types'

/** Plassholderne Purple Pen fyller ut selv (CourseFormatter.cs). */
const PURPLE_PEN_MAKROER = new Set([
  'EventTitle',
  'CourseName',
  'CourseLength',
  'CourseClimb',
  'ClassList',
  'PrintScale',
  'CoursePart',
  'Variation',
  'RelayTeam',
  'RelayLeg',
  'FileName',
  'MapFileName',
])

export interface PpenLayoutKontekst {
  paatrykk: Paatrykk
  kartinfo?: Kartinfo | null
  løpsdato?: string | null
}

/** Godkjenningsmerkene som vanlige bilder, med året skrevet inn; borte når kartet ikke er godkjent. */
function medFerdigeMerker(event: EventData, kartinfo: Kartinfo | null | undefined): EventData {
  if (!event.objekter?.some((o) => o.godkjenningsmerke)) return event
  return {
    ...event,
    objekter: event.objekter.flatMap((o) => {
      if (!o.godkjenningsmerke || !o.bilde) return [o]
      if (!kartinfo?.godkjent) return []
      const { godkjenningsmerke: _, farge: __, ...bilde } = o
      return [{ ...bilde, bilde: { ...o.bilde, data: merkeMedÅr(o.bilde.data, kartinfo.godkjentÅr ?? '') } }]
    }),
  }
}

/**
 * Tekst som krymper til boksen (`Kartobjekt.krymp`) med skrifthøyden og
 * plassen den får: Purple Pen krymper ikke, og setter teksten øverst til
 * venstre i boksen. `ønsket` er skrifthøyden på arket før krympingen.
 */
function medFastSkrift(o: Kartobjekt, arkMm: number, ønsket: number | undefined, linjer: string[]): Kartobjekt {
  const [a, b] = o.punkter
  if (!a || !b) return o
  const bredde = Math.abs(b.x - a.x)
  const høyde = Math.abs(b.y - a.y)
  const t = tekstoppsett({ ...o, skrift: o.skrift && { ...o.skrift, høyde: ønsket } }, { bredde, høyde }, arkMm, linjer)
  const full = ønsket ? (ønsket * arkMm) / SIFFERHØYDE : t.størrelse
  const x = Math.min(a.x, b.x) + Math.min(...t.linjer.map((l) => l.x))
  const topp = Math.max(a.y, b.y) - (t.grunnlinje - t.størrelse * 0.85)
  const { krymp: _krymp, juster: _juster, ...resten } = o
  return {
    ...resten,
    skrift: {
      navn: 'Arial',
      fet: false,
      kursiv: false,
      ...o.skrift,
      høyde: Math.round((o.skrift?.høyde ? (o.skrift.høyde * t.størrelse) / full : (t.størrelse * SIFFERHØYDE) / arkMm) * 1000) / 1000,
    },
    // Litt videre enn teksten, så den ikke brytes av en skrift som er bredere.
    punkter: [
      { x, y: topp },
      { x: x + Math.max(...t.linjer.map((l) => l.bredde)) * 1.15, y: topp - linjer.length * t.linjeavstand },
    ],
  }
}

/** Layouten i arrangementet lagt ut løype for løype, se fila. */
export function layoutPerLøype(urørt: EventData, k: PpenLayoutKontekst): EventData {
  const event = medFerdigeMerker(urørt, k.kartinfo)
  const objekter = event.objekter ?? []
  if (objekter.length === 0) return event
  const visninger: (string | null)[] = [null, ...event.courses.map((c) => c.id)]

  // Objektene slik de står i hver visning.
  const iVisning = new Map<string | null, Map<string, Kartobjekt>>()
  for (const v of visninger) {
    const paatrykk = forLøype(k.paatrykk, v)
    const ark = gjeldendeArkplass(event, v, paatrykk)
    const lagt = ark ? layoutPåArket(event, v, null, ark, paatrykk.utskriftsmålestokk) : event
    const løype = v ? (event.courses.find((c) => c.id === v) ?? null) : null
    const målestokk = ark?.målestokk ?? paatrykk.utskriftsmålestokk
    const her = new Map<string, Kartobjekt>()
    for (const o of objekterIVisningen(lagt.objekter, v, null)) {
      // Purple Pen regner en oppgitt skrifthøyde i kartets millimeter, så
      // den må følge målestokken arket er lagt ut i, slik boksen gjør.
      const opprinnelig = event.objekter!.find((x) => x.id === o.id)!
      const fra = layoutmålestokk(opprinnelig, event, paatrykk.utskriftsmålestokk)
      const til = o.målestokk ?? fra
      const skrift =
        o.skrift?.høyde && o !== opprinnelig && Math.abs(til - fra) > 1e-6
          ? { ...o.skrift, høyde: Math.round(((o.skrift.høyde * til) / fra) * 1000) / 1000 }
          : o.skrift
      const tekst =
        o.tekst === undefined || (o.art !== 'tekst' && o.art !== 'linjetekst')
          ? o.tekst
          : o.tekst.replace(MAKRO, (hele, navn: string) =>
              PURPLE_PEN_MAKROER.has(navn)
                ? hele
                : erstattTekstmakroer(hele, {
                    event,
                    løype,
                    utskriftsmålestokk: målestokk,
                    kartinfo: k.kartinfo,
                    løpsdato: k.løpsdato,
                  }),
            )
      const lagtUt = tekst === o.tekst && skrift === o.skrift ? o : { ...o, tekst, ...(skrift ? { skrift } : {}) }
      her.set(o.id, o.art === 'tekst' && o.krymp ? medFastSkrift(
        lagtUt,
        målestokk / event.mapScale,
        o.skrift?.høyde,
        erstattTekstmakroer(o.tekst ?? '', {
          event,
          løype,
          utskriftsmålestokk: målestokk,
          kartinfo: k.kartinfo,
          løpsdato: k.løpsdato,
        }).split(/\r?\n/),
      ) : lagtUt)
    }
    iVisning.set(v, her)
  }

  let nesteId = Math.max(0, ...objekter.map((o) => Number(o.id)).filter(Number.isFinite))
  const ut: Kartobjekt[] = []
  for (const o of objekter) {
    const grupper = new Map<string, { objekt: Kartobjekt; visninger: (string | null)[] }>()
    for (const v of visninger) {
      const vist = iVisning.get(v)!.get(o.id)
      if (!vist) continue
      const nøkkel = JSON.stringify([
        vist.punkter.map((p) => [Math.round(p.x * 1000), Math.round(p.y * 1000)]),
        vist.tekst ?? null,
        vist.skrift?.høyde ?? null,
      ])
      const g = grupper.get(nøkkel)
      if (g) g.visninger.push(v)
      else grupper.set(nøkkel, { objekt: vist, visninger: [v] })
    }
    if (grupper.size === 0) {
      ut.push(o)
      continue
    }
    const før = visninger.filter((v) => iVisningen(o.løyper, v, null, o.deler))
    const [første] = grupper.values()
    if (grupper.size === 1 && første!.visninger.length === før.length) {
      ut.push({ ...første!.objekt, løyper: o.løyper })
      continue
    }
    let førsteGruppe = true
    for (const g of grupper.values()) {
      const løyper = g.visninger.map((v) => v ?? ALLE_POSTER)
      const deler = o.deler
        ? Object.fromEntries(Object.entries(o.deler).filter(([id]) => løyper.includes(id)))
        : undefined
      ut.push({
        ...g.objekt,
        id: førsteGruppe ? o.id : String(++nesteId),
        løyper,
        ...(deler ? { deler } : {}),
      })
      førsteGruppe = false
    }
  }
  return { ...event, objekter: ut }
}

/** .ppen-teksten med layouten lagt ut løype for løype. */
export function ppenMedLayoutPerLøype(tekst: string, k: PpenLayoutKontekst): string {
  const event = parsePpen(tekst)
  const lagt = layoutPerLøype(event, k)
  if (lagt === event) return tekst
  return skrivLøyperPpen(tekst, lagt).text
}
