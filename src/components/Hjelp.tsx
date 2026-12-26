import { useEffect, useLayoutEffect, useState, type CSSProperties } from 'react'
import { Portal } from './Ark'
import { Dialog } from './Dialog'
import { useArrangørsystem } from '../lib/arrangorsystem'
import {
  HJELPEOMRÅDER,
  SKJERMHJELP,
  VEILEDNINGER,
  forTjenesten,
  kanVises,
  veiledningFor,
  veiledningerFor,
  type Hjelpeområde,
  type Veiledning,
} from '../lib/hjelp'
import { useBredSkjerm } from '../lib/skjerm'

/** Avsnittene i et steg: skilt med tom linje i teksten. */
function Avsnitt({ tekst }: { tekst: string }) {
  return (
    <>
      {tekst.split(/\n\n+/).map((a, i) => (
        <p key={i}>{a}</p>
      ))}
    </>
  )
}

/**
 * «Hjelp og veiledninger»: først hva man kan gjøre i skjermbildet brukeren
 * står i (`SKJERMHJELP`), så alle veiledningene, gruppert etter området de
 * hører til, med området brukeren står i øverst.
 *
 * `onVis` finnes bare inne i et arrangement — det er der det er noe å peke på.
 * På startsida leses veiledningene som tekst.
 */
