import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { ocadKolonner, skrivOcad, uendredeKolonner } from './ocadSkriv'
import { lesOcad } from './courseFile'
import { parseOcadCourses } from './ocadCourse'
import { filId } from './postid'
import type { Control, EventData, Postendring } from './types'

const FIL = resolve(process.cwd(), 'Løypefil Sørlandsgaloppen mellomdistanse.ocd')
const harFil = existsSync(FIL)

/** Kartfila i repoet: et vanlig kart, uten løyper. */
const KART = resolve(process.cwd(), 'Vestheiene_2009.ocd')

async function les(buffer: ArrayBuffer): Promise<EventData> {
  return parseOcadCourses(await lesOcad(buffer))
}

function somArrayBuffer(fil: string): ArrayBuffer {
  const buf = readFileSync(fil)
  return buf.buffer.slice(
    buf.byteOffset,
    buf.byteOffset + buf.byteLength,
  ) as ArrayBuffer
}

describe('ocadKolonner', () => {
  it('koder symbolnumre slik OCAD skriver dem', () => {
    const { felt, urørt } = ocadKolonner([
      { box: 'D', ref: '1.10' },
      { box: 'G', ref: '12.1SE' },
    ])
    expect(urørt).toEqual([])
    // Tre sifre etter punktumet: null foran når symbolet ikke har retning,
    // ellers symbolnummeret og en retningskode.
    expect(felt.get('d')).toBe('1.010')
    expect(felt.get('g')).toBe('12.107')
  })

  it('koder retningene i kolonne C og F', () => {
    expect(ocadKolonner([{ box: 'C', ref: '0.1S' }]).felt.get('c')).toBe('0.103')
    expect(ocadKolonner([{ box: 'F', ref: '11.1NE' }]).felt.get('f')).toBe('11.108')
  })

  it('lar kolonnen stå der koden ikke kan uttrykkes', () => {
    // Med retning er det bare ett siffer igjen til symbolnummeret, så foten i
    // 12.12 kan ikke dreies i en OCAD-fil.
    expect(ocadKolonner([{ box: 'G', ref: '12.12NE' }])).toMatchObject({
      urørt: ['G'],
    })
    // Fritekst har ingen plass i en kolonne som holder symbolnumre.
    expect(ocadKolonner([{ box: 'F', ref: '', text: '2 x 3' }])).toMatchObject({
      urørt: ['F'],
    })
  })

  it('skriver forbudt område og jernbane i en fil som følger 2024-normen', () => {
    // 5.23 og 5.24 finnes i begge normene, med hver sin betydning. I en fil
    // OCAD har nummerert etter 2024 — den vanlige — skrives de som de er.
    expect(ocadKolonner([{ box: 'D', ref: '5.23' }]).felt.get('d')).toBe('5.023')
    expect(ocadKolonner([{ box: 'D', ref: '5.24' }]).felt.get('d')).toBe('5.024')
  })

  it('lar dem stå i en fil som er nummerert etter 2004', () => {
    // Der betyr 5.023 passasje gjennom bygning. Å skrive tallet ville byttet
    // symbol, så kolonnen røres ikke.
    expect(ocadKolonner([{ box: 'D', ref: '5.23' }], true)).toMatchObject({
      urørt: ['D'],
    })
    // Det som står i fila, kjennes igjen som uendret med normen fila har:
    // d5.023 er passasjen (5.21 i appen) i en 2004-fil, og forbudt område i
    // en 2024-fil.
    expect(uendredeKolonner('1031\tYc\ta31\td5.023', [{ box: 'D', ref: '5.21' }], true).has('D')).toBe(true)
    expect(uendredeKolonner('1031\tYc\ta31\td5.023', [{ box: 'D', ref: '5.23' }]).has('D')).toBe(true)
  })

  it('tar med kolonnene som går, selv når én ikke gjør det', () => {
    const { felt, urørt } = ocadKolonner([
      { box: 'D', ref: '2.4' },
      { box: 'G', ref: '12.12NE' },
    ])
    expect(felt.get('d')).toBe('2.004')
    expect(urørt).toEqual(['G'])
  })
})

