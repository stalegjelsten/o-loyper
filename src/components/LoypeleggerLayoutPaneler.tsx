import {
ArrowDown,
ArrowUp,
Plus,
X
} from 'lucide-react'
import { useEffect,useMemo,useRef,useState } from 'react'
import { Korridorvalg } from './LoypeleggerPostPaneler'
import {
hullMedMål,
kartformstørrelse
} from '../lib/kartform'
import { målestokkTekst,VANLIGE_MALESTOKKER } from '../lib/kartnorm'
import {
ALLE_POSTER,
fargeHex,
hexTilFarge,
hvittUtenfor,
LAYOUTFARGER,
løypeplassering,
nøkkelhull,
objektfarge,
tegnelag,
tegnerekkefølge,
TEKSTMAKROER,
type Boks
} from '../lib/layoutverktoy'
import { erHjørne, kurveIKartet, medKurve, medPunktslag, utenKurvepunkt } from '../lib/kurvemaske'
import { bilderIArrangementet,leggILogobanken } from '../lib/logobank'
import {
byttObjekter,
endreObjekt,
flyttObjektILaget,
settLøypeMålestokk,
slettObjekt,
velgDel,
velgLøype,
type Løypeutkast
} from '../lib/loypelegging'
import type {
EventData,
Kartobjekt,
Punkt
} from '../lib/types'
import { Foldbolk } from './Foldbolk'
import { OMRÅDEVALG, områdevalgFor, rensSkjul } from '../lib/filteromrade'
import { FILTERGRUPPER } from '../lib/trykk/kartfilter'
import { LINJEJUSTER, STANDARD_LINJETEKSTHØYDE, type Linjejuster } from '../lib/linjetekst'
import { layoutmålestokk } from '../lib/layoutPaArket'
import { medToppfeltbredde, MINSTE_TOPPFELT, toppfeltbredde } from '../lib/toppfelt'
import { INNEBYGDE_SKRIFTER } from '../lib/trykk/skrifter'
import { BREDDER,objektnavn,strekFra,type Strekstil } from './loypeleggerHjelpere'
import { Innfeltvalg } from './Innfeltvalg'
import { Valgknapper } from './Valgknapper'
import { erInnfelt } from '../lib/innfelt'


/** Legger bildet i et layoutobjekt i logobanken, så det kan brukes i andre løp. */
export function TilLogobanken({ objekt }: { objekt: Kartobjekt }) {
  const [lagt, setLagt] = useState(false)
  useEffect(() => setLagt(false), [objekt.id])
  const logo = bilderIArrangementet([objekt])[0]
  if (!logo) return null
  return (
    <button
      className="liten"
      disabled={lagt}
      onClick={() =>
        leggILogobanken({ ...logo, id: undefined }).then(() => setLagt(true))
      }
    >
      {lagt ? 'Lagt i logobanken' : 'Legg i logobanken'}
    </button>
  )
}

export function Kartformmål({
  objekt,
  tilKartMm,
  onEndre,
}: {
  objekt: Kartobjekt
  /** Kartmillimeter per millimeter på arket. */
  tilKartMm: number
  onEndre: (felt: Partial<Kartobjekt>) => void
}) {
  const mål = kartformstørrelse(objekt.punkter)
  if (!mål) return null
  const felt = (navn: string, verdi: number, sett: (mm: number) => Punkt[]) => {
    const vist = Math.round((verdi / tilKartMm) * 10) / 10
    return (
      <div className="felt">
        <label htmlFor={`kartform-${navn}`}>{navn} (mm)</label>
        <input
          id={`kartform-${navn}`}
          key={`${objekt.id}:${vist}`}
          type="number"
          min={1}
          step={1}
          defaultValue={vist}
          onBlur={(e) => {
            const mm = Number(e.target.value)
            if (mm > 0 && mm !== vist) onEndre({ punkter: sett(mm * tilKartMm) })
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.currentTarget.blur()
          }}
        />
      </div>
    )
  }
  return (
    <>
      <div className="løypelegger-tall">
        {felt('Bredde', mål.bredde, (b) => hullMedMål(objekt.punkter, b, mål.høyde))}
        {felt('Høyde', mål.høyde, (h) => hullMedMål(objekt.punkter, mål.bredde, h))}
      </div>
      <p className="hjelp">
        Dra i hjørnene for å endre størrelsen, og i kantene for bare bredden eller høyden. Shift lar hjørnet gå fritt.
      </p>
    </>
  )
}

/** Punktet som er valgt i en maske: mykt eller hjørne, og ta det bort. */
export function Kurvepunktvalg({
  objekt,
  valgt,
  onVelg,
  onEndre,
}: {
  objekt: Kartobjekt
  valgt: number | null
  onVelg?: (i: number | null) => void
  onEndre: (felt: Partial<Kartobjekt>) => void
}) {
  const kurve = kurveIKartet(objekt)
  if (!kurve) return null
  const punkt = valgt === null ? undefined : kurve[valgt]
  if (valgt === null || !punkt) {
    return <p className="hjelp">Trykk på et punkt i kurven for å gjøre det mykt eller til et hjørne, eller ta det bort.</p>
  }
  const lagre = (ny: typeof kurve) => {
    const o = medKurve(objekt, ny)
    onEndre({ punkter: o.punkter, kurve: o.kurve, ...(o.innfelt ? { innfelt: o.innfelt } : {}) })
  }
  const uten = utenKurvepunkt(kurve, valgt)
  return (
    <>
      <Valgknapper<'myk' | 'hjørne'>
        navn="Punktet"
        verdi={erHjørne(punkt) ? 'hjørne' : 'myk'}
        valg={[
          ['myk', 'Mykt'],
          ['hjørne', 'Hjørne'],
        ]}
        onChange={(slag) => lagre(medPunktslag(kurve, valgt, slag))}
      />
      <button
        type="button"
        className="liten"
        disabled={!uten}
        onClick={() => {
          if (!uten) return
          lagre(uten)
          onVelg?.(null)
        }}
      >
        Ta bort punktet
      </button>
    </>
  )
}

