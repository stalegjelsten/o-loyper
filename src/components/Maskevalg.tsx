/**
 * Valgene som hører til enkelte treningskart i Utskrift, ved siden av de
 * felles gliderne i Utskriftsmodus: strekene og de egne vinduene i et
 * golfkart og hvilke strekk som er blinde.
 */
import {
  STANDARD_BLINDANDEL,
  STØRSTE_FORSKYVNING,
  golfradius,
  strekknøkkel,
  type Teknikkmaske,
} from '../lib/trykk/teknikkmaske'
import type { Control, EventData } from '../lib/types'

/** Postene i løypa i rekkefølge (eller alle postene), med det de heter på arket. */
function posterILøypa(
  event: EventData,
  løypeId: string | null,
  /** Også kryssingspunkter og kartutdeling, som strekkene går innom. */
  medAlt = false,
): { post: Control; navn: string }[] {
  const perId = new Map(event.controls.map((c) => [c.id, c]))
  const løypa = løypeId !== null ? event.courses.find((c) => c.id === løypeId) : undefined
  const alle = løypa ? løypa.controlIds.map((id) => perId.get(id)) : event.controls
  let nr = 0
  return alle
    .filter(
      (c): c is Control => Boolean(c) && (medAlt || (c!.kind !== 'crossing-point' && c!.kind !== 'map-issue')),
    )
    .map((post) => {
      if (post.kind === 'crossing-point') return { post, navn: 'Kryssing' }
      if (post.kind === 'map-issue') return { post, navn: 'Kartutdeling' }
      if (post.kind === 'start') return { post, navn: 'Start' }
      if (post.kind === 'finish') return { post, navn: 'Mål' }
      if (post.kind === 'map-exchange') return { post, navn: 'Kartbytte' }
      nr++
      const kode = post.code ?? ''
      return { post, navn: løypa ? (kode ? `${nr} (${kode})` : String(nr)) : kode || String(nr) }
    })
}

interface Maskeprops {
  maske: Teknikkmaske
  event: EventData
  /** Løypa som er åpen, eller `null` for alle postene. */
  løypeId: string | null
  onEndre: (maske: Teknikkmaske) => void
}

/** Golf: strekene mellom postene, og egen størrelse på enkelte vinduer. */
export function Golfvalg({ maske, event, løypeId, onEndre }: Maskeprops) {
  const sett = new Set<string>()
  const poster = posterILøypa(event, løypeId).filter(({ post }) => !sett.has(post.id) && Boolean(sett.add(post.id)))
  const egne = Object.keys(maske.perPost ?? {}).length
  return (
    <>
      {løypeId !== null && (
        <div className="felt">
          <label htmlFor="utskrift-golfstreker">Streker mellom postene</label>
          <select
            id="utskrift-golfstreker"
            value={maske.streker ?? ''}
            onChange={(e) => {
              const { streker: _, ...uten } = maske
              const v = e.target.value
              onEndre(v === 'utgang' || v === 'ingen' ? { ...uten, streker: v } : uten)
            }}
          >
            <option value="">Hele veien, over det hvite</option>
            <option value="utgang">Bare en kort strek ut av vinduet</option>
            <option value="ingen">Ingen streker</option>
          </select>
        </div>
      )}
      {løypeId !== null && (
        <div>
          <span className="glider-navn">Forskyv vinduene mot forrige post</span>
          <div className="strekglider">
            <input
              type="range"
              aria-label="Forskyv vinduene mot forrige post"
              min={0}
              max={STØRSTE_FORSKYVNING}
              step={5}
              value={maske.forskyv ?? 0}
              onChange={(e) => {
                const { forskyv: _, ...uten } = maske
                const v = Number(e.target.value)
                onEndre(v > 0 ? { ...uten, forskyv: v } : uten)
              }}
            />
            <span className="strekverdi">{maske.forskyv ? `${maske.forskyv} %` : 'Midt på'}</span>
          </div>
          {maske.forskyv ? (
            <p className="hjelp">
              Vinduet flyttes langs strekket inn, så løperen ser mer av kartet i forkant av posten og mindre
              bak den. Starten har vinduet midt på.
            </p>
          ) : null}
        </div>
      )}
      <details className="smultringposter">
        <summary>
          Egen størrelse for enkelte vinduer
          {egne > 0 ? ` (${egne})` : ''}
        </summary>
        {poster.map(({ post, navn }) => {
          const egen = maske.perPost?.[post.id]
          return (
            <div key={post.id} className="strekglider">
              <span className="strekverdi">{navn}</span>
              <input
                type="range"
                aria-label={`Radius rundt ${navn}`}
                min={20}
                max={300}
                step={5}
                value={golfradius(maske, post.id)}
                onChange={(e) => onEndre({ ...maske, perPost: { ...maske.perPost, [post.id]: Number(e.target.value) } })}
              />
              <span className="strekverdi">{Math.round(golfradius(maske, post.id))} m</span>
              {egen !== undefined && (
                <button
                  type="button"
                  className="liten"
                  onClick={() => {
                    const { [post.id]: _, ...andre } = maske.perPost ?? {}
                    onEndre({ ...maske, perPost: andre })
                  }}
                >
                  Som de andre
                </button>
              )}
            </div>
          )
        })}
      </details>
    </>
  )
}

/** Blinde strekk: hvilke strekk som dekkes, når det ikke er alle eller annethvert. */
export function Blindevalg({ maske, event, løypeId, onEndre }: Maskeprops) {
  if (løypeId === null) return null
  const poster = posterILøypa(event, løypeId, true)
  const strekk = poster.slice(1).map((til, i) => {
    const fra = poster[i]!
    return { nøkkel: strekknøkkel(fra.post.id, til.post.id), navn: `${fra.navn} – ${til.navn}` }
  })
  if (strekk.length === 0) return null
  // Uten et eget utvalg viser lista det som gjelder: alle, eller annethvert.
  const blinde = new Set(
    maske.strekk ?? strekk.filter((_, i) => !maske.annethvert || i % 2 === 0).map((s) => s.nøkkel),
  )
  const antall = strekk.filter((s) => blinde.has(s.nøkkel)).length
  const velg = (nøkkel: string, på: boolean) => {
    const { annethvert: _, ...uten } = maske
    onEndre({
      ...uten,
      strekk: strekk.map((s) => s.nøkkel).filter((n) => (n === nøkkel ? på : blinde.has(n))),
    })
  }
  return (
    <details className="smultringposter">
      <summary>
        Velg strekkene selv
        {maske.strekk ? ` (${antall} av ${strekk.length})` : ''}
      </summary>
      {strekk.map((s) => (
        <label key={s.nøkkel} className="avkryss">
          <input type="checkbox" checked={blinde.has(s.nøkkel)} onChange={(e) => velg(s.nøkkel, e.target.checked)} />
          <span>{s.navn}</span>
        </label>
      ))}
      {maske.strekk && (
        <button
          type="button"
          className="liten"
          onClick={() => {
            const { strekk: _, ...uten } = maske
            onEndre({ ...uten, andel: maske.andel ?? STANDARD_BLINDANDEL })
          }}
        >
          Alle strekkene
        </button>
      )}
    </details>
  )
}
