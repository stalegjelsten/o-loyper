import {
ArrowDown,
ArrowRight,
ArrowUp,
Copy,
GitFork,
GripVertical,
Pencil,
Plus,
RotateCw,
SlidersHorizontal,
Trash2,
X
} from 'lucide-react'
import { memo,useCallback,useEffect,useId,useLayoutEffect,useMemo,useRef,useState,type DragEvent,type ReactNode } from 'react'
import { KIND_LABEL } from '../lib/control'
import {
effektivNummereringsstil,
erPoengløype,
førsteNummer,
nummerIListe,
NUMMERERINGSSTIL_VALG,
poengForPost,
poengsum,
stilBrukerSekvens
} from '../lib/etikett'
import {
alleVarianter,
greinBokstaver,
harGafling,
kanLageDiamant,
løypestruktur,
medILøypa,
sammePunkt,
sisteLeddIGrein,
sløyferRundtPost,
variantantall,
variantLøype,
variantMedPost,
dragradFor,
kanFlyttes,
type Innsettingspunkt,
type Strukturledd
} from '../lib/gafling'
import { greinoppsett, radplass, type Radplass } from '../lib/gaflingsspalter'
import { foreslaBeskrivelse,type Kartindeks } from '../lib/kartgjenkjenning'
import { erUtdatert, grunnløypeFor } from '../lib/tsjekkisk'
import { klyperI, klypeomveiM, MAKS_KLYPER } from '../lib/klypeo'
import { strekkmål } from '../lib/strekkmal'
import { LengdeOgStigning } from './LengdeOgStigning'
import type { Veivalgsmotor } from './veivalgHook'
import { harDrag, harKartbytte, hvorforIkkeVanlig, løypetypeFor, løypevalgFor, LØYPETYPER, type Løypetypevalg } from '../lib/loypetype'
import { målestokkTekst,VANLIGE_MALESTOKKER } from '../lib/kartnorm'
import {
kartMmTilMeter,
korridorbredde,
meterTilKartMm,
MINSTE_KORRIDORBREDDE,
STANDARD_BELTE_M
} from '../lib/korridor'
import {
KUTTFARGE,
kuttfarge,
kuttmakro,
type Kuttinfo,
type Kuttoversikt
} from '../lib/kutting'
import {
objektfarge
} from '../lib/layoutverktoy'
import { draglengde,dragoversikt,dragposter } from '../lib/drag'
import {
løypedeler,
midtpunktPåStrekk
} from '../lib/loypedeler'
import {
byttUtPost,
endreLøype,
endreSymbol,
erOmråde,
fjernFraLøype,
fjernFraVariant,
fjernGafling,
flyttLeddTil,
flyttILøype,
flyttTilPlass,
gjentaplasser,
lagDiamant,
lagGafling,
lagGaflingFraLedd,
lagSommerfuglAvSløyfer,
ledigLøypenavn,
leggTilGrein,
merknader,
oppsummer,
settBeskrivelse,
settDelValg,
settInnILøype,
settKartbyttePåPost,
settLøypetype,
settMedKartbytte,
settKartutdelingPlass,
settKartutdelingPåStrekk,
settKlasser,
settKode,
settLøypeMålestokk,
settMaksVarianter,
settMålmerking,
kanHaKlyper,
settAntallKlyper,
settKlypepost,
settNummerplass,
settPoengEtterKode,
settPostPoeng,
settRetning,
slettPost,
slettSymbol,
taMedIgjen,
taUtAvLøypa,
taUtLedd,
ubruktePoster,
type Løypeutkast,
type Områdeart
} from '../lib/loypelegging'
import { beskrivPost } from '../lib/merking'
import { kanLagresIOcad } from '../lib/ocadKonvertering'
import { erPenselstrøk } from '../lib/pensel'
import { planMotLøypene } from '../lib/planavvik'
import { erSperring,SPERREBELTER_MM,STANDARD_SPERREBELTE_MM } from '../lib/sperring'
import {
filtrerteLedige,
harRegistervalg,
registerValg,
type Postregister,
type Registerfilter
} from '../lib/postregister'
import type {
Beskrivelsesmodus,
Control,
EventData,
Løypeledd,
Kartobjekt,
Kartsymbol
} from '../lib/types'
import type { Klasseplan } from '../lib/utkast'
import { BeskrivelsesarkPanel } from './BeskrivelsesarkPanel'
import { DescriptionGrid } from './ControlSheet'
import { Dialog } from './Dialog'
import {
IkonKartbytte,
IkonKartutdeling,
IkonKryssing,
IkonMål,
IkonPost,
IkonStart
} from './ikoner'
import { bekreftSlettPost,BREDDER,OMRÅDENAVN,STANDARD_KORRIDOR_MM,SYMBOLNAVN } from './loypeleggerHjelpere'
import { Delvalg,Fargevelger,Løypevalg,Retningsvalg } from './LoypeleggerLayoutPaneler'
import { Valgknapper } from './Valgknapper'
import { OriginalfilVarsel } from './OriginalfilVarsel'