export function Objektpanel({
  objekt,
  løype,
  antallDeler,
  utkast,
  gjør,
  ytterkant,
  tilKartMm,
  kartmålestokk,
  raderPerKolonne,
  synlige,
  onLukk,
  velgFlere,
  onVelgFlere,
  onFortsett,
  bildekart = false,
  kurvepunkt = null,
  onKurvepunkt,
}: {
  objekt: Kartobjekt
  løype: EventData['courses'][number] | null
  antallDeler: number
  utkast: Løypeutkast
  gjør: (u: Løypeutkast) => void
  ytterkant: (ring: Punkt[]) => Boks
  /** Kartmillimeter per millimeter på arket. */
  tilKartMm: number
  /** Kartets målestokk, til bredden på en korridor i meter. */
  kartmålestokk: number
  raderPerKolonne: (kolonner: number) => number
  /** Id-ene til objektene på arket som vises: naboene «Fram» og «Bak» flytter forbi. */
  synlige: readonly string[]
  onLukk: () => void
  /** Om «Velg flere» er på. */
  velgFlere: boolean
  onVelgFlere: () => void
  onFortsett?: (ende: 'start' | 'slutt') => void
  /** Kartet er et bilde, uten symboler å ta bort. */
  bildekart?: boolean
  /** Ankerpunktet som er valgt i en maske tegnet med kurver. */
  kurvepunkt?: number | null
  onKurvepunkt?: (i: number | null) => void
}) {
  const endre = (felt: Partial<Kartobjekt>) => gjør(endreObjekt(utkast, objekt.id, felt))
  const harStrek = objekt.art === 'linje' || objekt.art === 'ramme' || objekt.art === 'ellipse'
  const linje = objekt.linje ?? { slag: 'single' as const, bredde: 0.35 }
  const hull = objekt.art === 'whiteout' ? nøkkelhull(objekt.punkter) : null
  const lag = tegnelag(objekt)
  const fram = useMemo(
    () => flyttObjektILaget(utkast, synlige, objekt.id, 'fram'),
    [utkast, synlige, objekt.id],
  )
  const bak = useMemo(
    () => flyttObjektILaget(utkast, synlige, objekt.id, 'bak'),
    [utkast, synlige, objekt.id],
  )

  return (
    <div className="panel løypelegger-panel">
      <div className="panel-topp">
        <span className="panel-kode">{objektnavn(objekt)}</span>
        <span className="panel-rolle">
{løypeplassering(objekt.løyper)}
        </span>
        <button className="panel-lukk" onClick={onLukk} aria-label="Lukk">
          <X aria-hidden="true" />
        </button>
      </div>

      {objekt.art === 'tekst' && (
        <>
          <div className="felt">
            <label htmlFor="objekttekst">Tekst</label>
            <textarea
              id="objekttekst"
              key={`${objekt.id}:${objekt.tekst ?? ''}`}
              rows={2}
              defaultValue={objekt.tekst ?? ''}
              onBlur={(e) => {
                if (e.target.value !== (objekt.tekst ?? '')) endre({ tekst: e.target.value })
              }}
            />
            <div className="knapperad" aria-label="Sett inn plassholder">
              {TEKSTMAKROER.map((m) => (
                <button
                  key={m.makro}
                  type="button"
                  title={`Sett inn ${m.makro}`}
                  onClick={() =>
                    endre({
                      tekst: objekt.tekst ? `${objekt.tekst} ${m.makro}` : m.makro,
                    })
                  }
                >
                  <Plus aria-hidden="true" /> {m.navn}
                </button>
              ))}
            </div>
            {(objekt.tekst ?? '').includes('\n') && (
              <p className="hjelp">
                Purple Pen kan ikke vise linjeskift, så hver linje blir et eget
                tekstobjekt når løypefila lagres.
              </p>
            )}
          </div>
          <div className="felt">
            <label htmlFor="objektfont">Skrifttype</label>
            <select
              id="objektfont"
              value={objekt.skrift?.navn ?? 'Arial'}
              onChange={(e) =>
                endre({
                  skrift: { fet: false, kursiv: false, ...objekt.skrift, navn: e.target.value },
                })
              }
            >
              {[
                ...new Set([
                  'Arial',
                  ...INNEBYGDE_SKRIFTER,
                  'Helvetica',
                  'Times New Roman',
                  'Georgia',
                  'Courier New',
                  ...(objekt.skrift?.navn ? [objekt.skrift.navn] : []),
                ]),
              ].map((navn) => (
                <option key={navn} value={navn}>
                  {navn}
                </option>
              ))}
            </select>
          </div>
          <div className="løypelegger-tall">
            <div className="felt">
              <label htmlFor="objektskrift">Skrifthøyde (mm)</label>
              <Skrifthøyde
                key={objekt.id}
                høyde={objekt.skrift?.høyde}
                onChange={(høyde) => {
                  const skrift = { navn: 'Arial', fet: false, kursiv: false, ...objekt.skrift }
                  if (høyde) skrift.høyde = høyde
                  else delete skrift.høyde
                  endre({ skrift })
                }}
              />
            </div>
            <label className="løypelegger-kryss">
              <input
                type="checkbox"
                checked={objekt.skrift?.fet ?? false}
                onChange={(e) =>
                  endre({
                    skrift: { navn: 'Arial', kursiv: false, ...objekt.skrift, fet: e.target.checked },
                  })
                }
              />
              Fet
            </label>
            <label className="løypelegger-kryss">
              <input
                type="checkbox"
                checked={objekt.skrift?.kursiv ?? false}
                onChange={(e) =>
                  endre({
                    skrift: { navn: 'Arial', fet: false, ...objekt.skrift, kursiv: e.target.checked },
                  })
                }
              />
              Kursiv
            </label>
            <label className="løypelegger-kryss">
              <input
                type="checkbox"
                checked={objekt.hvitBunn ?? false}
                onChange={(e) => endre({ hvitBunn: e.target.checked || undefined })}
              />
              Hvit bunn
            </label>
            <label className="løypelegger-kryss">
              <input
                type="checkbox"
                checked={objekt.krymp ?? false}
                onChange={(e) => endre({ krymp: e.target.checked || undefined })}
              />
              Krymp til boksen
            </label>
          </div>
          <Valgknapper<Linjejuster>
            navn="I boksen"
            verdi={objekt.juster ?? 'start'}
            valg={[
              ['start', 'Venstre'],
              ['midt', 'Midt'],
              ['slutt', 'Høyre'],
            ]}
            onChange={(v) => endre({ juster: v === 'start' ? undefined : v })}
          />
        </>
      )}

      {objekt.art === 'linjetekst' && (
        <>
          <div className="felt">
            <label htmlFor="objekttekst">Tekst</label>
            <input
              id="objekttekst"
              key={`${objekt.id}:${objekt.tekst ?? ''}`}
              type="text"
              defaultValue={objekt.tekst ?? ''}
              onBlur={(e) => {
                if (e.target.value !== (objekt.tekst ?? '')) endre({ tekst: e.target.value })
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') e.currentTarget.blur()
              }}
            />
            <div className="knapperad" aria-label="Sett inn plassholder">
              {TEKSTMAKROER.map((m) => (
                <button
                  key={m.makro}
                  type="button"
                  title={`Sett inn ${m.makro}`}
                  onClick={() => endre({ tekst: objekt.tekst ? `${objekt.tekst} ${m.makro}` : m.makro })}
                >
                  <Plus aria-hidden="true" /> {m.navn}
                </button>
              ))}
            </div>
          </div>
          <div className="løypelegger-tall">
            <div className="felt">
              <label htmlFor="objektskrift">Skrifthøyde (mm)</label>
              <Skrifthøyde
                key={objekt.id}
                høyde={objekt.skrift?.høyde}
                tom={String(STANDARD_LINJETEKSTHØYDE)}
                onChange={(høyde) => {
                  const skrift = { navn: 'Arial', fet: false, kursiv: false, ...objekt.skrift }
                  if (høyde) skrift.høyde = høyde
                  else delete skrift.høyde
                  endre({ skrift })
                }}
              />
            </div>
            <label className="løypelegger-kryss">
              <input
                type="checkbox"
                checked={objekt.skrift?.fet ?? false}
                onChange={(e) =>
                  endre({ skrift: { navn: 'Arial', kursiv: false, ...objekt.skrift, fet: e.target.checked } })
                }
              />
              Fet
            </label>
            <label className="løypelegger-kryss">
              <input
                type="checkbox"
                checked={objekt.skrift?.kursiv ?? false}
                onChange={(e) =>
                  endre({ skrift: { navn: 'Arial', fet: false, ...objekt.skrift, kursiv: e.target.checked } })
                }
              />
              Kursiv
            </label>
          </div>
          <Valgknapper<Linjejuster>
            navn="Langs linja"
            verdi={objekt.juster ?? 'start'}
            valg={LINJEJUSTER.map((j) => [j.verdi, j.navn])}
            onChange={(v) => endre({ juster: v === 'start' ? undefined : v })}
          />
          <label className="løypelegger-kryss">
            <input
              type="checkbox"
              checked={!objekt.kantet}
              onChange={(e) => endre({ kantet: e.target.checked ? undefined : true })}
            />
            Myk kurve gjennom punktene
          </label>
          <Fargevelger farge={objekt.farge ?? 'purple'} onChange={(farge) => endre({ farge })} />
          {onFortsett && (
            <div className="knapperad">
              <button type="button" onClick={() => onFortsett('start')}>
                Fortsett fra starten
              </button>
              <button type="button" onClick={() => onFortsett('slutt')}>
                Fortsett fra slutten
              </button>
            </div>
          )}
          <p className="hjelp">
            Dra i knottene for å forme linja. Teksten leses alltid fra venstre,
            så den står aldri på hodet. Purple Pen viser den rett, i boksen
            rundt den.
          </p>
        </>
      )}

      {erInnfelt(objekt) && (
        <Innfeltvalg
          objekt={objekt}
          utskriftsmålestokk={Math.round(tilKartMm * kartmålestokk)}
          bildekart={bildekart}
          endre={endre}
        />
      )}
      {objekt.innfelt && objekt.kurve && !objekt.kartform && (
        <div className="innfelt-punkt">
          <Kurvepunktvalg objekt={objekt} valgt={kurvepunkt} onVelg={onKurvepunkt} onEndre={endre} />
        </div>
      )}
      {harStrek && (
        <Strekvalg
          stil={{
            farge: objekt.farge ?? 'purple',
            bredde: linje.bredde,
            slag: linje.slag,
            mellomrom: linje.mellomrom,
            hjørne: linje.hjørne,
          }}
          visHjørne={objekt.art === 'ramme' && !objekt.kurve}
          onChange={(stil) =>
            endre({
              farge: stil.farge,
              linje: {
                ...linje,
                ...strekFra(stil),
                ...(objekt.art === 'ramme' ? { hjørne: stil.hjørne ?? 0 } : {}),
              },
            })
          }
        />
      )}

      {(objekt.art === 'tekst' || objekt.art === 'flate') && (
        <Fargevelger farge={objekt.farge ?? 'purple'} onChange={(farge) => endre({ farge })} />
      )}

      {objekt.art === 'whiteout' && (
        <label className="løypelegger-kryss">
          <input
            type="checkbox"
            checked={hull !== null}
            onChange={(e) =>
              endre({
                punkter: e.target.checked
                  ? hvittUtenfor(objekt.punkter, ytterkant(objekt.punkter))
                  : (hull?.indre ?? objekt.punkter),
              })
            }
          />
          Dekk alt utenfor området
        </label>
      )}
      {hull && (
        <Valgknapper<'størrelse' | 'punkter'>
          navn="Dra i"
          verdi={objekt.kartform ? 'størrelse' : 'punkter'}
          valg={[
            ['størrelse', 'Størrelsen'],
            ['punkter', objekt.kurve ? 'Kurven' : 'Punktene'],
          ]}
          onChange={(v) => endre({ kartform: v === 'størrelse' ? true : undefined })}
        />
      )}
      {objekt.kurve && !objekt.kartform && !objekt.innfelt && (
        <Kurvepunktvalg objekt={objekt} valgt={kurvepunkt} onVelg={onKurvepunkt} onEndre={endre} />
      )}
      {hull && objekt.kartform && <Kartformmål objekt={objekt} tilKartMm={tilKartMm} onEndre={endre} />}
      {objekt.art === 'whiteout' && (
        <label className="løypelegger-kryss" data-omvisning="hvitt-nordlinjer">
          <input
            type="checkbox"
            checked={objekt.nordlinjer ?? false}
            onChange={(e) => endre({ nordlinjer: e.target.checked || undefined })}
          />
          Slipp nordlinjene gjennom
        </label>
      )}

      {objekt.art === 'filterområde' && <Filterområdevalg objekt={objekt} endre={endre} />}
      {objekt.art === 'korridor' && (
        <Korridorvalg
          objekt={objekt}
          kartmålestokk={kartmålestokk}
          endre={endre}
          onFortsett={onFortsett}
        />
      )}
      {objekt.art === 'linje' && onFortsett && (
        <div className="knapperad">
          <button type="button" onClick={() => onFortsett('start')}>
            Fortsett fra starten
          </button>
          <button type="button" onClick={() => onFortsett('slutt')}>
            Fortsett fra slutten
          </button>
        </div>
      )}

      {objekt.art === 'bilde' && <p className="hjelp">{objekt.tekst}</p>}
      {objekt.art === 'bilde' && objekt.bilde && !objekt.godkjenningsmerke && (
        <TilLogobanken objekt={objekt} />
      )}
      {objekt.art === 'beskrivelse' && (
        <Radhøyde
          objekt={objekt}
          tilKartMm={tilKartMm}
          raderPerKolonne={raderPerKolonne}
          endre={endre}
        />
      )}

      <Løypevalg
        løyper={objekt.løyper}
        alleLøyper={utkast.event.courses}
        medAllePoster
        onChange={(løyper) =>
          gjør(
            endreObjekt(utkast, objekt.id, (o) => {
              const ny = { ...o }
              if (løyper) ny.løyper = løyper
              else delete ny.løyper
              return ny
            }),
          )
        }
      />
      {løype && antallDeler > 1 && (!objekt.løyper || objekt.løyper.includes(løype.id)) && (
        <Delvalg
          løype={løype}
          antallDeler={antallDeler}
          deler={objekt.deler}
          onChange={(deler) =>
            gjør(
              endreObjekt(utkast, objekt.id, (o) => {
                const ny = { ...o }
                if (!ny.løyper) ny.løyper = utkast.event.courses.map((c) => c.id)
                if (deler) ny.deler = deler
                else delete ny.deler
                return ny
              }),
            )
          }
        />
      )}

      {lag.nøkkel !== 'hvitt' && (fram !== utkast || bak !== utkast) && (
        <div className="felt">
          <label>Rekkefølge · {lag.navn}</label>
          <div className="knapperad">
            <button disabled={fram === utkast} onClick={() => gjør(fram)} title="Legg over neste objekt i samme lag">
              <ArrowUp aria-hidden="true" /> Fram
            </button>
            <button disabled={bak === utkast} onClick={() => gjør(bak)} title="Legg under forrige objekt i samme lag">
              <ArrowDown aria-hidden="true" /> Bak
            </button>
          </div>
        </div>
      )}

      <div className="knapperad løypelegger-postknapper">
        <button
          aria-pressed={velgFlere}
          onClick={onVelgFlere}
          title="Trykk på flere objekter for å flytte dem sammen (eller hold ⇧ eller ⌘ og klikk)"
        >
          Velg flere
        </button>
        <button
          className="fare"
          onClick={() => {
            gjør(slettObjekt(utkast, objekt.id))
            onLukk()
          }}
        >
          Slett
        </button>
      </div>
    </div>
  )
}

