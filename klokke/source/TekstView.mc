using Toybox.Graphics;
using Toybox.Lang;
using Toybox.WatchUi;

// Enkel tekstvelger for fem knapper (og berøring): til å skrive navnet sitt
// direkte på klokka, med norske bokstaver (Æ, Ø, Å) og automatisk stor
// forbokstav i hvert ord.
//
// OPP og NED blar gjennom tegnene, som står over hverandre. START legger til
// tegnet (eller lagrer på «OK» og sletter på «←»), BACK sletter siste tegn
// (eller avbryter når teksten er tom).
(:loper)
class TekstView extends WatchUi.View {

    const MAKS_LENGDE = 30;
    // «OK», slett og mellomrom først, så hele det norske alfabetet. Som to tekster
    // og ikke en liste: hver bokstav for seg tar mye plass på de minste klokkene.
    const STORE = "ABCDEFGHIJKLMNOPQRSTUVWXYZÆØÅ";
    const SMA = "abcdefghijklmnopqrstuvwxyzæøå";
    const ANTALL = 32;

    var tittel as Lang.String;
    var bokstaver as Lang.Array<Lang.String> = [] as Lang.Array<Lang.String>;
    // Starter på «A» (indeks 3) når navnet er tomt, eller «OK» (0) når det finnes fra før.
    var plass as Lang.Number = 3;

    function initialize(overskrift as Lang.String, start as Lang.String) {
        View.initialize();
        tittel = overskrift;
        var tegn = start.toCharArray();
        for (var i = 0; i < tegn.size() && bokstaver.size() < MAKS_LENGDE; i++) {
            bokstaver.add(tegn[i].toString());
        }
        plass = bokstaver.size() > 0 ? 0 : 3;
    }

    function erStor() as Lang.Boolean {
        var n = bokstaver.size();
        return n == 0 || " ".equals(bokstaver[n - 1]);
    }

    function endre(steg as Lang.Number) as Void {
        var n = ANTALL;
        plass = (plass + steg + n) % n;
        WatchUi.requestUpdate();
    }

    // Legger til valgt tegn, sletter eller svarer `true` når brukeren velger OK.
    function velg() as Lang.Boolean {
        if (plass == 0) {
            return true;
        }
        if (plass == 1) {
            slettSiste();
            return false;
        }
        if (bokstaver.size() >= MAKS_LENGDE) {
            return false;
        }
        if (plass == 2) {
            // Unngå mellomrom først eller to etter hverandre.
            if (bokstaver.size() > 0 && !" ".equals(bokstaver[bokstaver.size() - 1])) {
                bokstaver.add(" ");
            }
        } else {
            bokstaver.add(visningstegn(plass));
        }
        WatchUi.requestUpdate();
        return false;
    }

    // Sletter siste tegn. Returnerer `false` når teksten allerede er tom.
    function slettSiste() as Lang.Boolean {
        var n = bokstaver.size();
        if (n == 0) {
            return false;
        }
        bokstaver = bokstaver.slice(0, n - 1) as Lang.Array<Lang.String>;
        WatchUi.requestUpdate();
        return true;
    }

    function tekst() as Lang.String {
        var ut = "";
        for (var i = 0; i < bokstaver.size(); i++) {
            ut = ut + bokstaver[i];
        }
        return ut;
    }

    function visningstegn(i as Lang.Number) as Lang.String {
        var n = ANTALL;
        var idx = (i + n) % n;
        // Slett og mellomrom (1 og 2) tegnes som streker, se `tegnValg`.
        return idx < 3 ? "OK" : (erStor() ? STORE : SMA).substring(idx - 3, idx - 2) as Lang.String;
    }

    // Ett valg i hjulet, med fargen som er satt. «←» og «␣» finnes ikke i
    // fontene på mange klokker (FR 965 viser «?»), så de tegnes som streker,
    // like store som en bokstav i fonten.
    function tegnValg(dc as Graphics.Dc, x as Lang.Number, y as Lang.Number, i as Lang.Number,
            font as Graphics.FontType) as Void {
        var n = ANTALL;
        var idx = (i + n) % n;
        if (idx != 1 && idx != 2) {
            dc.drawText(x, y, font, visningstegn(idx),
                Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER);
            return;
        }
        // Halve bredden og strektykkelsen, etter bokstavhøyden.
        var s = (dc.getFontHeight(font) * 0.28).toNumber();
        if (s < 5) {
            s = 5;
        }
        var t = s / 4;
        if (t < 2) {
            t = 2;
        }
        if (idx == 1) {
            // Slett: en pil mot venstre.
            var spiss = x - s;
            var hode = (s * 0.8).toNumber();
            dc.fillPolygon([ [spiss, y], [spiss + hode, y - hode * 2 / 3], [spiss + hode, y + hode * 2 / 3] ]);
            dc.fillRectangle(spiss + hode - 1, y - t / 2, x + s - (spiss + hode - 1), t);
        } else {
            // Mellomrom: en klamme åpen oppover.
            var bunn = y + s / 2;
            var topp = y - s / 6;
            dc.fillRectangle(x - s, bunn - t, s * 2, t);
            dc.fillRectangle(x - s, topp, t, bunn - topp);
            dc.fillRectangle(x + s - t, topp, t, bunn - topp);
        }
    }

