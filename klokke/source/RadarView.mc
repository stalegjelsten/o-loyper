using Toybox.Graphics;
using Toybox.Lang;
using Toybox.Math;
using Toybox.Timer;
using Toybox.WatchUi;

// Miniradar som viser de nærmeste gjenstående postene rundt deg, rotert etter
// kompasset. Virker på alle klokker (også uten kart) og gjør det lett å velge
// rekkefølge mellom de neste postene i skogen.
//
// OPP / NED zoomer rekkevidden (100 m – 1000 m), START åpner bekreftelse på
// gjeldende målpost, BACK går tilbake til hovedskjermen.
(:arrangor)
class RadarView extends WatchUi.View {

    const REKKEVIDDER = [ 100, 250, 500, 1000 ];
    const MAKS_TEGNET = 16;
    const OPPDATER_MS = 250;

    var zoomIndeks as Lang.Number = 1; // 250 m som standard
    var uiTimer as Timer.Timer or Null = null;
    var cacheIndekser as Lang.Array<Lang.Number> = [] as Lang.Array<Lang.Number>;
    var cacheVersjon as Lang.Number = -1;
    var cacheBareMine as Lang.Boolean = false;
    var cacheLat as Lang.Double or Null = null;
    var cacheLon as Lang.Double or Null = null;

    function initialize() {
        View.initialize();
    }

    function onShow() as Void {
        if (uiTimer == null) {
            uiTimer = new Timer.Timer();
            (uiTimer as Timer.Timer).start(method(:onUiTikk), OPPDATER_MS, true);
        }
    }

    function onHide() as Void {
        if (uiTimer != null) {
            (uiTimer as Timer.Timer).stop();
            uiTimer = null;
        }
    }

    function onUiTikk() as Void {
        WatchUi.requestUpdate();
    }

    function zoom(steg as Lang.Number) as Void {
        zoomIndeks += steg;
        if (zoomIndeks < 0) {
            zoomIndeks = 0;
        }
        if (zoomIndeks >= REKKEVIDDER.size()) {
            zoomIndeks = REKKEVIDDER.size() - 1;
        }
        WatchUi.requestUpdate();
    }

