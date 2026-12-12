using Toybox.Activity;
using Toybox.Graphics;
using Toybox.Lang;
using Toybox.System;
using Toybox.Timer;
using Toybox.WatchUi;

// Treningsdata, som en dataside i en vanlig aktivitet: klokkeslett øverst, så
// tid og distanse, høyde og puls. Tid og distanse er aktivitetens, og står
// tomme til opptaket er i gang. START starter opptaket, og setter det siden
// på pause og i gang igjen.
class DataView extends WatchUi.View {

    var timer as Timer.Timer or Null = null;

    function initialize() {
        View.initialize();
    }

    function onShow() as Void {
        if (timer == null) {
            timer = new Timer.Timer();
            (timer as Timer.Timer).start(method(:onTikk), 500, true);
        }
    }

    function onHide() as Void {
        if (timer != null) {
            (timer as Timer.Timer).stop();
            timer = null;
        }
    }

    function onTikk() as Void {
        Sider.sjekkHold();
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
        var varsel = lys ? Graphics.COLOR_ORANGE : Graphics.COLOR_YELLOW;

        dc.setColor(fg, bg);
        dc.clear();

        var info = Activity.getActivityInfo();
        var tid = info != null ? info.timerTime : null;
        var dist = info != null ? info.elapsedDistance : null;
        var hoyde = info != null ? info.altitude : null;
        var puls = info != null ? info.currentHeartRate : null;

        // Klokkeslett øverst, stort.
        var klokka = System.getClockTime();
        dc.setColor(fg, Graphics.COLOR_TRANSPARENT);
        dc.drawText(midt, (h * 0.19).toNumber(), Graphics.FONT_NUMBER_MILD,
            klokka.hour.format("%02d") + ":" + klokka.min.format("%02d"),
            Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER);

        // Skillelinjer: én vannrett under klokka, og et kryss mellom feltene.
        var y1 = (h * 0.32).toNumber();
        var y2 = (h * 0.56).toNumber();
        var y3 = (h * 0.80).toNumber();
        dc.setColor(dempet, Graphics.COLOR_TRANSPARENT);
        dc.drawLine((w * 0.08).toNumber(), y1, (w * 0.92).toNumber(), y1);
        dc.drawLine((w * 0.04).toNumber(), y2, (w * 0.96).toNumber(), y2);
        dc.drawLine((w * 0.10).toNumber(), y3, (w * 0.90).toNumber(), y3);
        dc.drawLine(midt, y1, midt, y3);

        var venstre = (w * 0.28).toNumber();
        var hoyre = (w * 0.72).toNumber();
        felt(dc, venstre, y1, y2, "TID", tid != null ? tidTekst(tid) : "--", fg, dempet);
        felt(dc, hoyre, y1, y2, "KM", Modell.kmTekst(dist), fg, dempet);
        felt(dc, venstre, y2, y3, "HØYDE M", hoyde != null ? hoyde.toNumber().toString() : "--", fg, dempet);
        felt(dc, hoyre, y2, y3, "PULS", puls != null ? puls.toString() : "--", fg, dempet);

        // Nederst: beskjeden, ellers om opptaket går.
        var beskjed = Modell.gjeldendeBeskjed();
        var bunnY = (h * 0.88).toNumber();
        if (beskjed != null) {
            dc.setColor(varsel, Graphics.COLOR_TRANSPARENT);
            dc.drawText(midt, bunnY, Graphics.FONT_XTINY, beskjed as Lang.String,
                Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER);
        } else if (Opptak.erPause()) {
            dc.setColor(varsel, Graphics.COLOR_TRANSPARENT);
            dc.drawText(midt, bunnY, Graphics.FONT_TINY, "PAUSE",
                Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER);
        } else if (Opptak.erIGang()) {
            var tekst = "Opptak";
            var bredde = dc.getTextWidthInPixels(tekst, Graphics.FONT_XTINY);
            dc.setColor(Graphics.COLOR_RED, Graphics.COLOR_TRANSPARENT);
            dc.fillCircle(midt - bredde / 2 - 8, bunnY, 4);
            dc.setColor(dempet, Graphics.COLOR_TRANSPARENT);
            dc.drawText(midt + 4, bunnY, Graphics.FONT_XTINY, tekst,
                Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER);
        } else {
            dc.setColor(dempet, Graphics.COLOR_TRANSPARENT);
            dc.drawText(midt, bunnY, Graphics.FONT_XTINY, "START: start opptak",
                Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER);
        }
    }

    // Ett felt: en liten etikett øverst og verdien under.
    function felt(
        dc as Graphics.Dc,
        x as Lang.Number,
        topp as Lang.Number,
        bunn as Lang.Number,
        etikett as Lang.String,
        verdi as Lang.String,
        fg as Lang.Number,
        dempet as Lang.Number
    ) as Void {
        var hoyde = bunn - topp;
        dc.setColor(dempet, Graphics.COLOR_TRANSPARENT);
        dc.drawText(x, topp + (hoyde * 0.22).toNumber(), Graphics.FONT_XTINY, etikett,
            Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER);
        var font = verdifont(dc, verdi, hoyde);
        dc.setColor(fg, Graphics.COLOR_TRANSPARENT);
        dc.drawText(x, topp + (hoyde * 0.62).toNumber(), font, verdi,
            Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER);
    }

    // Den største fonten verdien får plass med i feltet. Feltet er om lag en
    // tredjedel av skjermen bredt (smalere nederst, der skjermen runder av),
    // og verdien skal ikke ta mer enn vel halve høyden, under etiketten.
    // Hvor store tallfontene er, varierer mye fra klokke til klokke, så de
    // måles framfor å velges fast.
    function verdifont(dc as Graphics.Dc, verdi as Lang.String, hoyde as Lang.Number) as Graphics.FontType {
        var maksBredde = (dc.getWidth() * 0.36).toNumber();
        var maksHoyde = (hoyde * 0.68).toNumber();
        var fonter = [
            Graphics.FONT_NUMBER_MEDIUM,
            Graphics.FONT_NUMBER_MILD,
            Graphics.FONT_LARGE,
            Graphics.FONT_MEDIUM,
            Graphics.FONT_SMALL
        ] as Lang.Array<Graphics.FontType>;
        for (var i = 0; i < fonter.size(); i++) {
            var f = fonter[i];
            if (dc.getTextWidthInPixels(verdi, f) <= maksBredde && dc.getFontHeight(f) <= maksHoyde) {
                return f;
            }
        }
        return Graphics.FONT_TINY;
    }

    // Aktivitetstiden som m:ss, eller t:mm:ss fra en time.
    function tidTekst(ms as Lang.Number) as Lang.String {
        var s = ms / 1000;
        var t = s / 3600;
        var m = (s % 3600) / 60;
        var sek = s % 60;
        if (t > 0) {
            return t.toString() + ":" + m.format("%02d") + ":" + sek.format("%02d");
        }
        return m.toString() + ":" + sek.format("%02d");
    }
}

// Skjerm 3. START starter aktiviteten, og setter den på pause og i gang igjen.
class DataDelegate extends SideDelegate {
    function initialize() {
        SideDelegate.initialize();
    }

    function kortStart() as Void {
        Opptak.veksle();
        Modell.dirrBekreft();
        WatchUi.requestUpdate();
    }
}
