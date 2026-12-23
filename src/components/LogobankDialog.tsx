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
import { merkeMedÅr } from '../lib/godkjenningsmerke'
import type { Kartinfo } from '../lib/kartinfo'
import { useKlubbprofil } from '../lib/klubbprofil'
import { useKlubbensLogoer, settKlubbensLogoer } from '../lib/klubbensLogoer'
import {
  avtalenErUte,
  idag,
  LOGOSLAG,
  type Klubblogo,
  type Logoslag,
  type Sponsorlogo,
} from '../lib/klubblogoer'
import { useArrangørsystem } from '../lib/arrangorsystem'
import {
  endreKlubblogo,
  hentSponsorer,
  lagreKlubblogo,
  slettKlubblogo,
  type ServerConfig,
} from '../lib/server'

/** Det logobanken trenger for klubbens logoer og sponsorene: serveren og arrangementet. */
export interface Logokobling {
  config: ServerConfig
  /** Delingsnøkkelen til arrangementet, eller `null` når det ikke er delt. */
  kode: string | null
}

const somLogo = (l: Klubblogo): Logo => ({
  id: `klubb-${l.id}`,
  navn: l.navn,
  format: l.format,
  data: l.data,
  forhold: l.forhold,
})

/** En sponsorlogo fra arrangørsystemet gjort om til et bilde arket tar (SVG, PNG eller JPEG). */
async function sponsorbilde(s: Sponsorlogo): Promise<Omit<Logo, 'id'>> {
  const bytes = Uint8Array.from(atob(s.data), (c) => c.charCodeAt(0))
  const etternavn = s.mimetype === 'image/svg+xml' ? 'svg' : (s.mimetype.split('/')[1] ?? 'png')
  const lest = await lesBilde(new File([bytes], `${s.navn}.${etternavn}`, { type: s.mimetype }))
  return { ...lest, navn: s.navn }
}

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
  kobling,
  onVelg,
  onLukk,
}: {
  /** Layouten i arrangementet, så bildene som alt er brukt, kan velges igjen. */
  objekter: readonly Kartobjekt[] | undefined
  /** Kartopplysningene: godkjenningsmerket tilbys bare for et godkjent kart. */
  kartinfo?: Kartinfo | null
  /** Serveren og arrangementet. Uten: bare det som ligger på enheten. */
  kobling?: Logokobling
  onVelg: (logo: Omit<Logo, 'id'>) => void
  onLukk: () => void
}) {
  const [bank, setBank] = useState<Logo[] | null>(null)
  const [leggInn, setLeggInn] = useState(lesHusk)
  const [feil, setFeil] = useState<string | null>(null)
  const filvelger = useRef<HTMLInputElement>(null)
  const klubbvelger = useRef<HTMLInputElement>(null)
  const klubb = useKlubbensLogoer()
  const [styrer, setStyrer] = useState(false)
  const [nyttSlag, setNyttSlag] = useState<Logoslag>('sponsor')
  const [jobber, setJobber] = useState(false)
  const arrangørsystem = useArrangørsystem()
  const [sponsorer, setSponsorer] = useState<
    { sponsorer: Sponsorlogo[] } | { feil: string } | null | 'henter'
  >(null)
  const [visUtløpte, setVisUtløpte] = useState(false)
  /** Løpet er ikke koblet i arrangørsystemet, og sponsorene er alle klubbenes. */
  const [utenLøp, setUtenLøp] = useState(false)
  const kode = kobling?.kode ?? null
  const config = kobling?.config

  useEffect(() => {
    if (!arrangørsystem || !config) return
    let aktiv = true
    setSponsorer('henter')
    // Arrangørklubbenes sponsorer når løpet er koblet; ellers alle klubbenes.
    const hent = async () => {
      if (kode) {
        const forLøpet = await hentSponsorer(config, kode)
        if (!forLøpet || !('feil' in forLøpet)) return { svar: forLøpet, utenLøp: false }
      }
      return { svar: await hentSponsorer(config, null), utenLøp: true }
    }
    hent()
      .then(({ svar, utenLøp }) => {
        if (!aktiv) return
        setSponsorer(svar)
        setUtenLøp(utenLøp)
      })
      .catch((e) => aktiv && setSponsorer({ feil: e instanceof Error ? e.message : String(e) }))
    return () => {
      aktiv = false
    }
  }, [arrangørsystem, kode, config])

  /** Endrer klubbens logoer på serveren, og tar svaret inn på enheten. */
  const styr = (jobb: () => Promise<import('../lib/klubblogoer').Klubblogoliste>) => {
    setJobber(true)
    setFeil(null)
    jobb()
      .then(settKlubbensLogoer)
      .catch((e) => setFeil(e instanceof Error ? e.message : String(e)))
      .finally(() => setJobber(false))
  }
  const delMedKlubben = (logo: Omit<Logo, 'id'>, slag: Logoslag) => {
    if (!config) return
    styr(() =>
      lagreKlubblogo(config, {
        navn: logo.navn.replace(/\.(svg|png|jpe?g|webp|gif)$/i, '') || logo.navn,
        slag,
        format: logo.format as Klubblogo['format'],
        data: logo.data,
        forhold: logo.forhold,
      }),
    )
  }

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
  const profil = useKlubbprofil()
  const merker: Logo[] = (profil?.godkjenningsmerker ?? []).map((m, i) => ({
    id: `godkjenning-${i}`,
    navn: `Godkjent av ${m.navn}`,
    format: m.format,
    data: m.data,
    forhold: m.forhold,
    godkjenningsmerke: m.navn,
    ...(m.farge ? { farge: m.farge } : {}),
  }))
  const innebygde = innebygdeLogoer(profil)
  const iBanken = new Set((bank ?? []).map((l) => l.data))
  const iKlubben = new Set(klubb.logoer.map((l) => l.data))
  const kjente = new Set([...iBanken, ...iKlubben, ...innebygde.map((l) => l.data)])
  const kanDele = klubb.kanStyre && !!config
  const dag = idag()
  const alleSponsorer = sponsorer && sponsorer !== 'henter' && 'sponsorer' in sponsorer ? sponsorer.sponsorer : []
  const utløpte = alleSponsorer.filter((s) => avtalenErUte(s, dag))
  const gjeldende = alleSponsorer.filter((s) => !avtalenErUte(s, dag))
  const viste = visUtløpte ? [...gjeldende, ...utløpte] : gjeldende
  // Har sponsorene flere klubber, står de under hver sin.
  const klubber = [...new Set(viste.map((s) => s.klubb ?? ''))]
  const sponsorgrupper =
    klubber.length > 1
      ? klubber.map((k) => ({ klubb: k || 'Uten klubb', sponsorer: viste.filter((s) => (s.klubb ?? '') === k) }))
      : [{ klubb: null, sponsorer: viste }]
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
        <img
          src={dataUrl(logo.godkjenningsmerke ? { ...logo, data: merkeMedÅr(logo.data, år) } : logo)}
          alt=""
        />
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
                  <>
                    <button
                      className="logobank-fjern"
                      aria-label={`Ta ${logo.navn} ut av logobanken`}
                      title="Ta ut av logobanken"
                      onClick={() => fjernFraLogobanken(logo.id).then(setBank)}
                    >
                      ×
                    </button>
                    {kanDele && !iKlubben.has(logo.data) && (
                      <button
                        className="logobank-fjern logobank-del"
                        aria-label={`Del ${logo.navn} med klubben`}
                        title="Del med klubben"
                        disabled={jobber}
                        onClick={() => delMedKlubben(logo, nyttSlag)}
                      >
                        ↑
                      </button>
                    )}
                  </>,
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

          {(klubb.logoer.length > 0 || kanDele) && (
            <>
              <h3 className="logobank-overskrift">
                Klubbens logoer
                {kanDele && klubb.logoer.length > 0 && (
                  <button className="lenkeknapp" onClick={() => setStyrer((v) => !v)}>
                    {styrer ? 'Ferdig' : 'Endre …'}
                  </button>
                )}
              </h3>
              {klubb.logoer.length === 0 && (
                <p className="hjelp">
                  Ingen ennå. Legg inn sponsorene og klubbmerket med «Legg til for klubben …»
                  under, så står de her på alle enhetene i klubben.
                </p>
              )}
              {styrer ? (
                <ul className="logobank-styr">
                  {klubb.logoer.map((l) => (
                    <li key={l.id}>
                      <img src={dataUrl(l)} alt="" />
                      <input
                        aria-label="Navn"
                        defaultValue={l.navn}
                        disabled={jobber}
                        onBlur={(e) => {
                          const navn = e.target.value.trim()
                          if (config && navn && navn !== l.navn) styr(() => endreKlubblogo(config, l.id, { navn }))
                        }}
                      />
                      <select
                        aria-label="Slag"
                        value={l.slag}
                        disabled={jobber}
                        onChange={(e) =>
                          config && styr(() => endreKlubblogo(config, l.id, { slag: e.target.value as Logoslag }))
                        }
                      >
                        {LOGOSLAG.map((s) => (
                          <option key={s.slag} value={s.slag}>
                            {s.navn}
                          </option>
                        ))}
                      </select>
                      <button
                        disabled={jobber}
                        onClick={() => {
                          if (config && window.confirm(`Ta «${l.navn}» ut av klubbens logoer, for alle i klubben?`)) {
                            styr(() => slettKlubblogo(config, l.id))
                          }
                        }}
                      >
                        Ta bort
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                LOGOSLAG.map(({ slag, navn }) => {
                  const her = klubb.logoer.filter((l) => l.slag === slag)
                  if (her.length === 0) return null
                  return (
                    <div key={slag}>
                      <h4 className="logobank-undertittel">{navn}</h4>
                      <ul className="logobank-liste">{her.map((l) => rute(somLogo(l)))}</ul>
                    </div>
                  )
                })
              )}
              {kanDele && (
                <div className="logobank-ny">
                  <select
                    aria-label="Slag logo"
                    value={nyttSlag}
                    onChange={(e) => setNyttSlag(e.target.value as Logoslag)}
                  >
                    {LOGOSLAG.map((s) => (
                      <option key={s.slag} value={s.slag}>
                        {s.navn}
                      </option>
                    ))}
                  </select>
                  <button disabled={jobber} onClick={() => klubbvelger.current?.click()}>
                    Legg til for klubben …
                  </button>
                </div>
              )}
            </>
          )}

          {arrangørsystem && config && (
            <>
              <h3>Sponsorer fra arrangørsystemet</h3>
              {utenLøp && alleSponsorer.length > 0 && (
                <p className="hjelp">
                  {kode
                    ? 'Løpet er ikke koblet til et arrangement i arrangørsystemet, så her står sponsorene til alle klubbene der.'
                    : 'Sponsorene til klubbene i arrangørsystemet.'}
                </p>
              )}
              {sponsorer === 'henter' ? (
                <p className="hjelp">Henter …</p>
              ) : sponsorer && 'feil' in sponsorer ? (
                <p className="hjelp">{sponsorer.feil}</p>
              ) : alleSponsorer.length === 0 ? (
                <p className="hjelp">
                  {utenLøp ? 'Klubbene' : 'Arrangørklubbene'} har ingen sponsorer med logo i
                  arrangørsystemet. Legg dem inn der, med avtalen og når den går ut.
                </p>
              ) : (
                <>
                  {sponsorgrupper.map((g) => (
                    <div key={g.klubb ?? ''}>
                      {g.klubb && <h4 className="logobank-undertittel">{g.klubb}</h4>}
                      <ul className="logobank-liste">
                        {g.sponsorer.map((s) => {
                          const ute = avtalenErUte(s, dag)
                          const merknad = [
                            s.hoved ? 'Hovedsponsor' : null,
                            s.aktiv ? null : 'Ikke fast sponsor',
                            s.avtale,
                            s.utløper ? `${ute ? 'Avtalen gikk ut' : 'Avtalen går ut'} ${s.utløper}` : null,
                          ]
                            .filter(Boolean)
                            .join('\n')
                          return (
                            <li key={s.id} className={`logobank-rute${ute ? ' logobank-ute' : ''}`}>
                              <button
                                className="logobank-bilde"
                                title={`Legg ut ${s.navn}${merknad ? `\n${merknad}` : ''}`}
                                onClick={() =>
                                  sponsorbilde(s)
                                    .then(onVelg)
                                    .catch((e) => setFeil(e instanceof Error ? e.message : String(e)))
                                }
                              >
                                <img src={`data:${s.mimetype};base64,${s.data}`} alt="" />
                                <span className="logobank-navn">{s.navn}</span>
                                {(s.hoved || ute) && (
                                  <span className="logobank-merke">{ute ? 'Utløpt' : 'Hoved'}</span>
                                )}
                              </button>
                            </li>
                          )
                        })}
                      </ul>
                    </div>
                  ))}
                  {utløpte.length > 0 && (
                    <button className="lenkeknapp" onClick={() => setVisUtløpte((v) => !v)}>
                      {visUtløpte ? 'Skjul utløpte avtaler' : `Vis utløpte avtaler (${utløpte.length})`}
                    </button>
                  )}
                </>
              )}
            </>
          )}

          <h3>Godkjenningsmerke</h3>
          {merker.length === 0 ? (
            <p className="hjelp">
              Klubbprofilen har ingen godkjenningsmerker. En administrator legger inn merket til kretsen
              under «Innlogging» → «Klubbprofilen …».
            </p>
          ) : kartinfo?.godkjent ? (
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
          <input
            ref={klubbvelger}
            type="file"
            accept="image/*"
            hidden
            onChange={(e) => {
              const fil = e.target.files?.[0]
              e.target.value = ''
              if (!fil) return
              lesBilde(fil)
                .then((lest) => delMedKlubben(lest, nyttSlag))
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
