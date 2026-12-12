import { Check, KeyRound, Link } from 'lucide-react'
import { ArkHank } from './Ark'
import { useEffect, useState } from 'react'
import { delelenke, nøkkelFraInnliming } from '../lib/deling'
import type { DelingsFramdrift, MeldFramdrift } from '../lib/deltarrangement'
import { hentTilganger, lagreTilganger, type ServerConfig } from '../lib/server'
import { type Lenkenivå, NIVÅNAVN } from '../lib/tilgang'
import type { SyncState } from '../lib/sync'
import { type Gjestetilgang, MODUSFORKLARING, MODUSNAVN } from '../lib/gjestelenke'

export interface ShareDialogProps {
  eventTitle: string
  shareCode?: string
  config: ServerConfig | null
  /**
   * Serveren appen bruker når ingen adresse er lagret — vanligvis den appen
   * selv ble hentet fra. Med den kan det deles uten at noen har skrevet inn
   * noe; uten den vises oppsettet først.
   */
  standard?: ServerConfig | null
  sync: SyncState
  onSaveConfig: (config: ServerConfig | null) => Promise<void>
  /** Laster opp kart og løyper, og gir tilbake nøkkelen de deles med. */
  onDel: (meld: MeldFramdrift) => Promise<string>
  /** Henter et delt arrangement ned på enheten og åpner det. */
  onBliMed: (nøkkel: string, meld: MeldFramdrift) => Promise<void>
  /**
   * Om serveren kjenner brukerne (Eventor). Da kan arrangementet lagres på
   * serveren uten å deles, og eieren styrer hva nøkkelen gir.
   */
  brukerstyrt?: boolean
  /** Laster opp kart og løyper uten å dele dem: nøkkelen slipper ingen inn. */
  onLagre?: (meld: MeldFramdrift) => Promise<string>
  /** Åpner tilgangslista, der folk i klubben kan få tilgang. Bare for eieren. */
  onTilganger?: () => void
  onKobleFra: () => Promise<void>
  onSyncNow: () => void
  onClose: () => void
  /** Om enheten deler posisjonen sin med laget. Se lib/posisjon.ts. */
  delerPosisjon?: boolean
  onDelPosisjon?: (på: boolean) => void
  /** Hvor mange andre i laget som deler posisjonen sin nå. */
  andreSomDeler?: number
  /**
   * Satt når enheten er inne med en lenke til enkelte løyper. Lenka er
   * personlig, og dialogen tilbyr ikke å dele den videre.
   */
  gjest?: Gjestetilgang | null
}

/**
 * Kobler arrangementet til den delte tjenesten.
 *
 * Delingsnøkkelen er hele adgangskontrollen: den som har den, får kartet,
 * løypene, statusen og kommentarene, og kan endre status. Det er et bevisst
 * valg — innlogging i skogen, med hansker og dårlig dekning, koster mer enn det
 * smaker for et lag som uansett kjenner hverandre — men det er også grunnen til
 * at nøkkelen er lang, og til at dialogen sier tydelig fra om hva den gir.
 *
 * Serveradressen er alt oppsettet som trengs. Ingen nøkler: tjenesten er din
 * egen, og den bruker delingsnøkkelen framfor et api-nøkkelpar.
 */
