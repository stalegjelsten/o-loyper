import { CircleCheck } from 'lucide-react'
import {
  fitGeoref,
  formaterDreining,
  georefRotationDeg,
  georefScale,
  haversineM,
} from '../lib/geo'
import { MIN_SPREDNING } from '../lib/rasterkart'
import type { Justeringsavvik } from '../lib/geo'
import { crsLabel } from '../lib/ocadGeoref'
import type {
  CalibrationPoint,
  Georef,
  Justering,
  ProjectedGeoref,
} from '../lib/types'

export interface KalibreringSeksjonProps {
  points: CalibrationPoint[]
  mapScale: number
  /** Georeferering kartfila selv oppgir, hvis den er georeferert. */
  fromMap: ProjectedGeoref | null
  /** Om den manuelle kalibreringen er den som gjelder nå. */
  usingManual: boolean
  /** Poster som er dratt på plass oppå georefereringen, hvis noen er det. */
  justering: Justering | undefined
  /**
   * Hva justeringen gjør med tallene kartfila selv oppgir, når kartfila er
   * georeferert. Null ellers — en håndkalibrering har ingen fasit å måles mot.
   */
  avvik: Justeringsavvik | null
  /**
   * Om postene kan dras på plass i det hele tatt: det krever både en
   * georeferering å tegne dem ut fra, og poster å tegne.
   */
  kanJustere: boolean
  gpsAccuracy: number | null
  /** Hvorfor posisjonen mangler, f.eks. at brukeren har sagt nei til den. */
  gpsFeil?: string | null
  /**
   * Kartets diagonal i terrenget, i meter, så punktenes spredning kan måles
   * mot den. Null når appen ikke vet det.
   */
  kartDiagonalM?: number | null
  /**
   * Om punktene ikke er lagret som kalibrering ennå. De tas i bruk først når
   * de lagres, og det må være lett å se.
   */
  ulagret?: boolean
  /** Om appen har en georeferering å bruke nå, fra fila eller lagret. */
  harGeoref?: boolean
  /**
   * Viser orienteringskartet oppå flyfotoet, se OverleggDialog: med punktene
   * som ikke er lagret ennå når det er noen, ellers med den som gjelder (null).
   */
  onVisOverlegg?: (utkast: Georef | null) => void
  /** Lukker panelet og lar brukeren trykke i kartet, med GPS-en som fasit. */
  onStartPick: () => void
  /**
   * Som `onStartPick`, men posisjonen pekes ut i et bakgrunnskart etterpå
   * framfor å leses av GPS-en — kalibrering hjemmefra, se BakgrunnskartDialog.
   */
  onStartKartpick: () => void
  /** Åpner flyfotoet der postene dras på plass, se JusteringDialog. */
  onStartJustering: () => void
  /** Kaster justeringen og lar kartets egen georeferering gjelde igjen. */
  onFjernJustering: () => void
  onRemove: (index: number) => void
  onSave: (georef: Georef) => void
  onClear: () => void
}

/**
 * Kalibrering av kartet mot terrenget.
 *
 * Står i innstillingspanelet framfor som en egen knapp på kartet: den gjøres én
 * gang per kart, og et kart som allerede er georeferert trenger den aldri.
 * Punktet pekes uansett ut i kartet, så begge «Legg til punkt»-knappene lukker
 * panelet og gir kartet tilbake — se `onStartPick` og `onStartKartpick`.
 */
