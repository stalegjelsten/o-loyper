import { existsSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  GAMMEL_OMAP_FEIL,
  OMAP_DASH,
  OMAP_HULL,
  OMAP_KURVE_START,
  OMAP_LUKK,
  erOmap,
  lesOmapFil,
  lesOmapKoordinatsystem,
  omapFormat,
} from './omapLes'
import { mmToWgs84 } from './geo'
import { georefFromMap } from './ocadGeoref'

const koder = (tekst: string) => new TextEncoder().encode(tekst).buffer as ArrayBuffer

const ENKEL_OMAP = `<?xml version="1.0" encoding="UTF-8"?>
<map xmlns="http://openorienteering.org/apps/mapper/xml/v2" version="9">
<notes></notes>
<georeferencing scale="4000" declination="2.35" grivation="0.37">
  <ref_point x="10" y="35"/>
  <projected_crs id="UTM">
    <spec language="PROJ.4">+proj=utm +datum=WGS84 +zone=32</spec>
    <parameter>32 N</parameter>
    <ref_point x="696686.398978" y="5347699.134904"/>
  </projected_crs>
  <geographic_crs id="Geographic coordinates">
    <spec language="PROJ.4">+proj=latlong +datum=WGS84</spec>
    <ref_point_deg lat="48.25195669" lon="11.64973926"/>
  </geographic_crs>
</georeferencing>
<colors count="3">
  <color priority="0" name="Purple" c="0.2" m="1" y="0" k="0" opacity="1">
    <spotcolors><namedcolor>PURPLE</namedcolor></spotcolors>
    <cmyk method="custom"/><rgb method="cmyk" r="0.8" g="0" b="1"/>
  </color>
  <color priority="1" name="Black" c="0" m="0" y="0" k="1" opacity="1">
    <spotcolors knockout="true"><namedcolor>BLACK</namedcolor></spotcolors>
    <cmyk method="custom"/><rgb method="cmyk" r="0" g="0" b="0"/>
  </color>
  <color priority="2" name="Blue" c="0.87" m="0.18" y="0" k="0" opacity="1">
    <cmyk method="custom"/><rgb method="custom" r="0" g="0.5" b="1"/>
  </color>
</colors>
<barrier version="6" required="0.6.0">
<symbols count="5">
  <symbol type="1" id="10" code="204" name="Boulder">
    <point_symbol rotatable="true" inner_radius="250" inner_color="1" outer_width="100" outer_color="0" elements="0"/>
  </symbol>
  <symbol type="2" id="20" code="505" name="Footpath">
    <line_symbol color="1" line_width="250" join_style="2" cap_style="0" dashed="true" dash_length="2000" break_length="400" dashes_in_group="1">
      <borders><border color="0" width="70" shift="35" dashed="false"/></borders>
    </line_symbol>
  </symbol>
  <symbol type="4" id="30" code="301" name="Lake">
    <area_symbol inner_color="2" min_area="0" patterns="1">
      <pattern type="1" angle="0.785398" rotatable="true" line_spacing="500" line_offset="0" offset_along_line="0" color="1" line_width="100"/>
    </area_symbol>
  </symbol>
  <symbol type="16" id="40" code="301.1" name="Impassable lake">
    <combined_symbol parts="2">
      <part symbol="30"/>
      <part private="true">
        <symbol type="2" code="301.2" name="Bank line">
          <line_symbol color="1" line_width="180" join_style="1" cap_style="0"/>
        </symbol>
      </part>
    </combined_symbol>
  </symbol>
  <symbol type="8" id="50" code="603" name="Spot height">
    <text_symbol rotatable="true">
      <font family="Arial" size="1500" bold="true"/>
      <text color="1" line_spacing="1.2"/>
    </text_symbol>
  </symbol>
</symbols>
<parts count="1" current="0">
  <part name="default">
    <objects count="4">
      <object type="0" symbol="10" rotation="0.5"><coords count="1">10000 -20000;</coords></object>
      <object type="1" symbol="20"><coords count="2">0 0 32;10000 -5000;</coords></object>
      <object type="1" symbol="40"><coords count="4">0 0;10000 0;10000 10000;0 10000 18;</coords><pattern rotation="0.25"><coord x="5000" y="-5000"/></pattern></object>
      <object type="4" symbol="50" rotation="0.1" h_align="1" v_align="2"><coords count="1">15000 5000;</coords><text>375 &amp; co</text></object>
    </objects>
  </part>
</parts>
</barrier>
</map>`

