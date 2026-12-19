using Toybox.Lang;
using Toybox.Math;
using Toybox.Position;
using Toybox.System;
using Toybox.WatchUi;

// Innebygd kartvisning (MapView) for klokker med kart som ikke kan følge deg
// (`MapTrackView`); de som kan, bruker SporKartView under.
// Viser klokkens topokart (eller et lagt inn o-kart som Garmin Custom Map
// .kmz i GARMIN/CustomMaps) med et merke for hver post, kode som etikett:
//
//   rød blink     posten klokka viser vei til nå (Modell.maal)
//   lilla ring    gjenstår i gjeldende modus
//   grønn hake    ferdig i gjeldende modus
//
// Utsnittet rammer inn posten klokka viser vei til og deg selv, så o-kartet
// (KMZ) er stort nok til å leses; uten mål rammer det inn alle postene.
// Egen posisjon tegner MapView selv når klokka har GPS. Dette er skjerm 2 av
// tre, se Sider.mc.
(:arrangor :hel)
class KartView extends WatchUi.MapView {

    var erBlaModus as Lang.Boolean = false;
    var ikonMaal as WatchUi.BitmapResource;
    var ikonGjen as WatchUi.BitmapResource;
    var ikonFerdig as WatchUi.BitmapResource;
    var markorerVersjon as Lang.Number = -1;
    var markorerBareMine as Lang.Boolean = false;
    var markorerValgt as Lang.String or Null = null;

    function initialize() {
        MapView.initialize();
        ikonMaal = WatchUi.loadResource(Rez.Drawables.PostMaal) as WatchUi.BitmapResource;
        ikonGjen = WatchUi.loadResource(Rez.Drawables.PostGjenstaar) as WatchUi.BitmapResource;
        ikonFerdig = WatchUi.loadResource(Rez.Drawables.PostFerdig) as WatchUi.BitmapResource;
        // Kartet fyller hele skjermen. MapView krasjer uten dette.
        var oppsett = System.getDeviceSettings();
        setScreenVisibleArea(0, 0, oppsett.screenWidth, oppsett.screenHeight);
        setMapMode(WatchUi.MAP_MODE_PREVIEW);
        oppdaterMarkorer();
        rammeInn();
    }

    function onShow() as Void {
        MapView.onShow();
        if (markorerUtdatert()) {
            oppdaterMarkorer();
        }
    }

    function markorerUtdatert() as Lang.Boolean {
        if (markorerVersjon != Modell.dataVersjon || markorerBareMine != Modell.bareMine) {
            return true;
        }
        if (markorerValgt == null) {
            return Modell.valgt != null;
        }
        return Modell.valgt == null || !(markorerValgt as Lang.String).equals(Modell.valgt as Lang.String);
    }

    function oppdaterMarkorer() as Void {
        var markorer = Postmerker.lag(ikonMaal, ikonGjen, ikonFerdig);
        // En tom liste krasjer appen («Array should contain at least one
        // MapMarker»), så uten poster tømmes kartet i stedet.
        if (markorer.size() > 0) {
            setMapMarker(markorer);
        } else {
            clear();
        }
        markorerVersjon = Modell.dataVersjon;
        markorerBareMine = Modell.bareMine;
        markorerValgt = Modell.valgt;
    }

    // Utsnittet: målet og deg, når klokka har begge og du er nærmere enn
    // 3 km; ellers målet alene, og uten mål alle postene og deg.
    function rammeInn() as Void {
        var punkter = [] as Lang.Array<Lang.Array<Lang.Double>>;
        var maal = Modell.maal();
        if (maal != null) {
            punkter.add([(maal[Modell.LAT] as Lang.Numeric).toDouble(), (maal[Modell.LON] as Lang.Numeric).toDouble()]);
            var d = Modell.avstand(maal);
            if (d != null && d < 3000.0d) {
                punkter.add([Modell.lat as Lang.Double, Modell.lon as Lang.Double]);
            }
        } else {
            for (var i = 0; i < Modell.poster.size(); i++) {
                var post = Modell.poster[i];
                punkter.add([(post[Modell.LAT] as Lang.Numeric).toDouble(), (post[Modell.LON] as Lang.Numeric).toDouble()]);
            }
            // Og deg, så du finner veien tilbake når postene er ferdige.
            if (Modell.lat != null && Modell.lon != null) {
                punkter.add([Modell.lat as Lang.Double, Modell.lon as Lang.Double]);
            }
        }
        rammeRundt(punkter);
    }

