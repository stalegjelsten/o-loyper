// Endelsene står med vilje: serveren leser denne fila rett av Node, som ikke
// gjetter seg til `.ts` slik byggverktøyet gjør. Se `server/tsconfig.json`.
import { erPoengløype, poengForPost } from './etikett.ts'
import { allePostIderILøype, alleVarianter, harGafling, stafettFordeling } from './gafling.ts'
import { lagene, type Listeløper, type Løperlister } from './loperliste.ts'
import { strekkmål } from './strekkmal.ts'
import type { Control, ControlKind, EventData } from './types.ts'

/**
 * Løypene som IOF XML 3.0 `CourseData`.
 *
 * Det er formatet tidtaker- og arrangørsystemer leser løyper i: postene med
 * kode, løypene med rekkefølge og lengde, og hvilke klasser som går hvilken
 * løype. Purple Pen og OCAD kan begge eksportere det, men da må løypeleggeren
 * huske å gjøre det på nytt etter hver endring — og det er nettopp den
 * eksporten som blir glemt kvelden før løpet. Bygd herfra følger fila
 * versjonen laget faktisk bruker, se `/api/events/:kode/iof.xml`.
 *
 * Fila bygges av den tolkede løypa, ikke av løypefila. Det som står her er
 * derfor det appen har lest: poster, løyper, strekklengder og klasser. Det
 * løypeleggerprogrammet ellers legger i sin egen eksport — plasseringen av
 * postnumrene, tekstfelt på kartet — er ikke med.
 *
 * Posisjonene står alltid i kartmillimeter (`MapPosition`), med y oppover — et
 * bevisst avvik fra skjemaet, se `kartpunkt` i `byggIofXml`. Lengde- og
 * breddegrad (`Position`) kommer i tillegg bare når den som bygger, har
 * georefereringen og gir den med (`IofMeta.tilWgs84`) — det gjør nedlastingen
 * i appen. Uten dem må Livelox og andre som legger løypa på et kart, flytte
 * postene på plass for hånd, for millimeterne sier ikke hvor arket ligger i
 * terrenget. Serveren har ikke kartfilas egen georeferering, og bygger fila
 * uten, slik arrangørsystemet alltid har fått den.
 *
 * Fila er prøvd mot IOFs eget skjema (`IOF.xsd`, versjon 3.0) med `xmllint`.
 * Testene kan ikke gjøre det samme — skjemaet ligger ikke i repoet — så
 * rekkefølgen på elementene og hva som er påkrevd, er festet der i stedet.
 */

export interface IofMeta {
  /** Arrangementets navn. */
  navn: string
  /** Løpsdato som `ÅÅÅÅ-MM-DD`. Utelates når den ikke har den formen. */
  dato?: string
  /**
   * Når innholdet ble til, som ISO-tidspunkt — versjonens tidspunkt, ikke
   * klokka nå. To bygg av samme versjon skal gi samme fil, tegn for tegn:
   * den som henter, kjenner igjen en uendret fil på nettopp det.
   */
  laget?: string
  /**
   * Kartets georeferering: kartmillimeter (y oppover) til WGS84. Med den får
   * hver post `Position`, så løypa legger seg på plass av seg selv i Livelox.
   * En funksjon og ikke en `Georef`, så serveren slipper projeksjonskoden.
   */
  tilWgs84?: (x: number, y: number) => { lat: number; lon: number }
  /**
   * Løperlistene til de gaflede løypene, så tidtakersystemet vet hvilken
   * gafling hver løper og hvert lag har. Bare i nedlastingen i appen: det er
   * navn på folk, og fila serveren gir ut, er uten.
   */
  løperlister?: Løperlister
}

/**
 * Postens rolle slik IOF kaller den, eller ingenting for det som ikke er en
 * post i IOFs forstand.
 *
 * Kartbytte og kartutdeling er steder i løypa, men ikke noe løperen stempler,
 * og standarden har ikke noe navn på dem. De utelates, og strekket går da fra
 * posten før til posten etter med hele lengden i behold.
 */
const IOF_TYPE: Partial<Record<ControlKind, string>> = {
  start: 'Start',
  normal: 'Control',
  finish: 'Finish',
  'crossing-point': 'CrossingPoint',
}