    function onUpdate(dc as Graphics.Dc) as Void {
        var w = dc.getWidth();
        var h = dc.getHeight();
        var cx = w / 2;
        var cy = h / 2;
        // Med plass til buene ved knappene utenfor.
        var radius = (w < h ? w : h) / 2 - Skjerm.maal(dc, 30);

        var lys = Modell.lystTema;
        var bg = lys ? Graphics.COLOR_WHITE : Graphics.COLOR_BLACK;
        var fg = lys ? Graphics.COLOR_BLACK : Graphics.COLOR_WHITE;
        var dempet = lys ? Graphics.COLOR_DK_GRAY : Graphics.COLOR_LT_GRAY;
        var maalFarge = Skjerm.gronn(lys);
        // Lys lilla på svart: den mørke er vanskelig å se.
        var postFarge = lys ? Graphics.COLOR_PURPLE : 0xFF55FF;
        var stor = Skjerm.maal(dc, 8);
        var prikk = Skjerm.maal(dc, 6);

        dc.setColor(fg, bg);
        dc.clear();

        if (Modell.harKvittering()) {
            tegnKvittering(dc, fg, bg, dempet, lys ? Graphics.COLOR_ORANGE : Graphics.COLOR_YELLOW);
            return;
        }
        if (Modell.lat == null || Modell.lon == null) {
            dc.drawText(cx, cy, Graphics.FONT_SMALL, "Venter på GPS...",
                Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER);
            return;
        }

        var maksM = (REKKEVIDDER[zoomIndeks] as Lang.Number).toDouble();
        var retning = Modell.klokkeretning();
        var hRad = retning != null ? (retning as Lang.Double) : 0.0;
        var cosH = Math.cos(hRad);
        var sinH = Math.sin(hRad);

        // Avstandsringer.
        dc.setColor(dempet, Graphics.COLOR_TRANSPARENT);
        dc.setPenWidth(1);
        dc.drawCircle(cx, cy, radius);
        dc.drawCircle(cx, cy, radius / 2);

        // Nord-markør på kanten av radaren.
        var nx = cx - sinH * (radius + 10);
        var ny = cy - cosH * (radius + 10);
        dc.setColor(Graphics.COLOR_RED, Graphics.COLOR_TRANSPARENT);
        dc.drawText(nx.toNumber(), ny.toNumber(), Graphics.FONT_XTINY, "N",
            Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER);

        // Skala øverst til venstre / nederst.
        dc.setColor(dempet, Graphics.COLOR_TRANSPARENT);
        dc.drawText(cx, h - 14, Graphics.FONT_XTINY, (REKKEVIDDER[zoomIndeks] as Lang.Number).toString() + " m",
            Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER);

        var maalPost = Modell.maal();
        var maalId = maalPost != null ? (maalPost[Modell.ID] as Lang.String) : null;
        var lat0 = Modell.lat as Lang.Double;
        var lon0 = Modell.lon as Lang.Double;
        if (cacheVersjon != Modell.dataVersjon || cacheBareMine != Modell.bareMine
                || cacheLat == null || cacheLon == null
                || (cacheLat as Lang.Double) != lat0 || (cacheLon as Lang.Double) != lon0) {
            cacheIndekser = Modell.naermesteIndekser(MAKS_TEGNET);
            cacheVersjon = Modell.dataVersjon;
            cacheBareMine = Modell.bareMine;
            cacheLat = lat0;
            cacheLon = lon0;
        }
        var indekser = cacheIndekser;
        var antall = indekser.size();

        for (var i = antall - 1; i >= 0; i--) {
            var post = Modell.poster[indekser[i]];
            var pid = post[Modell.ID] as Lang.String;
            var erMaal = maalId != null && pid.equals(maalId as Lang.String);

            var nord = ((post[Modell.LAT] as Lang.Numeric).toDouble() - lat0) * Modell.METER_PER_GRAD;
            var ost = ((post[Modell.LON] as Lang.Numeric).toDouble() - lon0) * Modell.METER_PER_GRAD * Modell.cosLat;

            // Roter til skjermkoordinater (+x høyre, +y ned, rett opp = rett fram).
            var sx = ost * cosH - nord * sinH;
            var sy = -(ost * sinH + nord * cosH);

            var d = Math.sqrt(sx * sx + sy * sy);
            var skalert = d > maksM ? (radius / d) : (radius / maksM);
            var px = cx + (sx * skalert).toNumber();
            var py = cy + (sy * skalert).toNumber();

            dc.setColor(erMaal ? maalFarge : postFarge, Graphics.COLOR_TRANSPARENT);
            if (d > maksM) {
                // Utenfor rekkevidde: tegn hul prikk langs kanten.
                dc.setPenWidth(2);
                dc.drawCircle(px, py, erMaal ? stor : prikk);
                dc.setPenWidth(1);
            } else {
                dc.fillCircle(px, py, erMaal ? stor : prikk);
            }
            if (erMaal || d <= maksM) {
                dc.setColor(erMaal ? maalFarge : fg, Graphics.COLOR_TRANSPARENT);
                // Over prikken, eller under øverst på skjermen.
                var ut = (erMaal ? stor : prikk) + dc.getFontHeight(Graphics.FONT_XTINY) / 2;
                dc.drawText(px, py - ut < h * 12 / 100 ? py + ut : py - ut, Graphics.FONT_XTINY, post[Modell.KODE] as Lang.String,
                    Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER);
            }
        }

        // Deg selv i midten (peker rett opp når kompasset er aktivt).
        dc.setColor(fg, Graphics.COLOR_TRANSPARENT);
        dc.fillPolygon([ [cx, cy - 7], [cx + 5, cy + 5], [cx - 5, cy + 5] ]);

        // OPP går nærmere og NED lenger ut, som i klokkas eget kart.
        Skjerm.knapp(dc, Skjerm.OPP, "+", dempet, false);
        Skjerm.knapp(dc, Skjerm.NED, "-", dempet, false);
        if (maalPost != null) {
            Skjerm.knapp(dc, Skjerm.START, Modell.modusKnapp(Modell.modus), dempet, false);
        }
    }
}

(:arrangor)
class RadarDelegate extends WatchUi.BehaviorDelegate {

    var view as RadarView;

    function initialize(radar as RadarView) {
        BehaviorDelegate.initialize();
        view = radar;
    }

    function onPreviousPage() as Lang.Boolean {
        Modell.slippKvittering();
        view.zoom(-1);
        return true;
    }

    function onNextPage() as Lang.Boolean {
        Modell.slippKvittering();
        view.zoom(1);
        return true;
    }

    function onBack() as Lang.Boolean {
        return angreKvittering();
    }

    function onSelect() as Lang.Boolean {
        Modell.slippKvittering();
        var post = Modell.maal();
        if (post != null) {
            var pid = post[Modell.ID] as Lang.String;
            WatchUi.pushView(new BekreftView(pid), new BekreftDelegate(pid), WatchUi.SLIDE_LEFT);
        }
        return true;
    }
}