    // Setter utsnittet til en ramme rundt punktene, med litt luft rundt.
    // Uten punkter står kartet der MapView selv legger det.
    function rammeRundt(punkter as Lang.Array<Lang.Array<Lang.Double>>) as Void {
        var n = punkter.size();
        if (n == 0) {
            return;
        }
        var minLat = 90.0d;
        var maxLat = -90.0d;
        var minLon = 180.0d;
        var maxLon = -180.0d;
        for (var i = 0; i < n; i++) {
            var la = punkter[i][0];
            var lo = punkter[i][1];
            if (la < minLat) { minLat = la; }
            if (la > maxLat) { maxLat = la; }
            if (lo < minLon) { minLon = lo; }
            if (lo > maxLon) { maxLon = lo; }
        }
        // 15 % luft på hver side, men minst ~150 m, så én post ikke gir
        // maksimal zoom. Lengdegrader er kortere jo lenger nord.
        var midtLat = (minLat + maxLat) / 2.0d;
        var cosLat = Math.cos(Math.toRadians(midtLat));
        if (cosLat < 0.1d) {
            cosLat = 0.1d;
        }
        var padLat = (maxLat - minLat) * 0.15d;
        if (padLat < 0.00135d) {
            padLat = 0.00135d;
        }
        var padLon = (maxLon - minLon) * 0.15d;
        if (padLon < 0.00135d / cosLat) {
            padLon = 0.00135d / cosLat;
        }
        setMapVisibleArea(
            new Position.Location({ :latitude => maxLat + padLat, :longitude => minLon - padLon, :format => :degrees }),
            new Position.Location({ :latitude => minLat - padLat, :longitude => maxLon + padLon, :format => :degrees })
        );
    }

    function byttModus() as Void {
        erBlaModus = !erBlaModus;
        setMapMode(erBlaModus ? WatchUi.MAP_MODE_BROWSE : WatchUi.MAP_MODE_PREVIEW);
    }
}

// Kartskjermen på klokker som kan følge deg (`MapTrackView`): et vanlig
// kart som når du løper, ikke en oversikt over postene. Kartet holder seg på
// deg og tegner klokkas egen navigasjonspil, og du står i nedre del av
// skjermen så du ser mer av det som ligger foran. Retningen kartet vender
// følger klokkas egen kartinnstilling (Kart → Orientering → Kursen opp);
// en Connect IQ-app kan ikke dreie det selv.
//
// Postene som gjenstår står som merker (målet med rød blink), men styrer
// ikke utsnittet. Ferdige poster er ikke med. START gir panorering og zoom.
(:arrangor :hel)
class SporKartView extends WatchUi.MapTrackView {

    // Halve bredden av utsnittet kartet åpner med, i meter.
    const HALV_M = 300.0d;

    // Hvor langt ned på skjermen du står: midten av den delen av skjermen
    // kartet fokuserer på, som begynner så langt ned. 0,4 gir deg på 70 %.
    const TOPP_ANDEL = 0.4d;

    var erBlaModus as Lang.Boolean = false;
    var ikonMaal as WatchUi.BitmapResource;
    var ikonGjen as WatchUi.BitmapResource;
    var markorerVersjon as Lang.Number = -1;
    var markorerBareMine as Lang.Boolean = false;
    var markorerValgt as Lang.String or Null = null;

    function initialize() {
        MapTrackView.initialize();
        ikonMaal = WatchUi.loadResource(Rez.Drawables.PostMaal) as WatchUi.BitmapResource;
        ikonGjen = WatchUi.loadResource(Rez.Drawables.PostGjenstaar) as WatchUi.BitmapResource;
        // Kartvisningene krasjer uten skjermområde. Området kartet fokuserer
        // på er nedre del av skjermen, så posisjonen havner der, slik Garmins
        // eget eksempel (MapSampleTrackView) gjør; kartet tegnes over hele.
        var oppsett = System.getDeviceSettings();
        var topp = (oppsett.screenHeight * TOPP_ANDEL).toNumber();
        setScreenVisibleArea(0, topp, oppsett.screenWidth, oppsett.screenHeight);
        setMapMode(WatchUi.MAP_MODE_PREVIEW);
        // Et utsnitt må settes, ellers krasjer visningen («Unexpected Type
        // Error»). Kartet holder seg på deg uansett; utsnittet gir
        // målestokken: om lag 600 meter på tvers, som en vanlig kartskjerm.
        // Uten posisjon ennå brukes første post som utgangspunkt.
        var la = 0.0d;
        var lo = 0.0d;
        if (Modell.lat != null && Modell.lon != null) {
            la = Modell.lat as Lang.Double;
            lo = Modell.lon as Lang.Double;
        } else if (Modell.poster.size() > 0) {
            var post = Modell.poster[0];
            la = (post[Modell.LAT] as Lang.Numeric).toDouble();
            lo = (post[Modell.LON] as Lang.Numeric).toDouble();
        }
        var cosLat = Math.cos(Math.toRadians(la));
        if (cosLat < 0.1d) {
            cosLat = 0.1d;
        }
        var halvLat = HALV_M / 111000.0d;
        var halvLon = halvLat / cosLat;
        setMapVisibleArea(
            new Position.Location({ :latitude => la + halvLat, :longitude => lo - halvLon, :format => :degrees }),
            new Position.Location({ :latitude => la - halvLat, :longitude => lo + halvLon, :format => :degrees })
        );
        oppdaterMarkorer();
    }

    function onShow() as Void {
        MapTrackView.onShow();
        if (markorerUtdatert()) {
            oppdaterMarkorer();
        }
    }

