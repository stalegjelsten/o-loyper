import { useRef, useState } from 'react'
import { lastNedFil } from '../lib/eksport'
import { settKlubbensFarger, useKlubbensFarger } from '../lib/klubbensFarger'
import {
  avvikMotKartet,
  delEtterKart,
  fargenavnFor,
  MAKS_BESKRIVELSE,
  MAKS_NAVN,
  medKart,
  type Klubbfargekobling,
  type Klubbfargeoppsett,
} from '../lib/klubbfarger'
import { endreKlubbfarger, lagreKlubbfarger, slettKlubbfarger } from '../lib/server'
import {
  KARTFILAS_FARGER,
  cssFarge,
  endrer,
  fargefil,
  justertCmyk,
  ledigNavn,
  lesFargefil,
  medJustertOppsett,
  medUlagret,
  navnFraFil,
  sammeFargejustering,
  valgtFargeoppsett,
  type Fargeendring,
  type Fargejustering,
  type Fargeoppsett,
  type Kartfarge,
} from '../lib/fargejustering'

/** Verdien i velgeren for farger som ikke står i noe oppsett. */
const ULAGRET = 'ulagret'

/** Id-en et av klubbens oppsett har i velgeren, så den ikke kan forveksles med et lokalt. */
const klubbId = (o: Klubbfargeoppsett) => `klubb:${o.id}`

/** Klubbens oppsett i formen velgeren bruker. */
const somValg = (o: Klubbfargeoppsett): Fargeoppsett => ({
  id: klubbId(o),
  navn: o.navn,
  kilde: 'klubb',
  justering: o.justering,
})

const PLATER = ['Cyan', 'Magenta', 'Gult', 'Svart'] as const

export interface KartfargerProps {
  /** Kartets fargetabell. `null` mens den leses. */
  farger: Kartfarge[] | null
  justering: Fargejustering | undefined
  /** Oppsettene å velge mellom, ved siden av kartfilas farger. */
  oppsett?: Fargeoppsett[]
  onEndre: (justering: Fargejustering | undefined, oppsett: Fargeoppsett[]) => void
  /**
   * Klubbens oppsett: serveren de lagres på, og arkivkartet kartet kom fra,
   * så oppsettene anbefalt for det står først. Uten: bare lista enheten husker.
   */
  klubb?: Klubbfargekobling
  /** Navnet på arrangementet, til fila oppsettet eksporteres som. */
  filnavn?: string
  disabled?: boolean
}

/**
 * Fargene i OCAD-kartet, med en glider for hvor kraftig hver farge trykkes.
 * Trykk på en farge for å endre sammensetningen (CMYK). Øverst velges hvilke
 * farger som gjelder: kartfilas egne, klubbens (anbefalt for kartet først),
 * et importert oppsett eller et eget. En administrator kan dele fargene med
 * klubben. Se lib/fargejustering.ts og lib/klubbfarger.ts.
 */
