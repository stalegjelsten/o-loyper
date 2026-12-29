import { CalendarDays, Layers, Palette, ShieldCheck, UsersRound } from 'lucide-react'
import { useEffect, useState } from 'react'
import { appnavn } from '../lib/appnavn'
import type { McpKobling } from '../lib/mcp'
import { erAvbrutt, foreslåNavn, harNøkkelFraFør, støtterPasskey } from '../lib/passkey'
import { ArrangementerDialog } from './ArrangementerDialog'
import { BrukereDialog } from './BrukereDialog'
import { Dialog } from './Dialog'
import { KartarkivDialog } from './KartarkivDialog'
import { KlubbprofilDialog } from './KlubbprofilDialog'
import { PersonvernDialog } from './PersonvernDialog'
import { Verktoyliste, type Verktoy } from './VerktoyMeny'
import {
  byttPassord,
  fjernPassnøkkel,
  hentMcpKoblinger,
  hentPassnøkler,
  koblFraMcp,
  hentØkt,
  leggTilPassnøkkel,
  loggUt,
  settSuperadmin,
  type ServerConfig,
  type Økt,
} from '../lib/server'
import { erAdmin, type Passnøkkel, ROLLENAVN } from '../lib/tilgang'

export interface InnloggingDialogProps {
  config: ServerConfig
  /** Navnet serveren kjenner brukeren under. */
  navn: string
  onClose: () => void
}

/**
 * Innloggingen din på denne tjenesten: hvem du er logget inn som,
 * passnøklene dine, og «Logg ut».
 *
 * Finnes bare der serveren kjenner brukerne (Eventor eller egne brukere), ikke
 * med det felles passordet. En bruker med passordet sitt her kan bytte det, og
 * en administrator kommer herfra til brukerne (`BrukereDialog`: rollene,
 * kartarkivet og invitasjonene), oversikten over arrangementene på serveren
 * (`ArrangementerDialog`), kartarkivet og personvernet. En superadministrator
 * slår superadmin-modus på og av (`SuperadminVarsel` tegner ramma). En passnøkkel legges til på enheten man sitter med, og gjør at
 * den slipper passordet neste gang — se `server/src/passkey.ts`. Lista viser
 * alle nøklene, også de som ligger på andre enheter, så en telefon som er
 * borte kan tas ut herfra.
 */
