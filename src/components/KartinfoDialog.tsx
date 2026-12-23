import { useState, type ReactNode } from 'react'
import { ArkHank } from './Ark'
import { Dialog } from './Dialog'
import {
  KARTARBEID,
  KARTARBEID_NAVN,
  kartarbeidLinjer,
  kartinfoLinje,
  rensKartinfo,
  type Kartarbeid,
  type Kartarbeidstype,
  type Kartinfo,
  utenArkvalg,
} from '../lib/kartinfo'

/**
 * Kartnavn, utgivelsesår, revisjonsår, ekvidistanse og karteier, og hvem som
 * har konstruert, synfart, rentegnet og revidert kartet (`Kartinfo.arbeid`).
 *
 * Står under Kart fordi det er opplysninger om kartet, men det er på arket de
 * synes: arkmalene med tittelfelt trykker dem øverst, og alle oppsett kan
 * bruke plassholderne `$(MapInfo)`, `$(MapName)` osv.
 *
 * Med `forArkiv` er det opplysningene om et kart i kartarkivet: da står
 * ingenting om arket, og «Trykk på arket» (`arbeidPåArket`) er borte — det
 * velger hvert løp selv.
 */
export function KartinfoDialog({
  kartinfo,
  onSave,
  onClose,
  forArkiv = false,
  kartbilde,
}: {
  kartinfo: Kartinfo | null | undefined
  onSave: (kartinfo: Kartinfo | null) => Promise<void>
  onClose: () => void
  forArkiv?: boolean
  /**
   * Kartet selv, tegnet ved siden av skjemaet, så det som står i kartet kan
   * leses av mens det fylles inn (`KartfilBilde`).
   */
  kartbilde?: ReactNode
}) {
  const [verdier, setVerdier] = useState<Kartinfo>(() =>
    forArkiv ? (utenArkvalg(kartinfo) ?? {}) : { ...(kartinfo ?? {}) },
  )
  const [lagrer, setLagrer] = useState(false)
  const [feil, setFeil] = useState<string | null>(null)
  const renset = rensKartinfo(verdier)
  const uendret = JSON.stringify(renset) === JSON.stringify(rensKartinfo(kartinfo))
  const linje = kartinfoLinje(renset)

  const sett = (
    felt: 'navn' | 'utgitt' | 'revidert' | 'ekvidistanse' | 'karteier' | 'godkjentAv' | 'godkjentÅr',
  ) =>
    (e: React.ChangeEvent<HTMLInputElement>) =>
      setVerdier((v) => ({ ...v, [felt]: e.target.value }))

  const arbeid = verdier.arbeid ?? []
  const settArbeid = (neste: Kartarbeid[]) => setVerdier((v) => ({ ...v, arbeid: neste }))
  const arbeidslinjer = kartarbeidLinjer(renset)

  const lagre = async () => {
    setLagrer(true)
    setFeil(null)
    try {
      await onSave(renset)
      onClose()
    } catch (e) {
      setFeil(e instanceof Error ? e.message : 'Kunne ikke lagre.')
      setLagrer(false)
    }
  }

  return (
    <Dialog
      label="Kartopplysninger"
      className={kartbilde ? 'kartinfo-med-kart' : undefined}
      onClose={lagrer ? undefined : onClose}
      lukkPåEscape={false}
    >
      {kartbilde}
        <div className="kartinfo-skjema">
          <ArkHank onClose={lagrer ? () => {} : onClose} />
          <h2>Kartopplysninger</h2>
          <div className="felt">
            <label htmlFor="kart-navn">Kartnavn</label>
            <input
              id="kart-navn"
              type="text"
              autoComplete="off"
              value={verdier.navn ?? ''}
              onChange={sett('navn')}
            />
          </div>
          <div className="felt">
            <label htmlFor="kart-utgitt">Utgitt år</label>
            <input
              id="kart-utgitt"
              type="text"
              inputMode="numeric"
              autoComplete="off"
              placeholder="f.eks. 2019"
              value={verdier.utgitt ?? ''}
              onChange={sett('utgitt')}
            />
          </div>
          <div className="felt">
            <label htmlFor="kart-revidert">Revidert år</label>
            <input
              id="kart-revidert"
              type="text"
              inputMode="numeric"
              autoComplete="off"
              placeholder="f.eks. 2024"
              value={verdier.revidert ?? ''}
              onChange={sett('revidert')}
            />
          </div>
          <div className="felt">
            <label htmlFor="kart-ekvidistanse">Ekvidistanse (meter)</label>
            <input
              id="kart-ekvidistanse"
              type="text"
              inputMode="decimal"
              autoComplete="off"
              placeholder="f.eks. 5"
              value={verdier.ekvidistanse ?? ''}
              onChange={sett('ekvidistanse')}
            />
          </div>
          <div className="felt">
            <label htmlFor="kart-eier">Karteier</label>
            <input
              id="kart-eier"
              type="text"
              autoComplete="off"
              placeholder="f.eks. Heimby OK"
              value={verdier.karteier ?? ''}
              onChange={sett('karteier')}
            />
          </div>
          <h3 className="kartarbeid-tittel">Godkjenning</h3>
          <label className="avkryss kartarbeid-påarket">
            <input
              type="checkbox"
              checked={!!verdier.godkjent}
              onChange={(e) => setVerdier((v) => ({ ...v, godkjent: e.target.checked }))}
            />
            Kartet er godkjent av kretsen
          </label>
          {verdier.godkjent && (
            <>
              <div className="felt">
                <label htmlFor="kart-godkjent-av">Godkjent av</label>
                <input
                  id="kart-godkjent-av"
                  type="text"
                  autoComplete="off"
                  placeholder="f.eks. Heimby o-krets"
                  value={verdier.godkjentAv ?? ''}
                  onChange={sett('godkjentAv')}
                />
              </div>
              <div className="felt">
                <label htmlFor="kart-godkjent-år">Godkjent år</label>
                <input
                  id="kart-godkjent-år"
                  type="text"
                  autoComplete="off"
                  placeholder="f.eks. 2020 eller 04/11"
                  value={verdier.godkjentÅr ?? ''}
                  onChange={sett('godkjentÅr')}
                />
              </div>
              <p className="hjelp">
                Godkjenningsmerket legges ut i Utskrift med bildeverktøyet (I), under
                «Godkjenningsmerke». Året her er det som står på merket. Tas avkrysningen bort,
                forsvinner merket fra arket.
              </p>
            </>
          )}

          <h3 className="kartarbeid-tittel">Hvem har laget kartet</h3>
          <p className="hjelp">
            Et kart er ofte laget i flere omganger. Legg inn én linje for hver: konstruksjon,
            synfaring, rentegning og revisjon, med hvem og når.
          </p>
          <Kartarbeidsliste arbeid={arbeid} onEndre={settArbeid} />
          {arbeid.length > 0 && !forArkiv && (
            <label className="avkryss kartarbeid-påarket">
              <input
                type="checkbox"
                checked={!!verdier.arbeidPåArket}
                onChange={(e) => setVerdier((v) => ({ ...v, arbeidPåArket: e.target.checked }))}
              />
              Trykk på arket, under kartopplysningene (vanlig på større løp)
            </label>
          )}
          {!forArkiv && verdier.arbeidPåArket && arbeidslinjer.length > 0 && (
            <p className="hjelp">
              På arket:
              <br />
              {arbeidslinjer.map((l) => (
                <span key={l}>
                  <strong>{l}</strong>
                  <br />
                </span>
              ))}
            </p>
          )}
          {!forArkiv && (
            <>
              <p className="hjelp">
                {linje ? (
                  <>
                    På arket: <strong>{linje}</strong>
                  </>
                ) : (
                  'Det som fylles inn, trykkes i tittelfeltet øverst på kartet i arkmalene med tittelfelt.'
                )}
              </p>
              <p className="hjelp">
                I egne oppsett: <code>$(MapInfo)</code> for alt på én linje,{' '}
                <code>$(MapBlock)</code> for det samme med målestokken over flere linjer,{' '}
                <code>$(MapFooter)</code> for en smal linje nederst, <code>$(MapScale)</code> for
                målestokk og ekvidistanse, eller <code>$(MapName)</code>, <code>$(MapPublished)</code>, <code>$(MapRevised)</code>,{' '}
                <code>$(MapContourInterval)</code> og <code>$(MapOwner)</code> hver for seg.{' '}
                <code>$(MapCredits)</code> gir linjene om hvem som har laget kartet, også når de
                ikke er krysset av for arket, og <code>$(MapApproved)</code> «Godkjent av … år».
              </p>
            </>
          )}
          {feil && <p className="feil">{feil}</p>}
          <div className="knapperad fyll">
            <button onClick={onClose} disabled={lagrer}>
              Avbryt
            </button>
            <button className="primar" disabled={lagrer || uendret} onClick={() => void lagre()}>
              Lagre
            </button>
          </div>
        </div>
    </Dialog>
  )
}