/** Radhøydene postbeskrivelsen kan få med ett trykk, i mm på arket. */
const RADHØYDER = [5, 6, 7, 8]

/**
 * Høyden på radene i postbeskrivelsen, i millimeter på arket. Ruta er
 * kvadratisk, så høyden er også bredden på hver kolonne. IOF anbefaler
 * 5–7 mm; 6 mm er det vanlige.
 */
export function Radhøyde({
  objekt,
  tilKartMm,
  raderPerKolonne,
  endre,
}: {
  objekt: Kartobjekt
  tilKartMm: number
  raderPerKolonne: (kolonner: number) => number
  endre: (felt: Partial<Kartobjekt>) => void
}) {
  const [hjørne, annet] = objekt.punkter as [Punkt, Punkt]
  const mm = Math.round((Math.hypot(annet.x - hjørne.x, annet.y - hjørne.y) / tilKartMm) * 10) / 10
  const kolonner = Math.min(3, Math.max(1, objekt.kolonner ?? 1))
  const rader = raderPerKolonne(kolonner)
  const sett = (ny: number) => {
    if (!(ny > 0) || ny === mm) return
    endre({ punkter: [hjørne, { x: hjørne.x + ny * tilKartMm, y: hjørne.y }] })
  }
  return (
    <>
      <div className="felt">
        <label htmlFor="radhoyde">Radhøyde (mm på arket)</label>
        <input
          id="radhoyde"
          key={`${objekt.id}-${mm}`}
          type="number"
          min={2}
          max={20}
          step={0.5}
          defaultValue={mm}
          onBlur={(e) => sett(Number(e.target.value))}
          onKeyDown={(e) => {
            if (e.key === 'Enter') sett(Number(e.currentTarget.value))
          }}
        />
      </div>
      <div className="knapperad">
        {RADHØYDER.map((h) => (
          <button key={h} aria-pressed={mm === h} onClick={() => sett(h)}>
            {h} mm
          </button>
        ))}
      </div>
      <Valgknapper
        navn="Kolonner"
        verdi={String(kolonner)}
        valg={[
          ['1', '1'],
          ['2', '2'],
          ['3', '3'],
        ]}
        onChange={(v) => {
          const n = Number(v)
          endre({ kolonner: n > 1 ? n : undefined })
        }}
      />
      <p className="hjelp">
        {kolonner === 1
          ? `1 kolonne (${rader} rader). Dra i «kolonner» på høyre kant for å dele i 2 eller 3 kolonner, eller i «størrelse» for rutestørrelsen.`
          : `${kolonner} kolonner (opptil ${rader} rader per kolonne). Dra i «kolonner» på høyre kant for å justere, eller i «størrelse» for rutestørrelsen.`}
      </p>
    </>
  )
}