export function InnloggingDialog({ config, navn, onClose }: InnloggingDialogProps) {
  /** `null` til serveren har svart; `false` når verten ikke har slått på passnøkler. */
  const [nøkler, setNøkler] = useState<Passnøkkel[] | false | null>(null)
  /** Det serveren sier om innloggingen: avgjør om passordet og brukerne vises. */
  const [økt, setØkt] = useState<Økt | null>(null)
  const [passord, setPassord] = useState({ gammelt: '', nytt: '', gjenta: '' })
  const [byttet, setByttet] = useState(false)
  const [brukere, setBrukere] = useState(false)
  const [arrangementer, setArrangementer] = useState(false)
  const [kartarkiv, setKartarkiv] = useState(false)
  const [klubbprofil, setKlubbprofil] = useState(false)
  const [personvern, setPersonvern] = useState(false)
  /** Assistentene koblet til gjennom MCP; `null` til de er hentet, eller når MCP er av. */
  const [koblinger, setKoblinger] = useState<McpKobling[] | null>(null)
  const [kopiert, setKopiert] = useState(false)
  const [nyttNavn, setNyttNavn] = useState(() => foreslåNavn())
  const [feil, setFeil] = useState<string | null>(null)
  const [jobber, setJobber] = useState(false)

  useEffect(() => {
    let avbrutt = false
    void (async () => {
      try {
        const økt = await hentØkt(config)
        const svar = økt?.passkey ? await hentPassnøkler(config) : false
        const assistenter = økt?.mcp && økt.bruker ? await hentMcpKoblinger(config) : null
        if (!avbrutt) {
          setØkt(økt)
          setNøkler(svar)
          setKoblinger(assistenter)
        }
      } catch (err) {
        if (!avbrutt) {
          setNøkler(false)
          setFeil(err instanceof Error ? err.message : String(err))
        }
      }
    })()
    return () => {
      avbrutt = true
    }
  }, [config])

  const gjør = async (arbeid: () => Promise<void>) => {
    setJobber(true)
    setFeil(null)
    try {
      await arbeid()
    } catch (err) {
      if (harNøkkelFraFør(err)) setFeil('Denne enheten har alt en passnøkkel her.')
      else if (!erAvbrutt(err)) setFeil(err instanceof Error ? err.message : String(err))
    } finally {
      setJobber(false)
    }
  }

  const leggTil = () =>
    gjør(async () => {
      const ny = await leggTilPassnøkkel(config, nyttNavn)
      setNøkler((før) => [...(før || []), ny])
    })

  const fjern = (nøkkel: Passnøkkel) =>
    gjør(async () => {
      await fjernPassnøkkel(config, nøkkel.id)
      setNøkler((før) => (før || []).filter((n) => n.id !== nøkkel.id))
    })

  const koblFra = (kobling: McpKobling) =>
    gjør(async () => {
      await koblFraMcp(config, kobling.id)
      setKoblinger((før) => (før ?? []).filter((k) => k.id !== kobling.id))
    })

  const kopierAdresse = (adresse: string) =>
    gjør(async () => {
      await navigator.clipboard.writeText(adresse)
      setKopiert(true)
    })

  const ut = () =>
    gjør(async () => {
      await loggUt(config)
      // Serveren serverer ikke appen til en enhet som ikke er inne: en ny
      // lasting gir innloggingssida.
      window.location.reload()
    })

  const superadmin = (på: boolean) =>
    gjør(async () => {
      await settSuperadmin(config, på)
      // Startsida og arrangementet er hentet med den gamle tilgangen. En ny
      // lasting henter alt på nytt, og ramma kommer (eller går) med det samme.
      window.location.reload()
    })

  const nyttPassord = () =>
    gjør(async () => {
      setByttet(false)
      if (passord.nytt !== passord.gjenta) throw new Error('De to passordene er ikke like.')
      await byttPassord(config, passord.gammelt, passord.nytt)
      setPassord({ gammelt: '', nytt: '', gjenta: '' })
      setByttet(true)
    })

  // Brukerne har sin egen dialog, som tar plassen til denne mens den er åpen.
  if (brukere && økt?.bruker) {
    return (
      <BrukereDialog config={config} megId={økt.bruker.id} onClose={() => setBrukere(false)} />
    )
  }

  if (arrangementer) {
    return <ArrangementerDialog config={config} onClose={() => setArrangementer(false)} />
  }

  if (personvern) {
    return <PersonvernDialog config={config} onClose={() => setPersonvern(false)} />
  }

  if (klubbprofil) {
    return <KlubbprofilDialog config={config} onClose={() => setKlubbprofil(false)} />
  }

  if (kartarkiv) {
    return <KartarkivDialog config={config} onClose={() => setKartarkiv(false)} />
  }

  const bolk = 'Administrer tjenesten'
  const administrasjon: Verktoy[] =
    økt?.bruker && erAdmin(økt.bruker)
      ? [
          {
            id: 'brukere',
            bolk,
            ikon: UsersRound,
            navn: økt.lokale ? 'Brukere og invitasjoner …' : 'Brukere og tilganger …',
            merkelapp: `du er ${ROLLENAVN[økt.bruker.rolle].toLowerCase()}`,
            hjelp: `Hvem som er administratorer og hvem som ser kartarkivet${økt.lokale ? ', og nye brukere' : ''}`,
            ariaLabel: økt.lokale ? 'Brukere og invitasjoner …' : 'Brukere og tilganger …',
            onClick: () => setBrukere(true),
          },
          {
            id: 'arrangementer',
            bolk,
            ikon: CalendarDays,
            navn: 'Arrangementer på serveren …',
            hjelp: 'Hvem som har tilgang til hva, be om tilgang, eller rydd bort. Løypene ser du ikke uten tilgang',
            ariaLabel: 'Arrangementer på serveren …',
            onClick: () => setArrangementer(true),
          },
          {
            id: 'kartarkiv',
            bolk,
            ikon: Layers,
            navn: 'Kartarkivet …',
            hjelp: 'Bakgrunnskart du legger ut på tjenesten, kan velges når et nytt løp lages',
            ariaLabel: 'Kartarkivet …',
            onClick: () => setKartarkiv(true),
          },
          {
            id: 'klubbprofil',
            bolk,
            ikon: Palette,
            navn: 'Klubbprofilen …',
            hjelp: 'Navnet, fargene og merket på arkene, og utskriftsinnstillingene til trening og nærløp',
            ariaLabel: 'Klubbprofilen …',
            onClick: () => setKlubbprofil(true),
          },
          // Administratoren svarer for personvernet. Se `/api/personvern`.
          {
            id: 'personvern',
            bolk,
            ikon: ShieldCheck,
            navn: 'Innsyn og sletting for en løper …',
            hjelp: 'Når en løper ber om å se eller slette resultatene og GPS-sporene sine',
            ariaLabel: 'Innsyn og sletting for en løper …',
            onClick: () => setPersonvern(true),
          },
        ]
      : []

  return (
    <Dialog label="Innlogging" onClose={onClose} lukkPåBakgrunn={false}>
      <h2>Innlogging</h2>
        <p className="hjelp">
          Du er logget inn som <strong>{navn}</strong>.
        </p>

        {/* Det administratoren gjør for hele tjenesten, samlet og først: under
            passnøklene og passordet måtte det letes fram hver gang. */}
        {administrasjon.length > 0 && <Verktoyliste verktoy={administrasjon} />}

        {nøkler === null && <p className="hjelp">Henter …</p>}

        {nøkler && (
          <>
            <h3>Passnøkler</h3>
            <p className="hjelp">
              Med en passnøkkel logger du inn med fingeren, ansiktet eller skjermlåsen
              framfor passordet. Den ligger på enheten du lager den på.
            </p>
            {nøkler.length > 0 && (
              <ul className="tilgangsliste">
                {nøkler.map((nøkkel) => (
                  <li key={nøkkel.id}>
                    <span>
                      {nøkkel.navn}
                      <small className="passnøkkeltid">{brukt(nøkkel)}</small>
                    </span>
                    <button
                      disabled={jobber}
                      aria-label={`Fjern passnøkkelen ${nøkkel.navn}`}
                      onClick={() => void fjern(nøkkel)}
                    >
                      Fjern
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {støtterPasskey() ? (
              <div className="felt" style={{ marginTop: 'var(--rom-2)' }}>
                <label htmlFor="passnokkelnavn">Navn på den nye passnøkkelen</label>
                <input
                  id="passnokkelnavn"
                  type="text"
                  value={nyttNavn}
                  maxLength={60}
                  onChange={(e) => setNyttNavn(e.target.value)}
                />
                <div className="knapperad" style={{ marginTop: 'var(--rom-1)' }}>
                  <button disabled={jobber} onClick={() => void leggTil()}>
                    Legg til passnøkkel på denne enheten
                  </button>
                </div>
              </div>
            ) : (
              <p className="hjelp">Denne nettleseren kan ikke lage passnøkler.</p>
            )}
          </>
        )}

        {økt?.egetPassord && (
          <>
            <h3>Passord</h3>
            {(
              [
                ['gammelt', 'Passordet du har nå', 'current-password'],
                ['nytt', 'Nytt passord', 'new-password'],
                ['gjenta', 'Det nye en gang til', 'new-password'],
              ] as const
            ).map(([felt, etikett, autocomplete]) => (
              <div className="felt" key={felt}>
                <label htmlFor={`passord-${felt}`}>{etikett}</label>
                <input
                  id={`passord-${felt}`}
                  type="password"
                  autoComplete={autocomplete}
                  value={passord[felt]}
                  onChange={(e) => {
                    setByttet(false)
                    setPassord((før) => ({ ...før, [felt]: e.target.value }))
                  }}
                />
              </div>
            ))}
            <div className="knapperad" style={{ marginTop: 'var(--rom-1)' }}>
              <button
                disabled={jobber || !passord.gammelt || !passord.nytt || !passord.gjenta}
                onClick={() => void nyttPassord()}
              >
                Bytt passord
              </button>
            </div>
            {byttet && (
              <p className="hjelp" role="status">
                Passordet er byttet.
              </p>
            )}
          </>
        )}

        {økt?.mcp && økt.bruker && (
          <>
            <h3>KI-assistenter</h3>
            <p className="hjelp">
              En assistent som Claude kan bruke {appnavn()} for deg: legg til adressen under som
              en egen kobling (MCP) i assistenten, og godta den når du blir spurt. Den ser bare
              arrangementene du er med i, og får aldri gjøre mer enn du får i hvert av dem.
            </p>
            <div className="felt">
              <label htmlFor="mcp-adresse">Adressen til assistenten</label>
              <input id="mcp-adresse" type="text" readOnly value={økt.mcp.adresse} />
              <div className="knapperad" style={{ marginTop: 'var(--rom-1)' }}>
                <button disabled={jobber} onClick={() => void kopierAdresse(økt.mcp!.adresse)}>
                  {kopiert ? 'Kopiert' : 'Kopier adressen'}
                </button>
              </div>
            </div>
            {koblinger && koblinger.length > 0 && (
              <ul className="tilgangsliste">
                {koblinger.map((kobling) => (
                  <li key={kobling.id}>
                    <span>
                      {kobling.klientnavn}
                      <small className="passnøkkeltid">
                        {kobling.skrive ? 'Leser og skriver kommentarer' : 'Bare lese'} ·{' '}
                        {brukt(kobling)}
                      </small>
                    </span>
                    <button
                      disabled={jobber}
                      aria-label={`Koble fra ${kobling.klientnavn}`}
                      onClick={() => void koblFra(kobling)}
                    >
                      Koble fra
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}

        {økt?.superadmin.kan && (
          <>
            <h3>Superadmin</h3>
            {økt.superadmin.til ? (
              <>
                <p className="hjelp">
                  Superadmin-modus er <strong>på</strong>: du er eier i alle arrangementene på
                  serveren, også dem du ikke er med i. Den røde ramma rundt skjermen står så
                  lenge, og modusen slår seg av selv etter åtte timer.
                </p>
                <div className="knapperad">
                  <button disabled={jobber} onClick={() => void superadmin(false)}>
                    Avslutt superadmin-modus
                  </button>
                </div>
              </>
            ) : (
              <>
                <p className="hjelp">
                  Til vanlig ser og endrer du bare arrangementene du selv er med i. I
                  superadmin-modus ser du alle på serveren, som eier — til å rydde og hjelpe.
                  Den gjelder bare denne nettleseren, og slår seg av selv etter åtte timer.
                </p>
                <div className="knapperad">
                  <button disabled={jobber} onClick={() => void superadmin(true)}>
                    Slå på superadmin-modus
                  </button>
                </div>
              </>
            )}
          </>
        )}

        {feil && <p className="feil">{feil}</p>}

        <div className="knapperad fyll" style={{ marginTop: 'var(--rom-2)' }}>
          <button className="primar" onClick={onClose}>
            Ferdig
          </button>
          <button disabled={jobber} onClick={() => void ut()}>
            Logg ut
          </button>
        </div>
    </Dialog>
  )
}

function brukt(nøkkel: Pick<Passnøkkel, 'sistBrukt' | 'opprettet'>): string {
  const dato = (tid: number) =>
    new Date(tid).toLocaleDateString('nb-NO', { day: 'numeric', month: 'short', year: 'numeric' })
  return nøkkel.sistBrukt
    ? `Sist brukt ${dato(nøkkel.sistBrukt)}`
    : `Lagt til ${dato(nøkkel.opprettet)}`
}
