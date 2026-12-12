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
 * ett objekt per plassering, med løypene det står slik i. Appens egen fil
 * er urørt.
 */
import type { Kartinfo } from './kartinfo'
import { forLøype, type Paatrykk } from './kartnorm'
import { gjeldendeArkplass } from './trykk/utskriftsvalg'
import { layoutmålestokk, layoutPåArket } from './layoutPaArket'
import { ALLE_POSTER, erstattTekstmakroer, iVisningen, objekterIVisningen } from './layoutverktoy'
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

/** Layouten i arrangementet lagt ut løype for løype, se fila. */
export function layoutPerLøype(event: EventData, k: PpenLayoutKontekst): EventData {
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
        o.tekst === undefined || o.art !== 'tekst'
          ? o.tekst
          : o.tekst.replace(/\$\((\w+)\)/g, (hele, navn: string) =>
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
      her.set(o.id, tekst === o.tekst && skrift === o.skrift ? o : { ...o, tekst, ...(skrift ? { skrift } : {}) })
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