/** Panelet for påtrykket som er valgt: et forbudt område, eller annet påtrykk. */
/**
 * Hvilke løyper et layoutobjekt eller symbol står i: «Alle løyper» (også de
 * som legges til senere) eller et utvalg, med én avkrysning per løype.
 */
export function Løypevalg({
  løyper,
  alleLøyper,
  medAllePoster = false,
  onChange,
}: {
  løyper: string[] | undefined
  alleLøyper: EventData['courses']
  /**
   * Om «Alle poster» kan krysses av som en løype. Layoutobjekter kan høre til
   * den alene, som postbeskrivelsen for alle postene; påtrykk vises alltid der.
   */
  medAllePoster?: boolean
  onChange: (løyper: string[] | undefined) => void
}) {
  if (alleLøyper.length === 0) return null
  const alle = !løyper || løyper.length === 0
  const valg = [
    ...(medAllePoster ? [{ id: ALLE_POSTER, name: 'Alle poster' }] : []),
    ...alleLøyper.map((l) => ({ id: l.id, name: l.name })),
  ]
  const ider = valg.map((l) => l.id)
  const valgt = (id: string) => alle || løyper!.includes(id)
  const antallValgt = ider.filter(valgt).length

  return (
    <fieldset className="løypevalg">
      <legend>Vis i løypene</legend>
      <label className="løypelegger-kryss">
        <input
          type="checkbox"
          checked={alle}
          onChange={(e) => onChange(e.target.checked ? undefined : ider)}
        />
        Alle løyper, også nye
      </label>
      <div className="løypevalg-liste">
        {valg.map((l) => (
          <label key={l.id} className="løypelegger-kryss">
            <input
              type="checkbox"
              checked={valgt(l.id)}
              disabled={valgt(l.id) && antallValgt === 1}
              onChange={(e) => onChange(velgLøype(løyper, ider, l.id, e.target.checked))}
            />
            {l.name}
          </label>
        ))}
      </div>
    </fieldset>
  )
}