describe('kolonner som ikke er rettet', () => {
  // Objektstrengen slik OCAD skriver den: ledetekst, så felt skilt med
  // tabulator. Kolonne F bærer et mål som fritekst.
  const streng = ['131', 'Yc', 'a31', 'd2.004', 'f2.5', 'g12.208'].join('\t')

  it('peker ut kolonnene som sier det samme som fila', () => {
    // Bare D er rettet. F og G står som de sto.
    const rad = [
      { box: 'D' as const, ref: '1.3' },
      { box: 'F' as const, ref: '2.5' },
      { box: 'G' as const, ref: '12.2NE' },
    ]
    expect([...uendredeKolonner(streng, rad)].sort()).toEqual(['F', 'G'])
  })

  it('lar et mål i kolonne F slippe å bli kodet om til et symbolnummer', () => {
    // Dette er grunnen til at de urørte holdes utenfor: skriveren ville kodet
    // «2.5» som «2.005», som leses tilbake likt og derfor slapp gjennom
    // kontrollen — med et annet mål i fila OCAD åpner.
    expect(ocadKolonner([{ box: 'F', ref: '2.5' }]).felt.get('f')).toBe('2.005')
    expect(uendredeKolonner(streng, [{ box: 'F', ref: '2.5' }]).has('F')).toBe(true)
  })

  it('regner ikke en kolonne som er rettet, som uendret', () => {
    expect(uendredeKolonner(streng, [{ box: 'G', ref: '12.2N' }]).size).toBe(0)
  })

  it('regner ikke en kolonne fila mangler, som uendret', () => {
    expect(uendredeKolonner(streng, [{ box: 'E', ref: '8.5' }]).size).toBe(0)
  })
})

