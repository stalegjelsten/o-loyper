import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Portal } from './Ark'
import {
  innebygdeLogoer,
  bilderIArrangementet,
  dataUrl,
  fjernFraLogobanken,
  hentLogobank,
  leggILogobanken,
  lesBilde,
  type Logo,
} from '../lib/logobank'
import type { Kartobjekt } from '../lib/types'
import { GODKJENNINGSMERKER, merkeforhold, merkeSvg } from '../lib/godkjenningsmerke'
import type { Kartinfo } from '../lib/kartinfo'
import { svgData } from '../lib/svgVektor'
import { useKlubbprofil } from '../lib/klubbprofil'

const HUSK_NØKKEL = 'loypelegging.logobank.leggInn'

function lesHusk(): boolean {
  try {
    return localStorage.getItem(HUSK_NØKKEL) !== 'nei'
  } catch {
    return true
  }
}

/**
 * Det bildeverktøyet i Utskrift åpner: logoene i banken, de innebygde og
 * bildene som alt står på arkene, og opplasting fra PC-en. Bildet som velges,
 * legges ut med neste trykk i kartet.
 */
export function LogobankDialog({
  objekter,
  kartinfo,
  onVelg,
  onLukk,
}: {
  /** Layouten i arrangementet, så bildene som alt er brukt, kan velges igjen. */
  objekter: readonly Kartobjekt[] | undefined
  /** Kartopplysningene: godkjenningsmerket tilbys bare for et godkjent kart. */
  kartinfo?: Kartinfo | null
  onVelg: (logo: Omit<Logo, 'id'>) => void
  onLukk: () => void
}) {
  const [bank, setBank] = useState<Logo[] | null>(null)
  const [leggInn, setLeggInn] = useState(lesHusk)
  const [feil, setFeil] = useState<string | null>(null)
  const filvelger = useRef<HTMLInputElement>(null)

  useEffect(() => {
    let aktiv = true
    hentLogobank()
      .then((b) => aktiv && setBank(b))
      .catch(() => aktiv && setBank([]))
    return () => {
      aktiv = false
    }
  }, [])

  const år = kartinfo?.godkjentÅr?.trim() ?? ''
  const merker: Logo[] = GODKJENNINGSMERKER.map((m) => ({
    id: `godkjenning-${m.id}`,
    navn: `Godkjent av ${m.navn}`,
    format: 'svg',
    data: svgData(merkeSvg(m, år)),
    forhold: merkeforhold(m),
    godkjenningsmerke: m.id,
  }))

  const profil = useKlubbprofil()
  const innebygde = innebygdeLogoer(profil)
  const iBanken = new Set((bank ?? []).map((l) => l.data))
  const kjente = new Set([...iBanken, ...innebygde.map((l) => l.data)])
  const brukt = bilderIArrangementet(objekter).filter((l) => !kjente.has(l.data))

  const velgLeggInn = (ja: boolean) => {
    setLeggInn(ja)
    try {
      localStorage.setItem(HUSK_NØKKEL, ja ? 'ja' : 'nei')
    } catch {
      // Uten lager huskes ikke valget, men det virker for denne gangen.
    }
  }

  const rute = (logo: Logo, ekstra?: ReactNode) => (
    <li key={logo.id} className="logobank-rute">
      <button className="logobank-bilde" onClick={() => onVelg(logo)} title={`Legg ut ${logo.navn}`}>
        <img src={dataUrl(logo)} alt="" />
        <span className="logobank-navn">{logo.navn}</span>
      </button>
      {ekstra}
    </li>
  )

  return (
    <Portal>
      <div className="overlegg" onClick={onLukk}>
        <div
          className="dialog logobank-dialog"
          role="dialog"
          aria-label="Velg bilde"
          onClick={(e) => e.stopPropagation()}
        >
          <h2>Velg bilde</h2>
          <p className="hjelp">
            Velg en logo, og trykk i kartet der den skal stå. Logobanken ligger på denne
            enheten og kan brukes i alle løp.
          </p>

          <h3>Logobanken</h3>
          {bank === null ? (
            <p className="hjelp">Henter …</p>
          ) : bank.length === 0 ? (
            <p className="hjelp">
              Tom ennå. Bilder du laster opp, havner her når «Legg i logobanken» er krysset av.
            </p>
          ) : (
            <ul className="logobank-liste">
              {bank.map((logo) =>
                rute(
                  logo,
                  <button
                    className="logobank-fjern"
                    aria-label={`Ta ${logo.navn} ut av logobanken`}
                    title="Ta ut av logobanken"
                    onClick={() => fjernFraLogobanken(logo.id).then(setBank)}
                  >
                    ×
                  </button>,
                ),
              )}
            </ul>
          )}

          {brukt.length > 0 && (
            <>
              <h3>Brukt i dette løpet</h3>
              <ul className="logobank-liste">
                {brukt.map((logo) =>
                  rute(
                    logo,
                    <button
                      className="logobank-fjern logobank-legg"
                      aria-label={`Legg ${logo.navn} i logobanken`}
                      title="Legg i logobanken"
                      onClick={() =>
                        leggILogobanken({ ...logo, id: undefined }).then(setBank)
                      }
                    >
                      +
                    </button>,
                  ),
                )}
              </ul>
            </>
          )}

          <h3>Godkjenningsmerke</h3>
          {kartinfo?.godkjent ? (
            <>
              <ul className="logobank-liste">{merker.map((logo) => rute(logo))}</ul>
              <p className="hjelp">
                Året på merket er det som står i Kartopplysninger, og følger med om det endres.
              </p>
            </>
          ) : (
            <p className="hjelp">
              Kryss av for «Kartet er godkjent av kretsen» under Kart → Kartopplysninger for å
              legge ut kretsens godkjenningsmerke.
            </p>
          )}

          {innebygde.length > 0 && (
            <>
              <h3>Fra klubbprofilen</h3>
              <ul className="logobank-liste">{innebygde.map((logo) => rute(logo))}</ul>
            </>
          )}

          {feil && <p className="feil">{feil}</p>}

          <input
            ref={filvelger}
            type="file"
            accept="image/*"
            hidden
            onChange={(e) => {
              const fil = e.target.files?.[0]
              e.target.value = ''
              if (!fil) return
              lesBilde(fil)
                .then(async (lest) => {
                  if (leggInn) await leggILogobanken(lest).catch(() => undefined)
                  onVelg(lest)
                })
                .catch((err) => setFeil(err instanceof Error ? err.message : String(err)))
            }}
          />
          <label className="løypelegger-kryss">
            <input
              type="checkbox"
              checked={leggInn}
              onChange={(e) => velgLeggInn(e.target.checked)}
            />
            Legg i logobanken
          </label>
          <div className="knapperad fyll">
            <button onClick={onLukk}>Avbryt</button>
            <button className="primar" onClick={() => filvelger.current?.click()}>
              Last opp fra PC …
            </button>
          </div>
        </div>
      </div>
    </Portal>
  )
}