/** Hvilke kartdeler av en flerdelt løype et objekt eller symbol vises på. */
export function Delvalg({
  løype,
  antallDeler,
  deler,
  onChange,
}: {
  løype: EventData['courses'][number]
  antallDeler: number
  deler: Record<string, number[]> | undefined
  onChange: (deler: Record<string, number[]> | undefined) => void
}) {
  const mine = deler?.[løype.id]
  const alle = !mine || mine.length === 0
  const valgt = (d: number) => alle || mine.includes(d)
  const antallValgt = alle ? antallDeler : mine.length

  return (
    <fieldset className="løypevalg">
      <legend>Kartdeler i {løype.name}</legend>
      <div className="løypevalg-liste">
        {Array.from({ length: antallDeler }, (_, d) => (
          <label key={d} className="løypelegger-kryss">
            <input
              type="checkbox"
              checked={valgt(d)}
              disabled={valgt(d) && antallValgt === 1}
              onChange={(e) => onChange(velgDel(deler, løype.id, antallDeler, d, e.target.checked))}
            />
            Del {d + 1}
          </label>
        ))}
      </div>
    </fieldset>
  )
}

/**
 * Dreier et kryssingspunkt. Symbolet er likt begge veier, så en halv runde er
 * alt som trengs; 0° er et gjerde som går øst–vest på kartet.
 */
export function Retningsvalg({ verdi, onChange }: { verdi: number; onChange: (v: number) => void }) {
  const [dratt, setDratt] = useState<number | null>(null)
  const nå = dratt ?? Math.round(((verdi % 180) + 180) % 180)
  return (
    <div className="felt">
      <label htmlFor="retning">Retning langs gjerdet eller grensa: {nå}°</label>
      <input
        id="retning"
        type="range"
        min={0}
        max={179}
        step={1}
        value={nå}
        onChange={(e) => setDratt(Number(e.target.value))}
        // Ett angresteg per drag, ikke ett per grad.
        onPointerUp={() => {
          if (dratt !== null) onChange(dratt)
          setDratt(null)
        }}
        onKeyUp={() => {
          if (dratt !== null) onChange(dratt)
          setDratt(null)
        }}
      />
    </div>
  )
}

/** Panelet når flere layoutobjekter er valgt sammen. */
/**
 * Skrifthøyden på et tekstobjekt. Endringen vises i kartet med en gang
 * (pilene og hvert tall som skrives), ikke først når feltet forlates. Feltet
 * holder det som står i det, så et halvskrevet tall ikke byttes ut, og tar
 * imot verdien utenfra når den endres der (angre).
 */
export function Skrifthøyde({
  høyde,
  onChange,
  tom = 'fyller boksen',
}: {
  høyde: number | undefined
  onChange: (høyde: number | undefined) => void
  /** Det som står i feltet uten høyde. */
  tom?: string
}) {
  const [tekst, setTekst] = useState(høyde == null ? '' : String(høyde))
  const sist = useRef(høyde)
  if (sist.current !== høyde) {
    sist.current = høyde
    if ((Number(tekst) || undefined) !== høyde) setTekst(høyde == null ? '' : String(høyde))
  }
  return (
    <input
      id="objektskrift"
      type="number"
      min={1}
      step={0.5}
      value={tekst}
      placeholder={tom}
      onChange={(e) => {
        setTekst(e.target.value)
        const ny = Number(e.target.value) || undefined
        // Et tall under 1 mm er som regel bare starten på et som skrives.
        if (ny != null && ny < 1) return
        if (ny !== høyde) {
          sist.current = ny
          onChange(ny)
        }
      }}
      onBlur={() => setTekst(høyde == null ? '' : String(høyde))}
    />
  )
}