/**
 * Hvem som har laget kartet: én linje per omgang (konstruksjon, synfaring,
 * rentegning, revisjon), med hvem og når. Felles for kartopplysningene i et
 * løp og i kartarkivet.
 */
export function Kartarbeidsliste({
  arbeid,
  onEndre,
}: {
  arbeid: Kartarbeid[]
  onEndre: (arbeid: Kartarbeid[]) => void
}) {
  const endreLinje = (i: number, endring: Partial<Kartarbeid>) =>
    onEndre(arbeid.map((a, j) => (j === i ? { ...a, ...endring } : a)))
  // En ny linje får slaget etter den forrige: etter synfaring kommer gjerne rentegning.
  const nyLinje = () => {
    const forrige = arbeid[arbeid.length - 1]?.type
    const type = forrige
      ? (KARTARBEID[Math.min(KARTARBEID.indexOf(forrige) + 1, KARTARBEID.length - 1)] as Kartarbeidstype)
      : 'konstruksjon'
    onEndre([...arbeid, { type }])
  }
  return (
    <>
      {arbeid.length > 0 && (
        <div className="kartarbeid-liste">
          {arbeid.map((a, i) => (
            <div className="kartarbeid-rad" key={i}>
              <select
                aria-label="Slag arbeid"
                value={a.type}
                onChange={(e) => endreLinje(i, { type: e.target.value as Kartarbeidstype })}
              >
                {KARTARBEID.map((t) => (
                  <option key={t} value={t}>
                    {KARTARBEID_NAVN[t]}
                  </option>
                ))}
              </select>
              <input
                type="text"
                aria-label="Person"
                autoComplete="off"
                placeholder="Navn"
                value={a.person ?? ''}
                onChange={(e) => endreLinje(i, { person: e.target.value })}
              />
              <input
                type="text"
                aria-label="År"
                className="kartarbeid-år"
                inputMode="numeric"
                autoComplete="off"
                placeholder="År"
                value={a.år ?? ''}
                onChange={(e) => endreLinje(i, { år: e.target.value })}
              />
              <button
                type="button"
                className="kartarbeid-fjern"
                aria-label="Fjern linja"
                title="Fjern linja"
                onClick={() => onEndre(arbeid.filter((_, j) => j !== i))}
              >
                ✕
              </button>
            </div>
          ))}
        </div>
      )}
      <button type="button" className="liten" onClick={nyLinje}>
        + Legg til linje
      </button>
    </>
  )
}