describe('omapFormat og erOmap', () => {
  it('kjenner igjen XML-basert .omap og .xmap', () => {
    expect(omapFormat(koder(ENKEL_OMAP))).toBe('xml')
    expect(erOmap(koder(ENKEL_OMAP))).toBe(true)
  })

  it('kjenner igjen UTF-8 BOM foran XML', () => {
    const tekst = new TextEncoder().encode(ENKEL_OMAP)
    const medBom = new Uint8Array(tekst.length + 3)
    medBom.set([0xef, 0xbb, 0xbf], 0)
    medBom.set(tekst, 3)
    expect(omapFormat(medBom)).toBe('xml')
  })

  it('skiller gammelt binært OOMapper-format fra moderne XML', () => {
    const gammel = new Uint8Array([0x4f, 0x4d, 0x41, 0x50, 0x1d, 0x00, 0x00, 0x00])
    expect(omapFormat(gammel)).toBe('gammel')
    expect(erOmap(gammel)).toBe(false)
    expect(() => lesOmapFil(gammel)).toThrow(GAMMEL_OMAP_FEIL)
  })

  it('avviser OCAD og PNG', () => {
    const ocad = new Uint8Array([0xad, 0x0c, 0x00, 0x00, 0x0c, 0x00])
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
    expect(omapFormat(ocad)).toBeNull()
    expect(omapFormat(png)).toBeNull()
  })
})

