using Toybox.Application;
using Toybox.Graphics;
using Toybox.Lang;
using Toybox.WatchUi;

// Sjekklista for trinnet, mellom bekreftelsen og avkryssingen.
//
// Sjekkpunktene er det løypeleggeren har skrevet ned at den som setter ut,
// kontrollerer eller henter inn skal gjøre på hver post (se lib/oppgaver.ts).
// Klokka viser dem ett og ett, med hele teksten brutt over linjene, framfor
// en meny som kapper alt etter tjue tegn: «Postflagget henger godt, og ses fra
// den siden løperen kommer» er ikke til å forstå som «Postflagget henger…».
//
// START huker av og går videre, NED går videre uten hakk, OPP tilbake. Etter
// det siste punktet føres posten til trinnet. Står noe ikke huket av, kommer
// en side som sier hvor mange, og START bekrefter likevel — det er en
// huskeliste, ikke en sperre, akkurat som i appen.
(:arrangor)
class SjekkView extends WatchUi.View {

    var postId as Lang.String;
    var medKode as Lang.Boolean;
    // Kopier av punktene (id og tekst) ved åpning, så en bakgrunnssynk som
    // endrer `Modell.sjekk` ikke gir indeksfeil eller feil id.
    var punktIder as Lang.Array<Lang.String>;
    var punktTekster as Lang.Array<Lang.String>;
    var paa as Lang.Array<Lang.Boolean>;
    // Punktet som vises; `punktIder.size()` er oppsummeringen til slutt.
    var her as Lang.Number = 0;

    function initialize(id as Lang.String, kode as Lang.Boolean) {
        View.initialize();
        postId = id;
        medKode = kode;
        var indekser = Modell.sjekkFor(Modell.modus);
        punktIder = [] as Lang.Array<Lang.String>;
        punktTekster = [] as Lang.Array<Lang.String>;
        paa = [] as Lang.Array<Lang.Boolean>;
        var idx = Modell.finnIndeks(id);
        for (var i = 0; i < indekser.size(); i++) {
            var sIdx = indekser[i];
            if (sIdx >= 0 && sIdx < Modell.sjekk.size()) {
                punktIder.add(Modell.sjekk[sIdx][Modell.SJEKK_ID] as Lang.String);
                punktTekster.add(Modell.sjekk[sIdx][Modell.SJEKK_TEKST] as Lang.String);
                paa.add(idx >= 0 && Modell.erHuket(idx, sIdx));
            }
        }
    }

    function antallIkke() as Lang.Number {
        var n = 0;
        for (var i = 0; i < paa.size(); i++) {
            if (!paa[i]) {
                n++;
            }
        }
        return n;
    }

    function huket() as Lang.Array<Lang.String> {
        var ut = [] as Lang.Array<Lang.String>;
        for (var i = 0; i < punktIder.size(); i++) {
            if (paa[i]) {
                ut.add(punktIder[i]);
            }
        }
        return ut;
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
        var varsel = lys ? Graphics.COLOR_ORANGE : Graphics.COLOR_YELLOW;
        var okFarge = lys ? Graphics.COLOR_DK_GREEN : Graphics.COLOR_GREEN;

        dc.setColor(fg, bg);
        dc.clear();

        var antall = punktIder.size();
        if (her >= antall) {
            var ikke = antallIkke();
            dc.setColor(varsel, Graphics.COLOR_TRANSPARENT);
            dc.drawText(midt, (h * 0.30).toNumber(), Graphics.FONT_MEDIUM,
                ikke == 1 ? "1 sjekkpunkt" : ikke.toString() + " sjekkpunkter", senter);
            dc.drawText(midt, (h * 0.42).toNumber(), Graphics.FONT_SMALL, "er ikke huket av", senter);
            dc.setColor(okFarge, Graphics.COLOR_TRANSPARENT);
            dc.drawText(midt, (h * 0.62).toNumber(), Graphics.FONT_TINY,
                Modell.modusBekreftTekst(Modell.modus), senter);
            dc.setColor(dempet, Graphics.COLOR_TRANSPARENT);
            dc.drawText(midt, (h * 0.76).toNumber(), Graphics.FONT_XTINY, "OPP: tilbake til lista", senter);
            dc.drawText(midt, (h * 0.86).toNumber(), Graphics.FONT_XTINY, "BACK: avbryt", senter);
            return;
        }

        dc.setColor(dempet, Graphics.COLOR_TRANSPARENT);
        dc.drawText(midt, (h * 0.13).toNumber(), Graphics.FONT_XTINY,
            "Sjekkpunkt " + (her + 1).toString() + "/" + antall.toString(), senter);

        // Teksten, brutt over så mange linjer som trengs, i den største
        // skrifta som får plass mellom overskriften og knappene.
        var tekst = punktTekster[her];
        var topp = (h * 0.22).toNumber();
        var bunn = (h * 0.62).toNumber();
        var fonter = [ Graphics.FONT_SMALL, Graphics.FONT_TINY, Graphics.FONT_XTINY ] as Lang.Array<Graphics.FontDefinition>;
        var linjer = [] as Lang.Array<Lang.String>;
        var font = Graphics.FONT_XTINY as Graphics.FontDefinition;
        var linjeH = 0;
        for (var f = 0; f < fonter.size(); f++) {
            font = fonter[f];
            linjeH = dc.getFontHeight(font);
            linjer = bryt(dc, tekst, font, (w * 0.80).toNumber());
            if (linjer.size() * linjeH <= bunn - topp) {
                break;
            }
        }
        var y = (topp + bunn) / 2 - (linjer.size() * linjeH) / 2 + linjeH / 2;
        dc.setColor(fg, Graphics.COLOR_TRANSPARENT);
        for (var i = 0; i < linjer.size(); i++) {
            dc.drawText(midt, y + i * linjeH, font, linjer[i], senter);
        }

        if (paa[her]) {
            dc.setColor(okFarge, Graphics.COLOR_TRANSPARENT);
            dc.drawText(midt, (h * 0.70).toNumber(), Graphics.FONT_TINY, "Huket av", senter);
            dc.setColor(dempet, Graphics.COLOR_TRANSPARENT);
            dc.drawText(midt, (h * 0.80).toNumber(), Graphics.FONT_XTINY, "START: videre  NED: ta bort", senter);
        } else {
            dc.setColor(okFarge, Graphics.COLOR_TRANSPARENT);
            dc.drawText(midt, (h * 0.70).toNumber(), Graphics.FONT_TINY, "START: huk av", senter);
            dc.setColor(dempet, Graphics.COLOR_TRANSPARENT);
            dc.drawText(midt, (h * 0.80).toNumber(), Graphics.FONT_XTINY, "NED: ikke gjort", senter);
        }
        dc.drawText(midt, (h * 0.89).toNumber(), Graphics.FONT_XTINY, "BACK: avbryt", senter);
    }

