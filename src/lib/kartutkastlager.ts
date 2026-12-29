import * as db from './db'
import { byggerPå } from './kartfletting'
import { TOMT_UTKAST, harInnhold, type Kartutkast } from './kartobjekt'
import { USYNKET, medFlyttede, type Synktilstand } from './kartutkastsynk'
import type { MapRevision } from './revisions'
import type { Flyttearbeider } from './utkastflyttingArbeider'

/** Det som skjedde da kartutkastet skulle over på en ny kartversjon. */
export interface FlyttetKartutkast {
  /** Kartversjonen det skulle over på. */
  til: MapRevision
  /** Kartversjonene utkastet lå på. */
  fra: MapRevision[]
  /** Utkastet på den nye versjonen, eller `null` når det ikke er noe igjen av det. */
  utkast: Kartutkast | null
  /**
   * Hva i det som skal sendes til laget. Det som alt var felles på den gamle
   * versjonen, flytter alle enhetene hver for seg, og er «svakt»: den første som
   * kommer, gjelder. Det som lå i køen, er brukerens eget.
   */
  synk: Synktilstand
  medfulgt: number
  finnes: number
  konflikter: number
  /** Hvorfor det ikke gikk. Utkastet ligger da urørt på den gamle versjonen. */
  feil?: string
}

/**
 * Flytter kartutkast som ligger på eldre kartversjoner, over på den som er i
 * bruk. `null` når det ikke er noen.
 *
 * Et utkast på en **nyere** versjon blir liggende: da har brukeren gått tilbake
 * til en gammel versjon for å se på noe, og utkastet venter på den nye.
 *
 * Ingenting skrives her. Den som kaller, lagrer med `lagreFlyttet` når den vet
 * at utkastet ikke er endret imens.
 */
export async function flyttKartutkast(
  eventId: string,
  mapRevId: string,
  arbeider: () => Flyttearbeider,
): Promise<FlyttetKartutkast | null> {
  const alle = await db.lesAlleUtkast<Kartutkast>('kartutkast', eventId)
  if (!alle.some((u) => u.rev !== mapRevId)) return null

  const kart = (await db.listRevisions(eventId)).filter((r): r is MapRevision => r.kind === 'kart')
  const til = kart.find((r) => r.id === mapRevId)
  if (!til) return null
  const eldre = alle
    .flatMap((u) => {
      const rev = kart.find((r) => r.id === u.rev)
      return rev && rev.id !== til.id && rev.n <= til.n && harInnhold(u.utkast)
        ? [{ rev, utkast: u.utkast, synk: u.synk }]
        : []
    })
    .sort((a, b) => a.rev.n - b.rev.n)
  if (eldre.length === 0) return null

  const fra = eldre.map((e) => e.rev)
  const der = alle.find((u) => u.rev === til.id)
  let utkast = der?.utkast
  let synk = der?.synk ?? USYNKET
  let medfulgt = 0
  let finnes = 0
  try {
    if (til.raster) throw new Error('Det nye kartet er et bilde, som ikke kan redigeres.')
    const a = arbeider()
    for (const e of eldre) {
      for (const rev of [e.rev, til]) {
        const fil = await db.getMap(rev.id)
        if (!fil) throw new Error(`Kartfila til v${rev.n} ligger ikke på enheten.`)
        await a.last(rev.id, fil.buffer)
      }
      const f = await a.flytt(e.utkast, {
        fra: e.rev.id,
        til: til.id,
        sammeRekke: byggerPå(kart, til.id, e.rev.id),
        start: utkast,
        navn: e.rev.id,
      })
      synk = medFlyttede(synk, utkast ?? TOMT_UTKAST, f, e.synk)
      utkast = f.utkast
      medfulgt += f.medfulgt
      finnes += f.finnes
    }
  } catch (err) {
    return {
      til,
      fra,
      utkast: null,
      synk: USYNKET,
      medfulgt: 0,
      finnes: 0,
      konflikter: 0,
      feil: err instanceof Error ? err.message : String(err),
    }
  }
  return {
    til,
    fra,
    utkast: utkast && harInnhold(utkast) ? utkast : null,
    synk,
    medfulgt,
    finnes,
    konflikter: utkast?.konflikter?.length ?? 0,
  }
}

/** Lagrer utkastet på den nye versjonen, og tar det bort fra de gamle. */
export async function lagreFlyttet(eventId: string, f: FlyttetKartutkast): Promise<void> {
  if (f.feil) return
  await db.skrivUtkast('kartutkast', eventId, f.til.id, f.utkast, {
    flyttetFra: f.fra.map((r) => r.id),
    synk: f.synk,
  })
}

const antall = (n: number, en: string, flere: string) => `${n} ${n === 1 ? en : flere}`

/** Beskjeden til brukeren om hva som skjedde med utkastet. */
export function flyttetTekst(f: FlyttetKartutkast): string {
  const til = `v${f.til.n}`
  if (f.feil) {
    const fra = f.fra.map((r) => `v${r.n}`).join(' og ')
    return `Du har ulagrede kartendringer på ${fra} som ikke kunne flyttes til ${til}: ${f.feil} De ligger på ${fra}, og kommer fram når du tar den i bruk i «Kartfil og kartversjoner».`
  }
  if (f.konflikter > 0) {
    const med = f.medfulgt > 0 ? `${antall(f.medfulgt, 'endring', 'endringer')} fulgte med. ` : ''
    return `Kartutkastet ditt er flyttet til ${til}. ${med}${antall(f.konflikter, 'objekt', 'objekter')} er også endret i ${til}, og du må velge hva som gjelder.`
  }
  if (f.medfulgt === 0) return `Alt du hadde endret i kartet, står alt i ${til}.`
  return `Kartutkastet ditt er flyttet til ${til}, med ${antall(f.medfulgt, 'endring', 'endringer')}.`
}
