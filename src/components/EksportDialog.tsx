import { ArkHank } from './Ark'
import { Dialog } from './Dialog'
import { useMemo, useState } from 'react'
import { feltendringer } from '../lib/commit'
import { csvBlob, lastNedFil, oversiktFilnavn, pdfBlob } from '../lib/eksport'
import { iofXmlBlob } from '../lib/iofXml'
import { BILDE_DPI } from '../lib/worldfil'
import { oppsummer, postoversikt, type OversiktArg } from '../lib/postoversikt'
import {
  erOcadSkrevetAvAppen,
  extensionOf,
  revisionFileName,
  type EventNaming,
  type Revision,
} from '../lib/revisions'

export interface EksportDialogProps extends OversiktArg {
  naming: EventNaming
  /**
   * Løypa som er valgt i toppbaren, når det er én.
   *
   * Står bare i teksten, men det er nettopp der det trengs: GPX-fila følger
   * valget, og den som tror han laster ned hele arrangementet skal se at han
   * får én løype før han går ut med klokka.
   */
  løypenavn?: string
  /**
   * Bygger og laster ned GPX-fila. Mangler når kartet verken er georeferert
   * eller kalibrert, for da finnes det ingen posisjoner å skrive.
   */
  onEksportGpx?: () => void
  /**
   * Kartets georeferering, til `Position` på postene i IOF XML-fila. Med den
   * legger løypa seg på plass i Livelox uten at postene må flyttes for hånd.
   * Mangler når kartet verken er georeferert eller kalibrert.
   */
  tilWgs84?: (x: number, y: number) => { lat: number; lon: number }
  /**
   * Lager og laster ned ZIP-en til Livelox: kartet uten løyper som
   * georeferert PNG, løypetrykket uten kart per løype og IOF XML, se
   * lib/trykk/livelox.ts. Mangler når kartfila ikke finnes.
   */
  onLivelox?: () => Promise<{ løyper: number; advarsler: string[] }>
  /**
   * Antall poster GPX-fila vil inneholde.
   *
   * Eget tall fordi GPX-en følger løypevalget mens oversikten alltid tar med
   * alle postene: den som velger én løype vil ikke ha hele arrangementet på
   * klokka, men vil fortsatt ha kodelista komplett når enhetene programmeres.
   */
  gpxAntall: number
  /**
   * Tegner hele kartet som PNG eller JPEG og laster det ned med world-fil og
   * .prj, i en ZIP eller hver for seg, se lib/worldfil.ts. Mangler når kartet ikke er georeferert i UTM.
   */
  onKartbilde?: (
    format: 'png' | 'jpeg',
    dpi: number,
    /** Én ZIP, eller bildet, world-fila og .prj lastet ned hver for seg. */
    somZip: boolean,
  ) => Promise<{ bredde: number; høyde: number; dpi: number; epsg: number }>
  /**
   * Løype- og kartversjonen som er i bruk nå, i den rekkefølgen de skal stå.
   * Eldre versjoner hentes i versjonsdialogen — det er historikk, ikke eksport.
   */
  gjeldendeFiler: Revision[]
  /** Versjoner det finnes en fil å laste ned for. Se db.listDownloadable. */
  nedlastbare: Set<string>
  /**
   * Kartversjoner fra kartarkivet brukeren bare kan bruke, ikke laste ned
   * (`låsteVersjoner` i `lib/kartfilrett.ts`).
   */
  låste?: Set<string>
  onLastNedFil: (revisionId: string) => Promise<void>
  /**
   * Laster ned løypefila og kartet etter hverandre. Løypefila peker på kartet
   * under navnet det lastes ned med (lib/kartreferanse.ts). Mangler uten kart.
   */
  onLastNedBegge?: () => Promise<void>
  /** OCAD-løypefila som Purple Pen-fil. Mangler når løypefila ikke er fra OCAD. */
  onSomPurplePen?: () => Promise<string[] | undefined>
  /** Løypene som en ny OCAD-løypefil. Mangler når løypefila alt er fra OCAD. */
  onSomOcad?: (versjon: OcadUtformat) => Promise<string[] | undefined>
  /** Om nye versjoner lastes ned av seg selv på denne enheten. Se lib/sikkerhetskopi.ts. */
  lastNedVedLagring?: boolean
  /** Slår det av eller på. Slås det på, lastes filene som er i bruk ned med én gang. */
  onLastNedVedLagring?: (på: boolean) => Promise<void>
  onClose: () => void
}