/** Panelet for posten som er valgt: kode, beskrivelse og hva den er med i. */
export function Postpanel({
  post,
  løype,
  variant: valgtVariant,
  onVelgVariant,
  onLeggIGrein,
  onSettKlype,
  antallLøyper,
  kartindeks,
  ringradius,
  flyttes = false,
  hurtigtaster = true,
  utkast,
  gjør,
  onLukk,
}: {
  post: Control
  løype: EventData['courses'][number] | null
  variant: string | null
  onVelgVariant: (v: string | null) => void
  /** Setter ut poster i en grein av gaflingen, fra plassen `etter` i varianten. */
  onLeggIGrein: (punkt: Innsettingspunkt) => void
  /** Velger verktøyet for klype-O, så neste trykk i kartet blir ekstraposten. */
  onSettKlype: () => void
  antallLøyper: number
  kartindeks?: Kartindeks
  /** Radien til postringen i kartmillimeter, til kolonne C i forslagene. */
  ringradius?: number
  /**
   * Posten dras nå. Forslagene til postbeskrivelse regnes først når den er
   * sluppet: å slå opp kartet rundt hvert punkt underveis koster, og
   * forslagene ville bare flimret forbi.
   */
  flyttes?: boolean
  /**
   * Shift+C–H og 1–3 for postbeskrivelsen. Av når løypeleggeren står skjult
   * bak et annet område eller en dialog fra appen ligger over: ellers tok
   * en tast i Poster også posten her.
   */
  hurtigtaster?: boolean
  utkast: Løypeutkast
  gjør: (u: Løypeutkast) => void
  onLukk: () => void
}) {
  const erGaflet = Boolean(løype && harGafling(løype))
  /**
   * Varianten panelet regner plassen i: den som vises når den har posten, ellers
   * den første som løper den. En post i grein A er med i løypa også når variant
   * B vises, og skal ikke tas med en gang til.
   */
  const variant = useMemo(() => {
    if (!løype || !erGaflet) return null
    return (
      variantMedPost(utkast.event, løype, post.id, valgtVariant) ??
      valgtVariant ??
      alleVarianter(utkast.event, løype)[0]?.kode ??
      null
    )
  }, [løype, erGaflet, valgtVariant, utkast.event, post.id])
  const aktivLøype =
    løype && variant && erGaflet ? variantLøype(utkast.event, løype, variant) : løype
  const plass = aktivLøype ? aktivLøype.controlIds.lastIndexOf(post.id) : -1
  /** Klypene som henger på posten, og postene denne er ekstrapost for. */
  const klype = klyperI(løype).find((k) => k.post === post.id)
  const ekstraFor = klyperI(løype).filter((k) => k.ekstra === post.id)
  const splitLedd = løype?.ledd?.find((l) => l.postId === post.id && l.gafling)
  /**
   * En post kan stå flere ganger i løypa, og i en sommerfugl er det vanlig.
   * Med postverktøyet gjøres det ved å trykke på posten i kartet, men på en
   * telefon ligger panelet over kartet, og der fantes det ingen vei. Her
   * velges plassen direkte: i en gaflet løype gjelder den varianten som er
   * valgt, eller den første når alle vises.
   */
  const gjentaVariant =
    løype && erGaflet ? variant : null
  const plasser = useMemo(
    () =>
      løype && post.kind === 'normal' && plass >= 0 && !erPoengløype(løype) && (!erGaflet || gjentaVariant)
        ? gjentaplasser(utkast.event, løype, gjentaVariant, post.id)
        : [],
    [utkast.event, løype, post.id, post.kind, plass, erGaflet, gjentaVariant],
  )
  const [gjentar, setGjentar] = useState(false)
  const [gjentaEtter, setGjentaEtter] = useState<number | null>(null)
  const valgtPlass = plasser.find((p) => p.etter === gjentaEtter) ?? plasser.at(-1)
  const bokstaver = useMemo(() => (løype ? greinBokstaver(løype) : new Map<string, string>()), [løype])
  const kodeFor = (postId: string | undefined) => {
    const c = utkast.event.controls.find((k) => k.id === postId)
    return c?.kind === 'start' ? 'Start' : c?.kind === 'finish' ? 'Mål' : (c?.code ?? '?')
  }
  /**
   * Greinene i gaflingen som går fra posten: postene i hver, og plassen i en
   * variant der neste post i greina skal inn (etter den siste i greina).
   */
  const greiner = useMemo(() => {
    const g = splitLedd?.gafling
    if (!løype?.ledd || !g) return []
    const perLedd = new Map(løype.ledd.map((l) => [l.id, l]))
    const hoder = g.type === 'sløyfe' ? g.greiner.slice(1) : g.greiner
    return hoder.map((hode) => {
      const poster: (string | undefined)[] = []
      let p = perLedd.get(hode)?.neste
      while (p && p !== g.sluttLedd && poster.length < 500) {
        poster.push(perLedd.get(p)?.postId)
        p = perLedd.get(p)?.neste
      }
      return { bokstav: bokstaver.get(hode) ?? '?', poster, etter: sisteLeddIGrein(løype, hode, g.sluttLedd) }
    })
  }, [splitLedd, løype, utkast.event, bokstaver])
  const dobbel = utkast.event.controls.some(
    (c) => c.id !== post.id && c.kind === 'normal' && post.code && c.code === post.code,
  )
  const lagret = post.descriptions.find((d) => d.box === 'all')?.ref ?? '16.3'
  const målsymbol = lagret.startsWith('16.1') ? '16.1' : lagret.startsWith('16.2') ? '16.2' : '16.3'
  const forslagX = flyttes ? null : post.x
  const forslagY = flyttes ? null : post.y
  const forslag = useMemo(
    () =>
      post.kind === 'normal' && forslagX !== null && forslagY !== null
        ? foreslaBeskrivelse(kartindeks, { x: forslagX, y: forslagY }, 3, { ringRadius: ringradius })
        : [],
    [kartindeks, post.kind, forslagX, forslagY, ringradius],
  )
  /** Posten valgene for en diamant er åpne for, så de lukkes når en annen post velges. */
  const [diamantFor, setDiamantFor] = useState<string | null>(null)
  const diamant = diamantFor === post.id
  const [diamantX, setDiamantX] = useState('')
  const [diamantY, setDiamantY] = useState('')
  /** Posten diamanten møtes på igjen: neste post i løypa (eller varianten). */
  const diamantSlutt = plass >= 0 ? aktivLøype?.controlIds[plass + 1] : undefined
  /**
   * Står posten flere ganger på rad med poster imellom (36–37–52–36–53–54–36),
   * er det sløyfene i en sommerfugl lagt ut som én variant: panelet foreslår
   * å gjøre dem om til en.
   */
  const sløyfeforslag = useMemo(
    () => (løype && post.kind === 'normal' && !erPoengløype(løype) ? sløyferRundtPost(løype, post.id) : null),
    [løype, post.id, post.kind],
  )
  const kanDiamant = Boolean(
    løype && plass >= 0 && !erPoengløype(løype) && kanLageDiamant(utkast.event, løype, plass, variant),
  )
  /** Det som hører til typen løypa er; resten av valgene står ikke framme. */
  const vis = løype ? løypevalgFor(løype) : null
  /** De sjeldne grepene på posten, bak «Flere valg». */
  const [flere, setFlere] = useState(false)
  const [bytter, setBytter] = useState(false)
  const [byttTil, setByttTil] = useState('')
  const [slettEtterBytte, setSlettEtterBytte] = useState(false)
  const andrePoster = useMemo(
    () =>
      post.kind === 'normal'
        ? utkast.event.controls
            .filter((c) => c.kind === 'normal' && c.id !== post.id)
            .sort((a, b) => (a.code ?? '').localeCompare(b.code ?? '', 'nb', { numeric: true }))
        : [],
    [utkast.event.controls, post.id, post.kind],
  )

  const nummeretFlyttet = Boolean(løype?.nummerplass?.[post.id])
  const kanGjentas = plasser.length > 0 && !gjentar
  const kanByttes = post.kind === 'normal' && antallLøyper > 0 && andrePoster.length > 0 && !bytter

  return (
    <div className="panel løypelegger-panel">
      <div className="panel-topp">
        {post.kind === 'normal' ? (
          <label className="løypelegger-kode">
            <span className="skjult">Postkode</span>
            <input
              // Nøkkelen bytter feltet ut når en annen post velges, så det som
              // sto halvskrevet i forrige ikke følger med over. Verdien er med
              // så feltet også følger angre: ellers viste det den angrede
              // koden, og satte den på nytt når feltet ble forlatt.
              key={`${post.id}:${post.code ?? ''}`}
              type="text"
              inputMode="numeric"
              autoComplete="off"
              defaultValue={post.code ?? ''}
              aria-invalid={dobbel}
              onBlur={(e) => {
                if (e.target.value.trim() !== (post.code ?? '')) {
                  gjør(settKode(utkast, post.id, e.target.value))
                }
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') e.currentTarget.blur()
              }}
            />
          </label>
        ) : (
          <span className="panel-kode">{KIND_LABEL[post.kind]}</span>
        )}
        <span className="panel-rolle">
          {post.kind === 'normal' ? 'Post · ' : ''}
          {antallLøyper === 0
            ? 'ikke i noen løype'
            : antallLøyper === 1
              ? 'i 1 løype'
              : `i ${antallLøyper} løyper`}
        </span>
        <button className="panel-lukk" onClick={onLukk} aria-label="Lukk">
          <X aria-hidden="true" />
        </button>
      </div>
      {dobbel && <p className="feil">Koden står på en annen post også.</p>}

      {post.kind === 'normal' && løype && erPoengløype(løype) && (
        <div className="felt">
          <label htmlFor="post-poeng">Poeng i {løype.name}</label>
          <input
            id="post-poeng"
            key={`${løype.id}:${post.id}:${poengForPost(løype, post.id) ?? 0}`}
            type="number"
            min={0}
            step={10}
            inputMode="numeric"
            placeholder="0"
            defaultValue={poengForPost(løype, post.id) ?? ''}
            onBlur={(e) => {
              const p = Number(e.target.value)
              gjør(settPostPoeng(utkast, løype.id, post.id, p > 0 ? p : undefined))
            }}
          />
        </div>
      )}

      {post.kind === 'finish' && (
        <>
          <p className="beskrivelse">{beskrivPost(utkast.event, post)}</p>
          <Valgknapper
            navn="Til mål"
            verdi={målsymbol}
            valg={[
              ['16.1', 'Merket'],
              ['16.2', 'Fra innløpet'],
              ['16.3', 'Ikke merket'],
            ]}
            onChange={(ref) => gjør(settMålmerking(utkast, post.id, ref))}
          />
          <p className="hjelp">
            {målsymbol === '16.2'
              ? 'Vis hvor innløpet begynner med verktøyet Merket løype (N), «Inn mot posten», på strekket inn til mål.'
              : 'Avstanden fra siste post regnes ut av strekket, og står i postbeskrivelsen.'}
          </p>
        </>
      )}
      {post.kind === 'crossing-point' && (
        <Retningsvalg
          verdi={post.orientation ?? 0}
          onChange={(v) => gjør(settRetning(utkast, post.id, v))}
        />
      )}
      {post.kind === 'map-issue' && (() => {
        const nesteId = løype && plass >= 0 ? løype.controlIds[plass + 1] : undefined
        const strekkMedPunkt = nesteId
          ? (utkast.event.legs ?? []).find(
              (l) => !l.courseId && l.fromId === post.id && l.toId === nesteId,
            )
          : undefined
        return (
          <>
            <Valgknapper
              navn="Kartutdeling"
              verdi={post.kartutdelingPlass ?? 'start'}
              valg={[
                ['start', 'Ved starten'],
                ['midt', 'Midt på strekket'],
                ['slutt', 'Ved starttrekanten'],
              ]}
              onChange={(nyPlass) => {
                let u = settKartutdelingPlass(utkast, post.id, nyPlass)
                if (nyPlass === 'midt' && nesteId && !strekkMedPunkt?.kartutdelingPunkt) {
                  const midt = midtpunktPåStrekk(u.event, post.id, nesteId, løype?.id)
                  if (midt) u = settKartutdelingPåStrekk(u, post.id, nesteId, midt)
                } else if (nyPlass !== 'midt' && nesteId && strekkMedPunkt?.kartutdelingPunkt) {
                  u = settKartutdelingPåStrekk(u, post.id, nesteId, null)
                }
                gjør(u)
              }}
            />
            <p className="hjelp">
              {(post.kartutdelingPlass ?? 'start') === 'midt'
                ? 'Dra håndtaket «kartutdeling» langs strekket for å flytte merket.'
                : 'Stiplet merking tegnes automatisk fra kartutdelinga til starttrekanten.'}
            </p>
          </>
        )
      })()}
      {post.kind === 'map-exchange' && (
        <p className="hjelp">
          Eget kartbyttepunkt — deler løypa i Del 1 (inn til byttet) og Del 2 (ut fra byttet).
          Bruk «Merket løype» (N) på strekket inn for merket løype til kartbytte.
        </p>
      )}
      {post.kind === 'normal' && (
        <>
          <p className="beskrivelse">
            {beskrivPost(utkast.event, post) || 'Ingen postbeskrivelse ennå'}
          </p>
          <DescriptionGrid
            descriptions={post.descriptions}
            forslag={forslag}
            hurtigtaster={hurtigtaster ? 'skift' : undefined}
            onChange={(rad) => gjør(settBeskrivelse(utkast, post.id, rad))}
          />
          {løype && aktivLøype && (vis?.drag || vis?.kartbytte) && plass > 0 && plass < aktivLøype.controlIds.length - 1 && (() => {
            // Midten i en sommerfugl passeres flere ganger, og byttet kan skje
            // mellom sløyfene: det leses av grafen, ikke av plassen i varianten.
            const midten =
              splitLedd?.gafling?.type === 'sløyfe'
                ? løype.ledd?.find((l) => l.id === splitLedd.gafling!.greiner[0])
                : undefined
            const nåBytte = midten?.kartbytte ? midten : aktivLøype.kartbytter?.find((k) => k.plass === plass)
            const antallSløyfer = midten ? midten.gafling!.greiner.length - 1 : 0
            const etterSløyfe = midten?.kartbytte ? midten.etterSløyfe : undefined
            const verdi = !nåBytte
              ? 'ingen'
              : nåBytte.drag
                ? 'drag'
                : nåBytte.vending
                  ? 'vending'
                  : 'bytte'
            // Dragene i løypa står likt i postbeskrivelsen.
            const rad = dragradFor(løype)
            return (
              <>
                <Valgknapper
                  navn="Ved posten"
                  verdi={verdi}
                  valg={[
                    ['ingen', 'Rett videre'],
                    ...(vis.drag ? ([['drag', 'Nytt drag']] as ['drag', string][]) : []),
                    ...(vis.kartbytte
                      ? ([
                          ['bytte', 'Kartbytte'],
                          ['vending', 'Kartvending ↻'],
                        ] as ['bytte' | 'vending', string][])
                      : []),
                  ]}
                  onChange={(v) =>
                    gjør(
                      settKartbyttePåPost(
                        utkast,
                        løype.id,
                        plass,
                        {
                          aktiv: v !== 'ingen',
                          vending: v === 'vending',
                          ...(v === 'drag' ? { drag: rad } : {}),
                          etterSløyfe,
                        },
                        variant,
                      ),
                    )
                  }
                />
                {midten && nåBytte && !nåBytte.drag && antallSløyfer > 0 && (
                  <Valgknapper
                    navn={nåBytte.vending ? 'Vendes' : 'Byttes'}
                    verdi={String(etterSløyfe ?? antallSløyfer)}
                    valg={Array.from({ length: antallSløyfer + 1 }, (_, i) => [
                      String(i),
                      i === 0
                        ? 'Før sløyfene'
                        : i === antallSløyfer
                          ? 'Etter sløyfene'
                          : antallSløyfer === 2
                            ? 'Mellom sløyfene'
                            : `Etter ${i}. sløyfe`,
                    ])}
                    onChange={(v) =>
                      gjør(
                        settKartbyttePåPost(
                          utkast,
                          løype.id,
                          plass,
                          {
                            aktiv: true,
                            vending: Boolean(nåBytte.vending),
                            ...(Number(v) < antallSløyfer ? { etterSløyfe: Number(v) } : {}),
                          },
                          variant,
                        ),
                      )
                    }
                  />
                )}
                {nåBytte && (
                  <p className="hjelp">
                    {nåBytte.drag
                      ? 'Start- og stopp-post i en intervalløype: et drag slutter her, og det neste begynner, på det samme kartet. Posten får både postring og starttrekant.'
                      : nåBytte.vending
                      ? 'Løypa deles her for kartvending (tosidig ark). Posten får trekant i ring på neste side.'
                      : 'Løypa deles i kartdeler her. Posten får trekant i ring som start på neste kart.'}
                    {etterSløyfe !== undefined &&
                      (etterSløyfe === 0
                        ? ' Det skjer når løperen kommer til posten første gang.'
                        : ` Det skjer når løperen er tilbake etter ${etterSløyfe === 1 ? 'den første sløyfa' : `${etterSløyfe} sløyfer`}, uansett hvilken sløyfe hen løp først.`)}
                  </p>
                )}
              </>
            )
          })()}
          {(vis?.drag || vis?.kartbytte) && ekstraFor.length === 0 && plass >= 0 && plass === (aktivLøype?.controlIds.length ?? 0) - 1 && (
            <p className="hjelp">
              {vis.kartbytte ? 'Kartet kan ikke byttes' : 'Et nytt drag kan ikke begynne'} på den siste posten i
              løypa. Sett ut neste post eller målet først, så kommer valget her.
            </p>
          )}
        </>
      )}

      {post.kind === 'normal' && antallLøyper > 0 && andrePoster.length > 0 && bytter && (
        <div className="felt">
          <label htmlFor="bytt-post-til">Erstatt med post i alle løyper</label>
          <select
            id="bytt-post-til"
            value={byttTil || andrePoster[0]!.id}
            onChange={(e) => setByttTil(e.target.value)}
          >
            {andrePoster.map((c) => (
              <option key={c.id} value={c.id}>
                {c.code ?? '?'} — {beskrivPost(utkast.event, c) || 'uten beskrivelse'}
              </option>
            ))}
          </select>
          <label className="løypelegger-kryss">
            <input
              type="checkbox"
              checked={slettEtterBytte}
              onChange={(e) => setSlettEtterBytte(e.target.checked)}
            />
            Slett post {post.code ?? ''} etter byttet
          </label>
          <div className="knapperad">
            <button onClick={() => setBytter(false)}>Avbryt</button>
            <button
              className="primar"
              onClick={() => {
                const målId = byttTil || andrePoster[0]!.id
                gjør(byttUtPost(utkast, post.id, målId, slettEtterBytte))
                setBytter(false)
                if (slettEtterBytte) onLukk()
              }}
            >
              Bytt ut
            </button>
          </div>
        </div>
      )}

      {løype && gjentar && valgtPlass && (
        <div className="felt">
          <label htmlFor="gjenta-etter">
            Ta med post {post.code ?? ''} en gang til i{' '}
            {gjentaVariant ? `${løype.name} ${gjentaVariant}` : løype.name}, etter
          </label>
          <select
            id="gjenta-etter"
            value={valgtPlass.etter}
            onChange={(e) => setGjentaEtter(Number(e.target.value))}
          >
            {plasser.map((p) => (
              <option key={p.etter} value={p.etter}>
                {p.tekst}
              </option>
            ))}
          </select>
          {erGaflet && gjentaVariant !== valgtVariant && (
            <p className="hjelp">
              Plassene er fra variant {gjentaVariant}. Velg en annen variant øverst for å sette
              posten inn i en bestemt grein eller sløyfe.
            </p>
          )}
          <div className="knapperad">
            <button onClick={() => setGjentar(false)}>Avbryt</button>
            <button
              className="primar"
              onClick={() => {
                gjør(taMedIgjen(utkast, løype.id, gjentaVariant, post.id, valgtPlass.etter))
                setGjentar(false)
                setGjentaEtter(null)
              }}
            >
              Sett inn
            </button>
          </div>
        </div>
      )}

      {løype && (vis?.gafling || sløyfeforslag) && (post.kind === 'normal' || post.kind === 'start') && plass >= 0 && plass < (aktivLøype?.controlIds.length ?? 0) - 1 && (
        <div className="felt">
          {splitLedd?.gafling ? (
            <>
              {(() => {
                const g = splitLedd.gafling
                const fra = kodeFor(post.id)
                const til = kodeFor(løype.ledd?.find((l) => l.id === g.sluttLedd)?.postId)
                return (
                  <>
                    <label>
                      {g.type === 'sløyfe'
                        ? `Sommerfugl på ${fra} (${greiner.length} sløyfer)`
                        : `Gafling fra ${fra} til ${til} (${greiner.length} greiner)`}
                    </label>
                    <ul className="greinliste">
                      {greiner.map((gr) => (
                        <li key={gr.bokstav}>
                          <span className="greinliste-navn">{gr.bokstav}</span>
                          <span className="greinliste-poster">
                            {[fra, ...gr.poster.map(kodeFor), g.type === 'sløyfe' ? fra : til].join(' – ')}
                            {gr.poster.length === 0 && <em> (tom)</em>}
                          </span>
                          <button
                            onClick={() => onLeggIGrein({ slag: 'etter', ledd: gr.etter })}
                            title={`Sett ut poster i ${g.type === 'sløyfe' ? 'sløyfe' : 'grein'} ${gr.bokstav}: de kommer etter den siste som står der`}
                          >
                            Legg poster i {gr.bokstav}
                          </button>
                        </li>
                      ))}
                    </ul>
                    <p className="hjelp">
                      Trykk «Legg poster i …» og sett ut postene i kartet: de kommer i den{' '}
                      {g.type === 'sløyfe' ? 'sløyfa' : 'greina'}, i den rekkefølgen du trykker.
                      Postlista viser hele treet, med merket «Neste post kommer her».
                    </p>
                  </>
                )
              })()}
              <div className="knapperad">
                <button onClick={() => gjør(leggTilGrein(utkast, løype.id, splitLedd.id))}>
                  + {splitLedd.gafling.type === 'sløyfe' ? 'Sløyfe' : 'Grein'}
                </button>
                <button
                  className="fare"
                  onClick={() => {
                    gjør(fjernGafling(utkast, løype.id, splitLedd.id))
                    onVelgVariant(null)
                  }}
                >
                  Fjern {splitLedd.gafling.type === 'sløyfe' ? 'sommerfugl' : 'gafling'}
                </button>
              </div>
            </>
          ) : (
            <>
              {vis?.gafling && <label>Del løypa herfra</label>}
              {sløyfeforslag && (
                <div className="sløyfeforslag">
                  <p className="hjelp">
                    {kodeFor(post.id)} står {sløyfeforslag.sløyfer.length + 1} ganger på rad i løypa, med{' '}
                    {sløyfeforslag.sløyfer.length} sløyfer imellom. De kan bli en sommerfugl:
                  </p>
                  <ul className="greinliste">
                    {sløyfeforslag.sløyfer.map((sløyfe, i) => (
                      <li key={i}>
                        <span className="greinliste-navn">{String.fromCharCode(65 + i)}</span>
                        <span className="greinliste-poster">
                          {[post.id, ...sløyfe, post.id].map(kodeFor).join(' – ')}
                        </span>
                      </li>
                    ))}
                  </ul>
                  <div className="knapperad">
                    <button
                      className="primar"
                      onClick={() => {
                        const neste = lagSommerfuglAvSløyfer(utkast, løype.id, post.id)
                        gjør(neste)
                        onVelgVariant(null)
                      }}
                      title="Gjør sløyfene om til en sommerfugl: postene står som før, og variantene løper sløyfene i hver sin rekkefølge"
                    >
                      Lag sommerfugl av sløyfene
                    </button>
                  </div>
                </div>
              )}
              {vis?.gafling && (
                <div className="knapperad">
                  <button
                    onClick={() => {
                      const neste = lagGafling(utkast, løype.id, plass, 'gafling', 2, variant)
                      gjør(neste)
                      const nyLøype = neste.event.courses.find((c) => c.id === løype.id)
                      const nyVar = nyLøype ? alleVarianter(neste.event, nyLøype) : []
                      if (nyVar.length >= 2) onVelgVariant(nyVar[1]!.kode)
                    }}
                    title="Del løypa i to parallelle greiner som samles på neste post"
                  >
                    + Gafling
                  </button>
                  {post.kind === 'normal' && (
                    <button
                      onClick={() => {
                        const neste = lagGafling(utkast, løype.id, plass, 'sløyfe', 2, variant)
                        gjør(neste)
                        const nyLøype = neste.event.courses.find((c) => c.id === løype.id)
                        const nyVar = nyLøype ? alleVarianter(neste.event, nyLøype) : []
                        if (nyVar.length >= 1) onVelgVariant(nyVar[0]!.kode)
                      }}
                      title="Legg to sløyfer (sommerfugl) som starter og slutter på denne posten"
                    >
                      + Sommerfugl
                    </button>
                  )}
                  {kanDiamant && !diamant && (
                    <button
                      onClick={() => {
                        setDiamantFor(post.id)
                        setDiamantX('')
                        setDiamantY('')
                      }}
                      title="To varianter med de samme strekkene: fra denne posten til neste og tilbake, via to poster du velger"
                    >
                      + Diamant
                    </button>
                  )}
                </div>
              )}
              {vis?.gafling && kanDiamant && diamant && (() => {
                const kodeFor = (id: string | undefined) =>
                  utkast.event.controls.find((c) => c.id === id)?.code ?? '?'
                const a = post.code ?? '?'
                const b = kodeFor(diamantSlutt)
                const valg = andrePoster.filter((c) => c.id !== diamantSlutt)
                const x = kodeFor(diamantX || undefined)
                const y = kodeFor(diamantY || undefined)
                const klar = Boolean(diamantX && diamantY && diamantX !== diamantY)
                return (
                  <div className="felt diamantvalg">
                    <p className="hjelp">
                      Diamant fra {a} til {b}: løperne tar {a}–{b}, {b}–X–{a} og {a}–Y–{b} i hver sin
                      rekkefølge, så begge variantene har de samme strekkene.
                    </p>
                    <label>
                      Posten fra {b} tilbake til {a} (X)
                      <select value={diamantX} onChange={(e) => setDiamantX(e.target.value)}>
                        <option value="">Velg post</option>
                        {valg.map((c) => (
                          <option key={c.id} value={c.id} disabled={c.id === diamantY}>
                            {c.code ?? c.id}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      Posten fra {a} til {b} på den andre veien (Y)
                      <select value={diamantY} onChange={(e) => setDiamantY(e.target.value)}>
                        <option value="">Velg post</option>
                        {valg.map((c) => (
                          <option key={c.id} value={c.id} disabled={c.id === diamantX}>
                            {c.code ?? c.id}
                          </option>
                        ))}
                      </select>
                    </label>
                    {klar && (
                      <p className="hjelp">
                        A: {a}–{b}–{x}–{a}–{y}–{b}
                        <br />
                        B: {a}–{y}–{b}–{x}–{a}–{b}
                      </p>
                    )}
                    <div className="knapperad">
                      <button onClick={() => setDiamantFor(null)}>Avbryt</button>
                      <button
                        className="primar"
                        disabled={!klar}
                        onClick={() => {
                          const neste = lagDiamant(utkast, løype!.id, plass, diamantX, diamantY, variant)
                          gjør(neste)
                          setDiamantFor(null)
                          const nyLøype = neste.event.courses.find((c) => c.id === løype!.id)
                          const nyVar = nyLøype ? alleVarianter(neste.event, nyLøype) : []
                          if (nyVar.length >= 1) onVelgVariant(nyVar[0]!.kode)
                        }}
                      >
                        Lag diamant
                      </button>
                    </div>
                  </div>
                )
              })()}
            </>
          )}
        </div>
      )}
      {løype && vis?.klyper && kanHaKlyper(utkast.event, løype, post.id) && (
        <div className="felt klypefelt">
          <label>Klype-O</label>
          {klype ? (
            <>
              <p className="hjelp">
                Den som tar en klype her, løper innom ekstrapost {kodeFor(klype.ekstra)}
                {(() => {
                  const neste = aktivLøype?.controlIds[plass + 1]
                  const m = neste && klypeomveiM(
                    klype,
                    neste,
                    new Map(utkast.event.controls.map((c) => [c.id, c])),
                    strekkmål(utkast.event, løype),
                    utkast.event.mapScale,
                  )
                  return neste && m != null
                    ? ` før ${kodeFor(neste)}: ${m} m lenger enn rett videre.`
                    : ' før neste post.'
                })()}
              </p>
              <label htmlFor="antall-klyper">Antall klyper på posten</label>
              <input
                id="antall-klyper"
                key={`${løype.id}:${post.id}:${klype.antall ?? ''}`}
                type="number"
                min={1}
                max={MAKS_KLYPER}
                inputMode="numeric"
                placeholder="Ikke bestemt"
                defaultValue={klype.antall ?? ''}
                onBlur={(e) => {
                  const n = Number(e.target.value)
                  gjør(settAntallKlyper(utkast, løype.id, post.id, n >= 1 ? n : undefined))
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') e.currentTarget.blur()
                }}
              />
              <div className="knapperad">
                <button onClick={onSettKlype} title="Trykk så i kartet der den nye ekstraposten skal stå">
                  Bytt ekstrapost …
                </button>
                <button
                  className="fare"
                  onClick={() => gjør(settKlypepost(utkast, løype.id, post.id, null))}
                  title="Posten blir stående i kartet, men er ikke lenger ekstrapost her"
                >
                  Fjern
                </button>
              </div>
            </>
          ) : (
            <div className="knapperad">
              <button
                onClick={onSettKlype}
                title="Heng klesklyper på posten: den som tar en, må innom en ekstrapost før neste post"
              >
                + Ekstrapost for klyper …
              </button>
            </div>
          )}
        </div>
      )}
      {løype && ekstraFor.length > 0 && (
        <div className="felt klypefelt">
          <label>Klype-O</label>
          <p className="hjelp">
            Ekstrapost i {løype.name} for den som tar en klype på post{' '}
            {ekstraFor.map((k) => kodeFor(k.post)).join(' og ')}.
          </p>
          <div className="knapperad">
            <button
              className="fare"
              onClick={() =>
                gjør(ekstraFor.reduce((u, k) => settKlypepost(u, løype.id, k.post, null), utkast))
              }
            >
              Ta bort som ekstrapost
            </button>
          </div>
        </div>
      )}
      {vis?.gafling &&
        (post.kind === 'normal' || post.kind === 'start') &&
        ekstraFor.length === 0 &&
        plass >= 0 &&
        plass === (aktivLøype?.controlIds.length ?? 0) - 1 && (
          <p className="hjelp">
            En gafling går fra denne posten og møtes igjen på neste post i løypa. Sett ut neste post
            først, så kommer valget her.
          </p>
        )}

      {løype && valgtVariant && variant !== valgtVariant && (
        <p className="hjelp">
          Posten er ikke med i {løype.name} {valgtVariant}, som vises nå. Valgene her gjelder{' '}
          {løype.name} {variant}.
        </p>
      )}
      <div className="knapperad løypelegger-postknapper">
        {løype && medILøypa(løype, post.id) && (
          <button
            onClick={() => {
              const uten = taUtAvLøypa(utkast, løype.id, post.id, valgtVariant)
              if (uten) gjør(uten)
            }}
          >
            Ta ut av {erGaflet && variant && plass >= 0 ? `${løype.name} ${variant}` : løype.name}
          </button>
        )}
        {løype && !medILøypa(løype, post.id) && ekstraFor.length === 0 && (
          <button
            className="primar"
            onClick={() => gjør(settInnILøype(utkast, løype.id, post.id))}
          >
            Ta med i {løype.name}
          </button>
        )}
        <button
          className="fare"
          onClick={() => {
            if (!bekreftSlettPost(antallLøyper)) return
            gjør(slettPost(utkast, post.id))
            onLukk()
          }}
        >
          Slett posten
        </button>
        {(nummeretFlyttet || kanGjentas || kanByttes) && (
          <button aria-expanded={flere} onClick={() => setFlere((f) => !f)}>
            Flere valg {flere ? '▴' : '▾'}
          </button>
        )}
      </div>
      {flere && (nummeretFlyttet || kanGjentas || kanByttes) && (
        <div className="knapperad løypelegger-postknapper">
          {løype && nummeretFlyttet && (
            <button
              onClick={() => gjør(settNummerplass(utkast, løype.id, post.id, null))}
              title="Nummeret flyttes tilbake dit det finner plass selv"
            >
              Nummeret tilbake
            </button>
          )}
          {kanGjentas && (
            <button
              onClick={() => {
                setGjentar(true)
                setFlere(false)
              }}
              title="Sett posten inn i løypa en gang til, på en plass du velger"
            >
              Ta med en gang til …
            </button>
          )}
          {kanByttes && (
            <button
              onClick={() => {
                setBytter(true)
                setFlere(false)
              }}
              title="Bytt ut denne posten med en annen i alle løyper"
            >
              Bytt ut …
            </button>
          )}
        </div>
      )}
    </div>
  )
}

/** Panelet for layoutobjektet som er valgt. */
/** Standardbredden i millimeter når målestokken ikke er kjent: 60 m i 1:10 000. */

/** Valgene for en korridor: bredden, nordlinjene og kantlinja. */
export function Korridorvalg({
  objekt,
  kartmålestokk,
  endre,
  onFortsett,
}: {
  objekt: Kartobjekt
  kartmålestokk: number
  endre: (felt: Partial<Kartobjekt>) => void
  onFortsett?: (ende: 'start' | 'slutt') => void
}) {
  const bredder = objekt.punkter.map((_, i) => korridorbredde(objekt, i, STANDARD_KORRIDOR_MM))
  const meter = bredder.map((b) => Math.round(kartMmTilMeter(b, kartmålestokk)))
  const lik = meter.every((m) => m === meter[0])
  const smalest = Math.min(...meter)
  const bredest = Math.max(...meter)
  const pensel = erPenselstrøk(objekt)
  return (
    <>
      <div className="felt">
        <label htmlFor="korridorbredde">{pensel ? 'Bredden på strøket (meter i terrenget)' : 'Bredde (meter i terrenget)'}</label>
        <input
          id="korridorbredde"
          type="number"
          min={5}
          max={2000}
          step={5}
          key={`${objekt.id}:${meter.join(',')}`}
          defaultValue={lik ? meter[0] : ''}
          placeholder={lik ? undefined : `${smalest}–${bredest}`}
          onBlur={(e) => {
            const m = Number(e.target.value)
            if (!(m > 0) || (lik && m === meter[0])) return
            const mm = Math.max(MINSTE_KORRIDORBREDDE, meterTilKartMm(m, kartmålestokk))
            endre({ bredder: objekt.punkter.map(() => mm) })
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.currentTarget.blur()
          }}
        />
      </div>
      {pensel ? (
        <p className="hjelp">
          Skrapt fram med skrapepenselen (S). Skrap videre med den, eller visk ut med Alt (⌥)
          holdt nede. Alt utenfor det som er skrapt fram og korridorene i løypa, blir hvitt på arket.
        </p>
      ) : (
      <p className="hjelp">
        {lik
          ? 'Samme bredde hele veien.'
          : `Bredden varierer fra ${smalest} til ${bredest} m. Et tall her setter alle punktene likt.`}{' '}
        Dra i knottene på kanten av korridoren for å gjøre den smalere eller bredere ved ett
        punkt.
      </p>
      )}
      {!pensel && (
        <>
          <div className="felt">
            <label htmlFor="korridorhvitt">Hvitt utenfor korridoren</label>
            <select
              id="korridorhvitt"
              value={objekt.belte ? 'belte' : 'arket'}
              onChange={(e) =>
                endre({
                  belte: e.target.value === 'belte' ? meterTilKartMm(STANDARD_BELTE_M, kartmålestokk) : undefined,
                })
              }
            >
              <option value="arket">På hele arket</option>
              <option value="belte">Bare langs korridoren</option>
            </select>
          </div>
          {objekt.belte ? (
            <>
              <div className="felt">
                <label htmlFor="korridorbelte">Hvitt på hver side (meter i terrenget)</label>
                <input
                  id="korridorbelte"
                  type="number"
                  min={5}
                  max={1000}
                  step={5}
                  key={`${objekt.id}:${objekt.belte}`}
                  defaultValue={Math.round(kartMmTilMeter(objekt.belte, kartmålestokk))}
                  onBlur={(e) => {
                    const m = Number(e.target.value)
                    if (!(m > 0) || m === Math.round(kartMmTilMeter(objekt.belte!, kartmålestokk))) return
                    endre({ belte: meterTilKartMm(m, kartmålestokk) })
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') e.currentTarget.blur()
                  }}
                />
              </div>
              <p className="hjelp">
                Kartet synes ellers i løypa. En annen korridor i løypa med hvitt på hele arket går foran.
              </p>
            </>
          ) : (
            <p className="hjelp">Alt utenfor korridorene i løypa blir hvitt på arket.</p>
          )}
        </>
      )}
      {!pensel && (
        <label className="løypelegger-kryss">
          <input
            type="checkbox"
            checked={!objekt.kantet}
            onChange={(e) => endre({ kantet: e.target.checked ? undefined : true })}
          />
          Myke svinger (Bézier-kurve gjennom punktene)
        </label>
      )}
      <label className="løypelegger-kryss">
        <input
          type="checkbox"
          checked={objekt.utenStrekk ?? false}
          onChange={(e) => endre({ utenStrekk: e.target.checked || undefined })}
        />
        {objekt.belte ? 'Ingen strek mellom postene korridoren går mellom' : 'Ingen streker mellom postene på arket'}
      </label>
      <label className="løypelegger-kryss">
        <input
          type="checkbox"
          checked={objekt.nordlinjer ?? false}
          onChange={(e) => endre({ nordlinjer: e.target.checked || undefined })}
        />
        Nordlinjer i det hvite langs korridoren
      </label>
      <label className="løypelegger-kryss">
        <input
          type="checkbox"
          checked={objekt.linje !== undefined}
          onChange={(e) =>
            endre(
              e.target.checked
                ? { linje: { slag: 'single', bredde: 0.18 }, farge: 'black' }
                : { linje: undefined, farge: undefined },
            )
          }
        />
        Strek langs kanten
      </label>
      {objekt.linje && (
        <div className="strekvalg">
          <Fargevelger farge={objekt.farge ?? 'black'} onChange={(farge) => endre({ farge })} />
          <label className="strekvalg-bredde">
            <span>Strek</span>
            <select
              aria-label="Tykkelse på streken langs kanten"
              value={objekt.linje.bredde}
              onChange={(e) => endre({ linje: { ...objekt.linje!, bredde: Number(e.target.value) } })}
            >
              {(BREDDER.includes(objekt.linje.bredde) ? BREDDER : [...BREDDER, objekt.linje.bredde].sort((a, b) => a - b)).map(
                (b) => (
                  <option key={b} value={b}>
                    {b.toLocaleString('nb')} mm
                  </option>
                ),
              )}
            </select>
          </label>
        </div>
      )}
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
    </>
  )
}

export function kmTekst(m: number): string {
  return m < 1000 ? `${Math.round(m)} m` : `${(m / 1000).toFixed(1).replace('.', ',')} km`
}

/**
 * Lengdene løypa får med kuttingene: hver farge for seg (alle kuttene i den
 * fargen er én kortere løype) og fargene i kombinasjon. Plassholderen bak
 * hver rad skriver lengden på arket; et trykk kopierer den.
 */
export function Kuttlengder({ oversikt, valgt }: { oversikt: Kuttoversikt; valgt: string }) {
  const [kopiert, setKopiert] = useState<string | null>(null)
  const kopier = async (makro: string) => {
    try {
      await navigator.clipboard.writeText(makro)
      setKopiert(makro)
    } catch {
      setKopiert(null)
    }
  }
  const rader = [
    ...oversikt.grupper.map((g) => ({
      farger: [g.farge],
      navn: g.navn,
      lengdeM: g.lengdeM,
      spartM: g.spartM,
      antall: g.kutt.length,
    })),
    ...oversikt.kombinasjoner.map((k) => ({ ...k, antall: 0 })),
  ]
  return (
    <div className="kuttlengder">
      <table>
        <caption>Lengder med kutting</caption>
        <tbody>
          <tr>
            <th scope="row">Uten kutting</th>
            <td className="tall">{kmTekst(oversikt.helM)}</td>
            <td />
            <td />
          </tr>
          {rader.map((r) => {
            const makro = kuttmakro(r.navn, r.farger)
            return (
              <tr
                key={r.farger.join('|')}
                className={r.farger.length === 1 && r.farger[0] === valgt ? 'valgt' : undefined}
              >
                <th scope="row">
                  <span className="kuttprikker" aria-hidden="true">
                    {r.farger.map((f) => (
                      <span key={f} style={{ background: objektfarge(f) }} />
                    ))}
                  </span>
                  {r.navn}
                  {r.antall > 1 ? ` (${r.antall} kutt)` : ''}
                </th>
                {r.lengdeM === null ? (
                  <td colSpan={2} className="advarsel">
                    Overlapper
                  </td>
                ) : (
                  <>
                    <td className="tall">{kmTekst(r.lengdeM)}</td>
                    <td className="tall spart">−{kmTekst(r.spartM)}</td>
                  </>
                )}
                <td>
                  {r.lengdeM !== null && (
                    <button
                      type="button"
                      className="lenkeknapp"
                      title={`Kopier ${makro}, og lim den inn i en tekst i Utskrift`}
                      onClick={() => void kopier(makro)}
                    >
                      <code>{kopiert === makro ? 'Kopiert' : makro}</code>
                    </button>
                  )}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
      {rader.some((r) => r.lengdeM === null) && (
        <p className="hjelp">
          «Overlapper»: to kutt går over noe av den samme løypa, så ingen kan løpe dem sammen.
        </p>
      )}
      {oversikt.grupper.length > 5 && (
        <p className="hjelp">Kombinasjonene er bare regnet for de fem første fargene.</p>
      )}
      {oversikt.uregnet > 0 && (
        <p className="hjelp">
          {oversikt.uregnet === 1 ? 'Ett kutt' : `${oversikt.uregnet} kutt`} har ikke begge endene i
          en post i løypa og er ikke regnet med.
        </p>
      )}
      <p className="hjelp">
        Kuttene i samme farge er én kortere løype. Trykk på plassholderen for å kopiere den, og lim
        den inn i en tekst i Utskrift for å skrive lengden på arket.
      </p>
    </div>
  )
}

export function Symbolpanel({
  symbol,
  løype,
  antallDeler,
  utkast,
  gjør,
  onLukk,
  velgFlere,
  onVelgFlere,
  onFortsett,
  kutt,
  kuttlengder,
  normTilKartMm,
}: {
  symbol: Kartsymbol
  løype: EventData['courses'][number] | null
  antallDeler: number
  utkast: Løypeutkast
  gjør: (u: Løypeutkast) => void
  onLukk: () => void
  /** Om «Velg flere» er på. */
  velgFlere: boolean
  onVelgFlere: () => void
  onFortsett?: (ende: 'start' | 'slutt') => void
  /** For et kutt: postene det går mellom og lengden, når begge endene står i en post i løypa. */
  kutt?: Kuttinfo | null
  /** Lengdene med kuttingene i løypa, per farge og i kombinasjon. */
  kuttlengder?: Kuttoversikt | null
  /** Millimeter på arket til kartets millimeter, for bredden på beltet i en sperring. */
  normTilKartMm: (mm: number) => number
}) {
  const id = symbol.id!
  const sperring = erSperring(symbol)
  const beltebredde = sperring ? symbol.sperrebelte! / normTilKartMm(1) : 0
  const valgtBelte = SPERREBELTER_MM.reduce<number>((a, b) =>
    Math.abs(b - beltebredde) < Math.abs(a - beltebredde) ? b : a,
  SPERREBELTER_MM[0])
  const postnavn = (c: Control) =>
    c.kind === 'start' ? 'starten' : c.kind === 'finish' ? 'målet' : `post ${c.code ?? ''}`.trim()
  const alle = !symbol.løyper || symbol.løyper.length === 0

  return (
    <div className="panel løypelegger-panel">
      <div className="panel-topp">
        <span className="panel-kode">{sperring ? 'Sperring' : SYMBOLNAVN[symbol.art]}</span>
        <span className="panel-rolle">
          {alle
            ? 'i alle løyper'
            : symbol.løyper!.length === 1
              ? 'i 1 løype'
              : `i ${symbol.løyper!.length} løyper`}
        </span>
        <button className="panel-lukk" onClick={onLukk} aria-label="Lukk">
          <X aria-hidden="true" />
        </button>
      </div>

      {symbol.art === 'kutt' && (
        <>
          {kutt ? (
            <>
            <p className="hjelp">
              Fra {postnavn(kutt.fra.post)} til {postnavn(kutt.til.post)}
              {kutt.hopperOver.length > 0
                ? `, forbi ${kutt.hopperOver.length === 1 ? postnavn(kutt.hopperOver[0]!) : `${kutt.hopperOver.length} poster`}`
                : ''}
              . Linja er {kutt.lengdeM} m.
            </p>
            {kuttlengder && <Kuttlengder oversikt={kuttlengder} valgt={kuttfarge(symbol)} />}
            </>
          ) : (
            <p className="hjelp">
              Begge endene av kuttingen bør stå i en post i løypa, så linja stopper ved ringen
              og lengden kan regnes ut.
            </p>
          )}
          <div className="felt">
            <span>Farge</span>
            <Fargevelger
              farge={kuttfarge(symbol)}
              onChange={(farge) =>
                gjør(
                  endreSymbol(utkast, id, (s) => {
                    const ny = { ...s }
                    if (farge === KUTTFARGE) delete ny.farge
                    else ny.farge = farge
                    return ny
                  }),
                )
              }
            />
          </div>
        </>
      )}
      {symbol.art === 'kryssingspunkt' && (
        <Retningsvalg
          verdi={symbol.vinkel ?? 0}
          onChange={(vinkel) => gjør(endreSymbol(utkast, id, { vinkel }))}
        />
      )}
      {sperring && (
        <>
          <Valgknapper
            navn="Belte"
            verdi={String(valgtBelte)}
            valg={SPERREBELTER_MM.map((mm): [string, string] => [String(mm), `${mm} mm`])}
            onChange={(v) => gjør(endreSymbol(utkast, id, { sperrebelte: normTilKartMm(Number(v)) }))}
          />
          <div className="knapperad">
            <button
              type="button"
              onClick={() => gjør(endreSymbol(utkast, id, { punkter: [...symbol.punkter].reverse() }))}
            >
              Bytt side
            </button>
            <button
              type="button"
              onClick={() =>
                gjør(
                  endreSymbol(utkast, id, (s) => {
                    const ny = { ...s }
                    delete ny.sperrebelte
                    return ny
                  }),
                )
              }
            >
              Bare grense
            </button>
          </div>
          <p className="hjelp">
            Grensa viser hvor sperringa står i terrenget, og det skraverte beltet bak den at
            vegvalget er ulovlig. Beltet følger grensa når du flytter punktene.
          </p>
        </>
      )}
      {symbol.art === 'forbudt-grense' && !sperring && (
        <div className="knapperad">
          <button
            type="button"
            onClick={() =>
              gjør(endreSymbol(utkast, id, { sperrebelte: normTilKartMm(STANDARD_SPERREBELTE_MM) }))
            }
          >
            Gjør om til sperring
          </button>
        </div>
      )}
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
      {erOmråde(symbol) && (
        <>
          <Valgknapper
            navn="Område"
            verdi={symbol.art as Områdeart}
            valg={Object.entries(OMRÅDENAVN).map(
              ([art, navn]) => [art as Områdeart, navn.replace(/ område$/, '')] as [Områdeart, string],
            )}
            onChange={(art) => gjør(endreSymbol(utkast, id, { art }))}
          />
          <p className="hjelp">
            Forbudt område skraveres begge veier, farlig område én vei, og midlertidig stengt
            område (fortau, kafé, telt) får tett krysskravur med kantlinje.
          </p>
        </>
      )}

      <Løypevalg
        løyper={symbol.løyper}
        alleLøyper={utkast.event.courses}
        onChange={(løyper) =>
          gjør(
            endreSymbol(utkast, id, (s) => {
              const ny = { ...s }
              if (løyper) ny.løyper = løyper
              else delete ny.løyper
              return ny
            }),
          )
        }
      />
      {løype && antallDeler > 1 && (!symbol.løyper || symbol.løyper.includes(løype.id)) && (
        <Delvalg
          løype={løype}
          antallDeler={antallDeler}
          deler={symbol.deler}
          onChange={(deler) =>
            gjør(
              endreSymbol(utkast, id, (s) => {
                const ny = { ...s }
                if (!ny.løyper) ny.løyper = utkast.event.courses.map((c) => c.id)
                if (deler) ny.deler = deler
                else delete ny.deler
                return ny
              }),
            )
          }
        />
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
            gjør(slettSymbol(utkast, id))
            onLukk()
          }}
        >
          Slett
        </button>
      </div>
    </div>
  )
}

/** Postene arrangementet har, og løypene som er bygd av dem. */
export function AllePoster({
  event,
  antallLøyper,
  valgtId,
  register,
  registerFilter,
  onRegisterFilter,
  onVelg,
  onNyLøype,
  onÅpneLøype,
  onNyttNavn,
  onDupliser,
  onSlett,
  onFlytt,
  onOmnummerer,
  onSlettUbrukte,
}: {
  event: EventData
  antallLøyper: Map<string, number>
  valgtId: string | null
  register?: Postregister | null
  registerFilter: Registerfilter
  onRegisterFilter: (f: Registerfilter) => void
  onVelg: (id: string) => void
  onNyLøype: () => void
  onÅpneLøype: (id: string) => void
  onNyttNavn: (id: string) => void
  onDupliser: (id: string) => void
  onSlett: (id: string) => void
  onFlytt: (id: string, steg: -1 | 1) => void
  onOmnummerer: () => void
  onSlettUbrukte: () => void
}) {
  const poster = useMemo(() => {
    const orden = { start: 0, 'map-issue': 0, normal: 1, 'crossing-point': 2, 'map-exchange': 2, finish: 3 }
    return [...event.controls].sort(
      (a, b) =>
        orden[a.kind] - orden[b.kind] ||
        (a.code ?? '').localeCompare(b.code ?? '', 'nb', { numeric: true }),
    )
  }, [event])
  const ubrukte = useMemo(() => ubruktePoster(event), [event])
  const antallVanlige = event.controls.filter((c) => c.kind === 'normal').length

  return (
    <>
      <h2 className="gruppe-tittel">Løyper</h2>
      {event.courses.map((l, i) => (
        <div key={l.id} className="rad løypelegger-rad">
          <button className="løypelegger-post" onClick={() => onÅpneLøype(l.id)}>
            <span className="tekst">
              {l.name}
              <small>
                {l.controlIds.length === 0
                  ? 'Ingen poster ennå'
                  : `${(l.lengthM / 1000).toFixed(1)} km · ${antallPoster(event, l.controlIds)} poster`}
                {l.undertittel ? ` · ${l.undertittel}` : ''}
              </small>
            </span>
          </button>
          <button
            onClick={() => onFlytt(l.id, -1)}
            disabled={i === 0}
            aria-label={`Flytt ${l.name} opp i løypelista`}
            title="Flytt opp"
          >
            <ArrowUp aria-hidden="true" />
          </button>
          <button
            onClick={() => onFlytt(l.id, 1)}
            disabled={i === event.courses.length - 1}
            aria-label={`Flytt ${l.name} ned i løypelista`}
            title="Flytt ned"
          >
            <ArrowDown aria-hidden="true" />
          </button>
          <button
            onClick={() => onNyttNavn(l.id)}
            aria-label={`Gi ${l.name} nytt navn`}
            title="Gi nytt navn"
          >
            <Pencil aria-hidden="true" />
          </button>
          <button
            onClick={() => onDupliser(l.id)}
            aria-label={`Dupliser ${l.name}`}
            title="Dupliser"
          >
            <Copy aria-hidden="true" />
          </button>
          {/* Ordet framfor et kryss: krysset betyr «lukk» i panelene rett over,
              og skal ikke også kunne slette en løype. */}
          <button
            className="med-tekst"
            onClick={() => onSlett(l.id)}
            aria-label={`Slett ${l.name}`}
            title="Slett løypa"
          >
            <Trash2 aria-hidden="true" /> Slett
          </button>
        </div>
      ))}
      <button className="rad løypelegger-ny" onClick={onNyLøype}>
        <Plus aria-hidden="true" /> Ny løype
      </button>

      <h2 className="gruppe-tittel">Poster ({event.controls.length})</h2>
      {register && harRegistervalg(register) && (() => {
        const valg = registerValg(register)
        const ledige = filtrerteLedige(
          register,
          event.controls.map((c) => c.code),
          registerFilter,
        )
        return (
          <div className="løypelegger-registerfilter" aria-label="Utstyrsfilter for postkoder">
            {valg.pakker.length > 0 && (
              <label className="felt">
                <span>Postpakke</span>
                <select
                  value={registerFilter.pakkeId ?? ''}
                  onChange={(e) =>
                    onRegisterFilter({ ...registerFilter, pakkeId: e.target.value || null })
                  }
                >
                  <option value="">Alle pakker</option>
                  {valg.pakker.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.sti ?? p.navn}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {valg.typer.length > 1 && (
              <label className="felt">
                <span>Posttype</span>
                <select
                  value={registerFilter.type ?? ''}
                  onChange={(e) =>
                    onRegisterFilter({ ...registerFilter, type: e.target.value || null })
                  }
                >
                  <option value="">Alle typer</option>
                  {valg.typer.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {valg.harSatAv && (
              <label className="løypelegger-kryss">
                <input
                  type="checkbox"
                  checked={Boolean(registerFilter.bareSatAv)}
                  onChange={(e) =>
                    onRegisterFilter({ ...registerFilter, bareSatAv: e.target.checked })
                  }
                />
                Kun satt av til løpet
              </label>
            )}
            <p className="hjelp">
              {ledige.length > 0
                ? `${ledige.length} ledige i utvalget (neste: ${ledige[0]})`
                : 'Ingen ledige koder i valgt utvalg — faller tilbake på resten av registeret.'}
            </p>
          </div>
        )
      })()}
      {(antallVanlige > 0 || (ubrukte.length > 0 && event.courses.length > 0)) && (
        <div className="knapperad løypelegger-postverktoy">
          {antallVanlige > 0 && (
            <button onClick={onOmnummerer} title="Gi alle poster nye koder fra valgt startnummer">
              Omnummerer koder …
            </button>
          )}
          {ubrukte.length > 0 && event.courses.length > 0 && (
            <button
              className="fare"
              onClick={onSlettUbrukte}
              title="Fjern alle poster som ikke inngår i noen løype"
            >
              Slett ubrukte ({ubrukte.length})
            </button>
          )}
        </div>
      )}
      {poster.length === 0 && (
        <p className="hjelp">
          Ingen poster ennå. Velg <IkonPost className="i-tekst" aria-label="postverktøyet" /> og trykk i kartet der posten skal stå. Start
          og mål har hvert sitt verktøy.
        </p>
      )}
      {poster.map((c) => {
        const n = antallLøyper.get(c.id) ?? 0
        return (
          <button
            key={c.id}
            className="rad"
            aria-current={c.id === valgtId}
            onClick={() => onVelg(c.id)}
          >
            <span className="kode">{c.kind === 'normal' ? (c.code ?? '–') : KIND_LABEL[c.kind]}</span>
            <span className="tekst">
              {beskrivPost(event, c) || '–'}
              <small>
                {n === 0 ? 'Ikke i noen løype' : n === 1 ? '1 løype' : `${n} løyper`}
              </small>
            </span>
          </button>
        )
      })}
    </>
  )
}

export function antallPoster(event: EventData, ider: string[]): number {
  const vanlige = new Set(
    event.controls.filter((c) => c.kind === 'normal').map((c) => c.id),
  )
  return ider.filter((id) => vanlige.has(id)).length
}

/** Det som skjer ved en post i postlista: et nytt drag, et kartbytte eller en kartvending. */
function Byttelapp({ bytte, kort }: { bytte: Pick<Løypeledd, 'drag' | 'vending' | 'etterSløyfe'>; kort?: boolean }) {
  const slag = bytte.drag ? 'Nytt drag' : bytte.vending ? 'Kartvending' : 'Kartbytte'
  const hele =
    bytte.etterSløyfe === undefined
      ? slag
      : bytte.etterSløyfe === 0
        ? `${slag} før sløyfene`
        : `${slag} etter ${bytte.etterSløyfe}. sløyfe`
  if (kort) {
    return (
      <span className="postrad-merkelapp" title={hele}>
        {bytte.drag ? 'Drag' : bytte.vending ? 'Vend' : 'Bytt'}
      </span>
    )
  }
  return (
    <span className="postrad-merkelapp">
      {hele}
      {bytte.vending && !bytte.drag && (
        <>
          {' '}
          <RotateCw className="i-tekst" aria-hidden="true" />
        </>
      )}
    </span>
  )
}

/**
 * Postlista for en gaflet løype, som et tre nedover: stammen er postene alle
 * variantene løper, og en gafling eller sommerfugl deler seg i greiner under
 * posten de går fra, hver med fargen og bokstaven sin, til de møtes igjen.
 * Greinene står ved siden av hverandre når lista er bred nok
 * (`greinoppsett`), ellers innrykket under hverandre.
 *
 * Mellom radene står plassene der en post kan settes inn. Den ene som
 * gjelder nå (`punkt`), er merket «Neste post kommer her», så det synes før
 * man trykker i kartet om posten havner i en grein eller blir felles. Et
 * trykk på en plass peker den ut og velger postverktøyet.
 */
export function Strukturliste({
  løype,
  aktiv,
  numre,
  valgtId,
  utkast,
  gjør,
  punkt,
  setter,
  onVelg,
  onSettInnHer,
  onVelgVariant,
}: {
  løype: EventData['courses'][number]
  /** Varianten som er valgt øverst; greinene den ikke løper, er tonet ned. */
  aktiv: ReturnType<typeof alleVarianter>[number] | null
  /** Postnumrene som på kartet: flere når posten har ulikt nummer i variantene. */
  numre: ReadonlyMap<string, readonly number[]>
  valgtId: string | null
  utkast: Løypeutkast
  gjør: (u: Løypeutkast) => void
  /** Der neste post går inn. */
  punkt: Innsettingspunkt | null
  /** Om et verktøy som setter poster, er valgt: da er merket fylt. */
  setter: boolean
  onVelg: (id: string, leddId?: string) => void
  onSettInnHer: (punkt: Innsettingspunkt) => void
  onVelgVariant: (v: string | null) => void
}) {
  const struktur = useMemo(() => løypestruktur(løype), [løype])
  const perId = useMemo(() => new Map(utkast.event.controls.map((c) => [c.id, c])), [utkast.event.controls])
  const perLedd = useMemo(() => new Map((løype.ledd ?? []).map((l) => [l.id, l])), [løype.ledd])
  const kode = (postId: string | undefined) => {
    const c = postId ? perId.get(postId) : undefined
    return c?.kind === 'start' ? 'Start' : c?.kind === 'finish' ? 'Mål' : (c?.code ?? '?')
  }
  const aktiveLedd = useMemo(() => new Set(aktiv?.leddIder ?? []), [aktiv])
  /** Leddet som dras, og plassen det havner på når det slippes. */
  const [drar, setDrar] = useState<string | null>(null)
  const [slipp, setSlipp] = useState<Innsettingspunkt | null>(null)
  const slippDrag = () => {
    setDrar(null)
    setSlipp(null)
  }
  /** Bredden på lista, som avgjør om greinene får stå ved siden av hverandre. */
  const rot = useRef<HTMLDivElement>(null)
  const [bredde, setBredde] = useState(0)
  useLayoutEffect(() => {
    const el = rot.current
    if (!el) return
    const mål = () => setBredde(el.clientWidth)
    mål()
    if (typeof ResizeObserver === 'undefined') return
    const obs = new ResizeObserver(mål)
    obs.observe(el)
    return () => obs.disconnect()
  }, [])
  /** Plassen nærmest pekeren, så man ikke må treffe den smale plassen mellom radene. */
  const nærmestePlass = ({ target, currentTarget, clientX: x, clientY: y }: DragEvent<HTMLElement>): Innsettingspunkt | null => {
    let best: Innsettingspunkt | null = null
    let avstand = Infinity
    // Peker man i en grein, er det plassene i den som gjelder, også under den siste posten i en kort spalte.
    const flate = (target as Element).closest('.gaffelgrein') ?? currentTarget
    for (const el of flate.querySelectorAll<HTMLElement>('.treplass[data-ledd]')) {
      const r = el.getBoundingClientRect()
      const d = Math.hypot(Math.max(r.left - x, 0, x - r.right), y - (r.top + r.bottom) / 2)
      if (d >= avstand) continue
      avstand = d
      best = { slag: el.dataset.slag as Innsettingspunkt['slag'], ledd: el.dataset.ledd! }
    }
    return best
  }

  /** En plass mellom radene. `fast` er teksten som alltid står der (sist i en grein, en tom grein). */
  const plass = (p: Innsettingspunkt, hvor: string, rom: Radplass, fast?: string) => {
    const her = sammePunkt(punkt, p) && drar === null
    const slippes = drar !== null && sammePunkt(slipp, p)
    return (
      <button
        key={`p-${p.slag}-${p.ledd}`}
        type="button"
        data-slag={p.slag}
        data-ledd={p.ledd}
        className={`treplass${her ? ' her' : ''}${her && setter ? ' setter' : ''}${slippes ? ' her setter' : ''}${fast ? ' fast' : ''}`}
        onClick={() => onSettInnHer(p)}
        title={her ? `Neste post du setter ut, kommer ${hvor}` : `Sett ut neste post ${hvor}`}
      >
        <span className="treplass-merke" aria-hidden="true">
          {her || slippes ? <ArrowRight /> : <Plus />}
        </span>
        <span className="treplass-tekst">
          {slippes
            ? rom === 'smal'
              ? 'Slipp'
              : `Slipp ${kode(perLedd.get(drar!)?.postId)} her`
            : her
              ? { hel: 'Neste post kommer her', spalte: 'Neste post her', smal: 'Neste' }[rom]
              : (fast ?? { hel: 'Sett inn post her', spalte: 'Sett inn her', smal: 'Post' }[rom])}
        </span>
      </button>
    )
  }

  const rad = (ledd: Extract<Strukturledd, { slag: 'post' }>, rom: Radplass) => {
    const c = perId.get(ledd.postId)
    if (!c) return null
    const vanlig = c.kind === 'normal'
    const node = perLedd.get(ledd.leddId)
    const flyttbar = kanFlyttes(utkast.event, løype, ledd.leddId)
    const navn = vanlig ? `post ${c.code ?? ''}` : KIND_LABEL[c.kind].toLowerCase()
    const SpesialIkon =
      c.kind === 'start'
        ? IkonStart
        : c.kind === 'finish'
          ? IkonMål
          : c.kind === 'map-issue'
            ? IkonKartutdeling
            : c.kind === 'map-exchange'
              ? IkonKartbytte
              : c.kind === 'crossing-point'
                ? IkonKryssing
                : null
    const beskrivelse = beskrivPost(utkast.event, c) || 'Uten beskrivelse'
    return (
      <div
        key={`r-${ledd.leddId}`}
        className={`postrad${vanlig ? '' : ' spesial'}${rom === 'hel' ? '' : ` i-${rom}`}${drar === ledd.leddId ? ' dras' : ''}`}
        data-ledd={ledd.leddId}
        aria-current={c.id === valgtId}
        draggable={flyttbar}
        onDragStart={(e) => {
          if (!flyttbar) return
          setDrar(ledd.leddId)
          e.dataTransfer.effectAllowed = 'move'
          e.dataTransfer.setData('text/plain', ledd.leddId)
        }}
        onDragEnd={slippDrag}
      >
        <button
          className="postrad-knapp"
          onClick={() => onVelg(c.id, ledd.leddId)}
          title={rom === 'hel' ? undefined : `${vanlig ? (c.code ?? 'uten kode') : KIND_LABEL[c.kind]}: ${beskrivelse}`}
        >
          <span
            className={`postrad-merke${vanlig ? '' : ' spesial'}`}
            aria-hidden="true"
            title={(numre.get(c.id)?.length ?? 0) > 2 ? `Nummer ${numre.get(c.id)!.join('/')} i variantene` : undefined}
          >
            {SpesialIkon ? <SpesialIkon aria-hidden="true" /> : nummerIListe(numre.get(c.id)) || '·'}
          </span>
          <span className="postrad-info">
            <span className="postrad-tittel">
              <strong>{vanlig ? (c.code ?? 'uten kode') : KIND_LABEL[c.kind]}</strong>
              {node?.kartbytte && <Byttelapp bytte={node} kort={rom === 'smal'} />}
            </span>
            {c.kind !== 'start' && rom !== 'smal' && <span className="postrad-besk">{beskrivelse}</span>}
          </span>
        </button>
        {node && !node.gafling && (
          <div className="postrad-hoyre">
            {flyttbar && rom === 'hel' && (
              <span
                className="postrad-grep"
                aria-hidden="true"
                title="Dra for å flytte posten: fram og tilbake, eller inn i en grein"
              >
                <GripVertical />
              </span>
            )}
            <div className="postrad-handlinger">
              {(vanlig || c.kind === 'start') && node.neste && rom !== 'smal' && (
                <button
                  onClick={() => gjør(lagGaflingFraLedd(utkast, løype.id, ledd.leddId, 'gafling', 2))}
                  aria-label={`Gafling fra ${navn}`}
                  title={`Gafling fra ${vanlig ? (c.code ?? 'posten') : 'starten'}: to greiner som møtes på neste post. Sommerfugl og diamant finner du i panelet for posten.`}
                >
                  <GitFork aria-hidden="true" />
                </button>
              )}
              <button
                onClick={() => gjør(taUtLedd(utkast, løype.id, ledd.leddId))}
                aria-label={`Ta ${navn} ut av løypa her`}
                title="Ta ut av løypa på denne plassen — posten blir stående i kartet"
                className="ta-ut"
              >
                {rom === 'smal' ? <X aria-hidden="true" /> : 'Ta ut'}
              </button>
            </div>
          </div>
        )}
      </div>
    )
  }

  const tegn = (
    ledd: Strukturledd[],
    grein: { bokstav: string; ord: string } | null,
    bredde: number,
  ): ReactNode[] => {
    const rom = radplass(bredde)
    const ut: ReactNode[] = []
    ledd.forEach((l, i) => {
      const sist = i === ledd.length - 1
      const fast =
        grein && sist ? (rom === 'smal' ? 'Post' : `Post i ${grein.ord} ${grein.bokstav}`) : undefined
      const iGreina = grein ? `i ${grein.ord} ${grein.bokstav}` : 'felles for alle variantene'
      if (l.slag === 'post') {
        ut.push(rad(l, rom))
        if (perId.get(l.postId)?.kind === 'finish') return
        // Etter posten en gafling går fra, står plassene i greinene.
        const neste = ledd[i + 1]
        if (neste?.slag === 'gafling' && neste.fraLedd === l.leddId) return
        ut.push(plass({ slag: 'etter', ledd: l.leddId }, `etter ${kode(l.postId)}, ${iGreina}`, rom, fast))
        return
      }
      const fra = kode(perLedd.get(l.fraLedd)?.postId)
      const til = kode(perLedd.get(l.sluttLedd)?.postId)
      const sløyfe = l.type === 'sløyfe'
      const ord = sløyfe ? 'sløyfe' : 'grein'
      const oppsett = greinoppsett(l, bredde)
      // Navnet og de to knappene i hodet trenger mer plass enn en rad.
      const hel = bredde === 0 || bredde >= (sløyfe ? 290 : 250)
      ut.push(
        <div key={`g-${l.fraLedd}`} className={`gaffel${oppsett.spalter ? ' spalter' : ''}`}>
          <div className="gaffel-hode">
            <GitFork aria-hidden="true" />
            <span className="gaffel-navn" title={sløyfe ? `Sommerfugl på ${fra}` : `Gafling fra ${fra}`}>
              {hel ? (sløyfe ? `Sommerfugl på ${fra}` : `Gafling fra ${fra}`) : `${sløyfe ? 'Rundt' : 'Fra'} ${fra}`}
            </span>
            {l.greiner.length < 4 && (
              <button
                className="liten"
                onClick={() => gjør(leggTilGrein(utkast, løype.id, l.fraLedd))}
                aria-label={hel ? undefined : `+ ${sløyfe ? 'Sløyfe' : 'Grein'}`}
                title={`Legg til en ${ord} (opptil fire)`}
              >
                {hel ? `+ ${sløyfe ? 'Sløyfe' : 'Grein'}` : <Plus aria-hidden="true" />}
              </button>
            )}
            <button
              className="liten fare"
              onClick={() => {
                gjør(fjernGafling(utkast, løype.id, l.fraLedd))
                onVelgVariant(null)
              }}
              aria-label={hel ? undefined : 'Fjern'}
              title={`Fjern ${sløyfe ? 'sommerfuglen' : 'gaflingen'}: bare ${ord} ${l.greiner[0]?.bokstav ?? 'A'} blir stående`}
            >
              {hel ? 'Fjern' : <X aria-hidden="true" />}
            </button>
          </div>
          <div
            className="gaffel-greiner"
            // Bredden på spaltene følger hvor mange greiner som står inni hver.
            style={oppsett.spalter ? { gridTemplateColumns: oppsett.bredder.map((b) => `minmax(0, ${b}fr)`).join(' ') } : undefined}
          >
            {l.greiner.map((g, gi) => {
              const utenfor = aktiveLedd.size > 0 && !aktiveLedd.has(g.hode)
              const navn = { bokstav: g.bokstav, ord }
              const først: Innsettingspunkt = { slag: 'etter', ledd: g.hode }
              const greinbredde = oppsett.bredder[gi]!
              const greinrom = radplass(greinbredde)
              const vei = [fra, ...g.innhold.flatMap((x) => (x.slag === 'post' ? [kode(x.postId)] : [])), sløyfe ? fra : til].join(' – ')
              return (
                <div
                  key={g.hode}
                  role="group"
                  aria-label={`${sløyfe ? 'Sløyfe' : 'Grein'} ${g.bokstav}: ${vei}`}
                  className={`gaffelgrein grein-${gi % 4}${utenfor ? ' utenfor' : ''}`}
                >
                  <div className="gaffelgrein-hode" title={oppsett.spalter ? vei : undefined}>
                    <span className="gaffelgrein-bokstav">{g.bokstav}</span>
                    {greinrom !== 'smal' && (
                      <span className="gaffelgrein-navn">
                        {sløyfe ? 'Sløyfe' : 'Grein'} {g.bokstav}
                      </span>
                    )}
                    {!oppsett.spalter && <span className="gaffelgrein-vei">{vei}</span>}
                  </div>
                  <div className="gaffelgrein-poster">
                    {g.innhold.length === 0
                      ? plass(
                          først,
                          `i ${ord} ${g.bokstav}`,
                          greinrom,
                          { hel: 'Tom — sett ut poster her', spalte: 'Tom — sett ut her', smal: 'Tom' }[greinrom],
                        )
                      : [plass(først, `først i ${ord} ${g.bokstav}`, greinrom), ...tegn(g.innhold, navn, greinbredde)]}
                  </div>
                </div>
              )
            })}
          </div>
          <div className="gaffel-fot">
            {sløyfe
              ? hel
                ? `Videre fra ${fra} når sløyfene er løpt`
                : `Videre fra ${fra}`
              : hel
                ? `Greinene møtes på ${til}`
                : `Møtes på ${til}`}
          </div>
        </div>,
      )
      ut.push(
        plass(
          sløyfe ? { slag: 'etter', ledd: l.fraLedd } : { slag: 'etterGafling', ledd: l.fraLedd },
          `etter ${sløyfe ? 'sommerfuglen' : 'gaflingen'}, ${iGreina}`,
          rom,
          fast,
        ),
      )
    })
    return ut
  }

  return (
    <div
      ref={rot}
      className={`postliste struktur${drar ? ' drar' : ''}`}
      data-omvisning="gaffeltre"
      onDragOver={(e) => {
        if (drar === null) return
        e.preventDefault()
        e.dataTransfer.dropEffect = 'move'
        const p = nærmestePlass(e)
        if (!sammePunkt(p, slipp)) setSlipp(p)
      }}
      onDrop={(e) => {
        if (drar === null) return
        e.preventDefault()
        const p = nærmestePlass(e)
        if (p) gjør(flyttLeddTil(utkast, løype.id, drar, p))
        slippDrag()
      }}
    >
      {tegn(struktur, null, bredde)}
    </div>
  )
}

/**
 * Delene av løypa som knapper på rad i hodet over postlista: dragene i en
 * intervalløype, eller delene mellom kartbyttene. Et trykk viser bare den
 * delen i kartet, og et trykk til hele løypa igjen.
 */
function Delrad({
  navn,
  beskrivelse,
  deler,
  valgt,
  onVelg,
  knapp,
}: {
  /** «Drag» eller «Del», foran nummeret. */
  navn: string
  beskrivelse: string
  /** Lengden er i km, uten enheten: den står én gang, bak den siste. */
  deler: { lengde: string; mer?: string; ikon?: ReactNode }[]
  valgt: number | null
  /** Uten: delene kan ikke vises hver for seg. */
  onVelg?: (del: number | null) => void
  /** Står sist på raden. */
  knapp?: ReactNode
}) {
  return (
    <div className="delrad">
      <span className="delrad-navn" aria-hidden="true">
        {navn}
      </span>
      <ol aria-label={beskrivelse}>
        {deler.map((d, i) => {
          const hele = [`${navn} ${i + 1}: ${d.lengde} km`, d.mer].filter(Boolean).join(', ')
          const innhold = (
            <>
              <strong>{i + 1}</strong>
              <span className="delrad-lengde">{d.lengde}</span>
              {d.ikon}
            </>
          )
          return (
            <li key={i}>
              {onVelg ? (
                <button
                  type="button"
                  aria-pressed={valgt === i}
                  aria-label={hele}
                  title={`${hele}. ${valgt === i ? 'Trykk for å vise hele løypa igjen' : `Trykk for å vise bare ${navn.toLowerCase()} ${i + 1} i kartet`}`}
                  onClick={() => onVelg(valgt === i ? null : i)}
                >
                  {innhold}
                </button>
              ) : (
                <div title={hele}>{innhold}</div>
              )}
            </li>
          )
        })}
      </ol>
      <span className="delrad-navn" aria-hidden="true">
        km
      </span>
      {knapp}
    </div>
  )
}

/**
 * Dragene i en intervalløype med lengden på hvert, så de kan gjøres passe
 * lange mens løypa legges. Vises alle variantene i en gaflet løype, står
 * spennet mellom dem. Et trykk på et drag viser bare det i kartet.
 */
export function Dragliste({
  løype,
  variant,
  event,
  del,
  knapp,
}: {
  løype: EventData['courses'][number]
  variant: string | null
  event: EventData
  /** Draget som vises, eller `null` når dragene ikke kan vises hver for seg. */
  del: { valgt: number | null; onVelg: (del: number | null) => void } | null
  /** «Intervaller …», sist på raden; alene når løypa ikke har drag ennå. */
  knapp?: ReactNode
}) {
  const drag = useMemo(() => dragoversikt(event, løype, variant), [event, løype, variant])
  if (drag.length === 0) return <>{knapp}</>
  const kode = (id: string) => {
    const c = event.controls.find((k) => k.id === id)
    return c?.kind === 'start' ? 'Start' : c?.kind === 'finish' ? 'Mål' : (c?.code ?? '?')
  }
  return (
    <Delrad
      navn="Drag"
      beskrivelse="Lengden på dragene"
      deler={drag.map((d) => ({
        lengde: draglengde(d).replace(/ km$/, ''),
        mer: `${d.fra.map(kode).join('/')} – ${d.til.map(kode).join('/')}, ${dragposter(d)} ${d.poster.maks === 1 ? 'post' : 'poster'}`,
      }))}
      valgt={del?.valgt ?? null}
      onVelg={del?.onVelg}
      knapp={knapp}
    />
  )
}

/**
 * Variantene i en nedtrekksliste. Lista kan ha flere hundre, og løypeleggeren
 * tegnes på nytt for hver bevegelse med musa: valgene står til variantene endres.
 */
export const Variantvalg = memo(function Variantvalg({ varianter }: { varianter: ReturnType<typeof alleVarianter> }) {
  return varianter.map((v) => (
    <option key={v.kode} value={v.kode}>
      Variant {v.kode} ({(v.lengdeM / 1000).toFixed(2)} km)
    </option>
  ))
})

/**
 * Postene i løypa, med et hode som står fast over dem: navnet, lengden,
 * visningen og dragene. Det som settes sjelden — type, klasser, stigning,
 * nummerering, målestokk og taket på varianter — ligger bak «Innstillinger»,
 * så lista begynner øverst i spalta. En tom løype åpner med dem framme.
 */
export function Løypeskjema({
  løype,
  variant,
  varianter,
  onVelgVariant,
  onTsjekkisk,
  onIntervaller,
  onVelgLøype,
  plan,
  onKlasser,
  del,
  deler,
  onVelgDel,
  poster,
  standardSkala,
  valgtId,
  utkast,
  gjør,
  onVelg,
  numre,
  innsettingspunkt,
  setter,
  onLeggIGrein,
  onDupliser,
  onSlett,
  onGåTilLayout,
  veimotor,
  sprint,
  onVeivalg,
  veivalgspanel,
  onVeivalgspanel,
  veivalgsliste,
  visVeivalg,
  onVisVeivalg,
  visLovlig,
  onVisLovlig,
  onStrekk,
}: {
  løype: EventData['courses'][number]
  variant: string | null
  varianter: ReturnType<typeof alleVarianter>
  onVelgVariant: (v: string | null) => void
  /** Åpner tsjekkisk stafett med løypa som grunnløype. */
  onTsjekkisk: () => void
  /** Åpner dialogen der løypa deles i drag på det samme kartet. */
  onIntervaller: () => void
  onVelgLøype: (id: string) => void
  plan?: Klasseplan | null
  onKlasser: () => void
  del: number | null
  deler: ReturnType<typeof løypedeler>
  onVelgDel: (del: number | null) => void
  poster: Control[]
  standardSkala: number
  valgtId: string | null
  utkast: Løypeutkast
  gjør: (u: Løypeutkast) => void
  /** `leddId` følger med fra treet i en gaflet løype: raden er en bestemt plass. */
  onVelg: (id: string, leddId?: string) => void
  /** Postnumrene slik de står på kartet nå, for treet i en gaflet løype. */
  numre: ReadonlyMap<string, readonly number[]>
  /** Der neste post går inn i en gaflet løype, og om et verktøy som setter poster, er valgt. */
  innsettingspunkt: Innsettingspunkt | null
  setter: boolean
  /** Peker ut plassen neste post skal inn på, og velger postverktøyet. */
  onLeggIGrein: (punkt: Innsettingspunkt) => void
  onDupliser: () => void
  onSlett: () => void
  onGåTilLayout?: () => void
  /** Korteste lovlige vei og stigningen, se `useVeivalg`. */
  veimotor: Veivalgsmotor
  /** Kartet er et sprintkart. */
  sprint: boolean
  /** Åpner verktøyet «Veivalg» i kartet. */
  onVeivalg: () => void
  /** «Veivalg» står framme i stedet for postene, og åpnes eller lukkes. */
  veivalgspanel: boolean
  onVeivalgspanel: (på: boolean) => void
  veivalgsliste: ReactNode
  visVeivalg: boolean
  onVisVeivalg: (på: boolean) => void
  visLovlig: boolean
  onVisLovlig: (på: boolean) => void
  onStrekk: (fraId: string, tilId: string) => void
}) {
  const navnetErTatt = (navn: string) =>
    ledigLøypenavn(utkast.event, navn.trim(), løype.id) !== navn.trim()
  const [navnefeil, setNavnefeil] = useState(false)
  const [valgtVisning, setVisning] = useState<'liste' | 'ark'>('liste')
  const medVeivalg = !erPoengløype(løype)
  const visning = veivalgspanel && medVeivalg ? 'veivalg' : valgtVisning
  const visPostene = (v: 'liste' | 'ark') => {
    setVisning(v)
    if (veivalgspanel) onVeivalgspanel(false)
  }
  const [drarIndeks, setDrarIndeks] = useState<number | null>(null)
  const [slippIndeks, setSlippIndeks] = useState<number | null>(null)
  // Fast referanse, så IOF-arket ikke tegnes på nytt for hver bevegelse i et drag.
  const sisteOnVelg = useRef(onVelg)
  sisteOnVelg.current = onVelg
  const velgFraArket = useCallback((id: string) => sisteOnVelg.current(id), [])
  const erGaflet = varianter.length > 0
  const antall = useMemo(() => variantantall(løype), [løype])
  const erPoeng = erPoengløype(løype)
  const type = løypetypeFor(løype)
  const vis = løypevalgFor(løype)
  const ikkeVanlig = hvorforIkkeVanlig(løype)
  const typehjelp = LØYPETYPER.find((t) => t.verdi === type)?.hjelp
  const grunnløype = grunnløypeFor(utkast.event, løype.id)
  const tsjekkiskUtdatert = useMemo(
    () => Boolean(løype.tsjekkisk) && erUtdatert(utkast, løype.id),
    [utkast, løype.tsjekkisk, løype.id],
  )
  const stil = effektivNummereringsstil(løype)
  const viserSekvens = stilBrukerSekvens(stil)
  const totalPoeng = erPoeng
    ? poengsum(løype, new Map(utkast.event.controls.map((c) => [c.id, c])))
    : 0
  const aktivVariantInfo = variant ? varianter.find((v) => v.kode === variant) : null
  const planrad = useMemo(() => {
    if (!plan || plan.courses.length === 0) return undefined
    const i = utkast.event.courses.findIndex((c) => c.id === løype.id)
    return planMotLøypene(plan, utkast.event.courses).rader.find((r) => r.fil === i) ?? null
  }, [plan, utkast.event.courses, løype.id])
  /** Løypa står ikke i klasseplanen, eller har andre klasser der: merkes på «Innstillinger». */
  const planavvik = planrad === null || planrad?.status === 'ulik'
  /** Lengden måles langs lovlig vei, og noe av den må løypeleggeren se på. */
  const lengdeavvik = veimotor.trengerSvar
  /** Dragene kan vises hver for seg. Med alle variantene i en gaflet løype kan de ikke det. */
  const delerErDrag = deler.length > 1 && Boolean(deler[0]!.drag)
  const medDrag = harDrag(løype)
  const antallVanlige = poster.filter((c) => c.kind === 'normal').length
  /** Uten vanlige poster. En ny løype får starten og målet i arrangementet med en gang. */
  const tom = antallVanlige === 0
  const [visInnstillinger, setVisInnstillinger] = useState(tom)
  const innstillingerId = useId()
  const innstillinger = useRef<HTMLDivElement>(null)
  const varTom = useRef(tom)
  useEffect(() => {
    // Den første posten er satt: nå er det lista som trenger plassen. Et felt
    // som skrives i, forlates først, så det som står der, blir lagret.
    if (varTom.current && !tom) {
      const felt = document.activeElement
      if (felt instanceof HTMLElement && innstillinger.current?.contains(felt)) felt.blur()
      setVisInnstillinger(false)
    }
    varTom.current = tom
  }, [tom])
  const kartbyttePerPlass = new Map(
    (aktivVariantInfo?.kartbytter ?? løype.kartbytter ?? []).map((k) => [k.plass, k]),
  )
  const aktivDelInfo = del !== null ? (deler[del] ?? null) : null
  const målestokker = [
    ...new Set([
      ...VANLIGE_MALESTOKKER,
      utkast.event.mapScale,
      ...(løype.utskrift?.målestokk ? [løype.utskrift.målestokk] : []),
    ]),
  ].sort((a, b) => b - a)
  /** Strekkene målt slik løypa måles, så de summerer til lengden. */
  const strekkmålt = strekkmål(utkast.event, løype)
  let nr = førsteNummer(løype) - 1
  return (
    <>
      <div className="løypehode">
        <div className="løypehode-linje">
          <h2 className="løypehode-navn" title={løype.name}>
            {løype.name}
          </h2>
          <button
            type="button"
            className="liten løypehode-innstillinger"
            aria-expanded={visInnstillinger}
            aria-controls={innstillingerId}
            data-omvisning="løypeinnstillinger"
            title={
              planavvik
                ? 'Klassene stemmer ikke med klasseplanen fra arrangørsystemet. Navn, løypetype, klasser, lengde og stigning, nummerering og målestokk'
                : lengdeavvik
                  ? 'Lengden må måles på nytt. Navn, løypetype, klasser, lengde og stigning, nummerering og målestokk'
                  : 'Navn, løypetype, klasser, lengde og stigning, nummerering og målestokk'
            }
            onClick={() => setVisInnstillinger(!visInnstillinger)}
          >
            <SlidersHorizontal aria-hidden="true" />
            Innstillinger
            {(planavvik || lengdeavvik) && !visInnstillinger && (
              <span
                className="løypehode-prikk"
                role="img"
                aria-label={planavvik ? 'Stemmer ikke med klasseplanen' : 'Lengden må måles på nytt'}
              />
            )}
          </button>
        </div>
        <div className="løypehode-linje">
          <span className="løypehode-tall">
            {[
              erPoeng
                ? totalPoeng > 0
                  ? `${totalPoeng} poeng`
                  : 'Poengløype'
                : `${((aktivVariantInfo?.lengdeM ?? løype.lengthM) / 1000).toFixed(2).replace('.', ',')} km`,
              `${antallVanlige} ${antallVanlige === 1 ? 'post' : 'poster'}`,
              ...(erGaflet ? [variant ? `variant ${variant}` : `${varianter.length} varianter`] : []),
              ...(klyperI(løype).length > 0 ? [`${klyperI(løype).length} med klyper`] : []),
            ].join(' · ')}
          </span>
          <div className="veksler" role="tablist" aria-label="Visning av løypa">
            <button role="tab" aria-selected={visning === 'liste'} onClick={() => visPostene('liste')}>
              Liste
            </button>
            <button role="tab" aria-selected={visning === 'ark'} onClick={() => visPostene('ark')}>
              IOF-ark
            </button>
            {medVeivalg && (
              <button
                role="tab"
                aria-selected={visning === 'veivalg'}
                onClick={() => onVeivalgspanel(true)}
                title="Veivalgene på hvert strekk, med lengde og stigning (R)"
                data-omvisning="veivalgsfane"
              >
                Veivalg
              </button>
            )}
          </div>
        </div>
        <Dragliste
          løype={løype}
          variant={variant}
          event={utkast.event}
          del={delerErDrag ? { valgt: del, onVelg: onVelgDel } : null}
          knapp={
            vis.drag && !erPoeng && !grunnløype ? (
              <button
                type="button"
                className={`liten${medDrag ? ' delrad-endre' : ''}`}
                onClick={onIntervaller}
                disabled={poster.length <= 2}
                aria-label={medDrag ? 'Intervaller …' : undefined}
                title={
                  poster.length <= 2
                    ? 'Sett ut postene først'
                    : medDrag
                      ? 'Intervaller …: endre hvor dragene slutter og begynner'
                      : 'Velg postene der et drag slutter og det neste begynner'
                }
                data-omvisning="intervaller"
              >
                {medDrag ? <Pencil aria-hidden="true" /> : 'Intervaller …'}
              </button>
            ) : undefined
          }
        />
        {deler.length > 1 && !delerErDrag && (
          <Delrad
            navn="Del"
            beskrivelse="Delene av løypa mellom kartbyttene"
            deler={deler.map((d) => ({
              lengde: (d.lengdeM / 1000).toFixed(2).replace('.', ','),
              ...(d.slutterMedKartbytte?.vending
                ? { mer: 'kartvending etterpå', ikon: <RotateCw className="i-tekst" aria-hidden="true" /> }
                : {}),
            }))}
            valgt={del}
            onVelg={onVelgDel}
          />
        )}
      </div>

      {aktivDelInfo && !aktivDelInfo.drag && aktivDelInfo.del < deler.length - 1 && (
        <label className="løypelegger-kryss">
          <input
            type="checkbox"
            checked={aktivDelInfo.visMål}
            onChange={(e) =>
              gjør(settDelValg(utkast, løype.id, aktivDelInfo.del, { visMål: e.target.checked }))
            }
          />
          Vis målpost på Del {aktivDelInfo.del + 1}
        </label>
      )}

      <div id={innstillingerId} ref={innstillinger} className="løypeinnstillinger" hidden={!visInnstillinger}>
        {visInnstillinger && (
          <>
            <div className="felt">
              <label htmlFor="løypenavn">Navn</label>
              <input
                id="løypenavn"
                // Verdien i nøkkelen lar feltet følge angre, som i postpanelet.
                key={løype.name}
                type="text"
                autoComplete="off"
                defaultValue={løype.name}
                aria-invalid={navnefeil}
                aria-describedby={navnefeil ? 'løypenavn-feil' : undefined}
                onChange={(e) => setNavnefeil(navnetErTatt(e.target.value))}
                onBlur={(e) => {
                  if (e.target.value.trim() && e.target.value.trim() !== løype.name) {
                    gjør(endreLøype(utkast, løype.id, { name: e.target.value }))
                  }
                }}
              />
              {navnefeil && (
                <p className="hjelp" id="løypenavn-feil">
                  En annen løype heter det samme. Tidtaking og eksport kjenner løypene
                  på navnet, så gi dem hvert sitt.
                </p>
              )}
            </div>
            <div className="felt" data-omvisning="løypetype">
              <label htmlFor="løypetype">Løypetype</label>
              <select
                id="løypetype"
                value={type}
                onChange={(e) => gjør(settLøypetype(utkast, løype.id, e.target.value as Løypetypevalg))}
              >
                {LØYPETYPER.map((t) => (
                  <option key={t.verdi} value={t.verdi} disabled={t.verdi === 'vanlig' && ikkeVanlig !== null}>
                    {t.navn}
                  </option>
                ))}
              </select>
              {typehjelp && <p className="hjelp">{typehjelp}</p>}
              {ikkeVanlig && (
                <p className="hjelp">Løypa har {ikkeVanlig}. Ta det bort før du velger «Vanlig løype».</p>
              )}
              <label className="løypelegger-kryss">
                <input
                  type="checkbox"
                  checked={vis.kartbytte}
                  disabled={harKartbytte(løype)}
                  onChange={(e) => gjør(settMedKartbytte(utkast, løype.id, e.target.checked))}
                />
                Kartbytte eller kartvending underveis
              </label>
              {vis.kartbytte && !harKartbytte(løype) && (
                <p className="hjelp">
                  Trykk i postlista på posten der kartet byttes, og velg «Kartbytte» eller «Kartvending»
                  ved «Ved posten» i panelet for den.
                </p>
              )}
            </div>
            <div className="felt">
              <label htmlFor="løypeklasser">Klasser</label>
              <input
                id="løypeklasser"
                key={løype.undertittel ?? ''}
                type="text"
                autoComplete="off"
                placeholder="H 17-20, D 21"
                defaultValue={løype.undertittel ?? ''}
                onBlur={(e) => {
                  if (e.target.value.trim() !== (løype.undertittel ?? '')) {
                    gjør(endreLøype(utkast, løype.id, { undertittel: e.target.value }))
                  }
                }}
              />
              {/* Klasseplanen fra arrangørsystemet, når arrangementet er koblet dit. */}
              {planrad === null && (
                <p className="hjelp">
                  Løypa står ikke i klasseplanen fra arrangørsystemet.{' '}
                  <button type="button" className="lenkeknapp" onClick={onKlasser}>
                    Se planen
                  </button>
                </p>
              )}
              {planrad?.status === 'stemmer' && (
                <p className="hjelp">
                  <span aria-hidden="true">✓ </span>Stemmer med klasseplanen
                  {planrad.plan.name !== løype.name ? ` («${planrad.plan.name}»)` : ''}.
                </p>
              )}
              {planrad?.status === 'ulik' && (
                <p className="hjelp">
                  Klasseplanen har <strong>{planrad.plan.classes.join(', ') || 'ingen klasser'}</strong>
                  {planrad.plan.name !== løype.name ? ` på «${planrad.plan.name}»` : ''}.{' '}
                  <button
                    type="button"
                    className="liten"
                    onClick={() => gjør(settKlasser(utkast, løype.id, planrad.plan.classes))}
                  >
                    Bruk dem
                  </button>
                </p>
              )}
            </div>
            {!erPoeng && (
              <LengdeOgStigning
                løype={løype}
                utkast={utkast}
                gjør={gjør}
                motor={veimotor}
                sprint={sprint}
                onVeivalg={onVeivalg}
                visVeivalg={visVeivalg}
                onVisVeivalg={onVisVeivalg}
                visLovlig={visLovlig}
                onVisLovlig={onVisLovlig}
                onStrekk={onStrekk}
              />
            )}
            <div className="løypelegger-tall">
              <div className="felt">
                <label htmlFor="løypenummerering">Nummerering på kart</label>
                <select
                  id="løypenummerering"
                  value={stil}
                  onChange={(e) =>
                    gjør(
                      endreLøype(utkast, løype.id, {
                        nummereringsstil: e.target.value as typeof stil,
                      }),
                    )
                  }
                >
                  {NUMMERERINGSSTIL_VALG.filter((v) => erPoeng || !v.kunPoeng).map((v) => (
                    <option key={v.verdi} value={v.verdi}>
                      {v.navn} ({v.eksempel})
                    </option>
                  ))}
                </select>
              </div>
              {viserSekvens && (
                <div className="felt">
                  <label htmlFor="løypeforstenr">Første postnummer</label>
                  <input
                    id="løypeforstenr"
                    key={løype.førstePostnummer ?? 1}
                    type="number"
                    min={1}
                    max={999}
                    inputMode="numeric"
                    defaultValue={førsteNummer(løype)}
                    onBlur={(e) => {
                      const n = Math.max(1, Math.floor(Number(e.target.value) || 1))
                      if (n !== førsteNummer(løype)) {
                        gjør(endreLøype(utkast, løype.id, { førstePostnummer: n }))
                      }
                    }}
                  />
                </div>
              )}
              {erPoeng && (
                <div className="felt">
                  <label htmlFor="løypepoengkolonne">Poengkolonne i ark</label>
                  <select
                    id="løypepoengkolonne"
                    value={løype.poengkolonne ?? (viserSekvens ? 'H' : 'A')}
                    onChange={(e) =>
                      gjør(
                        endreLøype(utkast, løype.id, {
                          poengkolonne: e.target.value as 'A' | 'B' | 'H',
                        }),
                      )
                    }
                  >
                    <option value="A">Kolonne A (venstre)</option>
                    <option value="B">Kolonne B (kode)</option>
                    <option value="H">Kolonne H (høyre)</option>
                  </select>
                </div>
              )}
              {erPoeng && (
                <div className="felt" data-omvisning="poeng-etter-kode">
                  <label htmlFor="poeng-etter-kode">Poeng etter koden</label>
                  <div className="knapperad">
                    <button
                      id="poeng-etter-kode"
                      type="button"
                      title="Tierssifferet i koden gir poengene: 31–39 gir 3 poeng, 41–49 gir 4"
                      onClick={() => gjør(settPoengEtterKode(utkast, løype.id, 1))}
                    >
                      31 → 3 p
                    </button>
                    <button
                      type="button"
                      title="Tierssifferet i koden gir poengene i tiere: 31–39 gir 30 poeng, 41–49 gir 40"
                      onClick={() => gjør(settPoengEtterKode(utkast, løype.id, 10))}
                    >
                      31 → 30 p
                    </button>
                  </div>
                  <p className="hjelp">
                    Hver post kan også få egne poeng under «Poeng i …» når den er valgt. Makstid og trekk
                    for å komme for sent settes når løpet lages i «Løp med klokka».
                  </p>
                </div>
              )}
            </div>
            <div className="løypelegger-tall">
              <div className="felt">
                <label htmlFor="løypemalestokk">Målestokk for denne løypa</label>
                <select
                  id="løypemalestokk"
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
                <label htmlFor="løypebeskrivelse">Postbeskrivelse</label>
                <select
                  id="løypebeskrivelse"
                  value={løype.beskrivelsesmodus ?? 'symboler'}
                  onChange={(e) =>
                    gjør(
                      endreLøype(utkast, løype.id, {
                        beskrivelsesmodus: e.target.value as Beskrivelsesmodus,
                      }),
                    )
                  }
                >
                  <option value="symboler">IOF-symboler</option>
                  <option value="tekst">Tekst</option>
                  <option value="begge">Symboler og tekst</option>
                </select>
              </div>
            </div>

            {onGåTilLayout && (
              <p className="hjelp">
                Den stiplede rammen viser arket i valgt målestokk.{' '}
                <button type="button" className="lenkeknapp" onClick={onGåTilLayout}>
                  Flytt arket og sett opp layout i Utskrift
                </button>
              </p>
            )}
            {erGaflet && (
              <div className="felt">
                <label>
                  Varianter ({varianter.length}
                  {antall.mulige > varianter.length ? ` av ${antall.mulige}${antall.flere ? '+' : ''}` : ''}
                  {løype.stafett?.lag ? ` · stafett ${løype.stafett.lag} lag` : ''})
                </label>
                <div className="maksvarianter">
                  <label htmlFor="maks-varianter">Høyst antall varianter</label>
                  <input
                    id="maks-varianter"
                    key={løype.maksVarianter ?? 'alle'}
                    type="number"
                    min={1}
                    max={512}
                    inputMode="numeric"
                    placeholder="Alle"
                    defaultValue={løype.maksVarianter ?? ''}
                    onBlur={(e) => {
                      const n = Number(e.target.value)
                      const ny = n >= 1 ? Math.min(512, Math.floor(n)) : undefined
                      if (ny === løype.maksVarianter) return
                      gjør(settMaksVarianter(utkast, løype.id, ny))
                      // Varianten som var valgt, er kanskje ikke med lenger.
                      onVelgVariant(null)
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') e.currentTarget.blur()
                    }}
                  />
                </div>
                {antall.mulige > varianter.length && (
                  <p className="hjelp">
                    Løypa kan gi {antall.mulige}
                    {antall.flere ? ' eller flere' : ''} varianter; {varianter.length} brukes, valgt så
                    greinene kommer med like ofte. Utskriften, stafettfordelingen og eksporten bruker bare dem.
                  </p>
                )}
              </div>
            )}
          </>
        )}
      </div>

      {grunnløype ? (
        <div className="felt">
          <label>Tsjekkisk stafett</label>
          <p className="hjelp">
            Laget av{' '}
            <button type="button" className="lenkeknapp" onClick={() => onVelgLøype(grunnløype.id)}>
              {grunnløype.name}
            </button>
            . Sett inn og ta ut poster der, og oppdater løypene; det du endrer på rekkefølgen her, blir
            skrevet over.
          </p>
        </div>
      ) : (
        vis.tsjekkisk && !erGaflet && (
          <div className="felt">
            <div className="knapperad">
              <button
                onClick={onTsjekkisk}
                disabled={poster.length <= 4}
                title={poster.length <= 4 ? 'Sett ut postene først' : undefined}
                data-omvisning="tsjekkisk"
              >
                Tsjekkisk stafett …
              </button>
            </div>
            {løype.tsjekkisk && (
              <p className="hjelp">
                {tsjekkiskUtdatert
                  ? 'Løypa er endret siden stafettløypene ble laget. Åpne «Tsjekkisk stafett …» og oppdater dem.'
                  : 'Grunnløypa i en tsjekkisk stafett: løypene løperne får, er laget av denne.'}
              </p>
            )}
          </div>
        )
      )}

      {visning === 'veivalg' ? (
        veivalgsliste
      ) : visning === 'ark' ? (
        <BeskrivelsesarkPanel
          løype={løype}
          variant={variant}
          del={del}
          valgtId={valgtId}
          utkast={utkast}
          gjør={gjør}
          onVelg={velgFraArket}
        />
      ) : (
        <>
          {poster.length === 0 ? (
            <p className="hjelp">
              Løypa er tom. Velg <IkonStart className="i-tekst" aria-label="startverktøyet" /> og
              trykk der starten er, så <IkonPost className="i-tekst" aria-label="postverktøyet" /> for
              hver post, og <IkonMål className="i-tekst" aria-label="målverktøyet" /> for målet til slutt.
            </p>
          ) : erGaflet ? (
            <Strukturliste
              løype={løype}
              aktiv={aktivVariantInfo ?? null}
              numre={numre}
              valgtId={valgtId}
              utkast={utkast}
              gjør={gjør}
              punkt={innsettingspunkt}
              setter={setter}
              onVelg={onVelg}
              onSettInnHer={onLeggIGrein}
              onVelgVariant={onVelgVariant}
            />
          ) : (
            <div className={`postliste${erPoeng ? ' poeng' : ''}`}>
              {poster.map((c, i) => {
                if (c.kind === 'normal') nr++
                const vanlig = c.kind === 'normal'
                const kanDras = vanlig && !erGaflet
                const bytte = kartbyttePerPlass.get(i)
                const SpesialIkon =
                  c.kind === 'start'
                    ? IkonStart
                    : c.kind === 'finish'
                      ? IkonMål
                      : c.kind === 'map-issue'
                        ? IkonKartutdeling
                        : c.kind === 'map-exchange'
                          ? IkonKartbytte
                          : c.kind === 'crossing-point'
                            ? IkonKryssing
                            : null
                const tegn = vanlig ? nr : SpesialIkon ? <SpesialIkon aria-hidden="true" /> : '·'
                const uthevetDel =
                  aktivDelInfo && (i < aktivDelInfo.fraIndeks || i > aktivDelInfo.tilIndeks)
                const forrige = i > 0 ? poster[i - 1] : null
                const strekkM =
                  !erPoeng && forrige && utkast.event.mapScale > 0
                    ? Math.round((strekkmålt(forrige, c) * utkast.event.mapScale) / 1000)
                    : null
                const slippKlasse =
                  drarIndeks !== null && slippIndeks === i && drarIndeks !== i
                    ? drarIndeks < i
                      ? ' slipp-under'
                      : ' slipp-over'
                    : ''
                return (
                  <div
                    key={`${c.id}-${i}`}
                    className={`postrad${vanlig ? '' : ' spesial'}${drarIndeks === i ? ' dras' : ''}${slippKlasse}`}
                    aria-current={c.id === valgtId}
                    style={uthevetDel ? { opacity: 0.45 } : undefined}
                    draggable={kanDras}
                    onDragStart={(e) => {
                      if (!kanDras) return
                      setDrarIndeks(i)
                      e.dataTransfer.effectAllowed = 'move'
                      e.dataTransfer.setData('text/plain', String(i))
                    }}
                    onDragOver={(e) => {
                      if (drarIndeks === null || !kanDras) return
                      e.preventDefault()
                      e.dataTransfer.dropEffect = 'move'
                      if (slippIndeks !== i) setSlippIndeks(i)
                    }}
                    onDrop={(e) => {
                      e.preventDefault()
                      if (drarIndeks !== null && kanDras && drarIndeks !== i) {
                        gjør(flyttTilPlass(utkast, løype.id, drarIndeks, i))
                      }
                      setDrarIndeks(null)
                      setSlippIndeks(null)
                    }}
                    onDragEnd={() => {
                      setDrarIndeks(null)
                      setSlippIndeks(null)
                    }}
                  >
                    {kanDras && (
                      <span
                        className="postrad-grep"
                        aria-hidden="true"
                        title="Dra for å flytte i rekkefølgen"
                      >
                        <GripVertical />
                      </span>
                    )}
                    <button className="postrad-knapp" onClick={() => onVelg(c.id)}>
                      <span className={`postrad-merke${vanlig ? '' : ' spesial'}`} aria-hidden="true">
                        {vanlig && erPoeng
                          ? poengForPost(løype, c.id)
                            ? `${poengForPost(løype, c.id)}p`
                            : '·'
                          : tegn}
                      </span>
                      <span className="postrad-info">
                        <span className="postrad-tittel">
                          <strong>{vanlig ? (c.code ?? 'uten kode') : KIND_LABEL[c.kind]}</strong>
                          {bytte && <Byttelapp bytte={bytte} />}
                        </span>
                        {c.kind !== 'start' && (
                          <span className="postrad-besk">
                            {beskrivPost(utkast.event, c) || 'Uten beskrivelse'}
                          </span>
                        )}
                      </span>
                    </button>
                    {vanlig && erPoeng && (
                      <input
                        key={`${løype.id}:${c.id}:${poengForPost(løype, c.id) ?? 0}`}
                        type="number"
                        min={0}
                        step={10}
                        inputMode="numeric"
                        placeholder="p"
                        aria-label={`Poeng for post ${c.code ?? nr}`}
                        title="Poeng for denne posten"
                        defaultValue={poengForPost(løype, c.id) ?? ''}
                        className="postrad-poeng"
                        onBlur={(e) => {
                          const p = Number(e.target.value)
                          gjør(settPostPoeng(utkast, løype.id, c.id, p > 0 ? p : undefined))
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') e.currentTarget.blur()
                        }}
                      />
                    )}
                    <div className="postrad-hoyre">
                      {strekkM !== null && (
                        <span className="postrad-strekk" title="Strekklengde fra forrige post">
                          {strekkM} m
                        </span>
                      )}
                      <div className="postrad-handlinger">
                        {vis.gafling && (vanlig || c.kind === 'start') && !erGaflet && i < poster.length - 1 && (
                          <button
                            onClick={() => {
                              gjør(lagGafling(utkast, løype.id, i, 'gafling', 2))
                              onVelgVariant(null)
                            }}
                            aria-label={`Gafling fra ${vanlig ? `post ${c.code ?? ''}` : 'starten'}`}
                            title={`Gafling fra ${vanlig ? (c.code ?? 'posten') : 'starten'}: to greiner som møtes på neste post. Sommerfugl og diamant finner du i panelet for posten.`}
                          >
                            <GitFork aria-hidden="true" />
                          </button>
                        )}
                        {vanlig && !erGaflet && (
                          <>
                            <button
                              onClick={() => gjør(flyttILøype(utkast, løype.id, i, -1))}
                              disabled={poster[i - 1]?.kind !== 'normal'}
                              aria-label={`Flytt post ${c.code ?? ''} tidligere i løypa`}
                              title="Tidligere"
                            >
                              <ArrowUp aria-hidden="true" />
                            </button>
                            <button
                              onClick={() => gjør(flyttILøype(utkast, løype.id, i, 1))}
                              disabled={poster[i + 1]?.kind !== 'normal'}
                              aria-label={`Flytt post ${c.code ?? ''} senere i løypa`}
                              title="Senere"
                            >
                              <ArrowDown aria-hidden="true" />
                            </button>
                          </>
                        )}
                        {(!erGaflet || variant !== null) && (
                          <button
                            onClick={() =>
                              gjør(
                                erGaflet && variant
                                  ? fjernFraVariant(utkast, løype.id, variant, i)
                                  : fjernFraLøype(utkast, løype.id, i),
                              )
                            }
                            aria-label={`Ta ${vanlig ? `post ${c.code ?? ''}` : KIND_LABEL[c.kind].toLowerCase()} ut av løypa`}
                            title="Ta ut av løypa — posten blir stående i kartet"
                            className="ta-ut"
                          >
                            Ta ut
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </>
      )}

      {klyperI(løype).length > 0 && (
        <>
          <h2 className="gruppe-tittel">Klype-O</h2>
          <ul className="greinliste">
            {klyperI(løype).map((k) => {
              const kode = (id: string) => utkast.event.controls.find((c) => c.id === id)?.code ?? '?'
              return (
                <li key={k.post}>
                  <span className="greinliste-poster">
                    Klyper på {kode(k.post)}
                    {k.antall ? ` (${k.antall})` : ''}, ekstrapost {kode(k.ekstra)}
                  </span>
                  <button onClick={() => onVelg(k.post)}>Vis {kode(k.post)}</button>
                  <button onClick={() => onVelg(k.ekstra)}>Vis {kode(k.ekstra)}</button>
                </li>
              )
            })}
          </ul>
        </>
      )}

      <p className="løypelegger-forkast">
        <button className="liten" onClick={onDupliser}>
          Dupliser løypa
        </button>
        <button className="liten fare" onClick={onSlett}>
          Slett løypa
        </button>
      </p>
    </>
  )
}

/** Lite panel i Layout når en post er valgt for å flytte postnummeret. */
export function Postnummerpanel({
  post,
  løype,
  utkast,
  gjør,
  onLukk,
}: {
  post: Control
  løype: EventData['courses'][number]
  utkast: Løypeutkast
  gjør: (u: Løypeutkast) => void
  onLukk: () => void
}) {
  const flyttet = Boolean(løype.nummerplass?.[post.id])
  return (
    <div className="panel løypelegger-panel">
      <div className="panel-topp">
        <span className="panel-kode">
          {post.kind === 'normal' ? `Post ${post.code ?? '–'}` : KIND_LABEL[post.kind]}
        </span>
        <span className="panel-rolle">Postnummer</span>
        <button className="panel-lukk" onClick={onLukk} aria-label="Lukk">
          <X aria-hidden="true" />
        </button>
      </div>
      <p className="hjelp">
        Dra i postnummeret i kartet (på telefon i «nummer»-knotten) for å flytte det. Selve posten endres i Løyper.
      </p>
      {flyttet && (
        <div className="knapperad løypelegger-postknapper">
          <button
            onClick={() => gjør(settNummerplass(utkast, løype.id, post.id, null))}
            title="Nummeret flyttes tilbake dit det finner plass selv"
          >
            Nummeret tilbake
          </button>
        </div>
      )}
    </div>
  )
}


export function Lagredialog({
  basis,
  event,
  ocad,
  nesteVersjon,
  onLagre,
  onLukk,
}: {
  basis: EventData
  event: EventData
  ocad: boolean
  nesteVersjon: number
  onLagre: (event: EventData, note: string, tilPurplePen?: boolean) => Promise<void>
  onLukk: () => void
}) {
  const [note, setNote] = useState(() => oppsummer(basis, event))
  const [jobber, setJobber] = useState(false)
  const [feil, setFeil] = useState<string | null>(null)
  const åSeOver = useMemo(() => merknader(event), [event])
  /** Om OCAD-fila kan ta imot utkastet. Kan den ikke, må løypene gjøres om. */
  const iOcad = useMemo(() => ocad && kanLagresIOcad(basis, event), [ocad, basis, event])
  const [gjørOm, setGjørOm] = useState(false)
  const tilPurplePen = ocad && (!iOcad || gjørOm)

  const lagre = async () => {
    setJobber(true)
    setFeil(null)
    try {
      await onLagre(event, note.trim(), tilPurplePen)
    } catch (err) {
      setFeil(err instanceof Error ? err.message : String(err))
      setJobber(false)
    }
  }

  return (
    <Dialog
      label="Lagre løypene som ny versjon"
      onClose={jobber ? undefined : onLukk}
      lukkPåEscape={false}
    >
      <h2>Lagre som versjon {nesteVersjon}</h2>
          {!ocad ? (
            <p>
              Løypene skrives inn i Purple Pen-fila, og versjonen tas i bruk for
              hele klubben. Utsnittet og plasseringen av postnumrene følger med, og
              kartene skrives ut fra Utskrift.
            </p>
          ) : iOcad ? (
            <>
              <p>
                Postene som er flyttet eller har fått ny kode eller beskrivelse,
                skrives inn i OCAD-fila, og versjonen tas i bruk for hele klubben.
              </p>
              <label className="løypelegger-kryss">
                <input
                  type="checkbox"
                  checked={gjørOm}
                  onChange={(e) => setGjørOm(e.target.checked)}
                />
                Gjør løypene om til Purple Pen-format (.ppen), så alt kan lagres
                senere også
              </label>
              {!gjørOm && <OriginalfilVarsel hva="løype" />}
            </>
          ) : (
            <p>
              Løypefila er fra OCAD, og utkastet har mer enn den kan ta imot. Løypene
              gjøres derfor om til Purple Pen-format (.ppen), appens eget, og
              versjonen tas i bruk for hele klubben. Feltarbeidet følger med postene,
              og OCAD-fila blir liggende som versjonen før.
            </p>
          )}
          {åSeOver.length > 0 && (
            <div className="varsel">
              <strong>Verdt å se over først</strong>
              <ul>
                {åSeOver.map((m) => (
                  <li key={m}>{m}</li>
                ))}
              </ul>
            </div>
          )}
          <div className="felt">
            <label htmlFor="versjonsnotat">Hva er gjort?</label>
            <input
              id="versjonsnotat"
              type="text"
              autoComplete="off"
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </div>
          {feil && <p className="feil">{feil}</p>}
          <div className="knapperad fyll">
            <button onClick={onLukk} disabled={jobber}>
              Avbryt
            </button>
            <button className="primar" onClick={() => void lagre()} disabled={jobber}>
              {jobber ? 'Lagrer …' : 'Lagre versjon'}
            </button>
          </div>
    </Dialog>
  )
}