export function Flervalgpanel({
  antall,
  arter,
  velgFlere,
  onVelgFlere,
  onSlett,
  onLukk,
}: {
  antall: number
  /** Hva som er valgt, med navn, f.eks. «2 tekster»-aktige oppføringer. */
  arter: string[]
  velgFlere: boolean
  onVelgFlere: () => void
  onSlett: () => void
  onLukk: () => void
}) {
  return (
    <div className="panel løypelegger-panel">
      <div className="panel-topp">
        <span className="panel-kode">{antall} objekter valgt</span>
        <button className="panel-lukk" onClick={onLukk} aria-label="Fjern valget">
          <X aria-hidden="true" />
        </button>
      </div>
      {arter.length > 0 && <p className="hjelp">{arter.join(', ')}</p>}
      <p className="hjelp">
        Dra i «flytt» for å flytte dem sammen. Trykk på et objekt med «Velg flere» på
        (eller ⇧/⌘-klikk) for å ta det med eller ut av valget. I Utskrift kan du også dra
        en ramme i kartet (med ⇧ eller «Velg flere») for å ta med alt inni den.
      </p>
      <div className="knapperad løypelegger-postknapper">
        <button aria-pressed={velgFlere} onClick={onVelgFlere}>
          Velg flere
        </button>
        <button onClick={onLukk}>Fjern valg</button>
        <button className="fare" onClick={onSlett}>
          Slett {antall}
        </button>
      </div>
    </div>
  )
}

/** Meter som «3,8 km», eller «850 m» under en kilometer. */

/** Sidepanelet i Layout-modusen: arket, kartsenteret og layoutobjektene på arket. */
/**
 * Bredden på det fargede feltet øverst til høyre i en arkmal med skråbånd.
 * Båndene, nordpila og teksten følger med. Vises bare når arket har feltet.
 */
export function Toppfeltvalg({
  objekter,
  utkast,
  standardSkala,
  gjør,
}: {
  objekter: Kartobjekt[]
  utkast: Løypeutkast
  standardSkala: number
  gjør: (u: Løypeutkast) => void
}) {
  // Objektene slik de er lagret, ikke slik de er lagt om til arket som vises.
  const ider = new Set(objekter.map((o) => o.id))
  const lagret = (utkast.event.objekter ?? []).filter((o) => o.toppfelt && ider.has(o.id))
  const arkMm = (o: Kartobjekt) => layoutmålestokk(o, utkast.event, standardSkala) / utkast.event.mapScale
  const bredde = toppfeltbredde(lagret, arkMm)
  const [dras, setDras] = useState<number | null>(null)
  if (bredde === null) return null
  const største = Math.round((lagret.find((o) => o.ark)?.ark?.bredde ?? 210) * 0.55)
  const lagre = () => {
    if (dras !== null && dras !== bredde) gjør(byttObjekter(utkast, medToppfeltbredde(lagret, dras, arkMm)))
    setDras(null)
  }
  return (
    <div className="felt">
      <label htmlFor="toppfelt-bredde">Bredde på feltet øverst til høyre: {Math.round(dras ?? bredde)} mm</label>
      <input
        id="toppfelt-bredde"
        type="range"
        min={MINSTE_TOPPFELT}
        max={Math.max(største, Math.ceil(bredde))}
        step={1}
        value={dras ?? bredde}
        onChange={(e) => setDras(Number(e.target.value))}
        onPointerUp={lagre}
        onKeyUp={lagre}
        onBlur={lagre}
      />
      <p className="hjelp">Skråbåndene, nordpila og teksten følger med.</p>
    </div>
  )
}