describe.skipIf(!harFil)('skrivOcad mot en ekte løypefil', () => {
  const original = () => somArrayBuffer(FIL)
  // Testene her snakker filas eget språk — postkoden. Appens post-id bærer i
  // tillegg hvor den kom fra, se lib/postid.ts, og det er ikke det fila heter.
  const post = (ev: EventData, kode: string) =>
    ev.controls.find((c) => filId(c.id) === kode) as Control
  const koder = (ider: string[]) => ider.map(filId)

  /** Alt appen leser, som én streng — til å slå fast at ingenting annet flyttet seg. */
  // Strekkene i en løypevisning som skrives på nytt, regnes ut igjen fra
  // hundredels millimeter: likt til tusendelen.
  const avtrykk = (ev: EventData, uten: string[] = []) =>
    JSON.stringify(
      {
      title: ev.title,
      mapScale: ev.mapScale,
      printScale: ev.printScale,
      controls: ev.controls.filter((c) => !uten.includes(filId(c.id))),
      courses: ev.courses.map((c) => ({ ...c, lengthM: undefined })),
      // Visningene som skrives på nytt, havner bakerst: rekkefølgen sier ingenting.
      legs: [...(ev.legs ?? [])].sort((a, b) =>
        `${a.courseId}|${a.fromId}|${a.toId}`.localeCompare(`${b.courseId}|${b.fromId}|${b.toId}`),
      ),
      },
      (_, v) => (typeof v === 'number' ? Math.round(v * 1000) / 1000 : v),
    )

  it('flytter posten, og bare den', async () => {
    const buffer = original()
    const før = await les(buffer)
    const mål = post(før, '31')

    const { buffer: ut, merknader } = await skrivOcad(buffer, [
      { controlId: '31', posisjon: { x: mål.x + 20, y: mål.y - 12.5 } },
    ])
    expect(merknader).toEqual([])

    const etter = await les(ut)
    expect(post(etter, '31').x).toBeCloseTo(mål.x + 20, 2)
    expect(post(etter, '31').y).toBeCloseTo(mål.y - 12.5, 2)
    expect(avtrykk(etter, ['31'])).toBe(avtrykk(før, ['31']))
  })

  it('runder til hundredels millimeter, som er det fila har', async () => {
    const buffer = original()
    const { buffer: ut } = await skrivOcad(buffer, [
      { controlId: '32', posisjon: { x: 79.061, y: 65.944 } },
    ])
    const etter = await les(ut)
    expect(post(etter, '32').x).toBe(79.06)
    expect(post(etter, '32').y).toBe(65.94)
  })

  it('skriver ny beskrivelse på plass i objektstrengen', async () => {
    const buffer = original()
    const før = await les(buffer)
    // Posten har D og G fra før: "1031  Yc  a31  d1.010  g12.107"
    expect(post(før, '31').descriptions).toEqual([
      { box: 'D', ref: '1.10' },
      { box: 'G', ref: '12.1SE' },
    ])

    const { buffer: ut, merknader } = await skrivOcad(buffer, [
      {
        controlId: '31',
        beskrivelse: [
          { box: 'C', ref: '0.1S' },
          { box: 'D', ref: '2.4' },
        ],
      },
    ])
    expect(merknader).toEqual([])

    const etter = await les(ut)
    expect(post(etter, '31').descriptions).toEqual([
      { box: 'C', ref: '0.1S' },
      { box: 'D', ref: '2.4' },
    ])
    expect(avtrykk(etter, ['31'])).toBe(avtrykk(før, ['31']))
  })

  it('flytter objektet bakerst når beskrivelsen ikke får plass der den sto', async () => {
    const buffer = original()
    const før = await les(buffer)
    const { buffer: ut, merknader } = await skrivOcad(buffer, [
      {
        controlId: '31',
        // Alle seks kolonnene fylt: for lang for de 64 byte posten har.
        beskrivelse: [
          { box: 'C', ref: '0.2NE' },
          { box: 'D', ref: '5.2' },
          { box: 'E', ref: '5.2' },
          { box: 'F', ref: '10.1' },
          { box: 'G', ref: '12.2W' },
          { box: 'H', ref: '13.2' },
        ],
      },
    ])
    expect(merknader).toEqual([])
    expect(ut.byteLength).toBeGreaterThan(buffer.byteLength)

    const etter = await les(ut)
    expect(post(etter, '31').descriptions).toEqual([
      { box: 'C', ref: '0.2NE' },
      { box: 'D', ref: '5.2' },
      { box: 'E', ref: '5.2' },
      { box: 'F', ref: '10.1' },
      { box: 'G', ref: '12.2W' },
      { box: 'H', ref: '13.2' },
    ])
    // Objektet er skrevet et nytt sted, men fila er ellers den samme.
    expect(avtrykk(etter, ['31'])).toBe(avtrykk(før, ['31']))
  })

  it('sier fra og lar kolonnen stå når symbolet ikke kan skrives', async () => {
    const buffer = original()
    const { buffer: ut, merknader } = await skrivOcad(buffer, [
      {
        controlId: '31',
        beskrivelse: [
          { box: 'D', ref: '1.10' },
          { box: 'G', ref: '12.12NE' },
        ],
      },
    ])
    expect(merknader).toHaveLength(1)
    expect(merknader[0]).toContain('kolonne G')

    // Kolonnen står med det løypeleggeren satte: 12.1 mot sørøst.
    const etter = await les(ut)
    expect(post(etter, '31').descriptions).toEqual([
      { box: 'D', ref: '1.10' },
      { box: 'G', ref: '12.1SE' },
    ])
  })

  /** En kode ingen post i fila har fra før, med like mange tegn som `som`. */
  const ledigKode = (ev: EventData, som: string) => {
    const brukt = new Set(ev.controls.map((c) => filId(c.id)))
    for (let n = 31; n < 999; n++) {
      const kode = String(n)
      if (kode.length === som.length && !brukt.has(kode)) return kode
    }
    throw new Error('Fant ingen ledig postkode i fila.')
  }

  it('skriver ny postkode alle stedene den står', async () => {
    const buffer = original()
    const før = await les(buffer)
    const iLøyper = før.courses.filter((c) => koder(c.controlIds).includes('31'))
    expect(iLøyper.length).toBeGreaterThan(1)
    const ny = ledigKode(før, '31')

    const { buffer: ut, merknader } = await skrivOcad(buffer, [
      { controlId: '31', kode: ny },
    ])
    expect(merknader).toEqual([])

    const etter = await les(ut)
    expect(post(etter, ny)).toBeTruthy()
    expect(post(etter, '31')).toBeUndefined()
    // Løypene må ha fulgt med, ellers har posten falt ut av dem.
    for (const løype of iLøyper) {
      const ny2 = etter.courses.find((c) => c.name === løype.name)!
      expect(koder(ny2.controlIds)).toEqual(
        koder(løype.controlIds).map((kode) => (kode === '31' ? ny : kode)),
      )
    }
    // Og strekkene, som peker på postkodene, skal fortsatt henge sammen.
    const tegnet = (e: EventData) => (e.legs ?? []).filter((l) => l.bends.length || l.klipp?.length)
    expect(tegnet(etter).length).toBe(tegnet(før).length)
  })

  it('skriver en kode med et annet antall tegn', async () => {
    const buffer = original()
    const { buffer: ut, merknader } = await skrivOcad(buffer, [
      { controlId: '31', kode: '131' },
    ])
    expect(merknader).toEqual([])

    const etter = await les(ut)
    expect(post(etter, '31')).toBeUndefined()
    expect(post(etter, '131')).toBeTruthy()
  })

  it('bytter koder mellom to poster når begge er med', async () => {
    const buffer = original()
    const før = await les(buffer)
    const a = post(før, '31')
    const b = post(før, '32')
    const [aKode, bKode] = [filId(a.id), filId(b.id)]

    const { buffer: ut, merknader } = await skrivOcad(buffer, [
      { controlId: aKode, kode: bKode },
      { controlId: bKode, kode: aKode },
    ])
    expect(merknader).toEqual([])

    // Kodene har byttet plass, så postene har byttet både beskrivelse og sted.
    const etter = await les(ut)
    expect(post(etter, bKode)).toMatchObject({ x: a.x, y: a.y })
    expect(post(etter, aKode)).toMatchObject({ x: b.x, y: b.y })
    expect(post(etter, bKode).descriptions).toEqual(a.descriptions)
    expect(etter.controls.length).toBe(før.controls.length)

    // Og løypene har fått kodene byttet der de sto.
    for (const løype of før.courses) {
      const ny = etter.courses.find((c) => c.name === løype.name)!
      expect(koder(ny.controlIds)).toEqual(
        koder(løype.controlIds).map((kode) =>
          kode === aKode ? bKode : kode === bKode ? aKode : kode,
        ),
      )
    }
  })

  it('foreslår bytte når koden er tatt av en post som beholder den', async () => {
    const { buffer: ut, merknader } = await skrivOcad(original(), [
      { controlId: '31', kode: '32' },
    ])
    expect(merknader).toHaveLength(1)
    expect(merknader[0]).toContain('alt i bruk')
    expect(merknader[0]).toContain('post 32 til 31')

    // Ingen av de to har mistet koden sin i mellomtiden.
    const etter = await les(ut)
    expect(post(etter, '31')).toBeTruthy()
    expect(post(etter, '32')).toBeTruthy()
  })

  it('trekker hele kjeden når det ene leddet ikke kan skrives', async () => {
    const buffer = original()
    const før = await les(buffer)
    // 31 skal ta 32-koden, 32 skal ta 33-koden — men 33 beholder sin. Da blir
    // ikke 32 ledig heller, og hele kjeden må stå.
    const { buffer: ut, merknader } = await skrivOcad(buffer, [
      { controlId: '31', kode: '32' },
      { controlId: '32', kode: '33' },
    ])
    expect(merknader).toHaveLength(2)
    expect(merknader.join(' ')).toContain('alt i bruk')
    expect(merknader.join(' ')).toContain('blir ikke ledig')

    const etter = await les(ut)
    expect(post(etter, '31')).toBeTruthy()
    expect(post(etter, '32')).toBeTruthy()
    expect(etter.controls.length).toBe(før.controls.length)
  })

  it('nekter en kode som alt er i bruk på en annen post', async () => {
    const buffer = original()
    const før = await les(buffer)
    const opptatt = før.controls.find(
      (c) => filId(c.id) !== '31' && filId(c.id).length === 2,
    )!

    const { buffer: ut, merknader } = await skrivOcad(buffer, [
      { controlId: '31', kode: filId(opptatt.id) },
    ])
    expect(merknader).toHaveLength(1)
    expect(merknader[0]).toContain('alt i bruk')

    // Begge postene står med sin egen kode, og løypene er urørt.
    const etter = await les(ut)
    expect(post(etter, '31')).toBeTruthy()
    expect(etter.controls.length).toBe(før.controls.length)
  })

  it('skriver flere rettelser i samme fil', async () => {
    const buffer = original()
    const før = await les(buffer)
    const ny = ledigKode(før, '31')
    const { buffer: ut } = await skrivOcad(buffer, [
      { controlId: '31', posisjon: { x: 40, y: 40 }, kode: ny },
      { controlId: '32', beskrivelse: [{ box: 'D', ref: '3.7' }] },
    ])

    const etter = await les(ut)
    expect(post(etter, ny)).toMatchObject({ x: 40, y: 40 })
    expect(post(etter, '32').descriptions).toEqual([{ box: 'D', ref: '3.7' }])
    expect(etter.controls.length).toBe(før.controls.length)
  })

  it('sier fra om poster den ikke finner igjen', async () => {
    const { merknader } = await skrivOcad(original(), [
      { controlId: '999', kode: '998' },
    ])
    expect(merknader).toHaveLength(1)
    expect(merknader[0]).toContain('999')
  })

  it('gir løypa slik den faktisk står i den skrevne fila', async () => {
    const buffer = original()
    const før = await les(buffer)
    const nyKode = ledigKode(før, '31')

    const { buffer: ut, event } = await skrivOcad(buffer, [
      { controlId: '31', posisjon: { x: 40, y: 40 }, kode: nyKode },
    ])

    // Ikke en utgave bygget av det som var ment: det fila fikk.
    expect(event.controls).toEqual((await les(ut)).controls)
    expect(post(event, nyKode)).toMatchObject({ x: 40, y: 40 })
    expect(post(event, '31')).toBeUndefined()
  })

  it('lar en post som fikk ny kode rettes én gang til', async () => {
    // Her satt feilen: postkoden er alt posten heter i OCAD, så etter en
    // omkoding kjenner fila den under det nye navnet. Bygde vi versjonen av
    // intensjonen framfor av fila, ville den stått igjen med det gamle navnet,
    // og neste rettelse ville lett etter en post fila ikke har lenger.
    const buffer = original()
    const nyKode = ledigKode(await les(buffer), '31')

    const første = await skrivOcad(buffer, [{ controlId: '31', kode: nyKode }])
    expect(første.merknader).toEqual([])

    // Posten slik versjonen nå kjenner den — det er denne id-en en ny rettelse
    // ville tatt utgangspunkt i, se `postendringer` i lib/tilbakeskriving.ts.
    const omkodet = post(første.event, nyKode)
    const andre = await skrivOcad(første.buffer, [
      { controlId: filId(omkodet.id), posisjon: { x: 45, y: 55 } },
    ])

    expect(andre.merknader).toEqual([])
    expect(post(andre.event, nyKode)).toMatchObject({ x: 45, y: 55 })
  })

  it('lar fila være når det ikke er noe å rette', async () => {
    const buffer = original()
    const { buffer: ut, merknader } = await skrivOcad(buffer, [])
    expect(merknader).toEqual([])
    expect(new Uint8Array(ut)).toEqual(new Uint8Array(buffer))
  })
})

