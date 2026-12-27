import { useCallback, useEffect, useRef, type Dispatch, type RefObject, type SetStateAction } from 'react'
import * as db from './db'
import type { StoredEvent } from './db'
import type { Annotation } from './annotations'
import { synkRevisjoner, type DelingsFramdrift } from './deltarrangement'
import { gjeldendeGeoref, utenJustering } from './geo'
import type { Loaded } from './lastet'
import { georefFromMap } from './ocadGeoref'
import type { Oppgave } from './oppgaver'
import type { Revision } from './revisions'
import type { ServerConfig } from './server'
import { pendingCount, syncNow, type SyncAdapter, type SyncState } from './sync'
import type { CalibrationPoint, ControlStatus, Georef } from './types'

/**
 * Beskjeden om at laget har gått over til en ny versjon.
 *
 * Notatet er med når løypeleggeren har skrevet et: «flyttet 12 og 14 etter
 * befaring» er det som avgjør om den som leser må ut i skogen igjen, og det er
 * en dårlig bytte å spare den linja.
 */
function nyVersjonTekst(ibruk: Revision[]): string {
  return ibruk
    .map((rev) => {
      const hva = rev.kind === 'løype' ? 'Løypene' : 'Kartet'
      const av = rev.by ? ` av ${rev.by}` : ''
      const notat = rev.note ? `: «${rev.note}»` : ''
      return `${hva} er oppdatert til v${rev.n}${av}${notat}`
    })
    .join('. ')
}

/**
 * Synken med serveren for arrangementet som er åpent: status, kommentarer,
 * oppgaver, georeferering og versjoner. Gir funksjonen som kjører en synk nå.
 *
 * Tilstanden synken skriver til, eies av App, siden åpningen av et
 * arrangement setter den samme; kroken får setterne.
 */