export function ShareDialog({
  eventTitle,
  shareCode,
  config,
  standard,
  sync,
  onSaveConfig,
  onDel,
  onBliMed,
  brukerstyrt = false,
  onLagre,
  onTilganger,
  onKobleFra,
  onSyncNow,
  onClose,
  delerPosisjon = false,
  onDelPosisjon,
  andreSomDeler = 0,
  gjest = null,
}: ShareDialogProps) {
  const [url, setUrl] = useState(config?.url ?? '')
  const [nøkkelInn, setNøkkelInn] = useState('')
  const [feil, setFeil] = useState<string | null>(null)
  const [jobber, setJobber] = useState<DelingsFramdrift | null>(null)
  const [kopiert, setKopiert] = useState<string | null>(null)
  /**
   * Hva nøkkelen gir, når serveren kjenner brukerne og den som ser på, er
   * eier. `'ingen'` er et arrangement som bare er lagret, ikke delt. `null`
   * når det ikke er kjent (ikke eier, eller uten dekning): da vises nøkkelen
   * som før.
   */
  const [lenkenivå, setLenkenivå] = useState<Lenkenivå | null>(null)

  // Lenka peker på serveren, ikke på adressen denne enheten tilfeldigvis åpnet
  // appen på: `127.0.0.1:8297` og en IP på lokalnettet virker her, men ikke for
  // den som får lenka tilsendt.
  // Serveren som faktisk brukes: den som er lagret, ellers den appen faller
  // tilbake på. Deling skal ikke kreve at noen har vært innom oppsettet først.
  const virksom = config ?? standard ?? null
  const lenke = shareCode
    ? delelenke(shareCode, virksom?.url ?? location.origin)
    : null

  useEffect(() => {
    if (!brukerstyrt || !shareCode || !virksom) return
    let avbrutt = false
    hentTilganger(virksom, shareCode)
      .then((liste) => {
        if (!avbrutt) setLenkenivå(liste.lenkenivå)
      })
      .catch(() => {
        // Ikke eier, eller ingen dekning. Da er det ingenting å velge her.
      })
    return () => {
      avbrutt = true
    }
  }, [brukerstyrt, shareCode, virksom])

  const kjør = async (
    steg: string,
    handling: (meld: MeldFramdrift) => Promise<void>,
  ) => {
    setFeil(null)
    setJobber({ steg, andel: null })
    try {
      await handling(setJobber)
    } catch (err) {
      setFeil(err instanceof Error ? err.message : String(err))
    } finally {
      setJobber(null)
    }
  }

  const lagre = () =>
    kjør('Lagrer …', async () => {
      const rein = url.trim()
      if (!rein) {
        await onSaveConfig(null)
        return
      }
      // Adressen settes rett foran stien til hvert kall. Uten `https://` foran
      // blir kallene relative til sida appen står på, og feiler med en melding
      // som ikke sier noe om hvorfor.
      let adresse: URL | null = null
      try {
        adresse = new URL(/^https?:\/\//i.test(rein) ? rein : `https://${rein}`)
      } catch {
        adresse = null
      }
      if (!adresse || !adresse.hostname) {
        throw new Error(
          'Det ser ikke ut som en adresse. Skriv den som https://navn.no.',
        )
      }
      const vasket = adresse.origin
      setUrl(vasket)
      await onSaveConfig({ url: vasket })
    })

  const del = () =>
    kjør('Gjør klar …', async (meld) => {
      await onDel(meld)
      onSyncNow()
    })

  const lagrePåServeren = () =>
    kjør('Gjør klar …', async (meld) => {
      if (!onLagre) return
      await onLagre(meld)
      setLenkenivå('ingen')
      onSyncNow()
    })

  /** Åpner nøkkelen for laget: de som åpner lenka, kan føre i felt. */
  const åpneNøkkelen = () =>
    kjør('Deler …', async () => {
      if (!virksom || !shareCode) return
      const liste = await lagreTilganger(virksom, shareCode, { lenkenivå: 'felt' })
      setLenkenivå(liste.lenkenivå)
    })

  const blimed = () =>
    kjør('Slår opp nøkkelen …', async (meld) => {
      const nøkkel = nøkkelFraInnliming(nøkkelInn)
      if (!nøkkel) {
        setFeil('Det ser ikke ut som en delingsnøkkel. Lim inn nøkkelen eller hele lenka.')
        return
      }
      await onBliMed(nøkkel, meld)
    })

  const kopier = async (tekst: string, hva: string) => {
    try {
      await navigator.clipboard.writeText(tekst)
      setKopiert(hva)
      setTimeout(() => setKopiert(null), 2000)
    } catch {
      // Utklippstavla krever tillatelse i noen nettlesere. Teksten står synlig
      // i dialogen uansett, så dette er ikke verdt mer enn en linje.
      setFeil('Fikk ikke kopiert. Merk teksten og kopier for hånd.')
    }
  }

  return (
    // Dialogen lukkes ikke mens en opplasting går: framdriften og en eventuell
    // feil vises her, og ville ellers gått til en dialog som er borte.
    <div className="overlegg" onClick={jobber ? undefined : onClose}>
      <div
        className="dialog"
        role="dialog"
        aria-label="Del med klubben"
        onClick={(e) => e.stopPropagation()}
      >
        <ArkHank onClose={jobber ? () => {} : onClose} />
        <h2>Del med klubben</h2>

        {!virksom && (
          <p className="hjelp">
            For å dele trenger appen adressen til en server. Se{' '}
            <code>Dockerfile</code> og <code>docker-compose.yml</code> for å
            sette opp din egen — den er én container og trenger ingen database
            ved siden av.
          </p>
        )}

        <details open={!virksom} style={{ marginBottom: 'var(--rom-3)' }}>
          <summary className="hjelp">Tilkobling</summary>
          <div className="felt" style={{ marginTop: 'var(--rom-2)' }}>
            <label htmlFor="server-url">Serveradresse</label>
            <input
              id="server-url"
              type="text"
              inputMode="url"
              autoComplete="off"
              placeholder="https://loyper.example.no"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
            />
          </div>
          <p className="hjelp" style={{ marginTop: 0 }}>
            Serveren fyller vanligvis ut dette selv (<code>SERVER_URL</code> i{' '}
            <code>docker-compose.yml</code>). Står feltet tomt, brukes adressen
            appen ble hentet fra.
          </p>
          <button onClick={lagre} disabled={Boolean(jobber)}>
            {config ? 'Oppdater tilkobling' : 'Lagre tilkobling'}
          </button>
        </details>

        {virksom && !shareCode && brukerstyrt && onLagre && (
          <div className="kort" style={{ marginBottom: 'var(--rom-3)' }}>
            <h2 style={{ fontSize: '0.95rem' }}>Bare for deg</h2>
            <p className="hjelp">
              Lagre arrangementet på serveren uten å dele det. Da har du det på
              alle enhetene du logger inn på, og du kan gi enkeltpersoner i
              klubben tilgang senere. Kartet og løypene lastes opp.
            </p>
            <button onClick={lagrePåServeren} disabled={Boolean(jobber)}>
              Lagre på serveren
            </button>
          </div>
        )}

        {virksom && !shareCode && (
          <>
            {brukerstyrt && onLagre && (
              <h2 style={{ fontSize: '0.95rem' }}>Med klubben</h2>
            )}
            <p className="hjelp">
              Kartet og løypene lastes opp, og du får en nøkkel og en lenke å
              sende til de andre. De trenger ikke filene fra før — lenka gir dem
              alt.
            </p>
            {/* Delingen er også øyeblikket arrangementet går fra én person til
                et lag, og da settes kravet om at kontrollen gjøres av en
                annen. Det sies her framfor å skje i stillhet: en app som
                begynner å protestere på noe den godtok i går, uten at noen ble
                fortalt hvorfor, er en app man slutter å stole på. Se
                lib/annen.ts. */}
            <p className="hjelp">
              Nå blir dere flere, og da settes kravet om at postkontrollen og
              merkekontrollen gjøres av en annen enn den som gjorde arbeidet.
              Appen minner om det, men slipper deg alltid gjennom — og kravet
              kan slås av under «Trinn og sjekklister».
            </p>
            <div className="knapperad" style={{ marginBottom: 'var(--rom-3)' }}>
              <button
                className="primar"
                onClick={del}
                disabled={Boolean(jobber)}
              >
                Del «{eventTitle}»
              </button>
            </div>

            <div className="felt">
              <label htmlFor="nokkel">
                …eller bli med på et som allerede deles
              </label>
              <input
                id="nokkel"
                type="text"
                inputMode="text"
                autoCapitalize="characters"
                autoComplete="off"
                placeholder="Lim inn nøkkel eller lenke"
                value={nøkkelInn}
                onChange={(e) => setNøkkelInn(e.target.value)}
              />
            </div>
            <button
              onClick={blimed}
              disabled={Boolean(jobber) || nøkkelInn.trim().length < 8}
            >
              Bli med
            </button>
          </>
        )}

        {shareCode && lenkenivå === 'ingen' && (
          <div className="kort" style={{ marginBottom: 'var(--rom-3)' }}>
            <h2 style={{ fontSize: '0.95rem' }}>Lagret på serveren, ikke delt</h2>
            <p className="hjelp">
              Arrangementet følger deg til enhetene du logger inn på. Nøkkelen
              slipper ingen inn: bare du og de du gir tilgang, kommer inn.
            </p>
            <div className="knapperad">
              <button className="primar" onClick={åpneNøkkelen} disabled={Boolean(jobber)}>
                Del med klubben
              </button>
              {onTilganger && (
                <button onClick={onTilganger} disabled={Boolean(jobber)}>
                  Gi noen i klubben tilgang …
                </button>
              )}
            </div>
            <p className="hjelp" style={{ marginBottom: 0 }}>
              «Del med klubben» gir en lenke: de som åpner den, kan sette ut og
              kontrollere poster. Hva lenka gir, endres under «Tilganger».
            </p>
          </div>
        )}

        {shareCode && (
          <>
            {lenkenivå !== 'ingen' && (
            <div className="kort" style={{ marginBottom: 'var(--rom-3)' }}>
              {gjest ? (
                <>
                  <h2 style={{ fontSize: '0.95rem' }}>Lenke til enkelte løyper</h2>
                  <p className="hjelp" style={{ margin: 0 }}>
                    {MODUSNAVN[gjest.modus]}. {MODUSFORKLARING[gjest.modus]} Lenka
                    er laget til deg{gjest.navn ? ` (${gjest.navn})` : ''} — ikke send den videre.
                  </p>
                </>
              ) : (
                <>
                  <h2 style={{ fontSize: '0.95rem' }}>Delingsnøkkel</h2>
                  <p className="delingskode">{shareCode}</p>
                  <p className="hjelp" style={{ margin: 0 }}>
                    {lenkenivå
                      ? `De som åpner lenka, får nivået «${NIVÅNAVN[lenkenivå].toLowerCase()}». Del den bare med klubben.`
                      : 'Alle med nøkkelen får kartet, løypene og statusen, og kan endre status. Del den bare med klubben.'}
                  </p>
    
                  <div className="knapperad" style={{ marginTop: 'var(--rom-3)' }}>
                    {lenke && (
                      <button
                        className="primar"
                        onClick={() => void kopier(lenke, 'lenke')}
                      >
                        {kopiert === 'lenke' ? (
                <>
                  <Check aria-hidden="true" /> Lenke kopiert
                </>
              ) : (
                <>
                  <Link aria-hidden="true" /> Kopier delelenke
                </>
              )}
                      </button>
                    )}
                    <button onClick={() => void kopier(shareCode, 'nøkkel')}>
                      {kopiert === 'nøkkel' ? (
                <>
                  <Check aria-hidden="true" /> Nøkkel kopiert
                </>
              ) : (
                <>
                  <KeyRound aria-hidden="true" /> Kopier nøkkel
                </>
              )}
                    </button>
                  </div>
    
                  {lenke && (
                    <p className="hjelp" style={{ marginTop: 'var(--rom-2)' }}>
                      Lenka åpner arrangementet direkte, med kart og løyper.
                    </p>
                  )}
                </>
              )}

              <div className="knapperad" style={{ marginTop: 'var(--rom-3)' }}>
                <button
                  className="fare"
                  onClick={() => {
                    // Delingen blir stående på serveren, og nøkkelen virker
                    // fortsatt for de andre. Det er verdt å si, ellers ser
                    // knappen ut som den sletter noe felles.
                    if (
                      confirm(
                        'Koble denne enheten fra delingen? Arrangementet blir liggende på serveren, og nøkkelen virker fortsatt for de andre.',
                      )
                    ) {
                      void kjør('Kobler fra …', () => onKobleFra())
                    }
                  }}
                >
                  Koble fra
                </button>
                {onTilganger && (
                  <button onClick={onTilganger}>Tilganger …</button>
                )}
              </div>
            </div>
            )}

            {onDelPosisjon && (
              <div className="kort" style={{ marginBottom: 'var(--rom-3)' }}>
                <label className="utstyr-rad">
                  <span>Del posisjonen min med klubben</span>
                  <input
                    type="checkbox"
                    checked={delerPosisjon}
                    onChange={(e) => onDelPosisjon(e.target.checked)}
                  />
                </label>
                <p className="hjelp" style={{ margin: 0 }}>
                  {delerPosisjon
                    ? 'De andre ser deg i kartet med navn og rolle så lenge appen er åpen. Delingen slår seg av ved midnatt. '
                    : 'Av. Slår du den på, ser de andre deg i kartet med navn og rolle så lenge appen er åpen — ut dagen, så slår den seg av ved midnatt. '}
                  Serveren husker bare den siste posisjonen, og glemmer den etter et
                  kvarter.
                  {andreSomDeler > 0 &&
                    ` ${andreSomDeler === 1 ? 'Én annen' : `${andreSomDeler} andre`} deler nå.`}
                </p>
              </div>
            )}

            <p className="hjelp">{beskrivSynk(sync)}</p>
            <button
              className="primar"
              style={{ width: '100%' }}
              onClick={onSyncNow}
              disabled={sync.phase === 'synker'}
            >
              {sync.phase === 'synker' ? 'Synkroniserer …' : 'Synkroniser nå'}
            </button>
          </>
        )}

        {feil && <p className="feil">{feil}</p>}
        {jobber && <Framdrift framdrift={jobber} />}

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
 * Hvor langt overføringen er kommet.
 *
 * En stripe uten verdi når andelen er ukjent: `progress` uten `value` tegner seg
 * som ubestemt av seg selv, og det er riktigere enn å gjette på et tall.
 */
export function Framdrift({ framdrift }: { framdrift: DelingsFramdrift }) {
  return (
    <div style={{ marginTop: 'var(--rom-3)' }}>
      <p className="hjelp" style={{ margin: '0 0 var(--rom-1)' }}>
        {framdrift.steg}
        {framdrift.andel !== null && ` ${Math.round(framdrift.andel * 100)} %`}
      </p>
      <progress
        style={{ width: '100%' }}
        {...(framdrift.andel !== null
          ? { value: framdrift.andel, max: 1 }
          : {})}
      />
    </div>
  )
}

function beskrivSynk(sync: SyncState): string {
  if (sync.phase === 'feil') {
    return `Siste synk feilet: ${sync.message ?? 'ukjent årsak'}`
  }
  const venter =
    sync.pending > 0
      ? `${sync.pending} endring${sync.pending === 1 ? '' : 'er'} venter på å bli delt. `
      : 'Alt er delt. '
  const sist = sync.lastSync
    ? `Sist synkronisert ${new Date(sync.lastSync).toLocaleTimeString('nb-NO', {
        hour: '2-digit',
        minute: '2-digit',
      })}.`
    : 'Ikke synkronisert ennå.'
  return venter + sist
}
