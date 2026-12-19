/** To teiger slik WFS-en til Kartverket gir dem (forkortet), bredde før lengde. */
export const GML = `<?xml version='1.0' encoding='UTF-8'?>
<wfs:FeatureCollection>
  <wfs:member>
    <app:Teig gml:id="teig.1">
      <app:teigareal><app:Areal><app:lagretBeregnetAreal>12400.5</app:lagretBeregnetAreal></app:Areal></app:teigareal>
      <app:område><gml:Polygon><gml:exterior><gml:LinearRing>
        <gml:posList>59.910 10.480 59.910 10.490 59.920 10.490 59.920 10.480 59.910 10.480</gml:posList>
      </gml:LinearRing></gml:exterior><gml:interior><gml:LinearRing>
        <gml:posList>59.912 10.482 59.912 10.483 59.913 10.483 59.912 10.482</gml:posList>
      </gml:LinearRing></gml:interior></gml:Polygon></app:område>
      <app:kommunenummer>3201</app:kommunenummer>
      <app:kommunenavn>BÆRUM</app:kommunenavn>
      <app:matrikkelenhet><app:Matrikkelenhet>
        <app:kommunenummer>3201</app:kommunenummer>
        <app:gardsnummer>44</app:gardsnummer>
        <app:bruksnummer>3</app:bruksnummer>
        <app:bruksnavn>NORDRE HAUGEN &amp; CO</app:bruksnavn>
        <app:matrikkelenhetstype>Grunneiendom</app:matrikkelenhetstype>
      </app:Matrikkelenhet></app:matrikkelenhet>
    </app:Teig>
  </wfs:member>
  <wfs:member>
    <app:Teig gml:id="teig.2">
      <app:teigareal><app:Areal><app:lagretBeregnetAreal>500</app:lagretBeregnetAreal></app:Areal></app:teigareal>
      <app:område><gml:Polygon><gml:exterior><gml:LinearRing>
        <gml:posList>59.950 10.600 59.950 10.610 59.960 10.610 59.950 10.600</gml:posList>
      </gml:LinearRing></gml:exterior></gml:Polygon></app:område>
      <app:kommunenavn>BÆRUM</app:kommunenavn>
      <app:matrikkelenhet><app:Matrikkelenhet>
        <app:kommunenummer>3201</app:kommunenummer>
        <app:gardsnummer>45</app:gardsnummer>
        <app:bruksnummer>1</app:bruksnummer>
        <app:seksjonsnummer>2</app:seksjonsnummer>
        <app:matrikkelenhetstype>Seksjon</app:matrikkelenhetstype>
      </app:Matrikkelenhet></app:matrikkelenhet>
    </app:Teig>
  </wfs:member>
</wfs:FeatureCollection>`

/** Et statlig sikra friluftslivsområde over den første teigen, som GeoJSON fra ArcGIS. */
export const FRILUFTSLIV = {
  type: 'FeatureCollection',
  features: [
    {
      type: 'Feature',
      properties: { omraade_navn: 'Haugenmarka', faktaark: 'https://faktaark.naturbase.no/?id=FS1' },
      geometry: {
        type: 'MultiPolygon',
        coordinates: [
          [
            [
              [10.479, 59.909],
              [10.491, 59.909],
              [10.491, 59.921],
              [10.479, 59.921],
              [10.479, 59.909],
            ],
          ],
        ],
      },
    },
  ],
}

/** Et skytefelt langt unna kartet, som GML fra Forsvarsbygg. */
export const SKYTEFELT = `<wfs:FeatureCollection><wfs:member>
  <app:SkyteOgØvingsfelt gml:id="s.1">
    <app:område><gml:Polygon><gml:exterior><gml:LinearRing>
      <gml:posList>60.81 11.46 60.81 11.56 60.88 11.56 60.81 11.46</gml:posList>
    </gml:LinearRing></gml:exterior></gml:Polygon></app:område>
    <app:skytefeltNavn>Terningmoen skyte- og øvingsfelt</app:skytefeltNavn>
  </app:SkyteOgØvingsfelt>
</wfs:member></wfs:FeatureCollection>`