export function useSync(valg: {
  server: ServerConfig
  adapter: SyncAdapter
  /** Arrangementet som er åpent, og delingsnøkkelen. Uten nøkkel synkes ingenting. */
  eventId: string | null
  kode: string | null
  /** Versjonene i bruk: byttes de, kjøres en ny synk. */
  courseRev: string | null
  mapRev: string | null
  /** Id-en til arrangementet som er åpent nå, som kan være et annet enn det synken startet for. */
  åpentId: RefObject<string | null>
  loadedRef: RefObject<Loaded | null>
  /** Hvor mye som venter på å bli sendt. */
  pendingRef: RefObject<number>
  openEvent: (id: string) => Promise<unknown>
  setSync: Dispatch<SetStateAction<SyncState>>
  setStatuses: Dispatch<SetStateAction<Map<string, ControlStatus>>>
  setAnnotations: Dispatch<SetStateAction<Annotation[]>>
  setOppgaver: Dispatch<SetStateAction<Oppgave[]>>
  setGeoref: Dispatch<SetStateAction<Georef | null>>
  setCalPoints: Dispatch<SetStateAction<CalibrationPoint[]>>
  setVersjonsframdrift: Dispatch<SetStateAction<DelingsFramdrift | null>>
  setVersjonsvarsel: Dispatch<SetStateAction<string | null>>
  setEvents: Dispatch<SetStateAction<StoredEvent[]>>
  setLoaded: Dispatch<SetStateAction<Loaded | null>>
}): () => Promise<void> {
  const {
    server,
    adapter,
    eventId: synkId,
    kode: synkKode,
    courseRev: synkCourseRev,
    mapRev: synkMapRev,
    åpentId,
    loadedRef,
    pendingRef,
    openEvent,
    setSync,
    setStatuses,
    setAnnotations,
    setOppgaver,
    setGeoref,
    setCalPoints,
    setVersjonsframdrift,
    setVersjonsvarsel,
    setEvents,
    setLoaded,
  } = valg

  /**
   * Sant mens en synkronisering pågår.
   *
   * Intervallet, framhentingen av appen og nettet som kommer tilbake kan alle
   * utløse en synk, og etter at versjonene ble med tar en synk lengre tid enn
   * det er mellom dem: et nytt bakgrunnskart er åtte megabyte. Uten dette ville
   * de lagt seg oppå hverandre og lastet ned det samme flere ganger.
   */
  const synker = useRef(false)

  const kjørSynk = useCallback(async () => {
    const kode = synkKode
    const eventId = synkId
    if (!kode || !eventId || synker.current) return
    synker.current = true

    // Synken skriver til basen uansett, men tilstanden på skjermen hører til
    // arrangementet som er åpent når svaret kommer — og det er ikke
    // nødvendigvis det synken startet for.
    const åpent = () => åpentId.current === eventId

    setSync((s) => ({ ...s, phase: 'synker' }))
    try {
      const { merged, mergedAnnotations, mergedOppgaver, georefEndret } = await syncNow(
        adapter,
        eventId,
        kode,
      )
      if (!åpent()) return
      if (merged > 0) {
        // Andre har endret noe; hent inn på nytt så kartet viser det.
        const rader = await db.getStatuses(eventId)
        setStatuses(new Map(rader.map((r) => [r.controlId, r])))
      }
      if (mergedAnnotations > 0) {
        setAnnotations(await db.listAnnotations(eventId))
      }
      if (mergedOppgaver > 0) {
        setOppgaver(await db.listOppgaver(eventId))
      }
      if (georefEndret) {
        // En annen enhet har lagret en nyere georeferering, eller nullstilt
        // den. Den gjelder her også — og for klokka, hvis den er koblet herfra.
        const lagret = (await db.getGeoref(eventId)) ?? null
        const åpnet = loadedRef.current
        if (!åpent() || åpnet?.stored.id !== eventId) return
        setGeoref(
          gjeldendeGeoref(
            lagret,
            georefFromMap(åpnet.mapData.crs),
            åpnet.courseRev.event.mapScale,
          ),
        )
        const målt = lagret ? utenJustering(lagret) : null
        setCalPoints(målt?.kind === 'kalibrering' ? målt.points : [])
      }

      // Versjonene går utenom adapteren: de bærer filer på flere megabyte, og
      // det er bare vår egen server som tar dem. Status og kommentarer først,
      // for de er små og betyr mest når dekningen bare rekker til én ting.
      const versjoner = await synkRevisjoner(
        server,
        kode,
        eventId,
        (framdrift) => {
          if (åpent()) setVersjonsframdrift(framdrift)
        },
      )
      if (!åpent()) return
      if (versjoner.ibruk.length > 0) {
        setVersjonsvarsel(nyVersjonTekst(versjoner.ibruk))
        setEvents(await db.listEvents())
        // Peket er alt skrevet i basen; her leses arrangementet inn på nytt så
        // kartet og postene viser den nye versjonen.
        await openEvent(eventId)
      } else if (versjoner.nye.length > 0 || versjoner.filer.length > 0) {
        // `filer` teller med: en versjon som nettopp fikk originalfila si ser
        // ikke annerledes ut i lista, men det er den fila som gjør at
        // feltrettelser kan skrives tilbake — og knappen for det leser
        // `nedlastbare`. Uten dette ble kortet stående med «last opp løypefila
        // på nytt» til appen ble åpnet igjen, selv om fila alt var kommet ned.
        const revisions = await db.listRevisions(eventId)
        const nedlastbare = await db.listDownloadable(eventId)
        setLoaded((f) =>
          f?.stored.id === eventId ? { ...f, revisions, nedlastbare } : f,
        )
      }

      if (versjoner.register && versjoner.ibruk.length === 0) {
        // Postregisteret fra arrangørsystemet er endret (et avvik er meldt eller
        // løst, eller løpet har byttet brikkesystem). Det er alt lagret.
        // Det samme gjelder det som er kommet fra laget, også navnet, som står
        // i lista på startsida.
        const fersk = await db.getEvent(eventId)
        if (fersk) {
          setEvents(await db.listEvents())
          setLoaded((f) => (f?.stored.id === eventId ? { ...f, stored: fersk } : f))
        }
      }

      const venterPåSending = await pendingCount(eventId)
      if (!åpent()) return
      setSync({
        phase: 'klar',
        pending: venterPåSending,
        lastSync: new Date().toISOString(),
      })
    } catch (err) {
      const venterPåSending = await pendingCount(eventId).catch(() => 0)
      if (!åpent()) return
      setSync({
        phase: 'feil',
        pending: venterPåSending,
        message: err instanceof Error ? err.message : String(err),
      })
    } finally {
      synker.current = false
      if (åpent()) setVersjonsframdrift(null)
    }
  }, [synkId, synkKode, synkCourseRev, synkMapRev, adapter, server, openEvent, åpentId, loadedRef])

  // Synk med jevne mellomrom, og hver gang appen hentes fram igjen eller
  // enheten får nett. Ute i skogen er dekningen flekkvis, så vi tar sjansene
  // når de byr seg framfor å vente på at brukeren trykker.
  //
  // Avhenger bare av arrangementets identitet, delingskode og versjonspekere
  // — ikke av hele `loaded` — så lokale innstillingsendringer ikke fyrer nye
  // synk-kall mot Raspberry Pi-en.
  useEffect(() => {
    if (!synkKode) return

    void kjørSynk()
    const timer = window.setInterval(() => {
      // Hopp over bakgrunnspolling når appen er skjult og ingenting venter i kø:
      // sparer både mobilbatteri og last på Raspberry Pi-en.
      if (document.visibilityState === 'hidden' && pendingRef.current === 0) return
      void kjørSynk()
    }, 30_000)
    const vedSynlig = () => {
      if (document.visibilityState === 'visible') void kjørSynk()
    }
    document.addEventListener('visibilitychange', vedSynlig)
    window.addEventListener('online', vedSynlig)

    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', vedSynlig)
      window.removeEventListener('online', vedSynlig)
    }
  }, [synkKode, adapter, kjørSynk, pendingRef])

  return kjørSynk
}
