using Toybox.Graphics;
using Toybox.Lang;
using Toybox.WatchUi;

// Tallvelger for fem knapper: ett siffer om gangen.
//
// OPP og NED endrer sifferet, START går til neste, BACK til forrige. Etter det
// siste sifferet er tallet ferdig. Brukes både til koden fra appen og til
// postkoden som faktisk henger i skogen.
class TallView extends WatchUi.View {

    var tittel as Lang.String;
    var sifre as Lang.Array<Lang.Number>;
    var plass as Lang.Number = 0;

    // `start` er sifrene velgeren åpner med, og bestemmer hvor mange det er.
    function initialize(overskrift as Lang.String, start as Lang.String) {
        View.initialize();
        tittel = overskrift;
        var tegn = start.toCharArray();
        sifre = new Lang.Array<Lang.Number>[tegn.size()];
        for (var i = 0; i < tegn.size(); i++) {
            var n = tegn[i].toString().toNumber();
            sifre[i] = n != null ? n : 0;
        }
    }

    function endre(steg as Lang.Number) as Void {
        sifre[plass] = (sifre[plass] + steg + 10) % 10;
        WatchUi.requestUpdate();
    }

    // Går til neste siffer. `false` når det ikke er flere.
    function neste() as Lang.Boolean {
        if (plass >= sifre.size() - 1) {
            return false;
        }
        plass++;
        WatchUi.requestUpdate();
        return true;
    }

    // Går til forrige siffer. `false` når velgeren står på det første.
    function forrige() as Lang.Boolean {
        if (plass == 0) {
            return false;
        }
        plass--;
        WatchUi.requestUpdate();
        return true;
    }

    function tekst() as Lang.String {
        var ut = "";
        for (var i = 0; i < sifre.size(); i++) {
            ut = ut + sifre[i].toString();
        }
        return ut;
    }

    function onUpdate(dc as Graphics.Dc) as Void {
        var w = dc.getWidth();
        var h = dc.getHeight();
        var senter = Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER;

        var lys = Modell.lystTema;
        var bg = lys ? Graphics.COLOR_WHITE : Graphics.COLOR_BLACK;
        var fg = lys ? Graphics.COLOR_BLACK : Graphics.COLOR_WHITE;
        var dempet = lys ? Graphics.COLOR_DK_GRAY : Graphics.COLOR_LT_GRAY;
        var aktivFarge = Skjerm.gronn(lys);

        dc.setColor(fg, bg);
        dc.clear();

        // Tittelen over ordet ved START.
        Skjerm.beskjed(dc, h * 13 / 100, tittel, dempet, lys);

        // Sifrene på rekke, med det aktive sifferet markert med piler og strek.
        var steg = (w * 0.72) / sifre.size();
        if (steg > w * 0.16) {
            steg = w * 0.16;
        }
        var font = Graphics.FONT_NUMBER_MEDIUM;
        if (dc.getTextWidthInPixels("0", font) > steg * 1.05) {
            font = Graphics.FONT_NUMBER_MILD;
        }
        var x = (w / 2.0) - steg * (sifre.size() - 1) / 2.0;
        var sifferY = h * 50 / 100;
        for (var i = 0; i < sifre.size(); i++) {
            var aktiv = i == plass;
            var ix = x.toNumber();
            dc.setColor(aktiv ? aktivFarge : fg, Graphics.COLOR_TRANSPARENT);
            dc.drawText(ix, sifferY, font, sifre[i].toString(), senter);
            if (aktiv) {
                // Små opp/ned-trekanter gjør det tydelig at OPP/NED endrer sifferet.
                var s = Skjerm.maal(dc, 6);
                var oppY = h * 37 / 100;
                var nedY = h * 64 / 100;
                dc.fillPolygon([ [ix, oppY - s], [ix - s, oppY + 2], [ix + s, oppY + 2] ]);
                dc.fillPolygon([ [ix, nedY + s], [ix - s, nedY - 2], [ix + s, nedY - 2] ]);
                dc.fillRectangle((x - steg * 0.35).toNumber(), h * 60 / 100, (steg * 0.7).toNumber(), Skjerm.maal(dc, 3));
            }
            x += steg;
        }

        Skjerm.knapp(dc, Skjerm.START, plass == sifre.size() - 1 ? "ferdig" : "neste", aktivFarge, true);
        // BACK går til forrige siffer, og fra det første ut av velgeren.
        Skjerm.knapp(dc, Skjerm.BACK, plass > 0 ? "tilbake" : "avbryt", dempet, false);
    }
}

class TallDelegate extends WatchUi.BehaviorDelegate {

    var view as TallView;
    var ferdig as Lang.Method;

    // `vedFerdig` kalles med sifrene som tekst når det siste er bekreftet.
    function initialize(velger as TallView, vedFerdig as Lang.Method) {
        BehaviorDelegate.initialize();
        view = velger;
        ferdig = vedFerdig;
    }

    function onPreviousPage() as Lang.Boolean {
        view.endre(1);
        return true;
    }

    function onNextPage() as Lang.Boolean {
        view.endre(-1);
        return true;
    }

    function onSelect() as Lang.Boolean {
        if (!view.neste()) {
            var tall = view.tekst();
            WatchUi.popView(WatchUi.SLIDE_RIGHT);
            ferdig.invoke(tall);
        }
        return true;
    }

    function onBack() as Lang.Boolean {
        if (!view.forrige()) {
            WatchUi.popView(WatchUi.SLIDE_RIGHT);
        }
        return true;
    }
}
