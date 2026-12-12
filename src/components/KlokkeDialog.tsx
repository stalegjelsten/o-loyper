import { useState } from 'react'
import { ArkHank } from './Ark'

/**
 * Garmin-klokka: koble den til arrangementet, og last ned kartet til den.
 *
 * Koblingen lå før i «Del med klubben», fordi klokka henter postene gjennom
 * serveren arrangementet deles på. Men det man leter etter, er klokka, ikke
 * synken — og kartet til klokka er en fil ut av appen. Begge står derfor her,
 * under Eksport. Delingen er bare en forutsetning for koblingen,
 * og dialogen sier fra og lenker dit når den mangler.
 */
export function KlokkeDialog({
  onKobleKlokke,
  kobleHinder,
  onÅpneDeling,
  onLastNed,
  kartHinder,
  serveradresse,
  onClose,
}: {
  /**
   * Kobler klokka til arrangementet, og gir koden som skal tastes på den. Se
   * `server/src/klokke.ts`.
   */
  onKobleKlokke: () => Promise<{ kode: string; utløper: string }>
  /** Hvorfor klokka ikke kan kobles nå, når den ikke kan det. */
  kobleHinder?: string
  /** Åpner «Del med klubben», når det er delingen som mangler. */
  onÅpneDeling?: () => void
  /**
   * Tegner hele kartet som Garmin Custom Map (KMZ) og laster det ned. Se
   * `lib/garminkart.ts`.
   */
  onLastNed: () => Promise<{ fliser: number; mpp: number }>
  /** Hvorfor kartet ikke kan lages nå, når det ikke kan det. */
  kartHinder?: string
  /**
   * Adressen klokka må ha i innstillingene sine i Garmin Connect, når den
   * ikke er bygget med den som standard (se `klokke/bygg.sh`).
   */
  serveradresse?: string
  onClose: () => void
}) {
  const [jobber, setJobber] = useState<string | null>(null)
  const [feil, setFeil] = useState<string | null>(null)
  const [kode, setKode] = useState<{ kode: string; utløper: string } | null>(null)
  const [resultat, setResultat] = useState<{ fliser: number; mpp: number } | null>(null)

  const kjør = async (hva: string, handling: () => Promise<void>) => {
    setFeil(null)
    setJobber(hva)
    try {
      await handling()
    } catch (err) {
      setFeil(err instanceof Error ? err.message : String(err))
    } finally {
      setJobber(null)
    }
  }

  return (
    <div className="overlegg" onClick={jobber ? undefined : onClose}>
      <div
        className="dialog"
        role="dialog"
        aria-label="Garmin-klokke"
        onClick={(e) => e.stopPropagation()}
      >
        <ArkHank onClose={jobber ? () => {} : onClose} />
        <h2>Garmin-klokke</h2>

        <div className="kort" style={{ marginBottom: 'var(--rom-3)' }}>
          <h3 style={{ fontSize: '0.95rem' }}>Koble klokka</h3>
          {kode ? (
            <>
              <p className="delingskode">{visKlokkekode(kode.kode)}</p>
              <p className="hjelp" style={{ margin: 0 }}>
                Tast koden i appen på klokka. Den gjelder til kl.{' '}
                {klokkeslett(kode.utløper)}, og bare én gang.
              </p>
              {serveradresse && (
                <p className="hjelp" style={{ margin: 'var(--rom-2) 0 0' }}>
                  Ber klokka om serveradressen, skriv <strong>{serveradresse}</strong> under
                  «Serveradresse» i innstillingene til O-løyper i Connect IQ-appen på telefonen.
                </p>
              )}
            </>
          ) : (
            <p className="hjelp" style={{ margin: 0 }}>
              {kobleHinder ??
                'Klokka viser vei til postene og krysser dem av som satt ut. Den henter postene gjennom Garmin Connect på denne telefonen, og får bare dette arrangementet.'}
            </p>
          )}
          <div className="knapperad" style={{ marginTop: 'var(--rom-3)' }}>
            {kobleHinder && onÅpneDeling ? (
              <button onClick={onÅpneDeling} disabled={Boolean(jobber)}>
                Del med klubben
              </button>
            ) : (
              <button
                onClick={() =>
                  void kjør('Lager kode …', async () => setKode(await onKobleKlokke()))
                }
                disabled={Boolean(jobber) || Boolean(kobleHinder)}
              >
                {kode ? 'Lag ny kode' : 'Koble klokke'}
              </button>
            )}
          </div>
        </div>

        <div className="kort" style={{ marginBottom: 'var(--rom-3)' }}>
          <h3 style={{ fontSize: '0.95rem' }}>Kart til klokka</h3>
          <p className="hjelp" style={{ margin: 0 }}>
            {kartHinder ??
              'Kartet som KMZ-fil, så klokka viser o-kartet i sine egne kartskjermer og i kartvisningen i appen.'}
          </p>
          {!kartHinder && (
            <p className="hjelp" style={{ margin: 'var(--rom-2) 0 0' }}>
              Koble klokka til en datamaskin med kabel, legg fila i mappa
              GARMIN/CustomMaps, og slå kartet på under kartoppsettet på klokka.
              Klokka tar rundt 100 fliser til sammen.
            </p>
          )}
          {resultat && (
            <p role="status">
              Lastet ned: {resultat.fliser} {resultat.fliser === 1 ? 'flis' : 'fliser'},{' '}
              {resultat.mpp.toFixed(1).replace('.', ',')} m per piksel.
            </p>
          )}
          <div className="knapperad" style={{ marginTop: 'var(--rom-3)' }}>
            <button
              onClick={() =>
                void kjør('Tegner kartet …', async () => setResultat(await onLastNed()))
              }
              disabled={Boolean(jobber) || Boolean(kartHinder)}
            >
              Last ned kart til klokka
            </button>
          </div>
        </div>

        {jobber && <p className="hjelp">{jobber}</p>}
        {feil && <p className="feil">{feil}</p>}
        <div className="knapperad fyll">
          <button onClick={onClose} disabled={Boolean(jobber)}>
            Lukk
          </button>
        </div>
      </div>
    </div>
  )
}

/** Koden i to grupper på tre, som er lettere å lese over på en klokke. */
function visKlokkekode(kode: string): string {
  return `${kode.slice(0, 3)} ${kode.slice(3)}`
}

/** Klokkeslettet for et ISO-tidspunkt, i enhetens egen tidssone. */
function klokkeslett(iso: string): string {
  return new Date(iso).toLocaleTimeString('nb-NO', {
    hour: '2-digit',
    minute: '2-digit',
  })
}
