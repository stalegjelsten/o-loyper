import { erÅpent } from '../../../src/lib/bibliotek.ts'
import {
  dragliste,
  erOffentlig,
  iRekkefølge,
  type Klokkeløp,
  type Løpsresultat,
  tidTekst,
} from '../../../src/lib/klokkelop.ts'
import { gruppene, KILDER, merknader, type Rad, UTFALL, utfall } from '../../../src/lib/klokkelopeksport.ts'
import { spenn } from './loyper.ts'

/**
 * Resultatene i et klokkeløp slik en assistent får dem: de samme gruppene og
 * plassene som resultatlista i appen (`gruppene`), med strekktidene bare når
 * noen ber om dem.
 *
 * Navn, klubb og tider er med. Det som ellers står i et resultat — person-id-en
 * i Eventor, hvem som lastet opp sporet, sporet og pulsen — er det ikke.
 */

export type LøpMedResultater = Klokkeløp & { resultater: Løpsresultat[] }

export interface Resultatvalg {
  /** Bare løperne med dette i navnet. Plassene er i hele klassen likevel. */
  løper?: string
  /** Bare klassene (eller løypene) med dette i navnet. */
  klasse?: string
  /** Ta med strekktidene. */
  strekk: boolean
}

const iso = (ms: number) => new Date(ms).toISOString()
const bak = (s: number) => `+${tidTekst(s)}`
const harI = (tekst: string, søk: string) => tekst.toLocaleLowerCase('nb').includes(søk.toLocaleLowerCase('nb'))

export function løpUt(løp: LøpMedResultater, nå: number) {
  return {
    løpskode: løp.kode,
    tittel: løp.tittel,
    laget: iso(løp.opprettet),
    åpent: erÅpent(løp, nå),
    offentlig: erOffentlig(løp),
    ...(løp.bibliotek ? { iTreningsbiblioteket: true } : {}),
    løyper: løp.løyper.map((l) => l.navn),
    antallResultater: løp.resultater.length,
  }
}

function strekkene(rad: Rad) {
  // I rekkefølgen løperen tok postene. Plassen på strekket finnes bare når det
  // er den løypa har.
  const iOrden = !rad.s.poeng && iRekkefølge(rad.s.resultat)
  return rad.splitter.map((p, i) => {
    const s = iOrden ? rad.s.strekk[i] : undefined
    return {
      post: p.mål ? 'M' : p.kode,
      ...(p.tid === null ? { [p.tatt ? 'utenTid' : 'mangler']: true } : { tid: tidTekst(p.tid) }),
      ...(p.strekk === null ? {} : { strekk: tidTekst(p.strekk) }),
      ...(s?.plass ? { plass: s.plass } : {}),
      ...(s?.plass && s.bak ? { bak: bak(s.bak) } : {}),
    }
  })
}

/** Klassene i løpet med løperne i resultatrekkefølge. Klasser ingen har løpt, er ikke med. */
export function resultaterUt(løp: LøpMedResultater, valg: Resultatvalg) {
  return gruppene(løp).flatMap(({ gruppe, rader }) => {
    const løypenavn = gruppe.løype.gafling?.navn ?? gruppe.løype.navn
    if (valg.klasse && !harI(gruppe.navn, valg.klasse) && !harI(løypenavn, valg.klasse)) return []
    const med = valg.løper ? rader.filter((r) => harI(r.s.resultat.navn, valg.løper!)) : rader
    if (med.length === 0) return []
    const drag = new Map(dragliste(gruppe.resultater, gruppe.varianter)?.map((d) => [d.resultat.id, d]))
    const lengder = gruppe.varianter.map((v) => v.lengde).filter((m) => m > 0)
    return [
      {
        klasse: gruppe.navn,
        løype: løypenavn,
        ...(lengder.length && !gruppe.løype.poeng ? { lengdeM: spenn(Math.min(...lengder), Math.max(...lengder)) } : {}),
        antall: rader.length,
        resultater: med.map((rad) => {
          const { s, løype, splitter } = rad
          const r = s.resultat
          const d = drag.get(r.id)
          const hva = utfall(rad)
          const mangler =
            hva === 'mangler post' || hva === 'ikke i mål'
              ? splitter.filter((p) => !p.tatt && !s.poeng).map((p) => (p.mål ? 'M' : p.kode))
              : []
          const merknad = valg.strekk ? merknader(rad) : ''
          return {
            ...(s.plass !== null ? { plass: s.plass } : {}),
            navn: r.navn,
            ...(r.klubb ? { klubb: r.klubb } : {}),
            ...(løype.gafling ? { gafling: løype.gafling.kode } : {}),
            ...(hva !== 'ok' ? { status: UTFALL[hva] } : {}),
            ...(s.tid !== null ? { tid: tidTekst(s.tid) } : {}),
            ...(s.bak ? { bak: bak(s.bak) } : {}),
            ...(s.poeng ? { poeng: s.poeng.sum, ...(s.poeng.trekk ? { trekk: s.poeng.trekk } : {}) } : {}),
            ...(mangler.length ? { mangler } : {}),
            ...(d
              ? {
                  drag: d.drag.map((x) => (x.tid === null ? null : { tid: tidTekst(x.tid), plass: x.plass })),
                  ...(d.sum !== null ? { dragSum: tidTekst(d.sum) } : {}),
                }
              : {}),
            ...(valg.strekk
              ? {
                  ...(r.start > 0 ? { start: iso(r.start * 1000) } : {}),
                  kilde: KILDER[r.kilde ?? 'klokke'],
                  strekk: strekkene(rad),
                  ...(merknad ? { merknad } : {}),
                }
              : {}),
          }
        }),
      },
    ]
  })
}