/** Forbokstaven en post uten kode får, etter rolle. */
const PREFIKS: Partial<Record<ControlKind, string>> = {
  start: 'S',
  finish: 'F',
  'crossing-point': 'X',
}

/**
 * Id-en hver post får i fila, nøklet på appens post-id.
 *
 * Postkoden der den finnes — det er den mottakeren kjenner posten på. Start og
 * mål uten kode heter S1 og F1, som i resten av appen (se `kortKode` i
 * control.ts), og passeringspunkter X1 etter samme mønster.
 */
export function iofIder(controls: Control[]): Map<string, string> {
  const brukt = new Map<ControlKind, number>()
  const ider = new Map<string, string>()
  for (const c of controls) {
    if (!IOF_TYPE[c.kind]) continue
    if (c.code) {
      ider.set(c.id, c.code)
      continue
    }
    const n = (brukt.get(c.kind) ?? 0) + 1
    brukt.set(c.kind, n)
    ider.set(c.id, `${PREFIKS[c.kind] ?? 'P'}${n}`)
  }
  return ider
}

/** Bygger IOF XML 3.0-dokumentet. */
export function byggIofXml(event: EventData, meta: IofMeta): string {
  const ider = iofIder(event.controls)
  const poster = event.controls.filter((c) => ider.has(c.id))
  const byId = new Map(event.controls.map((c) => [c.id, c]))

  // Serveren kjenner ikke kartbladet, så rammen er den minste som rommer postene.
  const venstre = Math.min(...poster.map((c) => c.x))
  const topp = Math.max(...poster.map((c) => c.y))
  const høyre = Math.max(...poster.map((c) => c.x))
  const bunn = Math.min(...poster.map((c) => c.y))

  // AVVIK FRA NORMEN, MED VILJE: y går OPPOVER i `MapPosition`,
  // `MapPositionTopLeft` og `MapPositionBottomRight`.
  //
  // IOF.xsd (3.0) sier at y er «the number of units below the center of the
  // coordinate system», altså nedover. De store løypeleggerprogrammene følger det
  // ikke: Condes (9 og 11), OCAD (11) og Purple Pen (3) skriver alle y oppover,
  // sett i filer de har eksportert (desember 2026). IOFs egne eksempelfiler
  // måler også fra «the map's lower left corner».
  //
  // Ikke snu fortegnet for å følge skjemaet. Livelox leser y oppover, og med y
  // nedover ble løypetrykket lagt dreid og i feil skala, siden en speilvendt
  // løype aldri passer. `xmllint` mot skjemaet merker ikke forskjellen: retningen
  // står bare i beskrivelsen. En mottaker kan se den av hjørnene til kartet, der
  // y er større øverst enn nederst.
  const kartpunkt = (c: { x: number; y: number }) =>
    `x="${tall(c.x)}" y="${tall(c.y)}" unit="mm"`

  const linjer: string[] = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<CourseData xmlns="http://www.orienteering.org/datastandard/3.0"',
    '            xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"',
    `            iofVersion="3.0"${meta.laget ? ` createTime="${xml(meta.laget)}"` : ''} creator="O-løyper">`,
    '  <Event>',
    `    <Name>${xml(meta.navn)}</Name>`,
  ]
  if (meta.dato && /^\d{4}-\d{2}-\d{2}$/.test(meta.dato)) {
    linjer.push(
      '    <StartTime>',
      `      <Date>${meta.dato}</Date>`,
      '    </StartTime>',
    )
  }
  linjer.push('  </Event>', '  <RaceCourseData>')

  if (poster.length > 0) {
    linjer.push(
      '    <Map>',
      `      <Scale>${tall(event.mapScale)}</Scale>`,
      `      <MapPositionTopLeft ${kartpunkt({ x: venstre, y: topp })}/>`,
      `      <MapPositionBottomRight ${kartpunkt({ x: høyre, y: bunn })}/>`,
      '    </Map>',
    )
  }

  for (const c of poster) {
    linjer.push(
      `    <Control type="${IOF_TYPE[c.kind]}">`,
      `      <Id>${xml(ider.get(c.id)!)}</Id>`,
    )
    // Skjemaet vil ha `Position` før `MapPosition`.
    const geo = meta.tilWgs84?.(c.x, c.y)
    if (geo && Number.isFinite(geo.lat) && Number.isFinite(geo.lon)) {
      linjer.push(`      <Position lng="${grader(geo.lon)}" lat="${grader(geo.lat)}"/>`)
    }
    linjer.push(`      <MapPosition ${kartpunkt(c)}/>`, '    </Control>')
  }

  // Skjemaet krever minst én post i en løype. En løype uten — tegnet, men ikke
  // fylt ennå — utelates derfor, sammen med klassene sine: én tom løype skal
  // ikke gjøre hele fila ugyldig for en mottaker som validerer.
  const løyper = event.courses.filter((course) =>
    allePostIderILøype(course).some((id) => ider.has(id)),
  )

  const skrivLøype = (
    navn: string,
    familie: string | null,
    lengdeM: number,
    climbM: number | undefined,
    controlIds: string[],
    course: EventData['courses'][number],
  ) => {
    const erPoeng = erPoengløype(course)
    linjer.push('    <Course>', `      <Name>${xml(navn)}</Name>`)
    if (familie) linjer.push(`      <CourseFamily>${xml(familie)}</CourseFamily>`)
    if (!erPoeng) linjer.push(`      <Length>${tall(lengdeM)}</Length>`)
    if (climbM !== undefined) {
      linjer.push(`      <Climb>${tall(climbM)}</Climb>`)
    }

    const mål = strekkmål(event, course)
    let forrige: Control | undefined
    // Lengden siden forrige post som kom med i fila. Løper videre over det som
    // utelates, så et kartbytte midt i et strekk ikke gjør strekket kortere.
    let mm = 0
    let første = true
    for (const id of controlIds) {
      const c = byId.get(id)
      if (!c) continue
      if (forrige) {
        mm += mål(forrige, c)
      }
      forrige = c
      if (!ider.has(c.id)) continue

      linjer.push(
        `      <CourseControl type="${IOF_TYPE[c.kind]}">`,
        `        <Control>${xml(ider.get(c.id)!)}</Control>`,
      )
      if (!erPoeng && !første) {
        linjer.push(
          `        <LegLength>${Math.round((mm * event.mapScale) / 1000)}</LegLength>`,
        )
      }
      const p = erPoeng && c.kind === 'normal' ? poengForPost(course, c.id) : undefined
      if (p !== undefined) {
        linjer.push(`        <Score>${tall(p)}</Score>`)
      }
      linjer.push('      </CourseControl>')
      første = false
      mm = 0
    }
    linjer.push('    </Course>')
  }

  for (const course of løyper) {
    if (harGafling(course)) {
      for (const v of alleVarianter(event, course)) {
        skrivLøype(`${course.name} ${v.kode}`, course.name, v.lengdeM, course.climbM, v.controlIds, course)
      }
    } else {
      skrivLøype(course.name, null, course.lengthM, course.climbM, course.controlIds, course)
    }
  }

  // Etter løypene, ikke inni dem: det er rekkefølgen skjemaet krever.
  for (const course of løyper) {
    const varianter = harGafling(course) ? alleVarianter(event, course) : null
    for (const klasse of course.klasser ?? []) {
      if (varianter && varianter.length > 0) {
        for (const v of varianter) {
          linjer.push(
            '    <ClassCourseAssignment>',
            `      <ClassName>${xml(klasse)}</ClassName>`,
            `      <CourseName>${xml(`${course.name} ${v.kode}`)}</CourseName>`,
            `      <CourseFamily>${xml(course.name)}</CourseFamily>`,
            '    </ClassCourseAssignment>',
          )
        }
      } else {
        linjer.push(
          '    <ClassCourseAssignment>',
          `      <ClassName>${xml(klasse)}</ClassName>`,
          `      <CourseName>${xml(course.name)}</CourseName>`,
          '    </ClassCourseAssignment>',
        )
      }
    }
  }

  // Hvem som løper hvilken gafling: løperlista når løypa har en, ellers
  // stafettoppsettet (uten navn). Skjemaet vil ha løperne før lagene.
  const lagfordeling: string[] = []
  const gaflingen = (course: EventData['courses'][number], kode: string, inn: string) => [
    `${inn}<CourseName>${xml(`${course.name} ${kode}`)}</CourseName>`,
    `${inn}<CourseFamily>${xml(course.name)}</CourseFamily>`,
  ]
  for (const course of løyper) {
    if (!harGafling(course)) continue
    const varianter = alleVarianter(event, course)
    const koder = new Set(varianter.map((v) => v.kode))
    const fordelt = (meta.løperlister?.[course.id] ?? []).filter((l) => l.gafling && koder.has(l.gafling))
    if (fordelt.length > 0) {
      for (const lag of lagene(fordelt)) {
        // Uten etapper er laget en klubb, og løperne står hver for seg.
        const iStafett = lag.filter((l) => l.etappe)
        for (const l of lag) if (!l.etappe) linjer.push(...løperlinjer(l, gaflingen(course, l.gafling!, '      ')))
        if (iStafett.length === 0) continue
        const første = iStafett[0]!
        // Nummeret står på laget når alle har det samme, ellers på hver løper.
        const felles = iStafett.every((l) => l.startnr === første.startnr)
        lagfordeling.push(
          '    <TeamCourseAssignment>',
          ...(felles && første.startnr ? [`      <BibNumber>${xml(første.startnr)}</BibNumber>`] : []),
          ...(første.lag ? [`      <TeamName>${xml(første.lag)}</TeamName>`] : []),
        )
        for (const l of [...iStafett].sort((a, b) => a.etappe! - b.etappe!)) {
          lagfordeling.push(
            '      <TeamMemberCourseAssignment>',
            ...(!felles && l.startnr ? [`        <BibNumber>${xml(l.startnr)}</BibNumber>`] : []),
            `        <Leg>${l.etappe}</Leg>`,
            ...(l.navn ? [`        <TeamMemberName>${xml(l.navn)}</TeamMemberName>`] : []),
            ...gaflingen(course, l.gafling!, '        '),
            '      </TeamMemberCourseAssignment>',
          )
        }
        lagfordeling.push('    </TeamCourseAssignment>')
      }
      continue
    }
    if (!course.stafett || course.stafett.lag <= 0) continue
    for (const lag of stafettFordeling(varianter, course.stafett)) {
      lagfordeling.push('    <TeamCourseAssignment>', `      <BibNumber>${lag.lagNr}</BibNumber>`)
      for (const e of lag.etapper) {
        lagfordeling.push(
          '      <TeamMemberCourseAssignment>',
          `        <Leg>${e.etappe}</Leg>`,
          ...gaflingen(course, e.variantKode, '        '),
          '      </TeamMemberCourseAssignment>',
        )
      }
      lagfordeling.push('    </TeamCourseAssignment>')
    }
  }
  linjer.push(...lagfordeling)

  linjer.push('  </RaceCourseData>', '</CourseData>', '')
  return linjer.join('\n')
}