/**
 * Alt som kan tas med ut av appen, på ett sted.
 *
 * Eksportene lå spredt før: GPX-en øverst i postlista, regneark og PDF nederst
 * i postoversikten, og løype- og kartfila som en knapp per rad i
 * versjonsdialogen. Felles for dem er at de gjøres ved kjøkkenbordet framfor i
 * skogen, og at man sjelden vet på forhånd hvilken av dem man er ute etter —
 * og da er det bedre å ha ett sted å lete enn tre steder å huske.
 *
 * Postoversikten beholder sine egne knapper: der har man tabellen foran seg,
 * og å måtte lukke den for å laste den ned ville vært en omvei.
 */
/** Formatet OCAD-løypefila lages i: 2018 for nyere OCAD, 9 for OCAD 9 og nyere. */
export type OcadUtformat = 9 | 2018

export function EksportDialog({
  event,
  statuses,
  annotations,
  controls,
  naming,
  løypenavn,
  onEksportGpx,
  tilWgs84,
  onLivelox,
  gpxAntall,
  onKartbilde,
  gjeldendeFiler,
  nedlastbare,
  låste,
  onLastNedFil,
  onLastNedBegge,
  onSomPurplePen,
  onSomOcad,
  lastNedVedLagring = false,
  onLastNedVedLagring,
  onClose,
}: EksportDialogProps) {
  const [jobber, setJobber] = useState<string | null>(null)
  const [autoNedlasting, setAutoNedlasting] = useState(lastNedVedLagring)
  const [feil, setFeil] = useState<string | null>(null)
  const [bildeformat, setBildeformat] = useState<'png' | 'jpeg'>('png')
  const [bildeDpi, setBildeDpi] = useState<number>(BILDE_DPI[0])
  const [bildeZip, setBildeZip] = useState(true)
  const [bildeSvar, setBildeSvar] = useState<string | null>(null)
  const [ocadformat, setOcadformat] = useState<OcadUtformat>(2018)

  const rader = useMemo(
    () => postoversikt({ event, statuses, annotations, controls }),
    [event, statuses, annotations, controls],
  )
  const sum = useMemo(() => oppsummer(rader), [rader])

  const lastNed = (blob: Blob, endelse: string) => {
    lastNedFil(blob, oversiktFilnavn(naming, endelse))
  }

  const [svar, setSvar] = useState<string[] | null>(null)

  const kjør = async (hva: string, gjør: () => Promise<void>) => {
    setFeil(null)
    setJobber(hva)
    try {
      await gjør()
    } catch (e) {
      setFeil(e instanceof Error ? e.message : 'Klarte ikke å laste ned fila.')
    } finally {
      setJobber(null)
    }
  }

  const hentFil = async (revision: Revision) => {
    setFeil(null)
    setJobber(revision.id)
    try {
      await onLastNedFil(revision.id)
    } catch (e) {
      setFeil(e instanceof Error ? e.message : 'Klarte ikke å laste ned fila.')
    } finally {
      setJobber(null)
    }
  }

  // Samme fil som arrangørsystemet henter fra serveren: versjonen som er i bruk,
  // uten feltrettelsene. To veier til «løypene som IOF XML» som ga hver sin fil,
  // ville vært verre enn ingen. Det eneste denne har i tillegg, er GPS-posisjonen
  // på postene, som serveren ikke kan regne ut (se iofXml.ts).
  const løyperevisjon = gjeldendeFiler.find((r) => r.kind === 'løype')
  const venter = useMemo(
    () => feltendringer(event, statuses).length,
    [event, statuses],
  )
  const lastNedIof = () => {
    lastNedFil(
      iofXmlBlob(event, {
        navn: naming.title,
        dato: naming.eventDate,
        laget: løyperevisjon?.at,
        tilWgs84,
      }),
      løyperevisjon
        ? revisionFileName(løyperevisjon, naming, '.xml')
        : `${naming.eventDate} ${naming.title} løyper.xml`,
    )
  }

  const [liveloxSvar, setLiveloxSvar] = useState<string | null>(null)
  const lagLivelox = async () => {
    if (!onLivelox) return
    setFeil(null)
    setLiveloxSvar(null)
    setJobber('livelox')
    try {
      const r = await onLivelox()
      setLiveloxSvar(
        `${r.løyper === 1 ? '1 løype' : `${r.løyper} løyper`} lastet ned.` +
          (r.advarsler.length > 0 ? ` ${r.advarsler.join(' ')}` : ''),
      )
    } catch (e) {
      setFeil(e instanceof Error ? e.message : 'Klarte ikke å lage filene til Livelox.')
    } finally {
      setJobber(null)
    }
  }

  const lagKartbilde = async () => {
    if (!onKartbilde) return
    setFeil(null)
    setBildeSvar(null)
    setJobber('kartbilde')
    try {
      const r = await onKartbilde(bildeformat, bildeDpi, bildeZip)
      setBildeSvar(
        `${r.bredde} × ${r.høyde} piksler, ${r.dpi} dpi, EPSG:${r.epsg}` +
          (r.dpi < bildeDpi ? ' — oppløsningen er satt ned, for kartet er stort.' : '.'),
      )
    } catch (e) {
      setFeil(e instanceof Error ? e.message : 'Klarte ikke å tegne kartet.')
    } finally {
      setJobber(null)
    }
  }

  const byttAutoNedlasting = async (på: boolean) => {
    const forrige = autoNedlasting
    setAutoNedlasting(på)
    setFeil(null)
    try {
      await onLastNedVedLagring?.(på)
    } catch (e) {
      setAutoNedlasting(forrige)
      setFeil(e instanceof Error ? e.message : 'Klarte ikke å laste ned filene.')
    }
  }

  const gjelder = løypenavn
    ? `løypa ${løypenavn}, ${gpxAntall} poster`
    : `alle postene i arrangementet, ${gpxAntall} i alt`

  return (
    <Dialog
      label={`Last ned filer fra ${naming.title}`}
      className="eksport"
      onClose={onClose}
    >
      <ArkHank onClose={onClose} />
        <h2>Last ned filer</h2>

        {feil && <p className="feil">{feil}</p>}

        <div className="eksportflate">
          <h3>Postene</h3>

          {/* Rekkefølgen følger hvor tidlig i forberedelsene formatet brukes:
              klokka programmeres før man drar ut, regnearket når enhetene
              settes opp, og papiret sist — det skrives ut når resten er klart. */}
          <Valg
            tittel="GPX til GPS-klokke"
            forklaring={
              onEksportGpx
                ? `Ett veipunkt per post, med koden som navn og postbeskrivelsen som detalj. Gjelder ${gjelder}.`
                : 'Kartet må georefereres eller kalibreres først — uten det vet ikke appen hvor postene ligger i virkeligheten.'
            }
            knapp="Last ned GPX"
            disabled={!onEksportGpx || gpxAntall === 0}
            onClick={() => onEksportGpx?.()}
          />

          <Valg
            tittel="Postoversikt som regneark"
            forklaring={`Én linje per post med kode, rolle, status, antall enheter og notater. ${sum.poster} poster, ${sum.enheter} stemplingsenheter.`}
            knapp="Last ned CSV"
            disabled={rader.length === 0}
            onClick={() => lastNed(csvBlob(rader), '.csv')}
          />

          <Valg
            tittel="Postoversikt som PDF"
            forklaring="Den samme lista satt opp som en tabell på liggende A4, til den som vil ha den på papir i bilen."
            knapp="Last ned PDF"
            disabled={rader.length === 0}
            onClick={() => lastNed(pdfBlob(rader, naming), '.pdf')}
          />

          <h3>Løypene</h3>

          <Valg
            tittel="Løypene som IOF XML"
            forklaring={
              'Poster, løyper med lengde og strekk, og klassene per løype — formatet tidtaker- og arrangørsystemer leser. ' +
              (tilWgs84
                ? 'Postene har GPS-posisjon, så de legger seg på plass i kartprogrammer og Livelox. '
                : 'Kartet er ikke georeferert, så Livelox får ikke vite hvor postene ligger — georeferer eller kalibrer kartet først. ') +
              (venter > 0
                ? `Gjelder versjonen som er i bruk: ${venter === 1 ? '1 post' : `${venter} poster`} med rettelser gjort i appen er ikke med før de er skrevet inn i en ny versjon.`
                : 'Gjelder versjonen som er i bruk.')
            }
            knapp="Last ned IOF XML"
            disabled={event.courses.length === 0}
            onClick={lastNedIof}
          />

          <Valg
            tittel="Til Livelox"
            forklaring={
              'Kartet uten løyper som PNG i 300 dpi, med ramma og layouten arket «Alle poster» har i Utskrift, løypetrykket uten kart, én PDF per løype på arket den har i Utskrift, og løypene som IOF XML, i én ZIP. Last opp alle filene i Livelox: ' +
              (tilWgs84
                ? 'kartet har world-fil og postene GPS-posisjon, så alt legger seg på plass, '
                : 'kartet er ikke georeferert, så kartet og postene må legges på plass der, ') +
              'og kuttede ringer, forbudte områder og flyttede postnumre blir med. Postene står der de er satt ut.' +
              (liveloxSvar ? ` ${liveloxSvar}` : '')
            }
            knapp={jobber === 'livelox' ? 'Tegner …' : 'Last ned til Livelox'}
            disabled={!onLivelox || event.courses.length === 0 || jobber !== null}
            onClick={() => void lagLivelox()}
          />

          <h3>Kartet</h3>

          <div className="eksportvalg">
            <div className="eksportvalg-tekst">
              <strong>Kartet som georeferert bilde</strong>
              <small>
                {onKartbilde
                  ? `Hele kartet uten løyper, med world-fil (${bildeformat === 'png' ? '.pgw' : '.jgw'}) og .prj, i en ZIP eller som tre filer — QGIS, OCAD og OpenOrienteering Mapper legger det rett på plass. PNG er skarpest, JPEG minst.`
                  : 'Kartet må være georeferert i UTM, fra kartfila eller med en kalibrering, for at bildet skal kunne legges på plass.'}
                {bildeSvar && <> {bildeSvar}</>}
              </small>
              {onKartbilde && (
                <span className="eksportvalg-valg">
                  <select
                    aria-label="Bildeformat"
                    value={bildeformat}
                    onChange={(e) => setBildeformat(e.target.value as 'png' | 'jpeg')}
                  >
                    <option value="png">PNG</option>
                    <option value="jpeg">JPEG</option>
                  </select>
                  <select
                    aria-label="Oppløsning"
                    value={bildeDpi}
                    onChange={(e) => setBildeDpi(Number(e.target.value))}
                  >
                    {BILDE_DPI.map((d) => (
                      <option key={d} value={d}>
                        {d} dpi
                      </option>
                    ))}
                  </select>
                  {/* Tre nedlastinger på rad kan få nettleseren til å spørre om
                      lov først; ZIP-en er derfor standard. */}
                  <select
                    aria-label="Pakking"
                    value={bildeZip ? 'zip' : 'filer'}
                    onChange={(e) => setBildeZip(e.target.value === 'zip')}
                  >
                    <option value="zip">I en ZIP</option>
                    <option value="filer">Egne filer</option>
                  </select>
                </span>
              )}
            </div>
            <button disabled={!onKartbilde || jobber !== null} onClick={() => void lagKartbilde()}>
              {jobber === 'kartbilde' ? 'Tegner …' : 'Last ned bilde'}
            </button>
          </div>

          <h3>Filene arrangementet bygger på</h3>

          {gjeldendeFiler.some(erOcadSkrevetAvAppen) && (
            <div className="varsel" role="note">
              <strong>OCAD-filer skrevet av appen</strong>
              <p>
                Filene merket under har appen skrevet endringer inn i. De er til feltarbeid og
                utskrift, ikke nye originalfiler: appen er ikke OCAD, og en feil i fila synes
                ikke alltid med en gang. Behold originalfilene, og la karttegneren eller
                løypeleggeren gjøre endringene der, i OCAD eller OpenOrienteering Mapper.
              </p>
            </div>
          )}

          {gjeldendeFiler.map((revision) => (
            <Filvalg
              key={revision.id}
              revision={revision}
              naming={naming}
              finnes={nedlastbare.has(revision.id)}
              bareBruk={låste?.has(revision.id) ?? false}
              jobber={jobber === revision.id}
              låst={jobber !== null}
              onClick={() => void hentFil(revision)}
            />
          ))}

          {onLastNedBegge && (
            <Valg
              tittel="Løypefila og kartet sammen"
              forklaring="Begge filene etter hverandre. Løypefila peker på kartet under navnet det får her, så Purple Pen og OCAD finner det med en gang når de ligger i samme mappe."
              knapp={jobber === 'begge' ? 'Laster ned …' : 'Last ned begge'}
              disabled={jobber !== null}
              onClick={() => void kjør('begge', onLastNedBegge)}
            />
          )}

          {onSomPurplePen && (
            <Valg
              tittel="Løypene som Purple Pen-fil"
              forklaring="OCAD-løypefila gjort om til .ppen, med kartet over som bakgrunn. Last ned kartet til samme mappe."
              knapp={jobber === 'ppen' ? 'Laster ned …' : 'Last ned .ppen'}
              disabled={jobber !== null}
              onClick={() =>
                void kjør('ppen', async () => setSvar((await onSomPurplePen()) ?? []))
              }
            />
          )}
          {onSomOcad && (
            <div className="eksportvalg">
              <div className="eksportvalg-tekst">
                <strong>Løypene som OCAD-løypefil</strong>
                <small>
                  {ocadformat === 2018
                    ? 'En løypefil i OCAD 2018-format, som OCAD 2018 og nyere åpner,'
                    : 'En løypefil i OCAD 9-format, som OCAD 9 og nyere åpner,'}{' '}
                  med postene, beskrivelsene, løypene, knekk og flyttede nummer, georeferert som kartet.
                  Påtrykk, layout, klasser og merket løype er ikke med. Last ned kartet til samme mappe.
                </small>
                <span className="eksportvalg-valg">
                  <select
                    aria-label="OCAD-versjon"
                    value={ocadformat}
                    onChange={(e) => setOcadformat(Number(e.target.value) as OcadUtformat)}
                  >
                    <option value={2018}>OCAD 2018</option>
                    <option value={9}>OCAD 9</option>
                  </select>
                </span>
              </div>
              <button
                disabled={jobber !== null}
                onClick={() =>
                  void kjør('ocad', async () => setSvar((await onSomOcad(ocadformat)) ?? []))
                }
              >
                {jobber === 'ocad' ? 'Laster ned …' : 'Last ned .ocd'}
              </button>
            </div>
          )}
          {svar && svar.length > 0 && (
            <ul className="hjelp">
              {svar.map((m) => (
                <li key={m}>{m}</li>
              ))}
            </ul>
          )}

          <p className="hjelp">
            Dette er versjonene som er i bruk nå. Løypefila peker på kartet under
            navnet det får her. Eldre versjoner hentes i versjonsdialogen.
          </p>

          {onLastNedVedLagring && (
            <label className="eksportvalg avkryssing">
              <input
                type="checkbox"
                checked={autoNedlasting}
                onChange={(e) => void byttAutoNedlasting(e.target.checked)}
              />
              <span className="eksportvalg-tekst">
                <strong>Last ned hver ny versjon på denne enheten</strong>
                <small>
                  Når en løypeversjon lagres eller en kartversjon lages her, lastes
                  fila ned med én gang — kartet følger med løypa når det er nytt.
                  En sikkerhetskopi på egen disk, om serveren skulle bli borte før
                  løpet. Slås det på, lastes filene som er i bruk ned nå.
                </small>
              </span>
            </label>
          )}
        </div>

        {/* «fyll» som i innstillingene: den eneste knappen i bunnraden tar
            hele bredden. Uten den ble Lukk stående som en kort knapp nede til
            venstre her, og som en full rad der — samme rad, to former. */}
        <div className="knapperad fyll">
          <button className="primar" onClick={onClose}>
            Lukk
          </button>
        </div>
    </Dialog>
  )
}