    function markorerUtdatert() as Lang.Boolean {
        if (markorerVersjon != Modell.dataVersjon || markorerBareMine != Modell.bareMine) {
            return true;
        }
        if (markorerValgt == null) {
            return Modell.valgt != null;
        }
        return Modell.valgt == null || !(markorerValgt as Lang.String).equals(Modell.valgt as Lang.String);
    }

    function oppdaterMarkorer() as Void {
        // Uten poster igjen (på vei tilbake til bilen) er lista tom, og en
        // tom liste krasjer appen; da tømmes kartet i stedet.
        var markorer = Postmerker.lag(ikonMaal, ikonGjen, null);
        if (markorer.size() > 0) {
            setMapMarker(markorer);
        } else {
            clear();
        }
        markorerVersjon = Modell.dataVersjon;
        markorerBareMine = Modell.bareMine;
        markorerValgt = Modell.valgt;
    }

    function byttModus() as Void {
        erBlaModus = !erBlaModus;
        setMapMode(erBlaModus ? WatchUi.MAP_MODE_BROWSE : WatchUi.MAP_MODE_PREVIEW);
    }
}

// Postmerkene i kartskjermene.
(:arrangor :hel)
module Postmerker {

    // Tak på antall merker, så store arrangementer ikke sprenger minnet.
    // Målet og de gjenstående kommer først, de ferdige fyller opp resten.
    const MAKS = 150;

    // Merkene for postene. Uten `ikonFerdig` er bare de gjenstående med.
    function lag(ikonMaal as WatchUi.BitmapResource, ikonGjen as WatchUi.BitmapResource,
            ikonFerdig as WatchUi.BitmapResource or Null) as Lang.Array<WatchUi.MapMarker> {
        var markorer = [] as Lang.Array<WatchUi.MapMarker>;
        var maal = Modell.maal();
        var maalId = maal != null ? maal[Modell.ID] as Lang.String : null;
        var gjen = Modell.gjenstaaendeIndekser();

        // Ferdige først, så de gjenstående og målet tegnes oppå dem.
        if (ikonFerdig != null) {
            var plass = MAKS - gjen.size();
            for (var i = 0; i < Modell.poster.size() && plass > 0; i++) {
                if (!Modell.gjenstaarStatus(Modell.poster[i])) {
                    markorer.add(lagEn(Modell.poster[i], ikonFerdig, 6));
                    plass--;
                }
            }
        }

        // Gjenstående, nærmeste sist så de havner øverst.
        var antall = gjen.size() < MAKS ? gjen.size() : MAKS;
        var maalMarkor = null as WatchUi.MapMarker or Null;
        for (var i = antall - 1; i >= 0; i--) {
            var post = Modell.poster[gjen[i]];
            if (maalId != null && (post[Modell.ID] as Lang.String).equals(maalId)) {
                maalMarkor = lagEn(post, ikonMaal, 11);
            } else {
                markorer.add(lagEn(post, ikonGjen, 7));
            }
        }
        // Målet aller øverst (også om det falt utenfor taket).
        if (maalMarkor == null && maal != null) {
            maalMarkor = lagEn(maal, ikonMaal, 11);
        }
        if (maalMarkor != null) {
            markorer.add(maalMarkor);
        }
        return markorer;
    }

    // `halv` er halve ikonbredden: ankerpunktet er midt i ikonet, der posten står.
    function lagEn(post as Lang.Array, ikon as WatchUi.BitmapResource, halv as Lang.Number) as WatchUi.MapMarker {
        var m = new WatchUi.MapMarker(new Position.Location({
            :latitude => (post[Modell.LAT] as Lang.Numeric).toDouble(),
            :longitude => (post[Modell.LON] as Lang.Numeric).toDouble(),
            :format => :degrees
        }));
        m.setLabel(post[Modell.KODE] as Lang.String);
        m.setIcon(ikon, halv, halv);
        return m;
    }
}

// Skjerm 2. START bytter mellom forhåndsvisning og panorer/zoom; i
// panoreringsmodus tar kartet knappene selv, og BACK går tilbake til
// forhåndsvisningen. Ellers som de andre skjermene, se SideDelegate.
(:arrangor :hel)
class KartDelegate extends SideDelegate {

    var view as KartView or SporKartView;

    function initialize(kart as KartView or SporKartView) {
        SideDelegate.initialize();
        view = kart;
    }

    function kortStart() as Void {
        view.byttModus();
    }

    function slippTaster() as Lang.Boolean {
        return view.erBlaModus;
    }

    function onSelect() as Lang.Boolean {
        view.byttModus();
        return true;
    }

    function onNextPage() as Lang.Boolean {
        if (view.erBlaModus) {
            return false;
        }
        return SideDelegate.onNextPage();
    }

    function onPreviousPage() as Lang.Boolean {
        if (view.erBlaModus) {
            return false;
        }
        return SideDelegate.onPreviousPage();
    }

    function onBack() as Lang.Boolean {
        if (view.erBlaModus) {
            view.byttModus();
            return true;
        }
        return SideDelegate.onBack();
    }
}