describe.skipIf(!existsSync(KART))('skrivOcad mot en fil uten løyper', () => {
  it('nekter å skrive i en gammel OCAD-versjon', async () => {
    // Bakgrunnskartet er lagret i OCAD 11, som ikke har objektstrenger.
    await expect(skrivOcad(somArrayBuffer(KART), [])).rejects.toThrow(
      /OCAD-versjon 11/,
    )
  })
})

/**
 * En OCAD 12-fil bygget for hånd, med én post.
 *
 * Den ekte løypefila er ikke med i repoet, og da hoppes testene over som
 * trenger den. Disse skal alltid kjøre, så de lager fila si selv: filhodet, én
 * blokk i objektindeksen, og ett punktobjekt med objektstrengen i UTF-16 —
 * akkurat det skriveren leser og patcher, og ikke noe mer.
 */
function syntetiskOcad(objektstreng: string): ArrayBuffer {
  const INDEKS = 64
  const OBJEKT = INDEKS + 4 + 256 * 40
  // Romslig plass til strengen, så en litt lengre en kan skrives der den står.
  const ENHETER = 8
  const dv = new DataView(new ArrayBuffer(OBJEKT + 56 + 8 + ENHETER * 8))

  // Filhodet: merket, versjonen og pekeren til objektindeksen.
  dv.setUint16(0, 0x0cad, true)
  dv.setInt16(4, 12, true)
  dv.setUint32(12, INDEKS, true)

  // Indeksoppføringen: rektangelet rundt posten, hvor objektet ligger, og at
  // det er et vanlig punktobjekt som ikke er slettet.
  const oppføring = INDEKS + 4
  ;[1700, 1700, 2300, 2300].forEach((v, i) =>
    dv.setInt32(oppføring + i * 4, v << 8, true),
  )
  dv.setInt32(oppføring + 16, OBJEKT, true)
  dv.setInt32(oppføring + 20, 1 + ENHETER, true)
  dv.setInt32(oppføring + 24, 703000, true)
  dv.setUint8(oppføring + 28, 1)
  dv.setUint8(oppføring + 30, 1)

  // Objektet: symbolet, én koordinat i (20 mm, 20 mm), og strengen.
  dv.setInt32(OBJEKT, 703000, true)
  dv.setUint8(OBJEKT + 4, 1)
  dv.setUint32(OBJEKT + 44, 1, true)
  dv.setUint16(OBJEKT + 50, ENHETER, true)
  dv.setInt32(OBJEKT + 56, 2000 << 8, true)
  dv.setInt32(OBJEKT + 60, 2000 << 8, true)
  for (let i = 0; i < objektstreng.length; i++) {
    dv.setUint16(OBJEKT + 64 + i * 2, objektstreng.charCodeAt(i), true)
  }
  return dv.buffer
}