/** En løper alene med gaflingen sin. */
function løperlinjer(l: Listeløper, gafling: string[]): string[] {
  return [
    '    <PersonCourseAssignment>',
    ...(l.startnr ? [`      <BibNumber>${xml(l.startnr)}</BibNumber>`] : []),
    ...(l.navn ? [`      <PersonName>${xml(l.navn)}</PersonName>`] : []),
    ...gafling,
    '    </PersonCourseAssignment>',
  ]
}

/** Løypene som en blob, klar til nedlasting fra appen. */
export function iofXmlBlob(event: EventData, meta: IofMeta): Blob {
  return new Blob([byggIofXml(event, meta)], { type: 'application/xml' })
}

/** Grader med sju desimaler, om lag én centimeter. */
function grader(v: number): string {
  return String(Math.round(v * 1e7) / 1e7)
}

/**
 * Et tall uten flere desimaler enn det bærer.
 *
 * Hundredels millimeter er det filene selv lagrer; mer ville vært støy fra
 * flyttallsregningen, og den støyen ville gjort to bygg av samme løype ulike.
 */
function tall(verdi: number): string {
  return String(Math.round(verdi * 100) / 100)
}

/**
 * Tegn som ikke kan stå fritt i XML-innhold eller i en attributt. Styretegn
 * kan ikke stå i XML i det hele tatt, og tas bort.
 */
export function xml(tekst: string): string {
  return tekst
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}