export function HjelpDialog({
  område,
  start,
  onVis,
  onLukk,
  bareSkjermbildet = false,
}: {
  /** Området brukeren står i. Veiledningene derfra står først. */
  område?: Hjelpeområde
  /** Veiledningen som åpnes med en gang, etter id. */
  start?: string
  onVis?: (v: Veiledning) => void
  onLukk: () => void
  /** Bare hjelpen for skjermbildet, ikke veiledningene til resten av appen (avspillingen for løperne). */
  bareSkjermbildet?: boolean
}) {
  const [valgtRå, setValgt] = useState<Veiledning | null>(
    () => VEILEDNINGER.find((v) => v.id === start) ?? null,
  )
  // Uten koblingen til arrangørsystemet står det som hører til den, ikke i hjelpen.
  const arrangørsystem = useArrangørsystem()
  const valgt = valgtRå && veiledningFor(valgtRå, arrangørsystem)

  useEffect(() => {
    const tast = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.stopPropagation()
      if (valgt) setValgt(null)
      else onLukk()
    }
    window.addEventListener('keydown', tast, true)
    return () => window.removeEventListener('keydown', tast, true)
  }, [valgt, onLukk])

  const bredSkjerm = useBredSkjerm()
  const telefonveiledning = VEILEDNINGER.find((v) => v.id === 'telefon')!
  const skjerm = område && område !== 'arrangement' ? SKJERMHJELP[område] : undefined
  const skjermveiledninger = (skjerm?.veiledninger ?? [])
    .map((id) => VEILEDNINGER.find((v) => v.id === id))
    .filter((v): v is Veiledning => v !== undefined)

  const grupper = område
    ? [
        ...HJELPEOMRÅDER.filter((o) => o.id === område),
        ...HJELPEOMRÅDER.filter((o) => o.id !== område),
      ]
    : HJELPEOMRÅDER

  return (
    <Dialog label="Hjelp og veiledninger" className="hjelpedialog" onClose={onLukk}>
          {valgt ? (
            <article className="veiledning">
              <button
                type="button"
                className="lenkeknapp"
                onClick={() => setValgt(null)}
              >
                ‹ Alle veiledninger
              </button>
              <h2>{valgt.tittel}</h2>
              <p className="veiledning-ingress">{valgt.ingress}</p>
              <ol className="veiledning-steg">
                {valgt.steg.map((s) => (
                  <li key={s.tittel}>
                    <h3>{s.tittel}</h3>
                    <Avsnitt tekst={s.tekst} />
                  </li>
                ))}
              </ol>
              <div className="knapperad fyll">
                {onVis && kanVises(valgt) && (
                  <button className="primar" onClick={() => onVis(valgt)}>
                    Vis meg i appen
                  </button>
                )}
                <button onClick={onLukk}>Lukk</button>
              </div>
            </article>
          ) : (
            <>
              {skjerm ? (
                <section className="skjermhjelp" aria-labelledby="skjermhjelp-tittel">
                  <h2 id="skjermhjelp-tittel">Hjelp: {skjerm.navn}</h2>
                  <p className="skjermhjelp-ingress">{skjerm.ingress}</p>
                  {/* Rådene under er skrevet for alle skjermer. På en telefon er
                      det ingen verktøyrad: det som står i den, ligger i kortet. */}
                  {!bredSkjerm && område !== 'start' && område !== 'avspilling' && (
                    <p className="hjelp">
                      På telefon ligger det som står i «verktøyraden», bak fanen du står i: trykk på den en gang
                      til. Det som står «bak tittelen», ligger under «Mer».{' '}
                      <button type="button" className="lenkeknapp" onClick={() => setValgt(telefonveiledning)}>
                        Appen på telefonen
                      </button>
                    </p>
                  )}
                  <h3>Dette kan du gjøre her</h3>
                  <dl className="skjermhjelp-liste">
                    {forTjenesten(skjerm.kan, arrangørsystem).map((k) => (
                      <div key={k.hva}>
                        <dt>{k.hva}</dt>
                        <dd>{k.hvordan}</dd>
                      </div>
                    ))}
                  </dl>
                  {skjermveiledninger.length > 0 && (
                    <div className="skjermhjelp-videre">
                      {skjermveiledninger.map((v) =>
                        onVis && kanVises(v) ? (
                          <button key={v.id} className="primar" onClick={() => onVis(veiledningFor(v, arrangørsystem))}>
                            Vis meg: {v.tittel.toLowerCase()}
                          </button>
                        ) : (
                          <button key={v.id} onClick={() => setValgt(v)}>
                            Les: {v.tittel.toLowerCase()}
                          </button>
                        ),
                      )}
                    </div>
                  )}
                </section>
              ) : null}
              {bareSkjermbildet ? (
                <div className="knapperad fyll">
                  <button className="primar" onClick={onLukk}>
                    Lukk
                  </button>
                </div>
              ) : (
              <>
              <h2 className={skjerm ? 'alle-veiledninger' : undefined}>
                {skjerm ? 'Alle veiledninger' : 'Hjelp og veiledninger'}
              </h2>
              <p className="hjelp">
                Korte veiledninger for hver del av appen.
                {onVis
                  ? ' Med «Vis meg i appen» peker appen ut det veiledningen handler om, steg for steg.'
                  : ' Når et arrangement er åpent, kan appen også peke ut det veiledningen handler om.'}
              </p>
              {grupper.map((g) => {
                const liste = veiledningerFor(g.id)
                if (liste.length === 0) return null
                return (
                  <section key={g.id} className="hjelpegruppe">
                    <h3>{g.navn}</h3>
                    <ul className="verktoyliste">
                      {liste.map((v) => (
                        <li key={v.id}>
                          <button onClick={() => setValgt(v)}>
                            <span className="verktoy-tekst">
                              <strong>{v.tittel}</strong>
                              <small>{v.ingress}</small>
                            </span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  </section>
                )
              })}
              <div className="knapperad fyll">
                <button className="primar" onClick={onLukk}>
                  Lukk
                </button>
              </div>
              </>
              )}
            </>
          )}
    </Dialog>
  )
}

/** Den første synlige treffet på velgeren, eller ingenting. */
function finnMål(velger: string | undefined): DOMRect | null {
  if (!velger) return null
  let treff: NodeListOf<Element>
  try {
    treff = document.querySelectorAll(velger)
  } catch {
    return null
  }
  for (const el of treff) {
    const r = el.getBoundingClientRect()
    if (r.width < 2 || r.height < 2) continue
    if (r.bottom < 0 || r.right < 0 || r.top > innerHeight || r.left > innerWidth) continue
    const stil = getComputedStyle(el)
    if (stil.visibility === 'hidden' || stil.opacity === '0') continue
    return r
  }
  return null
}

/** Luft rundt det som lyses opp, i px. */
const LUFT = 6

/**
 * Omvisningen: ett steg av en veiledning om gangen, med det steget handler om
 * lyst opp og resten av skjermen dempet.
 *
 * Målet slås opp på nytt jevnlig, ikke bare ved start: området kan ta et
 * øyeblikk å komme fram, og vinduet kan endre størrelse underveis. Finnes ikke
 * målet på denne skjermen (en telefon har ikke sidespalta), står boblen midt på
 * skjermen, og teksten gjør jobben alene.
 */
export function Omvisning({
  veiledning,
  onFerdig,
}: {
  veiledning: Veiledning
  onFerdig: () => void
}) {
  const [i, setI] = useState(0)
  const [rekt, setRekt] = useState<DOMRect | null>(null)
  const steg = veiledning.steg[i]!
  const sist = i === veiledning.steg.length - 1

  useLayoutEffect(() => {
    const oppdater = () => {
      const r = finnMål(steg.mål)
      setRekt((før) =>
        før &&
        r &&
        før.x === r.x &&
        før.y === r.y &&
        før.width === r.width &&
        før.height === r.height
          ? før
          : r,
      )
    }
    oppdater()
    const t = setInterval(oppdater, 300)
    addEventListener('resize', oppdater)
    return () => {
      clearInterval(t)
      removeEventListener('resize', oppdater)
    }
  }, [steg])

  useEffect(() => {
    const tast = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onFerdig()
      else if (e.key === 'ArrowRight' || e.key === 'Enter')
        sist ? onFerdig() : setI((n) => n + 1)
      else if (e.key === 'ArrowLeft') setI((n) => Math.max(0, n - 1))
      else return
      e.preventDefault()
      e.stopPropagation()
    }
    window.addEventListener('keydown', tast, true)
    return () => window.removeEventListener('keydown', tast, true)
  }, [sist, onFerdig])

  // Boblen under målet når det er plass, ellers over, ellers midt på.
  const bredde = Math.min(352, innerWidth - 32)
  let boble: CSSProperties
  if (rekt) {
    const venstre = Math.min(
      Math.max(16, rekt.left + rekt.width / 2 - bredde / 2),
      innerWidth - bredde - 16,
    )
    const plassUnder = innerHeight - rekt.bottom
    if (plassUnder > 220) boble = { left: venstre, top: rekt.bottom + LUFT + 10 }
    else if (rekt.top > 220) boble = { left: venstre, bottom: innerHeight - rekt.top + LUFT + 10 }
    else boble = { left: (innerWidth - bredde) / 2, bottom: 16 }
  } else {
    boble = { left: (innerWidth - bredde) / 2, top: '50%', transform: 'translateY(-50%)' }
  }

  return (
    <Portal>
      <div className="omvisning" aria-live="polite">
        {rekt ? (
          <div
            className="omvisning-hull"
            style={{
              left: rekt.left - LUFT,
              top: rekt.top - LUFT,
              width: rekt.width + LUFT * 2,
              height: rekt.height + LUFT * 2,
            }}
          />
        ) : (
          <div className="omvisning-demp" />
        )}
        <div
          className="omvisning-boble"
          role="dialog"
          aria-label={veiledning.tittel}
          style={{ ...boble, width: bredde }}
        >
          <div className="omvisning-topp">
            <small>
              {veiledning.tittel} · {i + 1} av {veiledning.steg.length}
            </small>
            <button className="lukk" aria-label="Avslutt omvisningen" onClick={onFerdig}>
              ×
            </button>
          </div>
          <h3>{steg.tittel}</h3>
          <Avsnitt tekst={steg.tekst} />
          <div className="omvisning-knapper">
            <button disabled={i === 0} onClick={() => setI((n) => n - 1)}>
              Forrige
            </button>
            <button className="primar" onClick={() => (sist ? onFerdig() : setI((n) => n + 1))}>
              {sist ? 'Ferdig' : 'Neste'}
            </button>
          </div>
        </div>
      </div>
    </Portal>
  )
}