describe('skrivOcad mot en syntetisk løypefil', () => {
  // Høyden i F er fritekst: en skrent på to og en halv meter.
  const STRENG = '131\tYc\ta31\td2.004\tf2.5'
  const original = () => syntetiskOcad(STRENG)

  /** Objektstrengen til den ene posten, slik den står i fila: tekst og byte. */
  const objektstreng = async (buffer: ArrayBuffer) => {
    const [objekt] = (await lesOcad(buffer)).objects as unknown as {
      objectString: string
      nItem: number
      nObjectString: number
      objIndex: { pos: number }
    }[]
    const start = objekt.objIndex.pos + 56 + objekt.nItem * 8
    return {
      tekst: objekt.objectString,
      bytes: new Uint8Array(buffer.slice(start, start + objekt.nObjectString * 8)),
    }
  }

  it('lar et mål i kolonne F stå når det bare er D som rettes', async () => {
    const buffer = original()
    const [post] = (await les(buffer)).controls
    expect(post.descriptions).toEqual([
      { box: 'D', ref: '2.4' },
      { box: 'F', ref: '2.5' },
    ])

    // Hele raden følger med rettelsen, slik `postendringer` sender den.
    const { buffer: ut, merknader, event } = await skrivOcad(buffer, [
      {
        controlId: '31',
        beskrivelse: [
          { box: 'D', ref: '1.3' },
          { box: 'F', ref: '2.5' },
        ],
      },
    ])
    expect(merknader).toEqual([])
    expect(event.controls[0].descriptions).toEqual([
      { box: 'D', ref: '1.3' },
      { box: 'F', ref: '2.5' },
    ])

    // Her satt feilen: «2.5» ble kodet som et symbolnummer og skrevet «2.005»,
    // som leses tilbake som «2.5» — så bare selve strengen i fila avslører det.
    const { tekst } = await objektstreng(ut)
    expect(tekst.split('\t')).toContain('f2.5')
    expect(tekst).not.toContain('f2.005')
    expect(tekst.split('\t')).toContain('d1.003')
  })

  it('skriver kolonne F når det er den som er rettet', async () => {
    const { buffer: ut, merknader, event } = await skrivOcad(original(), [
      {
        controlId: '31',
        beskrivelse: [
          { box: 'D', ref: '2.4' },
          { box: 'F', ref: '11.1NE' },
        ],
      },
    ])
    expect(merknader).toEqual([])
    expect(event.controls[0].descriptions).toEqual([
      { box: 'D', ref: '2.4' },
      { box: 'F', ref: '11.1NE' },
    ])

    const { tekst } = await objektstreng(ut)
    expect(tekst.split('\t')).toContain('f11.108')
    // D er ikke rettet, og står som fila hadde den.
    expect(tekst.split('\t')).toContain('d2.004')
  })

  it('flytter posten uten å røre objektstrengen', async () => {
    const buffer = original()
    const { buffer: ut, merknader, event } = await skrivOcad(buffer, [
      { controlId: '31', posisjon: { x: 33.5, y: 12.25 } },
    ])
    expect(merknader).toEqual([])
    expect(event.controls[0]).toMatchObject({ x: 33.5, y: 12.25 })

    const før = await objektstreng(buffer)
    const etter = await objektstreng(ut)
    expect(etter.tekst).toBe(STRENG)
    expect(etter.bytes).toEqual(før.bytes)
  })
})