export function Layoutpanel({
  løype,
  standardSkala,
  aktivSkala,
  objekter,
  valgtObjektId,
  utkast,
  gjør,
  velgerKartsenter,
  onVelgKartsenter,
  onMidtstillArket,
  onVelgObjekt,
  onKartoppsett,
  onUtseende,
  onPaatrykk,
  onKartopplysninger,
  onLøperblokk,
  venterPåLøperblokk = false,
  onVariantblokk,
  venterPåVariantblokk = false,
  medUtskrift = false,
}: {
  løype: EventData['courses'][number] | null
  standardSkala: number
  aktivSkala: number
  objekter: Kartobjekt[]
  valgtObjektId: string | null
  utkast: Løypeutkast
  gjør: (u: Løypeutkast) => void
  velgerKartsenter: boolean
  onVelgKartsenter: () => void
  onMidtstillArket: () => void
  onVelgObjekt: (id: string) => void
  onKartoppsett: () => void
  onUtseende: () => void
  /** «Kartpåtrykk»: det ene stedet målestokk, norm og symbolstørrelse settes. */
  onPaatrykk?: () => void
  /** «Kartopplysninger» har hjemmet sitt i Kart; her er veien dit. */
  onKartopplysninger?: () => void
  /**
   * Løypa er gaflet: setter ut variantkoden som en tekst (`$(Variation)`) der
   * det trykkes i kartet. Postbeskrivelsen viser aldri koden.
   */
  onVariantblokk?: () => void
  venterPåVariantblokk?: boolean
  /** Setter ut nummeret og navnet på løperen, til kartene som lages av løperlista. */
  onLøperblokk?: () => void
  venterPåLøperblokk?: boolean
  /**
   * Utskriftsvalgene står i samme spalte: løype, ark, målestokk og plassering
   * står da over, og her står bare det som ligger på arket.
   */
  medUtskrift?: boolean
}) {
  const målestokker = [
    ...new Set([
      ...VANLIGE_MALESTOKKER,
      utkast.event.mapScale,
      ...(løype?.utskrift?.målestokk ? [løype.utskrift.målestokk] : []),
    ]),
  ].sort((a, b) => b - a)
  const synlige = objekter.map((o) => o.id)

  return (
    <>
      <h2 className="gruppe-tittel">
        {medUtskrift ? 'Innhold på arket' : løype ? `Ark · ${løype.name}` : 'Ark · Alle poster'}
      </h2>
      {medUtskrift ? (
        <p className="hjelp">
          Ramme, tekst, logo og postbeskrivelse{løype ? ` for ${løype.name}` : ' for alle løyper'}.
          Hent en ferdig arkmal, eller tegn med verktøyene til venstre.
        </p>
      ) : løype ? (
        <>
          <div className="felt">
            <label htmlFor="layout-malestokk">Målestokk for denne løypa</label>
            <select
              id="layout-malestokk"
              value={løype.utskrift?.målestokk ?? ''}
              onChange={(e) => {
                const v = Number(e.target.value)
                gjør(settLøypeMålestokk(utkast, løype.id, v > 0 ? v : undefined))
              }}
            >
              <option value="">Standard ({målestokkTekst(standardSkala)})</option>
              {målestokker.map((s) => (
                <option key={s} value={s}>
                  {målestokkTekst(s)}
                </option>
              ))}
            </select>
          </div>
          <div className="felt">
            <label>Plassering av arket</label>
            <div className="knapperad">
              <button
                onClick={onVelgKartsenter}
                aria-pressed={velgerKartsenter}
                title="Trykk i kartet der midten av arket skal stå"
              >
                {velgerKartsenter ? 'Trykk i kartet …' : 'Velg i kartet'}
              </button>
              <button
                onClick={onMidtstillArket}
                title="Flytt arket så løypa står midt i kartet på arket"
              >
                Midt på løypa
              </button>
            </div>
            <p className="hjelp">
              Flytter arket — det stiplede — med ramma og layouten. Du kan også dra i den stiplede
              kanten i kartet.
            </p>
          </div>
        </>
      ) : (
        <p className="hjelp">
          Utskriftsmålestokk {målestokkTekst(aktivSkala)}. Velg en løype øverst for å plassere
          arket for den løypa, eller legg ut felles ramme, tekst og logo for alle løyper.
        </p>
      )}

      <div className="knapperad løypelegger-postverktoy">
        <button onClick={onKartoppsett} title="Hent eller lagre en ferdig arkmal: rammer, tekst, postbeskrivelse og kartvinduer">
          Arkmal …
        </button>
        <button onClick={onUtseende}>Utseende …</button>
        {onPaatrykk && (
          <button
            onClick={onPaatrykk}
            title="Kartpåtrykk: utskriftsmålestokk, kartnorm og størrelsen på symbolene"
          >
            Kartpåtrykk
            <span className="knappmerke">{målestokkTekst(aktivSkala)}</span>
          </button>
        )}
        {onKartopplysninger && (
          <button
            onClick={onKartopplysninger}
            title="Kartnavn, utgitt og revidert år, ekvidistanse og karteier — trykkes på arket"
          >
            Kartopplysninger …
          </button>
        )}
        {onVariantblokk && (
          <button
            onClick={onVariantblokk}
            aria-pressed={venterPåVariantblokk}
            title="Setter ut en tekst med variantkoden (A, B, AB …) der du trykker i kartet. Postbeskrivelsen viser ikke koden."
          >
            Variantkode på arket …
          </button>
        )}
        {onLøperblokk && (
          <button
            onClick={onLøperblokk}
            aria-pressed={venterPåLøperblokk}
            title="Setter ut en tekst med startnummeret og navnet på løperen der du trykker i kartet. Den fylles ut på kartene du lager til løperne i løperlista."
          >
            Løper på arket …
          </button>
        )}
      </div>
      {onVariantblokk && (
        <p className="hjelp">
          {venterPåLøperblokk
            ? 'Trykk i kartet der startnummeret og navnet skal stå. De fylles ut på kartene fra «Lag PDF til løperne», og er tomme ellers.'
            : venterPåVariantblokk
            ? 'Trykk i kartet der variantkoden skal stå. Den blir en vanlig tekst du kan flytte og gi annen skrift.'
            : 'Løypa er gaflet. Variantkoden står ikke i postbeskrivelsen: sett den ut som en egen tekst der du vil ha den, eller skriv $(Variation) i en tekst.'}
        </p>
      )}

      <Toppfeltvalg objekter={objekter} utkast={utkast} standardSkala={standardSkala} gjør={gjør} />

      <Foldbolk nøkkel="utskrift.objekter" tittel="Objekter på arket" antall={objekter.length}>
        {objekter.length === 0 ? (
          <p className="hjelp">
            Ingen layoutobjekter på dette arket ennå. Hent en ferdig arkmal, eller legg til
            ramme, hvitt felt, tekst, logo og postbeskrivelse fra verktøyene til venstre.
          </p>
        ) : (
          <>
            <p className="hjelp">
              Øverst ligger øverst på arket. Fargen bestemmer laget: hvite felt nederst,
              så lilla, fylte flater, egne farger, SVG-bilder, svart og bilder, og postbeskrivelsen
              øverst. Innenfor et lag flytter du med pilene hva som ligger foran.
            </p>
            {tegnerekkefølge(objekter).map(({ lag, objekter: iLaget }) => {
              // Hvite felt er like hvite uansett rekkefølge.
              const kanFlyttes = iLaget.length > 1 && lag.nøkkel !== 'hvitt'
              return (
                <div key={lag.nøkkel} className="tegnelag" role="group" aria-label={lag.navn}>
                  <h3 className="tegnelag-tittel">{lag.navn}</h3>
                  {iLaget.map((o, i) => {
                    const detalj =
                      o.art === 'tekst'
                        ? (o.tekst?.split('\n')[0]?.trim() || 'Tom tekst')
                        : o.art === 'bilde'
                          ? (o.tekst || 'Bilde')
                          : o.art === 'whiteout' && nøkkelhull(o.punkter)
                            ? o.kurve
                              ? 'Maske (alt utenfor)'
                              : o.kartform
                              ? 'Kartform (alt utenfor)'
                              : 'Nøkkelhull (alt utenfor)'
                            : løypeplassering(o.løyper)
                    const navn = `${objektnavn(o)}${o.art === 'tekst' ? ` «${detalj}»` : ''}`
                    return (
                      <div key={o.id} className="rad løypelegger-rad" aria-current={o.id === valgtObjektId}>
                        <button className="løypelegger-post" onClick={() => onVelgObjekt(o.id)}>
                          <span className="tekst">
                            {objektnavn(o)}
                            <small>{detalj}</small>
                          </span>
                        </button>
                        {kanFlyttes && (
                          <>
                            <button
                              onClick={() => gjør(flyttObjektILaget(utkast, synlige, o.id, 'fram'))}
                              disabled={i === 0}
                              aria-label={`Flytt ${navn} fram`}
                              title="Fram (legg over)"
                            >
                              <ArrowUp aria-hidden="true" />
                            </button>
                            <button
                              onClick={() => gjør(flyttObjektILaget(utkast, synlige, o.id, 'bak'))}
                              disabled={i === iLaget.length - 1}
                              aria-label={`Flytt ${navn} bak`}
                              title="Bak (legg under)"
                            >
                              <ArrowDown aria-hidden="true" />
                            </button>
                          </>
                        )}
                      </div>
                    )
                  })}
                </div>
              )
            })}
          </>
        )}
      </Foldbolk>
    </>
  )
}