    // Deler teksten i linjer som får plass i `bredde`, ved mellomrommene. Et
    // ord som er lengre enn linja, står alene og kappes av skjermkanten.
    static function bryt(dc as Graphics.Dc, tekst as Lang.String, font as Graphics.FontDefinition,
            bredde as Lang.Number) as Lang.Array<Lang.String> {
        var linjer = [] as Lang.Array<Lang.String>;
        var linje = "";
        var rest = tekst;
        while (rest.length() > 0) {
            var mellom = rest.find(" ");
            var ord = mellom == null ? rest : rest.substring(0, mellom);
            var neste = mellom == null ? "" : rest.substring(mellom + 1, rest.length());
            rest = neste == null ? "" : neste;
            if (ord == null || ord.length() == 0) {
                continue;
            }
            var forsok = linje.length() == 0 ? ord : linje + " " + ord;
            if (linje.length() > 0 && dc.getTextWidthInPixels(forsok, font) > bredde) {
                linjer.add(linje);
                linje = ord;
            } else {
                linje = forsok;
            }
        }
        if (linje.length() > 0) {
            linjer.add(linje);
        }
        return linjer;
    }
}

(:arrangor)
class SjekkDelegate extends WatchUi.BehaviorDelegate {

    var view as SjekkView;

    function initialize(v as SjekkView) {
        BehaviorDelegate.initialize();
        view = v;
    }

    // START: huk av og gå videre. På oppsummeringen: bekreft likevel.
    function onSelect() as Lang.Boolean {
        if (view.her >= view.punktIder.size()) {
            fullforPost(view.postId, view.huket(), view.medKode);
            return true;
        }
        view.paa[view.her] = true;
        return videre();
    }

    // NED: ikke gjort (eller ta bort hakket), og videre.
    function onNextPage() as Lang.Boolean {
        if (view.her >= view.punktIder.size()) {
            return true;
        }
        view.paa[view.her] = false;
        return videre();
    }

    // OPP: forrige punkt. Fra oppsummeringen: det første som ikke er huket av.
    function onPreviousPage() as Lang.Boolean {
        if (view.her >= view.punktIder.size()) {
            view.her = 0;
            for (var i = 0; i < view.paa.size(); i++) {
                if (!view.paa[i]) {
                    view.her = i;
                    break;
                }
            }
        } else if (view.her > 0) {
            view.her--;
        }
        WatchUi.requestUpdate();
        return true;
    }

    // BACK: tilbake til bekreftelsen, uten at noe er ført.
    function onBack() as Lang.Boolean {
        WatchUi.switchToView(new BekreftView(view.postId), new BekreftDelegate(view.postId), WatchUi.SLIDE_RIGHT);
        return true;
    }

    // Neste punkt; etter det siste føres posten, eller oppsummeringen vises
    // når noe ikke er huket av.
    function videre() as Lang.Boolean {
        view.her++;
        if (view.her >= view.punktIder.size() && view.antallIkke() == 0) {
            fullforPost(view.postId, view.huket(), view.medKode);
            return true;
        }
        WatchUi.requestUpdate();
        return true;
    }
}