export function KalibreringSeksjon({
  points,
  mapScale,
  fromMap,
  usingManual,
  justering,
  avvik,
  kanJustere,
  gpsAccuracy,
  gpsFeil = null,
  kartDiagonalM = null,
  ulagret = false,
  harGeoref = false,
  onVisOverlegg,
  onStartPick,
  onStartKartpick,
  onStartJustering,
  onFjernJustering,
  onRemove,
  onSave,
  onClear,
}: KalibreringSeksjonProps) {
  let georef: Georef | null = null
  let error: string | null = null
  if (points.length > 0) {
    try {
      georef = fitGeoref(points, mapScale)
    } catch (err) {
      error = err instanceof Error ? err.message : String(err)
    }
  }

  // Ulagrede punkter forhåndsvises; ellers vises den som gjelder.
  const overleggUtkast = ulagret && georef ? georef : null
  const kanViseOverlegg = Boolean(onVisOverlegg) && (overleggUtkast !== null || harGeoref)

  // Punkter tett i tett bestemmer dreiningen dårlig, se `MIN_SPREDNING`.
  const spredningM = størsteAvstandM(points)
  const forTett =
    points.length >= 2 &&
    kartDiagonalM !== null &&
    kartDiagonalM > 0 &&
    spredningM < MIN_SPREDNING * kartDiagonalM

  return (
    <>
      {fromMap ? (
        <>
          <div className="kort" style={{ marginBottom: 'var(--rom-3)' }}>
            <h2 style={{ fontSize: '0.95rem' }}>
              Kartet er georeferert
              {usingManual || justering ? null : (
                <CircleCheck
                  style={{ marginLeft: 'var(--rom-1)' }}
                  className="i-tekst ok"
                  aria-label="(i orden)"
                />
              )}
            </h2>
            <p className="hjelp" style={{ margin: 0 }}>
              Kartfila oppgir {crsLabel(fromMap)}, så posisjonene regnes ut
              nøyaktig uten kalibrering.
              {usingManual
                ? ' Din egen kalibrering brukes likevel, siden den er lagret. Nullstill for å gå tilbake til kartets egen.'
                : ''}
            </p>
          </div>
          <p className="hjelp">
            Kartfilas georeferering kan likevel bomme med noen titalls meter.
            Sjekk den mot flyfoto med «Dra postene på plass», eller mål inn egne
            punkter nedenfor — gjerne tre, i hver sin ende av kartet.
          </p>
        </>
      ) : (
        <p className="hjelp">
          Kartet er ikke georeferert, så appen vet ikke hvor i verden det ligger.
          Det kan rettes på to måter: still deg på et sted du kjenner igjen i
          kartet og la appen lese av GPS-en, eller pek ut det samme stedet i et
          flyfoto hjemmefra. To punkter med god avstand mellom gir riktig skala
          og retning — o-kart er tegnet mot magnetisk nord, som ikke er helt likt
          geografisk nord.
        </p>
      )}

      {/* Den vanligste feilen er ikke at georefereringen mangler, men at den
          bommer med noen titalls meter — et kart tegnet i et lokalt system, en
          målestokk som ikke er helt den fila oppgir, en kalibrering målt med
          håndholdt GPS under grantrær. Det ser man med én gang postene ligger
          oppå et flyfoto, og da er det raskere å dra dem på plass enn å måle
          inn to nye punkter. */}
      <div className="kort" style={{ marginTop: 'var(--rom-3)' }}>
        <h2 style={{ fontSize: '0.95rem' }}>Ligger postene feil i terrenget?</h2>
        <p className="hjelp" style={{ margin: 0 }}>
          {justering
            ? `${antallPoster(justering.ankre.length)} er dratt på plass${
                justering.ankre.length > 2 &&
                Number.isFinite(justering.avvikM ?? NaN)
                  ? ` · avvik ${(justering.avvikM ?? 0).toFixed(1)} m`
                  : ''
              }.`
            : kanJustere
              ? 'Se postene oppå et flyfoto og dra dem dit de faktisk ligger. Den første posten flytter hele kartet, den neste gir dreining og målestokk i tillegg.'
              : 'Kartet må være georeferert eller kalibrert først — ellers vet ikke appen hvor postene skal tegnes i flyfotoet.'}
        </p>
        {/* Justeringen er lagret, og da er dette siste stedet noen ser den.
            Sier den at et georeferert kart er dreid, er det verdt å si fra om
            igjen — feilen ligger som regel i lesingen av fila. */}
        {avvik?.mistenkelig && (
          <p className="advarsel">
            Justeringen dreier et georeferert kart{' '}
            {formaterDreining(avvik.dreidGrader)} og setter målestokken til 1:
            {Math.round(avvik.målestokk)}, mot filas 1:
            {Math.round(avvik.målestokkIFila)}. Kartfila oppgir begge deler selv,
            så et sprik her tyder på at fila blir lest feil framfor at den er
            feil.
          </p>
        )}
        <div className="knapperad" style={{ marginTop: 'var(--rom-2)' }}>
          <button
            className={justering ? undefined : 'primar'}
            disabled={!kanJustere}
            onClick={onStartJustering}
          >
            {justering ? 'Dra postene på nytt' : 'Dra postene på plass'}
          </button>
          {justering && (
            <button className="fare" onClick={onFjernJustering}>
              Fjern justeringen
            </button>
          )}
        </div>
      </div>

      {points.length === 0 && !fromMap && (
        <p className="hjelp" style={{ marginTop: 'var(--rom-3)' }}>
          Ingen kalibreringspunkter ennå.
        </p>
      )}

      {points.map((p, i) => (
        <div
          key={i}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.5rem',
            marginBottom: 'var(--rom-2)',
          }}
        >
          <span style={{ flex: 1, fontSize: '0.85rem' }}>
            <strong>Punkt {i + 1}</strong>{' '}
            <span style={{ opacity: 0.7 }}>{kildetekst(p)}</span>
            <br />
            <span style={{ opacity: 0.7 }}>
              {p.lat.toFixed(5)}, {p.lon.toFixed(5)}
            </span>
          </span>
          <button onClick={() => onRemove(i)} aria-label={`Fjern punkt ${i + 1}`}>
            Fjern
          </button>
        </div>
      ))}

      <button
        className="primar"
        style={{ width: '100%', marginTop: 'var(--rom-2)' }}
        onClick={onStartPick}
        // Uten en fersk posisjon er det ingenting å feste punktet til.
        disabled={gpsAccuracy === null}
      >
        Legg til punkt der jeg står
      </button>
      <p className="hjelp">
        {gpsAccuracy !== null
          ? `GPS-nøyaktighet ±${Math.round(gpsAccuracy)} m.`
          : gpsFeil
            ? `Ingen GPS: ${gpsFeil}`
            : 'Venter på GPS-posisjon …'}
      </p>

      {/* Den andre veien inn: punktet pekes ut i et flyfoto framfor å måles i
          terrenget. Da kan kartet kalibreres kvelden før, av den som ikke har
          tenkt seg ut i skogen for å gjøre det. */}
      <button
        style={{ width: '100%', marginTop: 'var(--rom-2)' }}
        onClick={onStartKartpick}
      >
        Legg til punkt fra flyfoto
      </button>

      {error && <p className="feil">{error}</p>}

      {forTett && (
        <p className="advarsel">
          Punktene ligger tett: {Math.round(spredningM)} m mellom de to som er
          lengst fra hverandre. Velg punkter i hver sin ende av kartet — da blir
          retningen riktig også ute i kantene. Mens du kalibrerer, vises hele
          kartet.
        </p>
      )}

      {georef && (
        <div className="kort" style={{ marginTop: 'var(--rom-3)' }}>
          <h2 style={{ fontSize: '0.95rem' }}>Resultat</h2>
          {points.length === 1 ? (
            <p className="hjelp" style={{ margin: 0 }}>
              Med bare ett punkt antas kartets målestokk (1:{mapScale}) og at
              kartnord er geografisk nord. Legg til et punkt til for et pålitelig
              resultat.
            </p>
          ) : (
            <p className="hjelp" style={{ margin: 0 }}>
              Utledet målestokk 1:{Math.round(georefScale(georef))} · kartnord{' '}
              {formatRotation(georefRotationDeg(georef))} · avvik{' '}
              {Number.isFinite(georef.rmseM) ? `${georef.rmseM.toFixed(1)} m` : '–'}
              {points.length === 2 && (
                <> (to punkter passer alltid perfekt — et tredje avslører feil)</>
              )}
            </p>
          )}
        </div>
      )}

      {ulagret && georef && (
        <p className="advarsel">
          Ikke lagret ennå. Punktene tas i bruk — også på klokka og i KMZ-en —
          først når du trykker «Lagre kalibrering».
        </p>
      )}

      {/* Kalibreringen lagres på knapp, i motsetning til resten av panelet:
          punktene er en måling som først gir mening når man har sett hva de ble
          til, og et halvferdig sett punkter skal ikke flytte kartet under
          fingeren til noen som er ute og går. */}
      <div className="knapperad" style={{ marginTop: 'var(--rom-3)' }}>
        <button
          className="gronn"
          disabled={!georef}
          onClick={() => georef && onSave(georef)}
        >
          Lagre kalibrering
        </button>
        {/* Den eneste måten å se om georefereringen faktisk stemmer: kartet
            oppå terrenget. Restavviket sier bare om punktene er enige. */}
        {kanViseOverlegg && (
          <button onClick={() => onVisOverlegg?.(overleggUtkast)}>
            {overleggUtkast ? 'Se resultatet oppå flyfoto' : 'Se kartet oppå flyfoto'}
          </button>
        )}
        {points.length > 0 && (
          <button className="fare" onClick={onClear}>
            Nullstill
          </button>
        )}
      </div>
    </>
  )
}

/** «Én post» eller «3 poster», så tallet 1 slipper å stå alene. */
function antallPoster(n: number): string {
  return n === 1 ? 'Én post' : `${n} poster`
}

/** Hvor punktets posisjon kom fra, i to ord. */
function kildetekst(p: CalibrationPoint): string {
  return p.kilde === 'kart' ? '· fra flyfoto' : '· fra GPS'
}

/** Rotasjonen beskrevet på en måte som gir mening i felt. */
function formatRotation(deg: number): string {
  const rounded = Math.round(deg * 10) / 10
  if (Math.abs(rounded) < 0.1) return 'i geografisk nord'
  return rounded > 0
    ? `${rounded}° øst for nord`
    : `${Math.abs(rounded)}° vest for nord`
}

/** Avstanden mellom de to punktene som ligger lengst fra hverandre, i meter. */
function størsteAvstandM(punkter: CalibrationPoint[]): number {
  let størst = 0
  for (let i = 0; i < punkter.length; i++) {
    for (let j = i + 1; j < punkter.length; j++) {
      const a = punkter[i]!
      const b = punkter[j]!
      størst = Math.max(størst, haversineM(a.lat, a.lon, b.lat, b.lon))
    }
  }
  return størst
}