describe('lesOmapFil', () => {
  it('leser farger, overtrykk, symboler, kombinerte symboler og objekter', () => {
    const kart = lesOmapFil(koder(ENKEL_OMAP))
    expect(kart.versjon).toBe(9)
    expect(kart.farger).toHaveLength(3)
    expect(kart.farger[0]).toMatchObject({ prioritet: 0, navn: 'Purple', overtrykk: true })
    expect(kart.farger[1]).toMatchObject({ prioritet: 1, navn: 'Black', overtrykk: false })
    expect(kart.farger[2]).toMatchObject({ prioritet: 2, navn: 'Blue', overtrykk: false })

    // Punktsymbol
    const s10 = kart.symboler.get(10)
    expect(s10?.type).toBe(1)
    if (s10?.type === 1) {
      expect(s10.indreRadius).toBeCloseTo(0.25)
      expect(s10.ytreBredde).toBeCloseTo(0.1)
    }

    // Linjesymbol med symmetriske kanter
    const s20 = kart.symboler.get(20)
    expect(s20?.type).toBe(2)
    if (s20?.type === 2) {
      expect(s20.bredde).toBeCloseTo(0.25)
      expect(s20.stiplet).toBe(true)
      expect(s20.venstreKant?.bredde).toBeCloseTo(0.07)
      expect(s20.høyreKant?.forskyvning).toBeCloseTo(0.035)
    }

    // Kombinert symbol med både referanse og privat delsymbol
    const s40 = kart.symboler.get(40)
    expect(s40?.type).toBe(16)
    if (s40?.type === 16) {
      expect(s40.deler).toHaveLength(2)
      expect(s40.deler[0]).toEqual({ symbolId: 30 })
      expect('privat' in s40.deler[1]! && s40.deler[1].privat.type).toBe(2)
    }

    // Objekter: mikrometer og y-ned konvertert til mm og y-opp
    expect(kart.objekter).toHaveLength(4)
    expect(kart.objekter[0]).toMatchObject({
      type: 0,
      symbol: 10,
      rotasjon: -0.5,
      punkter: [{ x: 10, y: 20, flagg: 0 }],
    })
    expect(kart.objekter[1]?.punkter).toEqual([
      { x: 0, y: 0, flagg: OMAP_DASH },
      { x: 10, y: 5, flagg: 0 },
    ])
    expect(kart.objekter[2]?.punkter[3]).toEqual({
      x: 0,
      y: -10,
      flagg: OMAP_HULL | OMAP_LUKK,
    })
    expect(kart.objekter[2]?.rotasjon).toBeCloseTo(0.25)
    expect(kart.objekter[2]?.mønsterOpprinnelse).toEqual({ x: 5, y: 5 })
    expect(kart.objekter[3]).toMatchObject({
      type: 4,
      symbol: 50,
      rotasjon: -0.1,
      tekst: '375 & co',
      hJuster: 1,
      vJuster: 2,
    })
  })

  it('regner georefereringen nøyaktig tilbake til WGS84 (inkl. papirets ref_point og grivasjon)', () => {
    const kart = lesOmapFil(koder(ENKEL_OMAP))
    expect(kart.crs.code).toBe(32632)
    expect(kart.crs.scale).toBe(4000)
    expect(kart.crs.grivation).toBeCloseTo(0.37)

    const georef = georefFromMap(kart.crs)
    expect(georef).not.toBeNull()
    // ref_point i XML er (10, 35) i y-ned => (10, -35) i y-opp
    const wgs = mmToWgs84(georef!, 10, -35)
    expect(wgs.lat).toBeCloseTo(48.25195669, 6)
    expect(wgs.lon).toBeCloseTo(11.64973926, 6)

    // Hurtigleseren gir eksakt samme MapCrs
    expect(lesOmapKoordinatsystem(koder(ENKEL_OMAP))).toEqual(kart.crs)
  })

  it('leser .xmap med <coord>-elementer', () => {
    const xmap = `<?xml version="1.0" encoding="UTF-8"?>
<map xmlns="http://openorienteering.org/apps/mapper/xml/v2" version="7">
  <georeferencing scale="10000">
    <projected_crs id="EPSG">
      <spec language="PROJ.4">+init=epsg:25832</spec>
      <parameter>25832</parameter>
      <ref_point x="440000" y="6445000"/>
    </projected_crs>
  </georeferencing>
  <colors count="1"><color priority="0" name="Black" c="0" m="0" y="0" k="1" opacity="1"/></colors>
  <symbols count="1"><symbol type="2" id="0" code="101" name="Contour"><line_symbol color="0" line_width="140"/></symbol></symbols>
  <parts count="1"><part name="default"><objects count="1">
    <object type="1" symbol="0">
      <coords count="4">
        <coord x="0" y="0" flags="1"/>
        <coord x="1000" y="-2000"/>
        <coord x="2000" y="-2000"/>
        <coord x="3000" y="0"/>
      </coords>
    </object>
  </objects></part></parts>
</map>`
    const kart = lesOmapFil(koder(xmap))
    expect(kart.crs.code).toBe(25832)
    expect(kart.objekter[0]?.punkter).toEqual([
      { x: 0, y: 0, flagg: OMAP_KURVE_START },
      { x: 1, y: 2, flagg: 0 },
      { x: 2, y: 2, flagg: 0 },
      { x: 3, y: 0, flagg: 0 },
    ])
  })

  const EKTE_OMAP = process.env.KART_OMAP ?? ''
  it.skipIf(!EKTE_OMAP || !existsSync(EKTE_OMAP))('leser komplett eksempelkart fra OpenOrienteering Mapper', () => {
    const fil = readFileSync(EKTE_OMAP)
    const kart = lesOmapFil(fil)
    expect(kart.farger.length).toBeGreaterThan(0)
    expect(kart.symboler.size).toBeGreaterThan(0)
    expect(kart.objekter.length).toBeGreaterThan(0)
    if (kart.crs.code && kart.georef.refGeo) {
      const geo = georefFromMap(kart.crs)!
      const wgs = mmToWgs84(geo, kart.georef.refMap.x, kart.georef.refMap.y)
      expect(wgs.lat).toBeCloseTo(kart.georef.refGeo.lat, 5)
      expect(wgs.lon).toBeCloseTo(kart.georef.refGeo.lon, 5)
    }
  })
})
