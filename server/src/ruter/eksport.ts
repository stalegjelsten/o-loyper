import { createHash } from 'node:crypto'
import { medFeltendringer } from '../../../src/lib/commit.ts'
import { byggIofXml } from '../../../src/lib/iofXml.ts'
import {
  byggUtkastPpen,
  byggUtkastCsv,
  byggUtkastTekst,
  type Klasseplan,
} from '../../../src/lib/utkast.ts'
import { type Handler, HttpFeil } from '../http.ts'
import type { DelingsArrangement } from '../store.ts'
import type { Rutekontekst } from '../api.ts'
import { harMerke } from './felles.ts'

/** Det andre systemer henter: IOF XML og utkastene av klasseplanen. */
export function eksportruter(k: Rutekontekst) {
  const { lukket, krev, store } = k

  // --- IOF XML -------------------------------------------------------------

  /**
   * Løypene i versjonen som er i bruk, som IOF XML 3.0 `CourseData`.
   *
   * Til arrangørsystemet og andre systemer som leser løyper: adressen er den samme
   * hele arrangementets levetid, og svaret følger versjonen laget bruker. Fila
   * bygges for hvert kall framfor å lagres ved siden av revisjonen — da finnes
   * det ingen eksport å glemme, og ingen kopi som kan bli hengende etter.
   *
   * `ETag` er det som gjør «hele tiden» billig. Den som spør sender med merket
   * fra forrige gang i `If-None-Match`, og får 304 uten kropp så lenge løypene
   * er de samme. Merket regnes av innholdet, ikke av versjonsnummeret: et nytt
   * navn eller en ny dato på arrangementet står også i fila.
   *
   * `?felt=1` skriver feltrettelsene inn — koder rettet til den som henger på
   * enheten, ringer dratt dit posten står. Uten er svaret versjonen slik den
   * er, altså fila kartene trykkes fra; rettelser løypeleggeren ennå ikke har
   * tatt inn i en versjon, er ikke løypa. Men tidtakeren skal ha koden løperen
   * faktisk stempler, og kan be om den.
   */
  lukket('GET', '/api/events/:kode/iof.xml', ({ req, res, params, url }) => {
    const arrangement = krev(params.kode)
    const revisjon = arrangement.courseRevId
      ? store.finnRevisjon(arrangement.courseRevId)
      : null
    if (
      !revisjon ||
      revisjon.kind !== 'løype' ||
      revisjon.eventId !== arrangement.id
    ) {
      // Arrangementet finnes, men ingen har lastet opp løyper ennå — den
      // vanlige tilstanden for et som nettopp er opprettet i arrangørsystemet.
      throw new HttpFeil(404, 'Arrangementet har ingen løyper ennå.', 'ingen-løype')
    }

    let løyper = revisjon.event
    if (url.searchParams.get('felt') === '1') {
      løyper = medFeltendringer(
        løyper,
        new Map(store.hentStatuser(arrangement.id).map((s) => [s.controlId, s])),
      )
    }

    const kropp = Buffer.from(
      byggIofXml(løyper, {
        navn: arrangement.title,
        dato: arrangement.eventDate,
        // Versjonens tidspunkt også med feltrettelsene i: statusene endres for
        // hver avkryssing, og et tidspunkt hentet derfra ville gitt nytt merke
        // uten at løypene var rørt.
        laget: revisjon.at,
      }),
      'utf8',
    )
    const etag = `"${createHash('sha256').update(kropp).digest('base64url').slice(0, 27)}"`
    const hoder = {
      etag,
      // Alltid spør, aldri gjett: svaret er bak passord og kan være nytt når
      // som helst. 304 gjør spørsmålet billig.
      'cache-control': 'private, no-cache',
      // Versjonsnummeret laget ser i appen, så mottakeren kan vise det samme.
      'x-loypeversjon': String(revisjon.n),
    }

    if (harMerke(req.headers['if-none-match'], etag)) {
      res.writeHead(304, hoder).end()
      return
    }
    res.writeHead(200, {
      ...hoder,
      'content-type': 'application/xml; charset=utf-8',
      'content-length': kropp.length,
      'content-disposition': `inline; filename="loyper-v${String(revisjon.n).padStart(2, '0')}.xml"`,
    })
    res.end(kropp)
  })

  // --- Utkast til løypefil ---------------------------------------------------

  /**
   * Klasseplanen fra arrangørsystemet som en fil løypeleggeren kan begynne i:
   * `utkast.ppen` til Purple Pen, og en liste til OCAD og andre programmer:
   * `utkast.txt` til å lese, `utkast.csv` til et regneark. Se src/lib/utkast.ts.
   *
   * Bygges ved hver henting framfor å lagres. Planen kan endres etter at
   * arrangementet er opprettet, og da skal utkastet følge med uten at noen må
   * huske å lage det på nytt.
   */
  const utkast =
    (bygg: (a: DelingsArrangement, plan: Klasseplan) => string, type: string, endelse: string): Handler =>
    ({ res, params }) => {
      const arrangement = krev(params.kode)
      if (!arrangement.plan || arrangement.plan.courses.length === 0) {
        throw new HttpFeil(404, 'Arrangementet har ingen klasseplan.', 'ingen-plan')
      }
      const kropp = Buffer.from(bygg(arrangement, arrangement.plan), 'utf8')
      res.writeHead(200, {
        'content-type': `${type}; charset=utf-8`,
        'content-length': kropp.length,
        'cache-control': 'private, no-cache',
        'content-disposition': `attachment; filename="utkast.${endelse}"`,
      })
      res.end(kropp)
    }

  lukket(
    'GET',
    '/api/events/:kode/utkast.ppen',
    utkast((a, plan) => byggUtkastPpen(a.title, plan, a.postregister), 'application/xml', 'ppen'),
  )
  lukket(
    'GET',
    '/api/events/:kode/utkast.csv',
    // BOM foran: uten den leser Excel æ, ø og å som noe annet.
    utkast((_, plan) => `\uFEFF${byggUtkastCsv(plan)}`, 'text/csv', 'csv'),
  )
  lukket(
    'GET',
    '/api/events/:kode/utkast.txt',
    utkast((a, plan) => `\uFEFF${byggUtkastTekst(a.title, plan, a.postregister)}`, 'text/plain', 'txt'),
  )
}
