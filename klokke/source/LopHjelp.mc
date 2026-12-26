using Toybox.Application;
using Toybox.Graphics;
using Toybox.Lang;
using Toybox.Math;
using Toybox.Position;
using Toybox.System;
using Toybox.Timer;
using Toybox.WatchUi;

// Hjelp i et klokkeløp: «Vis vei» (pil og avstand) og kartet, åpnet fra
// løpemenyen. Ingen av dem ligger blant skjermene OPP/NED blar i, så et
// feiltrykk ikke gir hjelp. Så lenge en av dem står åpen, merkes strekket
// (`Lop.hjelpVises`), og det vises med † i resultatene. Før start viser de
// vei til starttrekanten, uten merke. Klokka stempler som ellers mens de
// står åpne. BACK lukker.

// Pila og avstanden til posten klokka venter på.
(:loper)
class VeiView extends WatchUi.View {

    var timer as Timer.Timer or Null = null;

    function initialize() {
        View.initialize();
    }

    function onShow() as Void {
        Lop.hjelpVises(true);
        if (timer == null) {
            timer = new Timer.Timer();
            (timer as Timer.Timer).start(method(:onTikk), 250, true);
        }
    }

    function onHide() as Void {
        Lop.hjelpVises(false);
        if (timer != null) {
            (timer as Timer.Timer).stop();
            timer = null;
        }
    }

    function onTikk() as Void {
        WatchUi.requestUpdate();
    }

    function onUpdate(dc as Graphics.Dc) as Void {
        var w = dc.getWidth();
        var h = dc.getHeight();
        var midt = w / 2;
        var lys = Modell.lystTema;
        var bg = lys ? Graphics.COLOR_WHITE : Graphics.COLOR_BLACK;
        var fg = lys ? Graphics.COLOR_BLACK : Graphics.COLOR_WHITE;
        var dempet = lys ? Graphics.COLOR_DK_GRAY : Graphics.COLOR_LT_GRAY;
        var senter = Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER;
        dc.setColor(fg, bg);
        dc.clear();

        var post = Lop.hjelpMaal();
        if (post == null) {
            dc.drawText(midt, h / 2, Graphics.FONT_SMALL, "Ingen post", senter);
            return;
        }
        var art = post[Lop.ART] as Lang.String;
        var navn = "s".equals(art) ? "Start" : "m".equals(art) ? "Mål" : (post[Lop.KODE] as Lang.String);
        dc.setColor(fg, Graphics.COLOR_TRANSPARENT);
        dc.drawText(midt, (h * 0.13).toNumber(), Graphics.FONT_SMALL, navn, senter);

        if (Modell.lat == null || Modell.lon == null) {
            dc.drawText(midt, h / 2, Graphics.FONT_SMALL, "Venter på GPS...", senter);
            return;
        }
        var nord = ((post[Lop.LAT] as Lang.Numeric).toDouble() - (Modell.lat as Lang.Double)) * Modell.METER_PER_GRAD;
        var ost = ((post[Lop.LON] as Lang.Numeric).toDouble() - (Modell.lon as Lang.Double)) * Modell.METER_PER_GRAD * Modell.cosLat;
        var peiling = Math.atan2(ost, nord).toDouble();
        var r = ((w < h ? w : h) * 0.22).toNumber();
        tegnVeipil(dc, midt, (h * 0.47).toNumber(), r, peiling, dempet);

        var d = Math.sqrt(nord * nord + ost * ost).toNumber();
        var tekst = d >= 1000 ? (d / 1000.0).format("%.1f") + " km" : d.toString() + " m";
        dc.setColor(fg, Graphics.COLOR_TRANSPARENT);
        dc.drawText(midt, (h * 0.78).toNumber(), Graphics.FONT_MEDIUM, tekst, senter);
        dc.setColor(dempet, Graphics.COLOR_TRANSPARENT);
        dc.drawText(midt, (h * 0.90).toNumber(), Graphics.FONT_XTINY,
            Lop.iGang() ? "Strekket merkes †" : "Uten merke før start", senter);
    }
}

// Pila mot posten i en kompassring med «N», som på hovedskjermen.
(:loper)
function tegnVeipil(dc as Graphics.Dc, x as Lang.Number, y as Lang.Number, r as Lang.Number,
        peiling as Lang.Double, dempet as Lang.Number) as Void {
    var retning = Modell.klokkeretning();
    var vinkel = retning != null ? (peiling - (retning as Lang.Double)) : peiling;
    var ringR = (r * 1.18).toNumber();
    dc.setColor(dempet, Graphics.COLOR_TRANSPARENT);
    dc.setPenWidth(1);
    dc.drawCircle(x, y, ringR);
    var nordVinkel = retning != null ? -(retning as Lang.Double) : 0.0;
    var nx = x + Math.sin(nordVinkel) * (ringR + 9);
    var ny = y - Math.cos(nordVinkel) * (ringR + 9);
    dc.drawText(nx.toNumber(), ny.toNumber(), Graphics.FONT_XTINY, "N",
        Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER);
    var punkter = [ [0.0d, -1.0d], [0.60d, 0.72d], [0.0d, 0.36d], [-0.60d, 0.72d] ];
    var s = Math.sin(vinkel);
    var c = Math.cos(vinkel);
    var ut = new Lang.Array<Graphics.Point2D>[punkter.size()];
    for (var i = 0; i < punkter.size(); i++) {
        var px = (punkter[i][0] as Lang.Double) * r;
        var py = (punkter[i][1] as Lang.Double) * r;
        ut[i] = [ (x + px * c - py * s).toNumber(), (y + px * s + py * c).toNumber() ] as Graphics.Point2D;
    }
    // Rødt når pila følger kompasset, grått når den bare peker med nord opp.
    dc.setColor(retning != null ? Graphics.COLOR_RED : dempet, Graphics.COLOR_TRANSPARENT);
    dc.fillPolygon(ut);
}