/** En eksport: hva den er, hvorfor man vil ha den, og knappen som gir den. */
function Valg({
  tittel,
  forklaring,
  knapp,
  disabled,
  onClick,
}: {
  tittel: string
  forklaring: string
  knapp: string
  disabled?: boolean
  onClick: () => void
}) {
  return (
    <div className="eksportvalg">
      <div className="eksportvalg-tekst">
        <strong>{tittel}</strong>
        <small>{forklaring}</small>
      </div>
      <button disabled={disabled} onClick={onClick}>
        {knapp}
      </button>
    </div>
  )
}

/**
 * Løype- eller kartfila slik den ble lastet opp.
 *
 * Arrangementer fra før originalfilene ble tatt vare på, og versjoner appen
 * selv har laget av feltrettelser, har ingen fil å gi tilbake. Da sier raden
 * det framfor å tilby en knapp som feiler når den trykkes.
 */
function Filvalg({
  revision,
  naming,
  finnes,
  bareBruk,
  jobber,
  låst,
  onClick,
}: {
  revision: Revision
  naming: EventNaming
  finnes: boolean
  /** Kartet er fra kartarkivet, og brukeren kan bare bruke det. */
  bareBruk: boolean
  jobber: boolean
  låst: boolean
  onClick: () => void
}) {
  const hva = revision.kind === 'løype' ? 'Løypefil' : 'Bakgrunnskart'
  const navn = revisionFileName(
    revision,
    naming,
    extensionOf(revision.fileName) || (revision.kind === 'kart' ? '.ocd' : ''),
  )

  return (
    <div className="eksportvalg">
      <div className="eksportvalg-tekst">
        <strong>
          {hva} v{revision.n}
        </strong>
        <small>
          {bareBruk
            ? 'Kartet er fra kartarkivet. Du kan legge løyper på det og skrive ut, men ikke laste ned kartfila.'
            : finnes
              ? navn
              : 'Fila ligger ikke på denne enheten.'}
        </small>
        {erOcadSkrevetAvAppen(revision) && (
          <small className="eksport-appfil">
            Skrevet av appen — ikke bruk den som ny originalfil
          </small>
        )}
      </div>
      {/* Knappeteksten er den samme på begge radene, og «Last ned, Last ned»
          sier ingenting til den som hører lista framfor å se den. Filnavnet
          står i `title` og i teksten ved siden av. */}
      {!bareBruk && (
        <button
          disabled={!finnes || låst}
          onClick={onClick}
          title={navn}
          aria-label={`Last ned ${hva.toLowerCase()} v${revision.n}`}
        >
          {jobber ? 'Laster ned …' : 'Last ned'}
        </button>
      )}
    </div>
  )
}