/** Siste stopp før utkastet blir en versjon. */

/** Strekbreddene som ligger klare, i millimeter på utskriften. */
/** Avstand mellom strekene i en dobbeltlinje, i mm. */
const DOBBEL_AVSTAND = [0.25, 0.35, 0.5, 0.75, 1, 1.5]
/** Hjørneradier for avrundede rammer, i mm. */
const HJØRNERADIER = [0, 1, 2, 3, 5, 8, 12]

/** Farge, strekbredde, type (hel/stiplet/dobbel) og ev. hjørneradius for en linje, ramme eller ellipse. */
export function Strekvalg({
  stil,
  visHjørne = false,
  onChange,
}: {
  stil: Strekstil
  visHjørne?: boolean
  onChange: (stil: Strekstil) => void
}) {
  const bredder = BREDDER.includes(stil.bredde)
    ? BREDDER
    : [...BREDDER, stil.bredde].sort((a, b) => a - b)
  const avstand = stil.mellomrom ?? 0.5
  const avstander = DOBBEL_AVSTAND.includes(avstand)
    ? DOBBEL_AVSTAND
    : [...DOBBEL_AVSTAND, avstand].sort((a, b) => a - b)
  const hjørne = stil.hjørne ?? 0
  const hjørner = HJØRNERADIER.includes(hjørne)
    ? HJØRNERADIER
    : [...HJØRNERADIER, hjørne].sort((a, b) => a - b)
  return (
    <div className="strekvalg">
      <Fargevelger farge={stil.farge} onChange={(farge) => onChange({ ...stil, farge })} />
      <label className="strekvalg-bredde">
        <span>Strek</span>
        <select
          value={stil.bredde}
          onChange={(e) => onChange({ ...stil, bredde: Number(e.target.value) })}
        >
          {bredder.map((b) => (
            <option key={b} value={b}>
              {b.toLocaleString('nb')} mm
            </option>
          ))}
        </select>
      </label>
      <Valgknapper
        navn="Strektype"
        verdi={stil.slag}
        valg={[
          ['single', '———'],
          ['dashed', '– – –'],
          ['double', '═══'],
        ]}
        onChange={(slag) =>
          onChange({
            ...stil,
            slag,
            ...(slag === 'double' ? { mellomrom: stil.mellomrom ?? 0.5 } : {}),
          })
        }
      />
      {stil.slag === 'double' && (
        <label className="strekvalg-bredde">
          <span>Avstand</span>
          <select
            value={avstand}
            onChange={(e) => onChange({ ...stil, mellomrom: Number(e.target.value) })}
          >
            {avstander.map((a) => (
              <option key={a} value={a}>
                {a.toLocaleString('nb')} mm
              </option>
            ))}
          </select>
        </label>
      )}
      {visHjørne && (
        <label className="strekvalg-bredde">
          <span>Hjørne</span>
          <select
            value={hjørne}
            onChange={(e) => onChange({ ...stil, hjørne: Number(e.target.value) })}
          >
            {hjørner.map((r) => (
              <option key={r} value={r}>
                {r === 0 ? 'Skarpt' : `${r.toLocaleString('nb')} mm`}
              </option>
            ))}
          </select>
        </label>
      )}
    </div>
  )
}

/** Fargene som ligger klare, og en velger for alle andre. */
export function Fargevelger({
  farge,
  onChange,
}: {
  farge: string
  onChange: (farge: string) => void
}) {
  const egen = !LAYOUTFARGER.some((f) => f.farge === farge)
  return (
    <div className="fargevelger" role="radiogroup" aria-label="Farge">
      {LAYOUTFARGER.map((f) => (
        <button
          key={f.farge}
          role="radio"
          aria-checked={f.farge === farge}
          aria-label={f.navn}
          title={f.navn}
          className="fargeprikk"
          style={{ background: objektfarge(f.farge) }}
          onClick={() => onChange(f.farge)}
        />
      ))}
      <label
        className="fargeprikk egen"
        title="Egen farge"
        aria-checked={egen}
        style={egen ? { background: objektfarge(farge) } : undefined}
      >
        <span className="skjult">Egen farge</span>
        <input
          type="color"
          value={fargeHex(farge)}
          onChange={(e) => onChange(hexTilFarge(e.target.value))}
        />
      </label>
    </div>
  )
}

/**
 * Kartinnholdet i et område med eget kartinnhold (`lib/filteromrade.ts`):
 * et ferdig kart, eller symbolgruppene ett og ett.
 */
function Filterområdevalg({
  objekt,
  endre,
}: {
  objekt: Kartobjekt
  endre: (endring: Partial<Kartobjekt>) => void
}) {
  const skjul = rensSkjul(objekt.filter?.skjul)
  const valgt = områdevalgFor(skjul)
  const hjelp = OMRÅDEVALG.find((f) => f.id === valgt)?.hjelp
  return (
    <div className="filterområdevalg" data-omvisning="filterområde-valg">
      <p className="hjelp">
        Inne i området tegnes kartet med dette innholdet; utenfor gjelder kartinnholdet for hele
        kartet. Der områder overlapper, gjelder det som ligger øverst.
      </p>
      <div className="brikker" role="group" aria-label="Kartinnhold i området">
        {OMRÅDEVALG.map((f) => (
          <button
            key={f.id}
            type="button"
            aria-pressed={valgt === f.id}
            onClick={() => endre({ filter: { skjul: f.skjul } })}
          >
            {f.navn}
          </button>
        ))}
      </div>
      {hjelp && <p className="hjelp">{hjelp}</p>}
      <span className="glider-navn">Med i området</span>
      <div className="avkryssliste">
        {FILTERGRUPPER.map((g) => (
          <label key={g.gruppe} className="avkryss">
            <input
              type="checkbox"
              checked={!skjul.includes(g.gruppe)}
              onChange={(e) =>
                endre({
                  filter: {
                    skjul: rensSkjul(e.target.checked ? skjul.filter((s) => s !== g.gruppe) : [...skjul, g.gruppe]),
                  },
                })
              }
            />
            <span>{g.navn}</span>
          </label>
        ))}
      </div>
    </div>
  )
}