// BACK lukker. LAP-stemplingen hører til løpeskjermen.
(:loper)
class VeiDelegate extends WatchUi.BehaviorDelegate {
    function initialize() {
        BehaviorDelegate.initialize();
    }

    function onBack() as Lang.Boolean {
        WatchUi.popView(WatchUi.SLIDE_DOWN);
        return true;
    }
}

// Kartet med posten klokka venter på, og deg. START bytter mellom
// forhåndsvisning og panorering; BACK lukker.
(:loper :hel)
class LopKartView extends WatchUi.MapView {

    var bla as Lang.Boolean = false;

    function initialize() {
        MapView.initialize();
        // Kartvisningene krasjer uten skjermområde, modus og utsnitt.
        var oppsett = System.getDeviceSettings();
        setScreenVisibleArea(0, 0, oppsett.screenWidth, oppsett.screenHeight);
        setMapMode(WatchUi.MAP_MODE_PREVIEW);
        var post = Lop.hjelpMaal();
        var punkter = [] as Lang.Array<Lang.Array<Lang.Double>>;
        if (post != null) {
            var la = (post[Lop.LAT] as Lang.Numeric).toDouble();
            var lo = (post[Lop.LON] as Lang.Numeric).toDouble();
            punkter.add([la, lo]);
            var ikon = WatchUi.loadResource(Rez.Drawables.PostMaal) as WatchUi.BitmapResource;
            var m = new WatchUi.MapMarker(new Position.Location({ :latitude => la, :longitude => lo, :format => :degrees }));
            m.setLabel(post[Lop.KODE] as Lang.String);
            m.setIcon(ikon, 11, 11);
            // En liste med ett merke: en tom liste krasjer.
            setMapMarker([ m ] as Lang.Array<WatchUi.MapMarker>);
        }
        if (Modell.lat != null && Modell.lon != null) {
            punkter.add([Modell.lat as Lang.Double, Modell.lon as Lang.Double]);
        }
        rammeRundt(punkter);
    }

    function onShow() as Void {
        MapView.onShow();
        Lop.hjelpVises(true);
    }

    function onHide() as Void {
        Lop.hjelpVises(false);
    }

    // Utsnittet rundt posten og deg, med litt luft og minst ~300 m på tvers.
    function rammeRundt(punkter as Lang.Array<Lang.Array<Lang.Double>>) as Void {
        var la0 = 0.0d;
        var lo0 = 0.0d;
        if (punkter.size() > 0) {
            la0 = punkter[0][0];
            lo0 = punkter[0][1];
        }
        var minLat = la0;
        var maxLat = la0;
        var minLon = lo0;
        var maxLon = lo0;
        for (var i = 1; i < punkter.size(); i++) {
            var la = punkter[i][0];
            var lo = punkter[i][1];
            if (la < minLat) { minLat = la; }
            if (la > maxLat) { maxLat = la; }
            if (lo < minLon) { minLon = lo; }
            if (lo > maxLon) { maxLon = lo; }
        }
        var cosLat = Math.cos(Math.toRadians((minLat + maxLat) / 2.0d));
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
        bla = !bla;
        setMapMode(bla ? WatchUi.MAP_MODE_BROWSE : WatchUi.MAP_MODE_PREVIEW);
    }
}

(:loper :hel)
class LopKartDelegate extends WatchUi.BehaviorDelegate {

    var view as LopKartView;

    function initialize(v as LopKartView) {
        BehaviorDelegate.initialize();
        view = v;
    }

    function onSelect() as Lang.Boolean {
        view.byttModus();
        return true;
    }

    function onBack() as Lang.Boolean {
        if (view.bla) {
            view.byttModus();
            return true;
        }
        WatchUi.popView(WatchUi.SLIDE_DOWN);
        return true;
    }
}

// Åpner en av hjelpeskjermene fra løpemenyen.
(:loper)
function visVei() as Void {
    WatchUi.pushView(new VeiView(), new VeiDelegate(), WatchUi.SLIDE_UP);
}

// O-kartet i fliser når klokka og løpet har det (Fliskart.mc), ellers
// klokkens eget kart.
(:loper :hel)
function visLopKart() as Void {
    // Uten kart på klokka og uten telefon er klokkens eget kart bedre enn et
    // hvitt o-kart.
    var synk = (Application.getApp() as KlokkeApp).getSynk();
    var ks = kartstatus();
    if (harFlisKart(true) && (synk.harTelefon() || (ks != null && ks > 0) || !(WatchUi has :MapView))) {
        visFlisKart(true, WatchUi.SLIDE_UP);
    } else if (WatchUi has :MapView) {
        var kart = new LopKartView();
        WatchUi.pushView(kart, new LopKartDelegate(kart), WatchUi.SLIDE_UP);
    }
}
