/**
 * Løypene til Livelox: løypetrykket uten kart under, én PDF per løype, og
 * løypene som IOF XML med GPS-posisjon på postene.
 *
 * Det er det samme Purple Pen sender når det publiserer til Livelox
 * (`PublishManager.cs`). XML-fila legger postene på plass i kartet, og PDF-ene
 * gir trykket slik det skrives ut, med kuttede ringer, forbudte områder og
 * flyttede postnumre. En .ppen har ingen georeferering, og et .ocd-kart gjør
 * Livelox om til et bilde med en gang, så den må ellers flyttes for hånd.
 *
 * Hver løype tegnes på arket den ville fått i Utskrift: det som er husket for
 * løypa på enheten, ellers arket i løypefila, ellers standardarket. Utgavene
 * er ikke med — Livelox trenger ett trykk per løype. Trykket skal ligge oppå
 * kartet slik det står, så dreining, speiling, rundt kart og maskering er
 * aldri med, og løyper som ellers deler ark, får hver sin fil.
 */
import { alleVarianter, harGafling } from '../gafling'
import type { Nedlasting } from '../georefbilde'
import { byggIofXml } from '../iofXml'
import type { Kartinfo } from '../kartinfo'
import type { Paatrykk } from '../kartnorm'
import type { EventData } from '../types'
import type { Sidevalg } from './loypePdf'
import type { Utskriftsmotor } from './utskriftMotor'
import {
  layoutForUtskrift,
  papirvalg,
  standardvalg,
  utskriftsoppsett,
  type Utskriftsvalg,
} from './utskriftsvalg'

export interface Liveloxside {
  /** Løypenavnet slik det står i XML-fila — det Livelox kjenner trykket igjen på. */
  navn: string
  side: Sidevalg
}

export interface Liveloxvalg {
  /** Utskriftsvalgene som er husket for arrangementet, nøklet som i Utskrift. */
  husket?: Record<string, Utskriftsvalg>
  kartinfo?: Kartinfo | null
  løpsdato?: string | null
}

/**
 * Én side per løype, og per variant for en gaflet løype (med navnet IOF
 * XML-fila gir den). Løyper uten noe å trykke er ikke med.
 */
export function liveloxSider(
  event: EventData,
  paatrykk: Paatrykk,
  valg: Liveloxvalg = {},
): Liveloxside[] {
  const ut: Liveloxside[] = []
  for (const løype of event.courses) {
    const varianter = harGafling(løype) ? alleVarianter(event, løype) : []
    const ledd = varianter.length > 0
      ? varianter.map((v) => ({ nøkkel: `${løype.id}@${v.kode}`, navn: `${løype.name} ${v.kode}`, variant: v.kode }))
      : [{ nøkkel: løype.id, navn: løype.name, variant: null }]
    for (const l of ledd) {
      const husket = valg.husket?.[l.nøkkel] ?? valg.husket?.[løype.id]
      const gyldig = husket && papirvalg(event, løype.id).includes(husket.papir) ? husket : undefined
      const v: Utskriftsvalg = {
        ...(gyldig ?? standardvalg(event, løype.id, paatrykk)),
        løypeId: løype.id,
        ...(l.variant ? { variant: l.variant } : {}),
        lilla: 'over',
      }
      delete v.del
      delete v.felt
      let oppsett
      try {
        oppsett = utskriftsoppsett(event, v, paatrykk)
      } catch {
        continue
      }
      ut.push({
        navn: l.navn,
        side: {
          event: layoutForUtskrift(event, v, oppsett, paatrykk),
          løypeId: løype.id,
          ...(l.variant ? { variant: l.variant } : {}),
          paatrykk: { ...paatrykk, utskriftsmålestokk: v.målestokk },
          utsnitt: oppsett.utsnitt,
          papir: oppsett.papir,
          lilla: v.lilla,
          utenKart: true,
          ...(valg.kartinfo ? { kartinfo: valg.kartinfo } : {}),
          ...(valg.løpsdato ? { løpsdato: valg.løpsdato } : {}),
        },
      })
    }
  }
  return ut
}

/** Et navn som går som filnavn. */
function filnavn(navn: string): string {
  return navn.replace(/[\\/:*?"<>|]+/g, '-').replace(/\s+/g, ' ').trim()
}

/**
 * Filene til Livelox: PDF-ene, med løypenavnet som filnavn, og XML-fila.
 * `tilWgs84` er kartets georeferering; uten den har postene ingen
 * GPS-posisjon, og løypa må flyttes på plass i Livelox.
 */
export async function liveloxFiler(
  motor: Pick<Utskriftsmotor, 'lagPdf'>,
  event: EventData,
  paatrykk: Paatrykk,
  meta: {
    tittel: string
    dato?: string | null
    tilWgs84?: (x: number, y: number) => { lat: number; lon: number }
  } & Liveloxvalg,
): Promise<{ filer: Nedlasting[]; løyper: number; advarsler: string[] }> {
  const sider = liveloxSider(event, paatrykk, meta)
  if (sider.length === 0) throw new Error('Det er ingen løyper med poster å skrive ut.')
  const filer: Nedlasting[] = []
  const advarsler: string[] = []
  const brukt = new Set<string>()
  for (const s of sider) {
    const r = await motor.lagPdf([s.side], meta.tittel)
    const grunn = filnavn(s.navn) || 'Løype'
    let navn = grunn
    for (let i = 2; brukt.has(navn.toLowerCase()); i++) navn = `${grunn} (${i})`
    brukt.add(navn.toLowerCase())
    filer.push({ navn: `${navn}.pdf`, data: r.pdf, type: 'application/pdf' })
    for (const a of r.advarsler[0] ?? []) advarsler.push(`${s.navn}: ${a}`)
  }
  const xml = byggIofXml(event, {
    navn: meta.tittel,
    ...(meta.dato ? { dato: meta.dato } : {}),
    ...(meta.tilWgs84 ? { tilWgs84: meta.tilWgs84 } : {}),
  })
  filer.push({
    navn: `${filnavn(meta.tittel) || 'Løyper'} løyper.xml`,
    data: new TextEncoder().encode(xml),
    type: 'application/xml',
  })
  return { filer, løyper: sider.length, advarsler }
}