export function Kartfarger({
  farger,
  justering,
  oppsett = [],
  onEndre,
  klubb,
  filnavn,
  disabled,
}: KartfargerProps) {
  const [åpen, setÅpen] = useState<number | null>(null)
  const [melding, setMelding] = useState<{ tekst: string; feil?: boolean } | null>(null)
  /** Skjemaet for å dele fargene med klubben, når det er åpent. */
  const [deling, setDeling] = useState<{ navn: string; beskrivelse: string; anbefal: boolean } | null>(
    null,
  )
  const [sender, setSender] = useState(false)
  /** Navnet på klubbens oppsett mens det skrives, før det lagres. */
  const [nyttNavn, setNyttNavn] = useState<{ id: string; navn: string } | null>(null)
  const filvelger = useRef<HTMLInputElement>(null)
  const klubbens = useKlubbensFarger()
  if (farger === null) return <p className="hjelp">Leser fargene i kartet …</p>
  if (farger.length === 0) {
    return <p className="hjelp">Kartet er et bilde, og har ingen fargetabell å justere.</p>
  }

  const arkivkart = klubb?.arkivkart ?? null
  const { anbefalt, andre } = delEtterKart(klubbens.oppsett, arkivkart)
  // Klubbens oppsett står i lista som valg, men lagres aldri på arrangementet.
  const alle = [...oppsett, ...klubbens.oppsett.map(somValg)]
  const lagre = (j: Fargejustering | undefined, o: Fargeoppsett[]) =>
    onEndre(
      j,
      o.filter((x) => x.kilde !== 'klubb'),
    )

  const valgtId = valgtFargeoppsett(justering, alle)
  const valgt = alle.find((o) => o.id === valgtId)
  const valgtKlubbens =
    valgt?.kilde === 'klubb' ? klubbens.oppsett.find((o) => klubbId(o) === valgt.id) : undefined
  const importerte = oppsett.filter((o) => o.kilde === 'import')
  const egne = oppsett.filter((o) => o.kilde === 'egen')
  const kanDele = Boolean(klubb && klubbens.kanStyre)

  const sett = (f: Kartfarge, endring: Fargeendring | undefined) => {
    const neste: Fargejustering = { ...justering }
    if (endring && endrer(f.cmyk, endring)) neste[String(f.nummer)] = endring
    else delete neste[String(f.nummer)]
    const ny = Object.keys(neste).length > 0 ? neste : undefined
    lagre(ny, medJustertOppsett(alle, justering, ny))
  }

  /** Bytter til et oppsett; farger som ikke står i noe, tas vare på først. */
  const velg = (id: string) => {
    if (id === ULAGRET) return
    const med = medUlagret(alle, justering)
    const mål = med.find((o) => o.id === id)
    lagre(id === KARTFILAS_FARGER || !mål ? undefined : mål.justering, med)
    setDeling(null)
    const k = mål?.kilde === 'klubb' ? klubbens.oppsett.find((o) => klubbId(o) === mål.id) : undefined
    const avvik = k ? avvikMotKartet(k, farger) : []
    setMelding(
      avvik.length > 0
        ? {
            tekst: `«${k!.navn}» er laget for et kart med andre farger. ${avvik.length === 1 ? 'Denne fargen' : 'Disse fargene'} stemmer ikke med kartet: ${avvik.join(', ')}.`,
            feil: true,
          }
        : null,
    )
  }

  const giNavn = (o: Fargeoppsett, navn: string) =>
    lagre(
      justering,
      alle.map((x) => (x.id === o.id ? { ...x, navn } : x)),
    )

  const slett = (o: Fargeoppsett) =>
    // Det valgte oppsettet slettes, og kartfilas farger gjelder igjen.
    lagre(
      undefined,
      alle.filter((x) => x.id !== o.id),
    )

  /** Gjør noe med klubbens oppsett på serveren, og tar lista serveren svarer med. */
  const påServeren = async (hva: () => Promise<{ oppsett: Klubbfargeoppsett[]; kanStyre: boolean }>, ok: string) => {
    setSender(true)
    try {
      const svar = await hva()
      settKlubbensFarger({ oppsett: svar.oppsett, kanStyre: svar.kanStyre })
      setMelding({ tekst: ok })
      return true
    } catch (err) {
      setMelding({ tekst: err instanceof Error ? err.message : 'Fikk ikke lagret.', feil: true })
      return false
    } finally {
      setSender(false)
    }
  }

  const delMedKlubben = async () => {
    if (!klubb || !justering || !deling) return
    const navn = deling.navn.trim()
    if (!navn) return
    const delt = await påServeren(
      () =>
        lagreKlubbfarger(klubb.config, {
          navn,
          beskrivelse: deling.beskrivelse.trim(),
          justering,
          fargenavn: fargenavnFor(justering, farger),
          kart: deling.anbefal && arkivkart ? [arkivkart] : [],
        }),
      `«${navn}» er lagret for klubben.`,
    )
    if (delt) setDeling(null)
  }

  const endreKlubbens = (o: Klubbfargeoppsett, felt: Parameters<typeof endreKlubbfarger>[2], ok: string) =>
    klubb && påServeren(() => endreKlubbfarger(klubb.config, o.id, felt), ok)

  const taBortFraKlubben = (o: Klubbfargeoppsett) => {
    if (!klubb) return
    if (!window.confirm(`Ta «${o.navn}» bort fra klubbens fargeoppsett? Det forsvinner for alle i klubben.`)) {
      return
    }
    // Fargene står igjen i utskriften, som et eget oppsett, til noe annet velges.
    lagre(justering, medUlagret(oppsett, justering))
    void påServeren(() => slettKlubbfarger(klubb.config, o.id), `«${o.navn}» er tatt bort fra klubbens oppsett.`)
  }

  const eksporter = () => {
    if (!justering) return
    const arr = (filnavn ?? 'kart').replace(/[\\/:*?"<>|]+/g, '').trim() || 'kart'
    const del = valgt ? ` – ${valgt.navn.replace(/[\\/:*?"<>|]+/g, '').trim()}` : ''
    lastNedFil(
      new Blob([fargefil(justering, farger, valgt?.navn)], { type: 'application/json' }),
      `${arr}${del} – kartfarger.json`,
    )
    setMelding(null)
  }

  const importer = async (fil: File) => {
    try {
      const { justering: lest, avvik, navn } = lesFargefil(await fil.text(), farger)
      const med = medUlagret(alle, justering)
      const finnes = med.find((o) => sammeFargejustering(o.justering, lest))
      const navnet = finnes?.navn ?? ledigNavn(med, navn ?? navnFraFil(fil.name))
      lagre(
        lest,
        finnes
          ? med
          : [...med, { id: crypto.randomUUID(), navn: navnet, kilde: 'import', justering: lest }],
      )
      const hentet = finnes
        ? `Fargene i «${fil.name}» fantes alt, som «${navnet}».`
        : `Hentet fargene fra «${fil.name}» som «${navnet}».`
      setMelding(
        avvik.length > 0
          ? {
              tekst: `${hentet} ${avvik.length === 1 ? 'Denne fargen' : 'Disse fargene'} stemmer ikke med kartet: ${avvik.join(', ')}.`,
              feil: true,
            }
          : { tekst: hentet },
      )
    } catch (err) {
      setMelding({ tekst: err instanceof Error ? err.message : 'Kunne ikke lese fila.', feil: true })
    }
  }

  const klubbvalg = (liste: Klubbfargeoppsett[]) =>
    liste.map((o) => (
      <option key={o.id} value={klubbId(o)}>
        {o.navn}
      </option>
    ))

  return (
    <div className="kartfarger">
      <p className="hjelp">
        Er noen farger for kraftige på skriveren, kan de dempes her. Trykk på en farge for å endre
        hva den består av. Endringen gjelder forhåndsvisningen og PDF-en, ikke kartfila eller
        løypepåtrykket.
      </p>
      <label className="kartfarger-valg">
        <span>Farger</span>
        <select
          value={valgtId ?? ULAGRET}
          disabled={disabled}
          onChange={(ev) => velg(ev.target.value)}
        >
          <option value={KARTFILAS_FARGER}>Kartfilas farger (OCAD)</option>
          {valgtId === null && <option value={ULAGRET}>Endret, ikke lagret som oppsett</option>}
          {anbefalt.length > 0 && (
            <optgroup label="Anbefalt for kartet">{klubbvalg(anbefalt)}</optgroup>
          )}
          {andre.length > 0 && (
            <optgroup label={anbefalt.length > 0 ? 'Klubbens andre' : 'Klubbens'}>
              {klubbvalg(andre)}
            </optgroup>
          )}
          {importerte.length > 0 && (
            <optgroup label="Importert">
              {importerte.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.navn}
                </option>
              ))}
            </optgroup>
          )}
          {egne.length > 0 && (
            <optgroup label="Egne">
              {egne.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.navn}
                </option>
              ))}
            </optgroup>
          )}
        </select>
      </label>
      {valgtKlubbens && (
        <div className="kartfarger-klubb">
          {valgtKlubbens.beskrivelse && <p>{valgtKlubbens.beskrivelse}</p>}
          <p className="hjelp">
            Klubbens oppsett{anbefalt.includes(valgtKlubbens) ? ', anbefalt for kartet' : ''}. Justeres
            fargene videre, blir det et eget oppsett, og dette står urørt.
          </p>
          {kanDele && (
            <>
              <div className="kartfarger-oppsett">
                <input
                  type="text"
                  value={nyttNavn?.id === valgtKlubbens.id ? nyttNavn.navn : valgtKlubbens.navn}
                  disabled={disabled || sender}
                  maxLength={MAKS_NAVN}
                  aria-label="Navn på klubbens fargeoppsett"
                  onChange={(ev) => setNyttNavn({ id: valgtKlubbens.id, navn: ev.target.value })}
                  onBlur={() => {
                    const navn = nyttNavn?.id === valgtKlubbens.id ? nyttNavn.navn.trim() : ''
                    setNyttNavn(null)
                    if (navn && navn !== valgtKlubbens.navn) {
                      void endreKlubbens(valgtKlubbens, { navn }, `Oppsettet heter nå «${navn}».`)
                    }
                  }}
                />
                <button disabled={disabled || sender} onClick={() => taBortFraKlubben(valgtKlubbens)}>
                  Ta bort
                </button>
              </div>
              {arkivkart && (
                <label className="avkryss">
                  <input
                    type="checkbox"
                    checked={valgtKlubbens.kart.includes(arkivkart)}
                    disabled={disabled || sender}
                    onChange={(ev) =>
                      void endreKlubbens(
                        valgtKlubbens,
                        { kart: medKart(valgtKlubbens.kart, arkivkart, ev.target.checked) },
                        ev.target.checked
                          ? `«${valgtKlubbens.navn}» er anbefalt for kartet.`
                          : `«${valgtKlubbens.navn}» er ikke lenger anbefalt for kartet.`,
                      )
                    }
                  />
                  Anbefalt for dette kartet i kartarkivet
                </label>
              )}
            </>
          )}
        </div>
      )}
      {valgt && valgt.kilde !== 'klubb' && (
        <div className="kartfarger-oppsett">
          {valgt.kilde === 'egen' ? (
            <input
              type="text"
              value={valgt.navn}
              disabled={disabled}
              maxLength={80}
              aria-label="Navn på fargeoppsettet"
              onChange={(ev) => giNavn(valgt, ev.target.value)}
            />
          ) : (
            <span className="hjelp">
              Importert. Justeres fargene videre, blir det et eget oppsett, og dette står urørt.
            </span>
          )}
          <button disabled={disabled} onClick={() => slett(valgt)}>
            Slett
          </button>
        </div>
      )}
      {deling && (
        <fieldset className="kartfarger-deling" disabled={disabled || sender}>
          <legend>Del fargene med klubben</legend>
          <label>
            <span>Navn</span>
            <input
              type="text"
              value={deling.navn}
              maxLength={MAKS_NAVN}
              placeholder="f.eks. Klubbhuset, HP Color LaserJet"
              autoFocus
              onChange={(ev) => setDeling({ ...deling, navn: ev.target.value })}
            />
          </label>
          <label>
            <span>Hva det er til</span>
            <input
              type="text"
              value={deling.beskrivelse}
              maxLength={MAKS_BESKRIVELSE}
              placeholder="Skriveren, papiret …"
              onChange={(ev) => setDeling({ ...deling, beskrivelse: ev.target.value })}
            />
          </label>
          {arkivkart && (
            <label className="avkryss">
              <input
                type="checkbox"
                checked={deling.anbefal}
                onChange={(ev) => setDeling({ ...deling, anbefal: ev.target.checked })}
              />
              Anbefalt for dette kartet i kartarkivet
            </label>
          )}
          <p className="hjelp">Alle innloggede i klubben kan velge det i utskriften.</p>
          <div className="knapperad">
            <button className="primar" disabled={!deling.navn.trim()} onClick={() => void delMedKlubben()}>
              Lagre for klubben
            </button>
            <button onClick={() => setDeling(null)}>Avbryt</button>
          </div>
        </fieldset>
      )}
      <div className="knapperad">
        {kanDele && justering && !deling && valgt?.kilde !== 'klubb' && (
          <button
            disabled={disabled || sender}
            onClick={() =>
              setDeling({ navn: valgt?.navn ?? '', beskrivelse: '', anbefal: Boolean(arkivkart) })
            }
            title="Lagre fargene på tjenesten, så alle i klubben kan velge dem i utskriften"
          >
            Del med klubben …
          </button>
        )}
        {justering && (
          <button
            disabled={disabled}
            onClick={eksporter}
            title="Lagre fargeoppsettet som en fil, til et annet arrangement med samme kart"
          >
            Eksporter
          </button>
        )}
        <button
          disabled={disabled}
          onClick={() => filvelger.current?.click()}
          title="Hent et fargeoppsett som er eksportert fra et arrangement med samme kart"
        >
          Importer …
        </button>
        <input
          ref={filvelger}
          type="file"
          accept=".json,application/json"
          hidden
          onChange={(ev) => {
            const fil = ev.target.files?.[0]
            ev.target.value = ''
            if (fil) void importer(fil)
          }}
        />
      </div>
      {melding && (
        <p className={melding.feil ? 'feil' : 'hjelp'} role="status">
          {melding.tekst}
        </p>
      )}
      <ul className="kartfarger-liste">
        {farger.map((f) => {
          const e = justering?.[String(f.nummer)]
          const styrke = Math.round((e?.styrke ?? 1) * 100)
          const grunn = e?.cmyk ?? f.cmyk
          const vises = justertCmyk(f.cmyk, e)
          const endret = endrer(f.cmyk, e)
          const erÅpen = åpen === f.nummer
          const id = `kartfarge-${f.nummer}`
          return (
            <li key={f.nummer} className={endret ? 'endret' : undefined}>
              <div className="kartfarge-rad">
                <button
                  className="kartfarge-navn"
                  aria-expanded={erÅpen}
                  aria-controls={`${id}-cmyk`}
                  onClick={() => setÅpen(erÅpen ? null : f.nummer)}
                  title="Endre hva fargen består av"
                >
                  <span className="kartfarge-prøve" style={{ background: cssFarge(vises) }} aria-hidden />
                  <span className="navn">{f.navn || `Farge ${f.nummer}`}</span>
                </button>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  value={styrke}
                  disabled={disabled}
                  aria-label={`Styrke for ${f.navn || `farge ${f.nummer}`}`}
                  onChange={(ev) => {
                    const s = Number(ev.target.value) / 100
                    sett(f, { ...e, styrke: s })
                  }}
                />
                <output className="kartfarge-tall">{styrke} %</output>
              </div>
              {erÅpen && (
                <fieldset className="kartfarge-cmyk" id={`${id}-cmyk`} disabled={disabled}>
                  <legend>
                    {f.navn || `Farge ${f.nummer}`} — kartfila: {f.cmyk.map((v) => Math.round(v)).join('/')}
                  </legend>
                  {PLATER.map((plate, i) => (
                    <label key={plate} className="kartfarge-plate">
                      <span>{plate}</span>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        step={1}
                        value={Math.round(grunn[i]!)}
                        onChange={(ev) => {
                          const cmyk = [...grunn] as Kartfarge['cmyk']
                          cmyk[i] = Number(ev.target.value)
                          sett(f, { ...e, cmyk })
                        }}
                      />
                      <input
                        type="number"
                        min={0}
                        max={100}
                        value={Math.round(grunn[i]!)}
                        aria-label={`${plate} i ${f.navn || `farge ${f.nummer}`}, prosent`}
                        onChange={(ev) => {
                          const v = Number(ev.target.value)
                          if (!Number.isFinite(v)) return
                          const cmyk = [...grunn] as Kartfarge['cmyk']
                          cmyk[i] = Math.min(100, Math.max(0, v))
                          sett(f, { ...e, cmyk })
                        }}
                      />
                    </label>
                  ))}
                  {endret && (
                    <div className="knapperad">
                      <button onClick={() => sett(f, undefined)}>Kartfilas farge</button>
                    </div>
                  )}
                </fieldset>
              )}
            </li>
          )
        })}
      </ul>
    </div>
  )
}