    function onUpdate(dc as Graphics.Dc) as Void {
        var w = dc.getWidth();
        var h = dc.getHeight();
        var midt = w / 2;
        var senter = Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER;

        var lys = Modell.lystTema;
        var bg = lys ? Graphics.COLOR_WHITE : Graphics.COLOR_BLACK;
        var fg = lys ? Graphics.COLOR_BLACK : Graphics.COLOR_WHITE;
        var dempet = lys ? Graphics.COLOR_DK_GRAY : Graphics.COLOR_LT_GRAY;
        var aktivFarge = Skjerm.gronn(lys);

        dc.setColor(fg, bg);
        dc.clear();

        dc.setColor(dempet, Graphics.COLOR_TRANSPARENT);
        Skjerm.linje(dc, (h * 0.14).toNumber(), Graphics.FONT_XTINY, tittel);

        // Teksten så langt, med en markør bakerst. Lange navn viser slutten. Den
        // står ved siden av ordet langs START, eller under et som står vannrett.
        var t = tekst();
        var vist = t + "_";
        var font = Graphics.FONT_SMALL;
        var vistY = (h * (Skjerm.ordVannrett() ? 0.39 : 0.28)).toNumber();
        var maksBredde = Skjerm.plass(dc, vistY, font);
        var luft = w * (Skjerm.ordVannrett() ? 80 : 57) / 100;
        if (maksBredde > luft) {
            maksBredde = luft;
        }
        while (vist.length() > 2 && dc.getTextWidthInPixels(vist, font) > maksBredde) {
            vist = "…" + vist.substring(2, vist.length());
        }
        dc.setColor(fg, Graphics.COLOR_TRANSPARENT);
        dc.drawText(midt, vistY, font, vist, senter);

        // Tegnhjulet, loddrett som OPP og NED: forrige tegn over, neste under, og
        // to til hver vei der det er plass.
        var hs = dc.getFontHeight(font);
        var hl = dc.getFontHeight(Graphics.FONT_LARGE);
        var hx = dc.getFontHeight(Graphics.FONT_XTINY);
        var topp = vistY + hs * 50 / 100;
        var bunn = (h * 0.95).toNumber();
        var hjulY = (topp + bunn) / 2;
        var ett = (hl + hs) * 42 / 100;
        var to = ett + (hs + hx) * 40 / 100;
        dc.setColor(dempet, Graphics.COLOR_TRANSPARENT);
        tegnValg(dc, midt, hjulY - ett, plass - 1, font);
        tegnValg(dc, midt, hjulY + ett, plass + 1, font);
        if (hx < hs && to + hx * 35 / 100 <= bunn - hjulY) {
            tegnValg(dc, midt, hjulY - to, plass - 2, Graphics.FONT_XTINY);
            tegnValg(dc, midt, hjulY + to, plass + 2, Graphics.FONT_XTINY);
        }
        dc.setColor(aktivFarge, Graphics.COLOR_TRANSPARENT);
        tegnValg(dc, midt, hjulY, plass, Graphics.FONT_LARGE);

        Skjerm.knapp(dc, Skjerm.START, plass == 0 ? "lagre" : plass == 1 ? "slett" : "velg", aktivFarge, true);
        Skjerm.knapp(dc, Skjerm.BACK, t.length() > 0 ? "slett" : "avbryt", dempet, false);
    }
}

(:loper)
class TekstDelegate extends WatchUi.BehaviorDelegate {

    var view as TekstView;
    var ferdig as Lang.Method;

    function initialize(velger as TekstView, vedFerdig as Lang.Method) {
        BehaviorDelegate.initialize();
        view = velger;
        ferdig = vedFerdig;
    }

    function onPreviousPage() as Lang.Boolean {
        view.endre(-1);
        return true;
    }

    function onNextPage() as Lang.Boolean {
        view.endre(1);
        return true;
    }

    function onSelect() as Lang.Boolean {
        if (view.velg()) {
            var navn = view.tekst();
            WatchUi.popView(WatchUi.SLIDE_RIGHT);
            ferdig.invoke(navn);
        }
        return true;
    }

    function onBack() as Lang.Boolean {
        if (!view.slettSiste()) {
            WatchUi.popView(WatchUi.SLIDE_RIGHT);
        }
        return true;
    }
}
