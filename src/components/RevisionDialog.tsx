import { ArkHank } from './Ark'
import { Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { erLøypefil, filtype, useFilslipp, type Slipp } from '../lib/filslipp'
import type { Klasseplan } from '../lib/utkast'
import { Planvarsel } from './Planvarsel'
import { isOcad, readCourseFile } from '../lib/courseFile'
import {
  forslagTilNotat,
  oppsummerFeltendringer,
  type Feltendring,
} from '../lib/commit'
import { preview, type Annotation } from '../lib/annotations'
import {
  diffCourses,
  extensionOf,
  fieldImpact,
  gjenkjenning,
  revisionFileName,
  summarize,
  type ControlChange,
  type CourseRevision,
  type EventNaming,
  type Gjenkjenning,
  type MapRevision,
  type Revision,
  type RevisionDiff,
} from '../lib/revisions'
import { kortKode } from '../lib/control'
import type { Kildeformat } from '../lib/postid'
import type {
  ControlStatus,
  EventData,
  Georef,
  Rasterplassering,
} from '../lib/types'
import type { MapCrs } from '../lib/geo'
import type { Kartvisning } from '../lib/bakgrunnskart'
import { bildestørrelse, rasterformat } from '../lib/rasterkart'
import { GAMMEL_OMAP_FEIL, lesOmapKoordinatsystem, omapFormat } from '../lib/omapLes'
import { lazyNamed } from './lazyNamed'
const GeorefDialog = lazyNamed(() => import('./GeorefDialog'), 'GeorefDialog')
import {
  arvKoordinatsystem,
  sjekkKoordinatsystem,
  type Koordinatsjekk,
} from '../lib/ocadKoordinatsystem'

export interface RevisionDialogProps {
  /** Filer sluppet på vinduet mens dialogen er åpen. Se `useVinduslipp`. */
  slipp?: Slipp | null
  revisions: Revision[]
  /** Løyperevisjonen som gjelder nå, og som nye versjoner sammenliknes mot. */
  current: CourseRevision
  currentMapRevId: string
  /** Navn og dato filnavnene bygges av. */
  naming: EventNaming
  /**
   * Klasseplanen fra arrangørsystemet, når arrangementet har en. En ny løypefil
   * holdes opp mot den før den tas i bruk, se lib/planavvik.ts.
   */
  plan?: Klasseplan | null
  /** Revisjonene det finnes en fil å laste ned for. */
  downloadable: Set<string>
  /**
   * Kartversjoner fra kartarkivet brukeren bare kan bruke, ikke laste ned
   * (`låsteVersjoner` i `lib/kartfilrett.ts`): de har ingen «Last ned».
   */
  låste?: Set<string>
  statuses: Map<string, ControlStatus>
  /** Rettelser gjort i felt som ennå ikke står i løypa. */
  edits: Feltendring[]
  /** Uløste kommentarer, som kan merkes som løst når versjonen lages. */
  openAnnotations: Annotation[]
  /**
   * Skriver rettelsene på postene i `valgte` inn i løypefila som en ny versjon.
   * `løsKommentarer` sier om de uløste kommentarene skal merkes som løst
   * samtidig. Det som kommer tilbake, er de rettelsene fila ikke kunne uttrykke
   * og som må gjøres for hånd — tom liste betyr at alt kom med.
   */
  onCommit: (
    valgte: ReadonlySet<string>,
    note: string | undefined,
    løsKommentarer: boolean,
  ) => Promise<string[]>
  /**
   * Forkaster rettelsene fra felt på én post: ringen, koden og beskrivelsen
   * går tilbake til det løypefila sier.
   */
  onForkast: (controlId: string) => void
  onAddCourse: (
    fileName: string,
    event: EventData,
    buffer: ArrayBuffer,
    note?: string,
  ) => Promise<void>
  onAddMap: (
    fileName: string,
    buffer: ArrayBuffer,
    note?: string,
    /** Plasseringen i kartramma, når kartet er et bilde. */
    raster?: Rasterplassering,
  ) => Promise<void>
  /**
   * Det som trengs for å legge et kartbilde (PNG, JPEG) inn i kartramma
   * arrangementet alt har, så postene blir stående. Uten dette tas bare
   * OCAD-kart imot. Se `plasserIRamme` i lib/rasterkart.ts.
   */
  bildekart?: {
    /** Georefereringen som gjelder nå. Null når kartet ikke er kalibrert. */
    georef: Georef | null
    ramme: MapCrs
    /** Der kartet omtrent ligger, som startutsnitt i bakgrunnskartet. */
    omtrent: { lat: number; lon: number } | null
    sisteVisning: Kartvisning | null
  }
  onActivate: (revisionId: string) => Promise<void>
  onDelete: (revisionId: string) => Promise<void>
  onDownload: (revisionId: string) => Promise<void>
  onSaveNaming: (title: string, eventDate: string) => Promise<void>
  /**
   * Gjør løypefila som er i bruk om fra OCAD til Purple Pen-format, som en ny
   * versjon. Bare satt når den er fra OCAD; se lib/ocadKonvertering.ts.
   */
  onTilPurplePen?: () => Promise<void>
  onClose: () => void
  /**
   * Hvilken del av versjonene som vises. Løypene og kartet hører til hvert sitt
   * område i appen, og den som skal bytte bakgrunnskart, skal ikke måtte lete
   * forbi løypefilene. Uten omfang vises alt, med navn og dato øverst.
   */
  omfang?: 'løype' | 'kart'
  /**
   * Åpner kartversjonen `revId` ved siden av kartet som er i bruk, i
   * `Kartsammenligning`. Uten den vises ikke knappen.
   */
  onSammenlign?: (revId: string) => void
  /**
   * Åpner løypeversjonene i samme kart (`Loypesammenligning`), med `revId`
   * mot versjonen i bruk. Uten `revId` velges paret der.
   */
  onSammenlignLøyper?: (revId?: string) => void
  /** Det samme for en kartfil som er valgt, men ikke tatt i bruk ennå. */
  onSammenlignNy?: (fileName: string, buffer: ArrayBuffer) => void
}

/** En løypefil som er lest, men ikke tatt i bruk ennå. */
interface Forslag {
  fileName: string
  event: EventData
  buffer: ArrayBuffer
  diff: RevisionDiff
  /** Hvor godt den nye fila kjenner igjen postene som er i bruk. */
  gjenkjent: Gjenkjenning
}

/**
 * Versjonene av løypefila og kartet.
 *
 * Et arrangement lever lenger enn én fil. Løypeleggeren flytter poster etter
 * befaring, og de som skal ut i skogen må vite hva som er endret siden sist —
 * ikke bare at det er kommet en ny fil. Derfor vises alltid endringene før en
 * ny versjon tas i bruk, og aldri bare filnavnet.
 */
export function RevisionDialog({
  revisions,
  current,
  currentMapRevId,
  naming,
  plan,
  downloadable,
  låste,
  statuses,
  edits,
  openAnnotations,
  onCommit,
  onForkast,
  onAddCourse,
  onAddMap,
  bildekart,
  onActivate,
  onDelete,
  onDownload,
  onSaveNaming,
  onTilPurplePen,
  onClose,
  omfang,
  onSammenlign,
  onSammenlignLøyper,
  onSammenlignNy,
  slipp = null,
}: RevisionDialogProps) {
  const tittel =
    omfang === 'løype' ? 'Løypeversjoner' : omfang === 'kart' ? 'Bakgrunnskart' : 'Versjoner'

  const [forslag, setForslag] = useState<Forslag | null>(null)
  const [title, setTitle] = useState(naming.title)
  const [eventDate, setEventDate] = useState(naming.eventDate)
  const [nyttKart, setNyttKart] = useState<{
    fileName: string
    buffer: ArrayBuffer
    /** Bildets størrelse, når det nye kartet er et bilde. */
    bilde?: { bredde: number; høyde: number }
    /**
     * Om en OCAD-fil mister georefereringen kartet i bruk har. Se
     * lib/ocadKoordinatsystem.ts.
     */
    koordinater?: Koordinatsjekk
  } | null>(null)
  const [georefererer, setGeorefererer] = useState(false)
  const [note, setNote] = useState('')
  const [vist, setVist] = useState<string | null>(null)
  const [feil, setFeil] = useState<string | null>(null)
  const [jobber, setJobber] = useState<string | null>(null)
  /** Rettelser løypefila ikke kunne uttrykke, fra sist en versjon ble laget. */
  const [merknader, setMerknader] = useState<string[]>([])
  /**
   * Filnavnet rettelsene nettopp ble skrevet inn i, eller null.
   *
   * Settes uansett om det kom merknader eller ikke: også en patching som gikk
   * helt gjennom skal ende i en oppfordring om å se over fila i
   * løypeleggerprogrammet. Merknadene sier hva appen *vet* at den ikke fikk med;
   * de kan ikke si noe om det den skrev uten å forstå følgene.
   */
  const [skrevetTil, setSkrevetTil] = useState<string | null>(null)

  const løyper = revisions.filter(
    (r): r is CourseRevision => r.kind === 'løype',
  )
  const kart = revisions.filter((r): r is MapRevision => r.kind === 'kart')

  /** Plasseringen til bildekartet som er i bruk, når det er et bilde. */
  const gjeldendeRaster = kart.find((r) => r.id === currentMapRevId)?.raster
  const sammeStørrelse = Boolean(
    nyttKart?.bilde &&
      gjeldendeRaster &&
      gjeldendeRaster.bredde === nyttKart.bilde.bredde &&
      gjeldendeRaster.høyde === nyttKart.bilde.høyde,
  )

  const lesLøypefil = async (file: File) => {
    setFeil(null)
    try {
      const { event, buffer } = await readCourseFile(file)
      setForslag({
        fileName: file.name,
        event,
        buffer,
        diff: diffCourses(current.event, event),
        gjenkjent: gjenkjenning(current.event, event, statuses),
      })
    } catch (err) {
      setForslag(null)
      setFeil(err instanceof Error ? err.message : 'Klarte ikke å lese løypefila.')
    }
  }

  const lesKartfil = async (file: File) => {
    setFeil(null)
    let buffer: ArrayBuffer
    try {
      buffer = await file.arrayBuffer()
    } catch {
      // Typisk en fil i en skytjeneste som ikke er lastet ned til enheten.
      setNyttKart(null)
      setFeil(`Klarte ikke å lese «${file.name}».`)
      return
    }
    const format = rasterformat(buffer)
    if (format) {
      setNyttKart(null)
      if (!bildekart?.georef) {
        // Uten georeferering vet ikke appen hvor postene ligger i terrenget,
        // og da finnes det ingenting å legge bildet inn etter.
        setFeil(
          'Kartet som er i bruk må være georeferert eller kalibrert før et bilde kan ta over for det. Kalibrer kartet under Innstillinger først.',
        )
        return
      }
      try {
        setNyttKart({
          fileName: file.name,
          buffer,
          bilde: await bildestørrelse(buffer, format),
        })
      } catch (err) {
        setFeil(err instanceof Error ? err.message : `Klarte ikke å lese «${file.name}».`)
      }
      return
    }
    const omap = omapFormat(buffer)
    if (omap === 'gammel') {
      setNyttKart(null)
      setFeil(GAMMEL_OMAP_FEIL)
      return
    }
    const erOmapXml = omap === 'xml'
    if (!erOmapXml && !isOcad(buffer)) {
      setNyttKart(null)
      setFeil(
        `«${file.name}» er hverken en OCAD-fil (.ocd), OpenOrienteering Mapper-fil (.omap/.xmap) eller et bilde (.png, .jpg).`,
      )
      return
    }
    // Postene står i ramma til det første kartet. Var det et bilde, er ramma
    // laget av georefereringen, og et vektorkart har sin egen. Å bytte ville
    // flyttet alle postene uten at noe så galt ut.
    if (kart.length > 0 && kart.every((r) => r.raster)) {
      setNyttKart(null)
      setFeil(
        'Løypene er lagt på et bildekart, og et vektorkart har et annet koordinatsystem. Å bytte til vektorkart støttes ikke ennå — postene ville havnet på feil sted.',
      )
      return
    }
    // En ny utgave av kartet kan være lagret med koordinatsystemet nullstilt.
    // Da forsvinner GPS-en uten at noe ser galt ut, så det sies fra før
    // kartet tas i bruk. En kalibrering gjort for hånd ligger på arrangementet
    // og overlever byttet, og da er det ingenting å miste.
    let koordinater: Koordinatsjekk | undefined
    if (bildekart && bildekart.georef?.kind !== 'kalibrering') {
      if (erOmapXml) {
        if (bildekart.ramme.code) {
          const nyCrs = lesOmapKoordinatsystem(buffer)
          koordinater = nyCrs?.code ? { kind: 'ok' } : { kind: 'mangler' }
        }
      } else {
        koordinater = sjekkKoordinatsystem(buffer, bildekart.ramme)
      }
    }
    setNyttKart({ fileName: file.name, buffer, koordinater })
  }

  /** Løypefiler tas imot der løypene er, kart der kartene er. */
  const taImot = async (filer: File[]) => {
    const fil = filer[0]
    if (!fil) return
    const type = filtype(fil)
    if (type === 'spor') {
      setFeil('GPX- og FIT-spor lastes opp under Spor.')
    } else if (await erLøypefil(fil)) {
      if (omfang === 'kart') setFeil('Løypefiler tas imot under Løyper.')
      else await lesLøypefil(fil)
    } else if (omfang === 'løype') {
      setFeil('Kart tas imot under Kart.')
    } else {
      await lesKartfil(fil)
    }
  }
  const sisteSlipp = useRef<number | null>(null)
  useEffect(() => {
    if (!slipp || sisteSlipp.current === slipp.id) return
    sisteSlipp.current = slipp.id
    void taImot(slipp.filer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slipp])
  const løypeslipp = useFilslipp((f) => void lesLøypefil(f[0]))
  const kartslipp = useFilslipp((f) => void lesKartfil(f[0]))

  /**
   * Kjører en handling, og sier om den gikk.
   *
   * Merknadene fra sist en versjon ble laget blir stående gjennom handlinger
   * som ikke bytter løype: «åpne versjonen i løypeleggerprogrammet» er en
   * oppfordring om å laste den ned, og skal ikke forsvinne i det man gjør det.
   * Se `glemMerknader`.
   */
  const kjør = async (
    hva: string,
    handling: () => Promise<void>,
  ): Promise<boolean> => {
    setFeil(null)
    setJobber(hva)
    try {
      await handling()
      return true
    } catch (err) {
      setFeil(err instanceof Error ? err.message : String(err))
      return false
    } finally {
      setJobber(null)
    }
  }

  /** Merknadene gjelder løypa som var i bruk. Byttes den, er de utdaterte. */
  const glemMerknader = () => {
    setMerknader([])
    setSkrevetTil(null)
  }

  return (
    // Dialogen lukkes ikke mens noe pågår: merknadene fra «Lag versjon» og en
    // eventuell feil vises her, og ville ellers gått til en dialog som er borte.
    <div className="overlegg" onClick={jobber ? undefined : onClose}>
      <div
        className="dialog"
        role="dialog"
        aria-label={tittel}
        onClick={(e) => e.stopPropagation()}
      >
        <ArkHank onClose={jobber ? () => {} : onClose} />
        <h2>{tittel}</h2>

        {/* --- Navn og dato: det filnavnene ved nedlasting bygges av --- */}
        {!omfang && (
        <details style={{ marginBottom: 'var(--rom-4)' }}>
          <summary className="hjelp">
            {naming.eventDate} · {naming.title}
          </summary>
          <div className="felt" style={{ marginTop: 'var(--rom-2)' }}>
            <label htmlFor="rev-navn">Navn på løpet</label>
            <input
              id="rev-navn"
              type="text"
              autoComplete="off"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </div>
          <div className="felt">
            <label htmlFor="rev-dato">Dato for løpet</label>
            <input
              id="rev-dato"
              type="date"
              value={eventDate}
              onChange={(e) => setEventDate(e.target.value)}
            />
          </div>
          <button
            disabled={
              Boolean(jobber) ||
              !title.trim() ||
              !eventDate ||
              (title === naming.title && eventDate === naming.eventDate)
            }
            onClick={() =>
              void kjør('Lagrer …', () =>
                onSaveNaming(title.trim(), eventDate),
              )
            }
          >
            Lagre navn og dato
          </button>
        </details>
        )}

        {omfang !== 'kart' && (<>
        {/* --- Endringer gjort i appen, som kan bli en versjon --- */}
        <Feltendringer
          edits={edits}
          openAnnotations={openAnnotations}
          nesteNummer={nesteNummer(løyper)}
          filnavn={current.fileName}
          // Rettelsene skrives inn i den fila versjonen ble lastet opp som, så
          // uten den fila på enheten er det ingenting å skrive i.
          harLøypefil={downloadable.has(current.id)}
          jobber={jobber}
          onForkast={onForkast}
          onCommit={(valgte, notat, løsKommentarer) =>
            kjør('Skriver rettelsene inn i løypefila …', async () => {
              glemMerknader()
              // Filnavnet leses før kallet: etterpå er `current` den nye
              // versjonen, og det er fila rettelsene gikk inn i vi vil nevne.
              const fil = current.fileName
              setMerknader(await onCommit(valgte, notat, løsKommentarer))
              setSkrevetTil(fil)
            })
          }
        />


        {/* --- Løyperevisjoner --- */}
        <p className="gruppe-tittel">Løypefil</p>
        {onSammenlignLøyper && (
          <div className="knapperad" style={{ marginBottom: 'var(--rom-2)' }}>
            <button
              data-omvisning="sammenlign-loyper"
              disabled={Boolean(jobber)}
              title="Se to versjoner av løypene i samme kart, eller utkastet mot versjonen i bruk"
              onClick={() => onSammenlignLøyper()}
            >
              Sammenlign løypeversjoner
            </button>
          </div>
        )}
        {løyper.map((rev) => {
          const erAktiv = rev.id === current.id
          const diff = vist === rev.id ? diffCourses(rev.event, current.event) : null
          return (
            <div key={rev.id} className={`versjon ${erAktiv ? 'aktiv' : ''}`}>
              <div className="versjon-topp">
                <strong>Versjon {rev.n}</strong>
                {erAktiv && <span className="merkelapp">I bruk</span>}
                <span className="versjon-dato">{dato(rev.at)}</span>
              </div>
              {/* Versjoner laget i appen bærer filnavnet til versjonen de ble
                  skrevet inn i, og det er ikke et navn noen lastet opp. Da sier
                  vi hvor rettelsene kom fra i stedet. */}
              <small>
                {rev.source === 'app' ? 'Endret i appen' : rev.fileName}
                {rev.by ? ` · ${rev.by}` : ''} · {rev.event.controls.length} poster
              </small>
              {rev.note && <p className="versjon-notat">{rev.note}</p>}

              {/* Følger versjonen, ikke enheten som lagde den: en i laget som
                  fikk den gjennom synken har like god grunn til å vite at fila
                  er patchet av appen. Bare på den som er i bruk — det er den
                  kart trykkes fra, og eldre utgaver er ingen i fare for å bruke. */}
              {rev.source === 'app' && erAktiv && (
                <p className="hjelp" style={{ margin: 'var(--rom-1) 0 0' }}>
                  Fila er patchet av appen. Se over den i {programFor(rev.fileName)}{' '}
                  før kart trykkes av denne versjonen.
                </p>
              )}

              <div className="knapperad" style={{ marginTop: 'var(--rom-2)' }}>
                <LastNed
                  revision={rev}
                  naming={naming}
                  downloadable={downloadable}
                  jobber={jobber}
                  onDownload={() => void kjør('Laster ned …', () => onDownload(rev.id))}
                />
                {erAktiv && onTilPurplePen && downloadable.has(rev.id) && (
                  <button
                    disabled={Boolean(jobber)}
                    title="Lag en ny versjon i Purple Pen-format (.ppen), der løypeleggeren kan lagre alt. OCAD-fila blir liggende som denne versjonen."
                    onClick={() =>
                      void kjør('Gjør om til Purple Pen …', () => {
                        glemMerknader()
                        return onTilPurplePen()
                      })
                    }
                  >
                    Gjør om til Purple Pen
                  </button>
                )}
                {!erAktiv && (
                  <button
                    onClick={() => setVist(vist === rev.id ? null : rev.id)}
                  >
                    {vist === rev.id ? 'Skjul endringer' : 'Vis endringer'}
                  </button>
                )}
                {!erAktiv && onSammenlignLøyper && (
                  <button
                    disabled={Boolean(jobber)}
                    title={`Versjon ${rev.n} og versjonen i bruk i samme kart`}
                    onClick={() => onSammenlignLøyper(rev.id)}
                  >
                    Sammenlign i kartet
                  </button>
                )}
                {!erAktiv && (
                  <button
                    disabled={Boolean(jobber)}
                    onClick={() =>
                      void kjør('Bytter versjon …', () => {
                        glemMerknader()
                        return onActivate(rev.id)
                      })
                    }
                  >
                    Ta i bruk
                  </button>
                )}
                {!erAktiv && løyper.length > 1 && (
                  <button
                    className="fare"
                    disabled={Boolean(jobber)}
                    onClick={() => {
                      if (confirm(`Slette versjon ${rev.n} av løypefila?`)) {
                        void kjør('Sletter …', () => onDelete(rev.id))
                      }
                    }}
                  >
                    Slett
                  </button>
                )}
              </div>

              {diff && (
                <div style={{ marginTop: 'var(--rom-2)' }}>
                  <p className="hjelp" style={{ margin: '0 0 var(--rom-2)' }}>
                    Fra versjon {rev.n} til versjon {current.n}: {summarize(diff)}
                  </p>
                  <DiffView diff={diff} statuses={statuses} />
                </div>
              )}
            </div>
          )
        })}

        {/* --- Ny løypefil, med endringene før den tas i bruk --- */}
        {forslag ? (
          <div className="kort" style={{ marginBottom: 'var(--rom-4)' }}>
            <h2 style={{ fontSize: '0.95rem' }}>{forslag.fileName}</h2>
            <p className="hjelp" style={{ margin: '0 0 var(--rom-2)' }}>
              Blir versjon {nesteNummer(løyper)} · {summarize(forslag.diff)}
            </p>

            <Gjenkjenningsvarsel gjenkjent={forslag.gjenkjent} />

            <DiffView diff={forslag.diff} statuses={statuses} />
            {/* Klassene og løypene i den nye fila mot planen. Hindrer ikke at
                versjonen tas i bruk; det kan være planen som skal endres. */}
            <Planvarsel plan={plan} løyper={forslag.event.courses} />

            <div className="felt" style={{ marginTop: 'var(--rom-3)' }}>
              <label htmlFor="rev-note">Hva er endret? (valgfritt)</label>
              <input
                id="rev-note"
                type="text"
                autoComplete="off"
                placeholder="Flyttet 12 og 14 etter befaring"
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
            </div>

            <div className="knapperad">
              <button
                className="primar"
                disabled={Boolean(jobber)}
                onClick={() =>
                  void kjør('Tar i bruk …', async () => {
                    glemMerknader()
                    await onAddCourse(
                      forslag.fileName,
                      forslag.event,
                      forslag.buffer,
                      note.trim() || undefined,
                    )
                    setForslag(null)
                    setNote('')
                  })
                }
              >
                Ta i bruk
              </button>
              <button onClick={() => setForslag(null)} disabled={Boolean(jobber)}>
                Avbryt
              </button>
            </div>
          </div>
        ) : (
          <label
            className={`filfelt ${løypeslipp.over ? 'over' : ''}`}
            style={{ marginTop: 'var(--rom-2)' }}
            {...løypeslipp.props}
          >
            <input
              type="file"
              onChange={(e) => {
                const f = e.target.files?.[0]
                if (f) void lesLøypefil(f)
              }}
            />
            Last opp eller slipp ny løypefil (.ppen eller .ocd)
          </label>
        )}
        </>)}

        {omfang !== 'løype' && (<>
        {/* --- Kart --- */}
        <p className="gruppe-tittel">Bakgrunnskart</p>
        {kart.map((rev) => {
          const erAktiv = rev.id === currentMapRevId
          // Uten kartfila er det ingenting å vise postene på, så versjonen kan
          // ikke tas i bruk. Typisk fordi arrangementet er over et år gammelt og
          // filene er ryddet bort, se lib/opprydding.ts.
          const harFil = downloadable.has(rev.id)
          return (
            <div key={rev.id} className={`versjon ${erAktiv ? 'aktiv' : ''}`}>
              <div className="versjon-topp">
                <strong>Versjon {rev.n}</strong>
                {erAktiv && <span className="merkelapp">I bruk</span>}
                <span className="versjon-dato">{dato(rev.at)}</span>
              </div>
              <small>
                {rev.fileName}
                {rev.by ? ` · ${rev.by}` : ''}
                {rev.byteLength ? ` · ${(rev.byteLength / 1e6).toFixed(1)} MB` : ''}
              </small>
              {rev.note && <p className="versjon-notat">{rev.note}</p>}
              {!harFil && (
                <p className="hjelp" style={{ margin: 'var(--rom-1) 0 0' }}>
                  Kartfila ligger ikke på enheten. Gamle versjoner ryddes bort når
                  arrangementet er over et år; last opp kartet på nytt for å
                  bruke det igjen.
                </p>
              )}

              <div className="knapperad" style={{ marginTop: 'var(--rom-2)' }}>
                <LastNed
                  revision={rev}
                  naming={naming}
                  downloadable={downloadable}
                  bareBruk={låste?.has(rev.id) ?? false}
                  jobber={jobber}
                  onDownload={() => void kjør('Laster ned …', () => onDownload(rev.id))}
                />
                {!erAktiv && harFil && (
                  <button
                    disabled={Boolean(jobber)}
                    onClick={() =>
                      void kjør('Bytter kart …', () => onActivate(rev.id))
                    }
                  >
                    Ta i bruk
                  </button>
                )}
                {!erAktiv && harFil && onSammenlign && (
                  <button disabled={Boolean(jobber)} onClick={() => onSammenlign(rev.id)}>
                    Sammenlign
                  </button>
                )}
                {!erAktiv && kart.length > 1 && (
                  <button
                    className="fare"
                    disabled={Boolean(jobber)}
                    onClick={() => {
                      if (confirm(`Slette versjon ${rev.n} av kartet?`)) {
                        void kjør('Sletter …', () => onDelete(rev.id))
                      }
                    }}
                  >
                    Slett
                  </button>
                )}
              </div>
            </div>
          )
        })}

        {nyttKart ? (
          <div className="kort" style={{ marginTop: 'var(--rom-2)' }}>
            <h2 style={{ fontSize: '0.95rem' }}>{nyttKart.fileName}</h2>
            <p className="hjelp" style={{ margin: '0 0 var(--rom-2)' }}>
              Blir versjon {nesteNummer(kart)} ·{' '}
              {(nyttKart.buffer.byteLength / 1e6).toFixed(1)} MB.{' '}
              {nyttKart.bilde
                ? sammeStørrelse
                  ? 'Bildet er like stort som det som er i bruk. Er det samme utsnitt, kan det ligge på samme sted; ellers må det georefereres.'
                  : 'Kartet er et bilde, og må georefereres så postene blir stående der de står i terrenget.'
                : 'Kartet byttes med én gang, og appen leser det på nytt.'}
            </p>
            {nyttKart.koordinater?.kind === 'kan-arve' && (
              <p className="varsel" style={{ margin: '0 0 var(--rom-2)' }}>
                <strong>Kartfila mangler koordinatsystem.</strong> Origo og
                målestokk er de samme som i kartet som er i bruk, så appen kan
                sette {nyttKart.koordinater.navn} inn i fila. Uten det vises ikke
                GPS-posisjonen i kartet. Rett gjerne kartet i OCAD også, så neste
                utgave har det med.
              </p>
            )}
            {nyttKart.koordinater?.kind === 'mangler' && (
              <p className="varsel" style={{ margin: '0 0 var(--rom-2)' }}>
                <strong>Kartfila mangler koordinatsystem</strong>, og den ligger
                ikke likt med kartet som er i bruk. Tas den i bruk, må kartet
                kalibreres før GPS-posisjonen vises. Rett heller kartet i OCAD og
                last det opp på nytt.
              </p>
            )}
            <div className="knapperad">
              {nyttKart.bilde ? (
                <>
                  {/* Samme piksler som bildet som er i bruk: da er det som regel
                      en rettet utgave av det samme kartet, og ligger på samme
                      sted. */}
                  {sammeStørrelse && (
                    <button
                      className="primar"
                      disabled={Boolean(jobber)}
                      onClick={() =>
                        void kjør('Leser kartet …', async () => {
                          await onAddMap(
                            nyttKart.fileName,
                            nyttKart.buffer,
                            undefined,
                            gjeldendeRaster,
                          )
                          setNyttKart(null)
                        })
                      }
                    >
                      Samme utsnitt som før
                    </button>
                  )}
                  <button
                    className={sammeStørrelse ? '' : 'primar'}
                    disabled={Boolean(jobber)}
                    onClick={() => setGeorefererer(true)}
                  >
                    Georeferer kartet
                  </button>
                </>
              ) : (
                <>
                  {nyttKart.koordinater?.kind === 'kan-arve' && bildekart && (
                    <button
                      className="primar"
                      disabled={Boolean(jobber)}
                      onClick={() =>
                        void kjør('Leser kartet …', async () => {
                          await onAddMap(
                            nyttKart.fileName,
                            arvKoordinatsystem(nyttKart.buffer, bildekart.ramme),
                            `Koordinatsystemet (${bildekart.ramme.name ?? `EPSG:${bildekart.ramme.code}`}) arvet fra forrige kart`,
                          )
                          setNyttKart(null)
                        })
                      }
                    >
                      Ta i bruk med koordinatsystem
                    </button>
                  )}
                  <button
                    className={
                      nyttKart.koordinater && nyttKart.koordinater.kind !== 'ok'
                        ? ''
                        : 'primar'
                    }
                    disabled={Boolean(jobber)}
                    onClick={() =>
                      void kjør('Leser kartet …', async () => {
                        await onAddMap(nyttKart.fileName, nyttKart.buffer)
                        setNyttKart(null)
                      })
                    }
                  >
                    {nyttKart.koordinater && nyttKart.koordinater.kind !== 'ok'
                      ? 'Ta i bruk uten koordinatsystem'
                      : 'Ta i bruk'}
                  </button>
                </>
              )}
              {!nyttKart.bilde && onSammenlignNy && (
                <button
                  disabled={Boolean(jobber)}
                  onClick={() => onSammenlignNy(nyttKart.fileName, nyttKart.buffer)}
                >
                  Sammenlign med kartet i bruk
                </button>
              )}
              <button onClick={() => setNyttKart(null)} disabled={Boolean(jobber)}>
                Avbryt
              </button>
            </div>
          </div>
        ) : (
          <label
            className={`filfelt ${kartslipp.over ? 'over' : ''}`}
            style={{ marginTop: 'var(--rom-2)' }}
            {...kartslipp.props}
          >
            <input
              type="file"
              onChange={(e) => {
                const f = e.target.files?.[0]
                if (f) void lesKartfil(f)
              }}
            />
            Last opp eller slipp nytt bakgrunnskart (.ocd, .omap/.xmap{bildekart ? ', .png, .jpg' : ''})
          </label>
        )}

        {georefererer && nyttKart?.bilde && bildekart?.georef && (
          <Suspense fallback={null}>
            <GeorefDialog
              navn={nyttKart.fileName}
              buffer={nyttKart.buffer}
              størrelse={nyttKart.bilde}
              målestokk={bildekart.ramme.scale}
              iRamme={{ georef: bildekart.georef, ramme: bildekart.ramme }}
              omtrent={bildekart.omtrent}
              sisteVisning={bildekart.sisteVisning}
              egenPosisjon={null}
              onFerdig={(plassering) => {
                setGeorefererer(false)
                void kjør('Leser kartet …', async () => {
                  await onAddMap(nyttKart.fileName, nyttKart.buffer, undefined, plassering)
                  setNyttKart(null)
                })
              }}
              onClose={() => setGeorefererer(false)}
            />
          </Suspense>
        )}
        </>)}

        {/* Rettelser som ikke kunne skrives inn. Står de ikke her, er de i fila —
            og en fil som ser komplett ut uten å være det, er verre enn beskjed. */}
        {merknader.length > 0 && (
          <div className="varsel" style={{ marginTop: 'var(--rom-4)' }}>
            <strong>Dette kom ikke med i løypefila</strong> og må rettes for hånd
            i {current.fileName}:
            <ul style={{ margin: 'var(--rom-2) 0 0', paddingLeft: 'var(--rom-4)' }}>
              {merknader.map((merknad, i) => (
                <li key={i}>{merknad}</li>
              ))}
            </ul>
          </div>
        )}

        {/* Kommer uansett om patchingen meldte noe eller ikke. Appen har endret
            en fil løypeleggeren eier, og den kan ikke se om resultatet ble slik
            det var ment — bare om den selv fikk skrevet det den forsto. Å la
            versjonen gå rett til trykk uten at noen har åpnet den, er den ene
            feilen som ikke oppdages før kartene er skrevet ut. */}
        {skrevetTil && (
          <div
            className="varsel"
            style={{ marginTop: merknader.length > 0 ? 0 : 'var(--rom-4)' }}
          >
            <strong>Åpne versjonen i {programFor(skrevetTil)} og se over den</strong>{' '}
            før du trykker kart av den. Rettelsene er skrevet inn i «{skrevetTil}»
            — appen endret det den forsto og lot resten stå, men den kan ikke se om
            resultatet ble riktig.
          </div>
        )}

        {feil && <p className="feil">{feil}</p>}
        {jobber && <p className="hjelp">{jobber}</p>}

        <div className="knapperad fyll" style={{ marginTop: 'var(--rom-4)' }}>
          <button onClick={onClose} disabled={Boolean(jobber)}>
            Lukk
          </button>
        </div>
      </div>
    </div>
  )
}

/**
 * Rettelsene som er gjort i felt, og som kan skrives inn i løypefila.
 *
 * En ring dratt dit posten faktisk står, en kode rettet til den som henger på
 * enheten, en beskrivelse som ikke stemte: alt dette lever på statusen og spres
 * til laget med én gang, men løypa selv blir liggende med det løypeleggeren
 * tegnet. Da kan ingen se om «flyttet 40 m» er gjort eller gjenstår.
 *
 * Å lage en versjon her skriver rettelsene inn i den løypefila versjonen ble
 * lastet opp som, og gir en fil som kan åpnes i Purple Pen eller OCAD igjen.
 * Løypeleggeren plukker selv hvilke rettelser som skal med — resten blir
 * stående som forslag, og kan tas med senere.
 *
 * Kortet er bare der når det er noe å ta med. Er alt skrevet inn i løypa, er det
 * ingenting å be om.
 */
function Feltendringer({
  edits,
  openAnnotations,
  nesteNummer,
  filnavn,
  harLøypefil,
  jobber,
  onCommit,
  onForkast,
}: {
  edits: Feltendring[]
  openAnnotations: Annotation[]
  nesteNummer: number
  /** Fila rettelsene skrives inn i — den gjeldende versjonen ble lastet opp som. */
  filnavn: string
  /** Om den fila ligger på enheten. Uten den kan ingen versjon lages her. */
  harLøypefil: boolean
  jobber: string | null
  onCommit: (
    valgte: ReadonlySet<string>,
    note: string | undefined,
    løsKommentarer: boolean,
  ) => Promise<boolean>
  onForkast: (controlId: string) => void
}) {
  // Null betyr «ikke rørt», og da vises forslaget. Et tomt felt brukeren selv
  // har tømt, skal ikke fylles på nytt.
  const [notat, setNotat] = useState<string | null>(null)
  const [løsKommentarer, setLøsKommentarer] = useState(false)
  /**
   * Postene som er tatt vekk fra versjonen, ikke de som er med.
   *
   * Alt er med til noen sier noe annet, og en rettelse som kommer inn fra laget
   * mens dialogen står åpen skal også være med — ellers ville den blitt utelatt
   * uten at noen valgte det.
   */
  const [fravalgte, setFravalgte] = useState<ReadonlySet<string>>(new Set())
  /**
   * Posten som venter på at forkastingen bekreftes. Rettelsen er gjort i
   * skogen og kan ikke hentes tilbake, så ett trykk er ikke nok.
   */
  const [forkaster, setForkaster] = useState<string | null>(null)

  if (edits.length === 0) return null

  const valgte = edits.filter((e) => !fravalgte.has(e.controlId))
  const tekst = notat ?? forslagTilNotat(valgte)
  const program = programFor(filnavn)

  const veksle = (controlId: string) => {
    setFravalgte((før) => {
      const neste = new Set(før)
      if (neste.has(controlId)) neste.delete(controlId)
      else neste.add(controlId)
      return neste
    })
  }

  return (
    <div className="kort" style={{ marginBottom: 'var(--rom-4)' }}>
      <h2 style={{ fontSize: '0.95rem' }}>Endringer gjort i appen</h2>
      <p className="hjelp" style={{ margin: '0 0 var(--rom-2)' }}>
        {valgte.length === 0
          ? 'Ingen rettelser er plukket ut'
          : `Blir versjon ${nesteNummer} · ${oppsummerFeltendringer(valgte)}`}
      </p>

      <ul className="diff plukk">
        {edits.map((endring) => {
          const med = !fravalgte.has(endring.controlId)
          return (
            <li key={endring.controlId} className={med ? '' : 'utenfor'}>
              <label>
                <input
                  type="checkbox"
                  checked={med}
                  aria-label={`Ta med ${endring.label}`}
                  onChange={() => veksle(endring.controlId)}
                />
                {/* Nøytral merkelapp, ikke den røde `flyttet` fra versjonsdiffen:
                    der betyr rødt at noen må ut i skogen igjen, mens dette er noe
                    som alt er gjort der ute. */}
                <span className="diff-art">{ARTNAVN_FELT[endring.arter[0]]}</span>
                <span className="diff-tekst">
                  <strong>{endring.label}</strong>
                  <small>{beskrivFeltendring(endring)}</small>
                </span>
              </label>
              {forkaster === endring.controlId ? (
                <span className="knapperad">
                  <button
                    className="fare"
                    disabled={!!jobber}
                    onClick={() => {
                      onForkast(endring.controlId)
                      setForkaster(null)
                    }}
                  >
                    Forkast rettelsen
                  </button>
                  <button onClick={() => setForkaster(null)}>Avbryt</button>
                </span>
              ) : (
                <button
                  disabled={!!jobber}
                  aria-label={`Forkast rettelsen på ${endring.label}`}
                  onClick={() => setForkaster(endring.controlId)}
                >
                  Forkast
                </button>
              )}
            </li>
          )
        })}
      </ul>

      <div className="felt" style={{ marginTop: 'var(--rom-3)' }}>
        <label htmlFor="felt-note">Hva er endret?</label>
        <input
          id="felt-note"
          type="text"
          autoComplete="off"
          placeholder="Flyttet 12 og 14 etter befaring"
          value={tekst}
          onChange={(e) => setNotat(e.target.value)}
        />
      </div>

      {/* Kommentarene er ofte nettopp det som er rettet: «her er det for tett,
          flytt posten hit». Da hører det å lukke dem sammen med versjonen. */}
      {openAnnotations.length > 0 && (
        <label className="avkryss">
          <input
            type="checkbox"
            checked={løsKommentarer}
            onChange={(e) => setLøsKommentarer(e.target.checked)}
          />
          <span>
            Merk {openAnnotations.length} uløst
            {openAnnotations.length === 1 ? ' kommentar' : 'e kommentarer'} som
            løst
            <small>
              {openAnnotations
                .slice(0, 3)
                .map((a) => preview(a.text, 40))
                .join(' · ')}
              {openAnnotations.length > 3 ? ' …' : ''}
            </small>
          </span>
        </label>
      )}

      {/* Uten originalfila er det ingen versjon å lage her, og da skal det stå
          hva som må gjøres i stedet framfor at knappen bare er grå. */}
      {!harLøypefil && (
        <p className="varsel" style={{ marginTop: 'var(--rom-3)' }}>
          Løypefila «{filnavn}» ligger ikke på enheten, så rettelsene kan ikke
          skrives inn i den. Last opp løypefila nedenfor — da blir den en versjon,
          og rettelsene kan skrives inn i den etterpå.
        </p>
      )}

      <div className="knapperad" style={{ marginTop: 'var(--rom-3)' }}>
        <button
          className="primar"
          disabled={Boolean(jobber) || !harLøypefil || valgte.length === 0}
          onClick={() => {
            void onCommit(
              new Set(valgte.map((e) => e.controlId)),
              tekst.trim() || undefined,
              løsKommentarer,
            ).then((gikk) => {
              // Bare når versjonen faktisk ble laget. Feilet skrivingen, skal
              // utvalget og forklaringen stå, så et nytt forsøk ikke begynner
              // med alt huket på igjen.
              if (!gikk) return
              setNotat(null)
              setLøsKommentarer(false)
              setFravalgte(new Set())
            })
          }}
        >
          Lag versjon {nesteNummer}
        </button>
      </div>

      <p className="hjelp" style={{ marginBottom: 0 }}>
        De valgte rettelsene skrives inn i «{filnavn}», og avkryssingen står. Appen
        endrer posisjoner, koder og beskrivelser og lar resten av fila stå — se
        over den i {program} etterpå. Rettelser som ikke er med, blir stående som
        forslag.
      </p>
    </div>
  )
}

/**
 * Programmet en løypefil hører til, til beskjeder om hvor den må sjekkes.
 *
 * Navnet på programmet framfor «løypeleggerprogrammet»: den som skal åpne fila
 * har ett av dem på maskinen, og vet hvilket.
 */
function programFor(fileName: string): string {
  return extensionOf(fileName) === '.ppen' ? 'Purple Pen' : 'OCAD'
}

const ARTNAVN_FELT: Record<Feltendring['arter'][number], string> = {
  flyttet: 'Flyttet',
  kode: 'Ny kode',
  beskrivelse: 'Beskrivelse',
}

function beskrivFeltendring(endring: Feltendring): string {
  const deler: string[] = []
  if (endring.movedM !== undefined) {
    deler.push(`${Math.round(endring.movedM)} m`)
  }
  if (endring.fraKode) {
    deler.push(`kode ${endring.fraKode} → ${endring.tilKode ?? '–'}`)
  }
  deler.push(...(endring.beskrivelser ?? []))
  if (endring.by) deler.push(endring.by)
  return deler.join(' · ')
}

/**
 * Nedlastingsknappen, med filnavnet den vil gi som forklaring.
 *
 * Arrangementer fra før originalfilene ble tatt vare på, har ingen løypefil å
 * gi tilbake. Da er knappen borte framfor å gi en feilmelding når den trykkes.
 */
function LastNed({
  revision,
  naming,
  downloadable,
  bareBruk = false,
  jobber,
  onDownload,
}: {
  revision: Revision
  naming: EventNaming
  downloadable: Set<string>
  /** Et kart fra kartarkivet brukeren bare kan bruke, se `lib/kartfilrett.ts`. */
  bareBruk?: boolean
  jobber: string | null
  onDownload: () => void
}) {
  if (!downloadable.has(revision.id) || bareBruk) return null

  const navn = revisionFileName(
    revision,
    naming,
    extensionOf(revision.fileName) || (revision.kind === 'kart' ? '.ocd' : ''),
  )
  return (
    <button disabled={Boolean(jobber)} onClick={onDownload} title={navn}>
      Last ned
    </button>
  )
}

const PROGRAMNAVN: Record<Kildeformat, string> = {
  ppen: 'Purple Pen',
  ocad: 'OCAD',
}

/**
 * Beskjed om hvordan den nye fila kjenner igjen postene som er i bruk.
 *
 * Står stille når det ikke er noe å si — samme program, alle postene på plass —
 * som er det vanlige. Den er til for de to gangene i et løps liv der det er noe
 * å vite: løypeleggeren har byttet program, eller en post det er gjort arbeid på
 * er ikke med videre. Begge deler er lov, og begge er verdt å se før man trykker
 * «Ta i bruk» framfor å oppdage det i skogen dagen etter.
 */
function Gjenkjenningsvarsel({ gjenkjent }: { gjenkjent: Gjenkjenning }) {
  const { formatbytte, omkoblet, mister } = gjenkjent
  if (!formatbytte && mister.length === 0) return null

  return (
    <>
      {formatbytte && (
        <p className="advarsel">
          Fila er laget i {PROGRAMNAVN[formatbytte.til]}, mens versjonen som
          gjelder kommer fra {PROGRAMNAVN[formatbytte.fra]}. De to programmene
          navngir postene helt ulikt, så postene finnes igjen på hvor de står i
          terrenget framfor på navnet sitt.{' '}
          {omkoblet === 0
            ? 'Ingen poster måtte kobles om.'
            : `${omkoblet} ${omkoblet === 1 ? 'post er' : 'poster er'} koblet om, og avkryssinger, tildelinger og kommentarer følger med.`}
        </p>
      )}
      {mister.length > 0 && (
        <p className="advarsel">
          {mister.length === 1
            ? 'Én post det er gjort arbeid på, finnes ikke i den nye løypa'
            : `${mister.length} poster det er gjort arbeid på, finnes ikke i den nye løypa`}
          : {mister.map((c) => kortKode(c)).join(', ')}. Det som er krysset av på
          dem blir stående i basen, men vises ikke lenger.
        </p>
      )}
    </>
  )
}

/** Endringene mellom to versjoner, med det som haster øverst. */
function DiffView({
  diff,
  statuses,
}: {
  diff: RevisionDiff
  statuses: Map<string, ControlStatus>
}) {
  const rammet = useMemo(() => fieldImpact(diff, statuses), [diff, statuses])

  if (
    diff.controls.length === 0 &&
    diff.courses.length === 0 &&
    !diff.scaleChange
  ) {
    return <p className="hjelp">Ingen endringer i poster eller løyper.</p>
  }

  return (
    <>
      {diff.scaleChange && (
        <p className="varsel">
          Målestokken er endret fra 1:{diff.scaleChange.from} til 1:
          {diff.scaleChange.to}. Da ligger postene et annet sted i terrenget enn
          før, og avstandene under kan ikke stoles på.
        </p>
      )}

      {rammet.length > 0 && (
        <p className="varsel">
          {rammet.length === 1
            ? 'Én post som alt er satt ut, er'
            : `${rammet.length} poster som alt er satt ut, er`}{' '}
          flyttet eller fjernet i denne versjonen:{' '}
          {rammet.map((e) => e.label).join(', ')}. Noen må ut i skogen igjen.
        </p>
      )}

      {diff.controls.length > 0 && (
        <ul className="diff">
          {diff.controls.map((endring, i) => (
            <li key={`${endring.label}-${i}`}>
              <span className={`diff-art ${endring.kind}`}>
                {ARTNAVN[endring.kind]}
              </span>
              <span className="diff-tekst">
                <strong>{endring.label}</strong>
                {beskrivEndring(endring)}
              </span>
            </li>
          ))}
        </ul>
      )}

      {diff.courses.length > 0 && (
        <ul className="diff">
          {diff.courses.map((endring, i) => (
            <li key={`${endring.name}-${i}`}>
              <span className={`diff-art ${endring.kind}`}>
                {endring.kind === 'ny'
                  ? 'Ny løype'
                  : endring.kind === 'fjernet'
                    ? 'Fjernet'
                    : 'Endret'}
              </span>
              <span className="diff-tekst">
                <strong>{endring.name}</strong>
                <small>{endring.summary}</small>
              </span>
            </li>
          ))}
        </ul>
      )}
    </>
  )
}

const ARTNAVN: Record<ControlChange['kind'], string> = {
  flyttet: 'Flyttet',
  ny: 'Ny',
  fjernet: 'Fjernet',
  omnummerert: 'Ny kode',
  beskrivelse: 'Beskrivelse',
}

function beskrivEndring(endring: ControlChange) {
  const deler: string[] = []
  if (endring.movedM !== undefined) {
    deler.push(`${Math.round(endring.movedM)} m`)
  }
  for (const d of endring.descriptions ?? []) {
    deler.push(`${d.box}: ${d.from ?? '–'} → ${d.to ?? '–'}`)
  }
  return deler.length > 0 ? <small>{deler.join(' · ')}</small> : null
}

function nesteNummer(revisjoner: { n: number }[]): number {
  return revisjoner.reduce((maks, r) => Math.max(maks, r.n), 0) + 1
}

function dato(iso: string): string {
  return new Date(iso).toLocaleDateString('nb-NO', {
    day: 'numeric',
    month: 'short',
  })
}
