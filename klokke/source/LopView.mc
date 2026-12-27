using Toybox.Activity;
using Toybox.Application;
using Toybox.Attention;
using Toybox.Graphics;
using Toybox.Lang;
using Toybox.Position;
using Toybox.System;
using Toybox.Timer;
using Toybox.WatchUi;

// Skjermen mens du løper en løype (se Lop.mc): tiden, posten klokka venter
// på, og distansen fra start og pulsen. Før start står løypa og «START: start», og etter
// målgang tiden, hva som mangler, og plassen når serveren har svart.
//
// Ingen pil og ingen avstand til posten: det er orientering, og klokka
// stempler bare.
(:loper)
class LopView extends WatchUi.View {

    var timer as Timer.Timer or Null = null;
    var spurTimer as Timer.Timer or Null = null;

    function initialize() {
        View.initialize();
    }

    function onShow() as Void {
        if (timer == null) {
            timer = new Timer.Timer();
            // Et halvt sekund: tida på skjermen, og dirret som sier at et
            // langt trykk er langt nok (`Sider.sjekkHold`).
            (timer as Timer.Timer).start(method(:onTikk), 500, true);
        }
    }

    function onHide() as Void {
        if (timer != null) {
            (timer as Timer.Timer).stop();
            timer = null;
        }
        if (spurTimer != null) {
            (spurTimer as Timer.Timer).stop();
            spurTimer = null;
        }
    }

    function onTikk() as Void {
        Sider.sjekkHold();
        // Har løperen ikke satt navn ennå, spør klokka én gang før løypevalget,
        // så resultatene og sporet får riktig navn.
        if (Lop.oversikt != null && !Sider.navnSpurt && Modell.hentLopernavn().length() == 0) {
            Sider.navnSpurt = true;
            spurTimer = new Timer.Timer();
            (spurTimer as Timer.Timer).start(method(:spurNavn), 50, false);
        } else if (Lop.oversikt != null && Lop.loype < 0 && !Sider.loypeSpurt
                && (Lop.oversikt as Lang.Array).size() > 0) {
            // Er løypene hentet og ingen valgt, spør klokka — én gang.
            Sider.loypeSpurt = true;
            spurTimer = new Timer.Timer();
            (spurTimer as Timer.Timer).start(method(:spurLoype), 50, false);
        }
        WatchUi.requestUpdate();
    }

    function spurNavn() as Void {
        spurTimer = null;
        aapneNavnevelger(WatchUi.SLIDE_UP);
    }

    function spurLoype() as Void {
        spurTimer = null;
        velgLoype(WatchUi.SLIDE_UP);
    }

    function onUpdate(dc as Graphics.Dc) as Void {
        var w = dc.getWidth();
        var h = dc.getHeight();
        var midt = w / 2;
        var senter = Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER;
        var synk = (Application.getApp() as KlokkeApp).getSynk();

        var lys = Modell.lystTema;
        var bg = lys ? Graphics.COLOR_WHITE : Graphics.COLOR_BLACK;
        var fg = lys ? Graphics.COLOR_BLACK : Graphics.COLOR_WHITE;
        var dempet = lys ? Graphics.COLOR_DK_GRAY : Graphics.COLOR_LT_GRAY;
        var varsel = lys ? Graphics.COLOR_ORANGE : Graphics.COLOR_YELLOW;
        var okFarge = lys ? Graphics.COLOR_DK_GREEN : Graphics.COLOR_GREEN;

        dc.setColor(fg, bg);
        dc.clear();
        tegnTopp(dc, midt, h, dempet, okFarge, synk);

        // Statuslinja: en beskjed (posten som nettopp ble stemplet), en feil
        // mot serveren, eller tittelen. At telefonen er borte, er ingen feil
        // i et løp, og vises med ikonet øverst — men før postene er hentet,
        // stopper det alt, og da står det med ord.
        var beskjed = Modell.gjeldendeBeskjed();
        var feil = synk.feil;
        if (feil != null && Lop.poster != null && synk.uteAvKontakt()) {
            feil = null;
        }
        var linje = beskjed != null ? beskjed as Lang.String
            : (feil != null ? feil as Lang.String : Lop.tittel);
        dc.setColor(beskjed != null ? okFarge : (feil != null ? varsel : dempet), Graphics.COLOR_TRANSPARENT);
        dc.drawText(midt, (h * 0.17).toNumber(), Graphics.FONT_XTINY, linje, senter);

        if (Lop.oversikt == null) {
            dc.setColor(fg, Graphics.COLOR_TRANSPARENT);
            dc.drawText(midt, h / 2, Graphics.FONT_SMALL, "Henter løpet...", senter);
            return;
        }
        if (Lop.loype < 0) {
            dc.setColor(fg, Graphics.COLOR_TRANSPARENT);
            dc.drawText(midt, h / 2, Graphics.FONT_SMALL, "Velg løype", senter);
            dc.setColor(dempet, Graphics.COLOR_TRANSPARENT);
            dc.drawText(midt, (h * 0.75).toNumber(), Graphics.FONT_XTINY, "START: velg", senter);
            return;
        }
        var poster = Lop.poster;
        if (poster == null) {
            dc.setColor(fg, Graphics.COLOR_TRANSPARENT);
            dc.drawText(midt, (h * 0.40).toNumber(), Graphics.FONT_MEDIUM, Lop.klasse.length() > 0 ? Lop.klasse : Lop.loypeNavn, senter);
            dc.setColor(dempet, Graphics.COLOR_TRANSPARENT);
            dc.drawText(midt, (h * 0.58).toNumber(), Graphics.FONT_XTINY, "Henter postene...", senter);
            return;
        }

        if (Lop.start <= 0) {
            dc.setColor(fg, Graphics.COLOR_TRANSPARENT);
            dc.drawText(midt, (h * 0.30).toNumber(), Graphics.FONT_MEDIUM, Lop.klasse.length() > 0 ? Lop.klasse : Lop.loypeNavn, senter);
            dc.setColor(dempet, Graphics.COLOR_TRANSPARENT);
            dc.drawText(midt, (h * 0.41).toNumber(), Graphics.FONT_XTINY,
                poster.size().toString() + " poster · stempler innen " + Lop.radius.toString() + " m", senter);

            // Etter LAP spør klokka om løpet skal startes nå.
            if (Lop.erKlar()) {
                dc.setColor(varsel, Graphics.COLOR_TRANSPARENT);
                dc.drawText(midt, (h * 0.56).toNumber(), Graphics.FONT_MEDIUM, "Start løpet?", senter);
                dc.setColor(fg, Graphics.COLOR_TRANSPARENT);
                dc.drawText(midt, (h * 0.69).toNumber(), Graphics.FONT_XTINY, "START: ja   BACK: nei", senter);
                return;
            }

            // Hvor langt det er til starttrekanten: tida starter når du løper
            // ut av den (siste gang før første post).
            var gpsOk = Modell.kvalitet >= Position.QUALITY_USABLE;
            var tekst = "";
            var farge = varsel;
            if (!gpsOk) {
                tekst = "Venter på GPS...";
            } else if (Lop.startPost == null) {
                tekst = "Løypa har ingen start";
            } else if (Lop.iStart) {
                tekst = "I starten: løp!";
                farge = okFarge;
            } else {
                var d = Lop.tilStart();
                tekst = d == null ? "" : "Til start " + (d as Lang.Double).toNumber().toString() + " m";
                farge = fg;
            }
            dc.setColor(farge, Graphics.COLOR_TRANSPARENT);
            dc.drawText(midt, (h * 0.54).toNumber(), Graphics.FONT_SMALL, tekst, senter);

            // Status for klokkens aktivitetsopptak (oppvarming): START starter/pauser fritt.
            var opptakY = (h * 0.67).toNumber();
            if (Opptak.erPause()) {
                dc.setColor(varsel, Graphics.COLOR_TRANSPARENT);
                dc.drawText(midt, opptakY, Graphics.FONT_XTINY, "PAUSE · START: fortsett", senter);
            } else if (Opptak.erIGang()) {
                var opptakTekst = "Opptak · START: pause";
                var bredde = dc.getTextWidthInPixels(opptakTekst, Graphics.FONT_XTINY);
                dc.setColor(Graphics.COLOR_RED, Graphics.COLOR_TRANSPARENT);
                dc.fillCircle(midt - bredde / 2 - 7, opptakY, 4);
                dc.setColor(dempet, Graphics.COLOR_TRANSPARENT);
                dc.drawText(midt + 4, opptakY, Graphics.FONT_XTINY, opptakTekst, senter);
            } else {
                dc.setColor(dempet, Graphics.COLOR_TRANSPARENT);
                dc.drawText(midt, opptakY, Graphics.FONT_XTINY, "START: start klokke", senter);
            }
            dc.setColor(dempet, Graphics.COLOR_TRANSPARENT);
            dc.drawText(midt, (h * 0.78).toNumber(), Graphics.FONT_XTINY, "LAP: start løp nå", senter);
            // Om o-kartet er på klokka, så det virker uten telefonen.
            var kart = kartstatus();
            if (kart != null) {
                dc.setColor(kart >= 100 ? okFarge : varsel, Graphics.COLOR_TRANSPARENT);
                dc.drawText(midt, (h * 0.88).toNumber(), Graphics.FONT_XTINY, kartTekst(kart), senter);
            }
            return;
        }

        if (Lop.ferdig) {
            tegnFerdig(dc, midt, h, fg, dempet, varsel, okFarge);
            return;
        }

        // Tiden, stort. I en poengløype tida som er igjen av makstida, og
        // tida over i varselfarge når den er passert. I en intervalløype tida
        // på draget, og på pausen (dempet) mellom dem.
        var vist = Lop.tid();
        if (Lop.erPoeng()) {
            vist = Lop.makstid - vist;
        } else if (Drag.aktiv()) {
            vist = Drag.tidNaa();
        }
        dc.setColor(vist >= 0 ? (Drag.pause ? dempet : fg) : varsel, Graphics.COLOR_TRANSPARENT);
        dc.drawText(midt, (h * 0.37).toNumber(), Graphics.FONT_NUMBER_MEDIUM, Lop.tidTekst(vist < 0 ? -vist : vist), senter);

        // Posten klokka venter på: nummeret i løypa og koden. Etter LAP spør
        // den i stedet om posten skal stemples.
        var post = Lop.nestePost();
        if (post != null && Lop.erKlar()) {
            var maal = "m".equals(post[Lop.ART] as Lang.String);
            dc.setColor(varsel, Graphics.COLOR_TRANSPARENT);
            dc.drawText(midt, (h * 0.58).toNumber(), Graphics.FONT_MEDIUM,
                Drag.pause ? "Start drag " + Drag.nr() + "?"
                    : (maal ? "Stemple mål?" : "Stemple " + (post[Lop.KODE] as Lang.String) + "?"), senter);
            dc.setColor(fg, Graphics.COLOR_TRANSPARENT);
            dc.drawText(midt, (h * 0.70).toNumber(), Graphics.FONT_XTINY, "START: ja   BACK: nei", senter);
        } else if (Drag.pause) {
            // Pausen: draget som er over, og hvordan det neste starter.
            dc.setColor(fg, Graphics.COLOR_TRANSPARENT);
            dc.drawText(midt, (h * 0.58).toNumber(), Graphics.FONT_MEDIUM,
                "Drag " + (Drag.nr() - 1) + ": " + Lop.tidTekst(Drag.sisteTid()), senter);
            var ser = Modell.kvalitet >= Position.QUALITY_USABLE;
            dc.setColor(ser ? okFarge : varsel, Graphics.COLOR_TRANSPARENT);
            dc.drawText(midt, (h * 0.68).toNumber(), Graphics.FONT_XTINY,
                ser ? "Pause · løp for drag " + Drag.nr() : "Svak GPS · LAP: start", senter);
        } else if (post != null) {
            var maal = "m".equals(post[Lop.ART] as Lang.String);
            var tekst = maal ? "Til mål" : "Til " + (Lop.neste + 1).toString() + "  (" + (post[Lop.KODE] as Lang.String) + ")";
            if (Lop.erPoeng()) {
                tekst = Lop.poengstatus()[0] + " p";
            } else if (Lop.fri) {
                var tatt = Lop.antallTatt();
                tekst = tatt[0] + " av " + tatt[1];
            }
            dc.setColor(fg, Graphics.COLOR_TRANSPARENT);
            dc.drawText(midt, (h * 0.58).toNumber(), Graphics.FONT_MEDIUM, tekst, senter);
            var gpsOk = Modell.kvalitet >= Position.QUALITY_USABLE;
            // Etter en stempling: hvor posten står i løypa (Lop.etterStempling).
            var der = Lop.etterStempling();
            if (!gpsOk) {
                dc.setColor(varsel, Graphics.COLOR_TRANSPARENT);
                dc.drawText(midt, (h * 0.68).toNumber(), Graphics.FONT_XTINY, "Svak GPS: stempler ikke", senter);
            } else if (Lop.iStart && !Lop.manuellStart && !Lop.harStempletPost()) {
                dc.setColor(okFarge, Graphics.COLOR_TRANSPARENT);
                dc.drawText(midt, (h * 0.68).toNumber(), Graphics.FONT_XTINY, "I starten: løp!", senter);
            } else if (der != null) {
                dc.setColor(okFarge, Graphics.COLOR_TRANSPARENT);
                dc.drawText(midt, (h * 0.68).toNumber(), Graphics.FONT_XTINY, der as Lang.String, senter);
            } else if (Lop.friRekke()) {
                // Den nærmeste posten som er igjen, eller målet.
                dc.setColor(dempet, Graphics.COLOR_TRANSPARENT);
                dc.drawText(midt, (h * 0.68).toNumber(), Graphics.FONT_XTINY,
                    maal ? "Til mål" : "Nærmest " + (post[Lop.KODE] as Lang.String), senter);
            } else if (Drag.aktiv()) {
                dc.setColor(dempet, Graphics.COLOR_TRANSPARENT);
                dc.drawText(midt, (h * 0.68).toNumber(), Graphics.FONT_XTINY,
                    "Drag " + Drag.nr() + " av " + Drag.antall(), senter);
            }
        }

        // Nederst: distansen i løypa og pulsen, som to felt.
        var info = Activity.getActivityInfo();
        var km = Lop.distanse(info);
        var puls = info != null ? info.currentHeartRate : null;
        var feltY = (h * 0.78).toNumber();
        dc.setColor(fg, Graphics.COLOR_TRANSPARENT);
        dc.drawText((w * 0.34).toNumber(), feltY, Graphics.FONT_MEDIUM,
            Modell.kmTekst(km), senter);
        dc.drawText((w * 0.66).toNumber(), feltY, Graphics.FONT_MEDIUM,
            puls != null ? puls.toString() : "--", senter);
        // Under feltene: navnene, eller at aktiviteten står på pause.
        var pause = Opptak.erPause();
        var bunnY = (h * 0.88).toNumber();
        if (pause) {
            dc.setColor(varsel, Graphics.COLOR_TRANSPARENT);
            dc.drawText(midt, bunnY, Graphics.FONT_XTINY, "PAUSE · START: fortsett", senter);
        } else {
            dc.setColor(dempet, Graphics.COLOR_TRANSPARENT);
            dc.drawText((w * 0.34).toNumber(), bunnY, Graphics.FONT_XTINY, "KM", senter);
            dc.drawText((w * 0.66).toNumber(), bunnY, Graphics.FONT_XTINY, "PULS", senter);
        }
    }

    function tegnFerdig(dc as Graphics.Dc, midt as Lang.Number, h as Lang.Number,
            fg as Lang.Number, dempet as Lang.Number, varsel as Lang.Number, okFarge as Lang.Number) as Void {
        var senter = Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER;
        var mangler = Lop.antallMangler();
        var gyldig = Lop.erPoeng() || Lop.iRekkefolge();
        var topp = mangler > 0 ? mangler.toString() + " mangler" : (gyldig ? "Fullført" : "Fri rekkefølge");
        var stort = Lop.tidTekst(Lop.sluttid());
        if (Lop.erPoeng()) {
            // Poengene stort, og tida med trekket over. Ikke i mål, eller
            // for sent, gir ingen plass (se poengFor i src/lib/klokkelop.ts).
            var ps = Lop.poengstatus();
            var antTider = Lop.tider.size();
            mangler = (antTider > 0 && Lop.tider[antTider - 1] < 0) ? 1 : 0;
            topp = mangler > 0 ? "Ikke i mål" : stort + (ps[1] > 0 ? " −" + ps[1] + " p" : "");
            stort = ps[2].toString();
        }
        dc.setColor(mangler == 0 ? okFarge : varsel, Graphics.COLOR_TRANSPARENT);
        dc.drawText(midt, (h * 0.28).toNumber(), Graphics.FONT_SMALL, topp, senter);
        dc.setColor(fg, Graphics.COLOR_TRANSPARENT);
        dc.drawText(midt, (h * 0.44).toNumber(), Graphics.FONT_NUMBER_MEDIUM, stort, senter);
        var plass = Lop.plass;
        var linje = "";
        if (plass != null) {
            // I en poengløype bare plassen: tida bak teller ikke der.
            var bak = Lop.erPoeng() ? "" : (plass[2] > 0 ? "  +" + Lop.tidTekst(plass[2]) : "  beste");
            linje = plass[0].toString() + ". av " + plass[1].toString() + bak;
        } else if (Lop.privat) {
            linje = "Privat";
        } else if (Lop.usendt()) {
            linje = "Sender...";
        } else if (mangler > 0 || !gyldig) {
            linje = "Sendt";
        }
        dc.setColor(fg, Graphics.COLOR_TRANSPARENT);
        dc.drawText(midt, (h * 0.62).toNumber(), Graphics.FONT_SMALL, linje, senter);
        dc.setColor(dempet, Graphics.COLOR_TRANSPARENT);
        dc.drawText(midt, (h * 0.78).toNumber(), Graphics.FONT_XTINY, "START: strekktider", senter);
        dc.drawText(midt, (h * 0.86).toNumber(), Graphics.FONT_XTINY, "BACK: lagre", senter);
    }

    // Telefonen, klokkeslettet og en farget GPS-prikk øverst. Telefonen er
    // grå med en strek over når den ikke er tilkoblet, og grønn med bølger
    // når løpet følges direkte.
    function tegnTopp(dc as Graphics.Dc, midt as Lang.Number, h as Lang.Number, dempet as Lang.Number,
            okFarge as Lang.Number, synk as Synk) as Void {
        var tid = System.getClockTime();
        var tekst = tid.hour.format("%02d") + ":" + tid.min.format("%02d");
        var y = (h * 0.08).toNumber();
        var bredde = dc.getTextWidthInPixels(tekst, Graphics.FONT_XTINY);
        dc.setColor(dempet, Graphics.COLOR_TRANSPARENT);
        dc.drawText(midt - 6, y, Graphics.FONT_XTINY, tekst,
            Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER);
        var gpsFarge = Graphics.COLOR_RED;
        if (Modell.kvalitet >= Position.QUALITY_GOOD) {
            gpsFarge = Graphics.COLOR_GREEN;
        } else if (Modell.kvalitet >= Position.QUALITY_USABLE) {
            gpsFarge = Graphics.COLOR_YELLOW;
        } else if (Modell.kvalitet >= Position.QUALITY_POOR) {
            gpsFarge = Graphics.COLOR_ORANGE;
        }
        dc.setColor(gpsFarge, Graphics.COLOR_TRANSPARENT);
        dc.fillCircle(midt - 6 + bredde / 2 + 8, y, 4);
        // Tegnet for en skjerm på 260 piksler, og større på de større.
        var s = h > 260 ? h / 260.0 : 1.0;
        var x = midt - 6 - bredde / 2 - (12 * s).toNumber() - 2;
        var b = (4 * s).toNumber();
        var l = (7 * s).toNumber();
        var spores = synk.sporesNaa();
        dc.setColor(spores ? okFarge : dempet, Graphics.COLOR_TRANSPARENT);
        dc.setPenWidth(2);
        dc.drawRoundedRectangle(x - b, y - l, 2 * b + 1, 2 * l + 1, 2);
        if (!synk.harTelefon()) {
            dc.drawLine(x - l - 1, y + l + 1, x + l + 1, y - l - 1);
        } else if (spores) {
            dc.drawArc(x, y, 2 * b + 1, Graphics.ARC_COUNTER_CLOCKWISE, 140, 220);
            dc.drawArc(x, y, 3 * b + 1, Graphics.ARC_COUNTER_CLOCKWISE, 145, 215);
        }
        dc.setPenWidth(1);
    }
}

// Kartet på klokka (`kartstatus`) med ord, på løpeskjermen og i menyen.
(:loper)
function kartTekst(prosent as Lang.Number) as Lang.String {
    if (prosent < 0) {
        return "Uten o-kart";
    }
    return prosent >= 100 ? "Kartet er klart" : "Kart " + prosent + " %";
}

// Knappene mens løpet står på skjermen.
//
// START gjør det neste: velg løype, start, stemple for hånd (med et spørsmål
// først) eller vis strekktidene. OPP/NED blar til treningsdataene, langt
// trykk på OPP er menyen, og BACK avslutter som ellers.
//
// Bygger på SideDelegate, som skiller kort og langt trykk: langt trykk på
// START setter aktiviteten på pause (`pauseIAktiviteten` i Sider.mc), OPP/NED
// blar, og langt trykk på OPP er menyen i løpet.
(:loper)
class LopDelegate extends SideDelegate {

    function initialize() {
        SideDelegate.initialize();
    }

    function kortStart() as Void {
        if (Lop.oversikt == null) {
            (Application.getApp() as KlokkeApp).getSynk().kjorNaa();
            return;
        }
        if (Lop.loype < 0) {
            velgLoype(WatchUi.SLIDE_LEFT);
            return;
        }
        if (Lop.poster == null) {
            (Application.getApp() as KlokkeApp).getSynk().kjorNaa();
            return;
        }
        if (Lop.ferdig) {
            visStrekktider(WatchUi.SLIDE_LEFT, false);
            return;
        }
        // Etter LAP bekrefter START enten manuell start av løpet (før start)
        // eller manuell stempling av neste post (underveis).
        if (Lop.erKlar()) {
            if (Lop.start <= 0) {
                Lop.startManuell();
            } else if (Drag.pause) {
                Drag.startNaa();
            } else {
                Lop.stemple(true);
            }
            (Application.getApp() as KlokkeApp).getSynk().kjorNaa();
            WatchUi.requestUpdate();
            return;
        }
        // Ellers styrer START klokkens aktivitetsopptak — start, pause (med
        // pausemeny) og fortsett — slik løpere forventer under oppvarming og løp.
        if (!Opptak.erIGang()) {
            Opptak.startMed("O-løp");
            WatchUi.requestUpdate();
        } else if (Opptak.erPause()) {
            Opptak.fortsett();
            Modell.visBeskjed("Aktiviteten går");
            if (Attention has :vibrate) {
                Attention.vibrate([ new Attention.VibeProfile(80, 150) ]);
            }
            WatchUi.requestUpdate();
        } else {
            Opptak.pause();
            if (Attention has :vibrate) {
                Attention.vibrate([ new Attention.VibeProfile(80, 200) ]);
            }
            visPauseMeny();
        }
    }

    // BACK er LAP-knappen. Før start gjør den klar til å starte løpet for hånd
    // (LAP + START), og underveis gjør den klar til å stemple for hånd.
    function onBack() as Lang.Boolean {
        if (Lop.iGang()) {
            vedLap();
            return true;
        }
        if (Lop.start <= 0 && Lop.poster != null) {
            vedStartLap();
            return true;
        }
        visAvslutt();
        return true;
    }
}

// LAP før start: gjør klar til å starte løpet manuelt, eller angrer.
(:loper)
function vedStartLap() as Void {
    if (Lop.erKlar()) {
        Lop.avbrytKlar();
    } else if (Lop.poster != null && (Lop.poster as Lang.Array).size() > 0) {
        Lop.gjorKlar();
        if (Attention has :vibrate) {
            Attention.vibrate([ new Attention.VibeProfile(60, 80) ]);
        }
    }
    WatchUi.requestUpdate();
}

// Pausemeny når løperen trykker START mens aktiviteten tas opp.
// «Fortsett» står øverst og er valgt, så et nytt trykk på START setter i gang igjen.
(:loper)
function visPauseMeny() as Void {
    var meny = new WatchUi.Menu2({ :title => "Pause" });
    meny.addItem(new WatchUi.MenuItem("Fortsett", "Gjenoppta aktiviteten", :fortsett, {}));
    if (Lop.start <= 0) {
        meny.addItem(new WatchUi.MenuItem("Lagre oppvarming", "Klar for ny aktivitet", :lagreOppvarming, {}));
        meny.addItem(new WatchUi.MenuItem("Forkast oppvarming", "Sletter oppvarming", :forkastOppvarming, {}));
        meny.addItem(new WatchUi.MenuItem("Lagre og avslutt", "Avslutter appen", :lagre, {}));
    } else {
        meny.addItem(new WatchUi.MenuItem("Lagre", "Aktiviteten til Connect", :lagre, {}));
        meny.addItem(new WatchUi.MenuItem("Forkast", "Sletter aktiviteten", :forkast, {}));
    }
    WatchUi.pushView(meny, new PauseMenyDelegate(), WatchUi.SLIDE_UP);
}

(:loper)
class PauseMenyDelegate extends WatchUi.Menu2InputDelegate {
    function initialize() {
        Menu2InputDelegate.initialize();
    }

    function onSelect(item as WatchUi.MenuItem) as Void {
        var id = item.getId();
        if (id == :fortsett) {
            Opptak.fortsett();
            Modell.visBeskjed("Aktiviteten går");
            WatchUi.popView(WatchUi.SLIDE_DOWN);
            WatchUi.requestUpdate();
            return;
        }
        if (id == :lagreOppvarming) {
            Opptak.lagre();
            Modell.visBeskjed("Oppvarming lagret");
            WatchUi.popView(WatchUi.SLIDE_DOWN);
            WatchUi.requestUpdate();
            return;
        }
        if (id == :forkastOppvarming) {
            Opptak.forkast();
            Modell.visBeskjed("Oppvarming forkastet");
            WatchUi.popView(WatchUi.SLIDE_DOWN);
            WatchUi.requestUpdate();
            return;
        }
        if (id == :lagre) {
            if (Lop.aktiv() && !Lop.iGang() && !Lop.usendt()) {
                Lop.glem();
            }
            Modell.glemStart();
            Opptak.lagre();
            System.exit();
        }
        if (id == :forkast) {
            var meny = new WatchUi.Menu2({ :title => "Forkaste økta?" });
            meny.addItem(new WatchUi.MenuItem("Nei", "Tilbake", :nei, {}));
            meny.addItem(new WatchUi.MenuItem("Forkast", "Kan ikke angres", :forkastJa, {}));
            WatchUi.switchToView(meny, new JaNeiDelegate(), WatchUi.SLIDE_LEFT);
            return;
        }
        WatchUi.popView(WatchUi.SLIDE_DOWN);
    }
}

// Åpner navnevelgeren direkte på klokka, og synker med én gang hvis et løp er i gang.
function aapneNavnevelger(overgang as WatchUi.SlideType) as Void {
    var velger = new TekstView("Navnet ditt", Modell.hentLopernavn());
    WatchUi.pushView(velger, new TekstDelegate(velger, new NavnLagrer().method(:lagre)), overgang);
}

class NavnLagrer {
    function initialize() {
    }

    function lagre(navn as Lang.String) as Void {
        Modell.settLopernavn(navn);
        var lagret = Modell.hentLopernavn();
        if (lagret.length() > 0) {
            Modell.visBeskjed("Navn: " + lagret);
        }
        navnEndret();
        WatchUi.requestUpdate();
    }
}

// Et nytt navn midt i et løp sendes med en gang.
(:loper)
function navnEndret() as Void {
    if (Lop.aktiv() && Lop.start > 0) {
        Lop.endret();
        (Application.getApp() as KlokkeApp).getSynk().kjorNaa();
    }
}

// Det appen leser inn om klokkeløpene når den åpnes.
(:loper)
function lastLop() as Void {
    Lop.last();
    Lopsspor.last();
}

// Skjermen appen åpner i, og den OPP og NED kommer tilbake til: løpet når
// et er valgt, ellers postutsettingen (eller koblingen).
(:loper)
function forsteSkjerm() as [ WatchUi.Views, WatchUi.InputDelegates ] {
    if (Lop.aktiv()) {
        return [ new LopView(), new LopDelegate() ];
    }
    return [ new HovedView(), new HovedDelegate() ];
}

// BACK er LAP i et klokkeløp: løpeskjermen kommer fram, klar til å bekrefte
// start (før start) eller stemple posten for hånd (underveis). Svarer om
// trykket er tatt.
(:loper)
function lapILop() as Lang.Boolean {
    if (Lop.iGang()) {
        if (!Lop.erKlar()) {
            vedLap();
        }
    } else if (Lop.aktiv() && Lop.start <= 0 && Lop.poster != null) {
        if (!Lop.erKlar()) {
            vedStartLap();
        }
    } else {
        return false;
    }
    Sider.side = Sider.HOVED;
    Sider.vis(WatchUi.SLIDE_IMMEDIATE);
    return true;
}

// Et klokkeløp som er ferdig og sendt, er glemt når du avslutter. Et som
// ikke er det, venter til neste gang appen åpnes.
(:loper)
function glemFerdigLop() as Void {
    if (Lop.aktiv() && !Lop.iGang() && !Lop.usendt()) {
        Lop.glem();
    }
}

// LAP midt i løpet: gjør klar til å stemple neste post, eller angrer.
(:loper)
function vedLap() as Void {
    if (Lop.erKlar()) {
        Lop.avbrytKlar();
    } else if (Lop.nestePost() != null) {
        Lop.gjorKlar();
        if (Attention has :vibrate) {
            Attention.vibrate([ new Attention.VibeProfile(60, 80) ]);
        }
    }
    WatchUi.requestUpdate();
}

// Velger løype: med flere er det en meny, med én går klokka rett til
// spørsmålet om sporet.
(:loper)
function velgLoype(overgang as WatchUi.SlideType) as Void {
    var o = Lop.oversikt;
    if (o != null && o.size() == 1) {
        etterLoype(0, overgang);
    } else {
        WatchUi.pushView(lagLoypevalg(), new LoypevalgDelegate(), overgang);
    }
}

// Spørsmålet før aktiviteten starter: skal løpet bli offentlig på tjenesten
// (resultatlista, avspilling og resultatsida), eller holdes privat? Privat
// stempler klokka som ellers, men ingenting sendes (`Lop.usendt`,
// Lopsspor.mc): for den som bare vil ha stemplingene for seg selv.
(:loper)
function lagSporvalg() as WatchUi.Menu2 {
    var meny = new WatchUi.Menu2({ :title => "Løpet ditt" });
    var her = Lop.instans.length() > 0 ? Lop.instans : "serveren";
    // Et privat løp (standard) står bare for de innloggede i klubben.
    meny.addItem(Lop.offentlig
        ? new WatchUi.MenuItem("Offentlig", "på " + her, :offentlig, {})
        : new WatchUi.MenuItem("Del med klubben", "på " + her, :offentlig, {}));
    meny.addItem(new WatchUi.MenuItem("Privat", "bare på klokka", :privat, {}));
    return meny;
}

// Klassene i løypa (fjerde felt i oversikten), når den har flere: da
// spør klokka hvilken løperen løper, så resultatene fordeles på klasser.
(:loper)
function klasserI(indeks as Lang.Number) as Lang.Array<Lang.String> {
    var o = Lop.oversikt;
    if (o != null && indeks >= 0 && indeks < o.size()) {
        var rad = o[indeks];
        if (rad.size() > 3 && rad[3] instanceof Lang.Array) {
            return rad[3] as Lang.Array<Lang.String>;
        }
    }
    return [] as Lang.Array<Lang.String>;
}

// Etter løypa: klassen, når løypa har flere, og så spørsmålet om sporet.
(:loper)
function etterLoype(indeks as Lang.Number, overgang as WatchUi.SlideType) as Void {
    var klasser = klasserI(indeks);
    if (klasser.size() > 1) {
        var meny = new WatchUi.Menu2({ :title => "Velg klasse" });
        for (var i = 0; i < klasser.size(); i++) {
            meny.addItem(new WatchUi.MenuItem(klasser[i], null, i, {}));
        }
        if (Lop.loype == indeks) {
            var forrige = klasser.indexOf(Lop.klasse);
            if (forrige >= 0) {
                meny.setFocus(forrige);
            }
        }
        WatchUi.pushView(meny, new KlassevalgDelegate(indeks, klasser), overgang);
    } else {
        WatchUi.pushView(lagSporvalg(), new SporvalgDelegate(indeks, ""), overgang);
    }
}

(:loper)
class KlassevalgDelegate extends WatchUi.Menu2InputDelegate {
    var indeks as Lang.Number;
    var klasser as Lang.Array<Lang.String>;

    function initialize(i as Lang.Number, k as Lang.Array<Lang.String>) {
        Menu2InputDelegate.initialize();
        indeks = i;
        klasser = k;
    }

    function onSelect(item as WatchUi.MenuItem) as Void {
        var id = item.getId();
        WatchUi.popView(WatchUi.SLIDE_RIGHT);
        if (id instanceof Lang.Number && id >= 0 && id < klasser.size()) {
            WatchUi.pushView(lagSporvalg(), new SporvalgDelegate(indeks, klasser[id]), WatchUi.SLIDE_LEFT);
        }
        WatchUi.requestUpdate();
    }
}

(:loper)
class SporvalgDelegate extends WatchUi.Menu2InputDelegate {
    var indeks as Lang.Number;
    var klasse as Lang.String;

    function initialize(i as Lang.Number, k as Lang.String) {
        Menu2InputDelegate.initialize();
        indeks = i;
        klasse = k;
    }

    function onSelect(item as WatchUi.MenuItem) as Void {
        WatchUi.popView(WatchUi.SLIDE_RIGHT);
        Lop.velg(indeks, klasse, item.getId() == :privat);
        (Application.getApp() as KlokkeApp).getSynk().kjorNaa();
        WatchUi.requestUpdate();
    }
}

// Løypene i løpet, med antall poster og lengde.
(:loper)
function lagLoypevalg() as WatchUi.Menu2 {
    var meny = new WatchUi.Menu2({ :title => "Velg løype" });
    var o = Lop.oversikt;
    if (o != null) {
        for (var i = 0; i < o.size(); i++) {
            var rad = o[i];
            var navn = rad.size() > 0 && rad[0] instanceof Lang.String ? rad[0] as Lang.String : "Løype";
            var under = "";
            if (rad.size() > 1 && rad[1] instanceof Lang.Number) {
                under = (rad[1] as Lang.Number).toString() + " poster";
            }
            if (rad.size() > 2 && rad[2] instanceof Lang.Number && (rad[2] as Lang.Number) > 0) {
                under = under + " · " + ((rad[2] as Lang.Number) / 1000.0).format("%.1f") + " km";
            }
            meny.addItem(new WatchUi.MenuItem(navn, under, i, {}));
        }
        if (Lop.loype >= 0 && Lop.loype < o.size()) {
            meny.setFocus(Lop.loype);
        }
    }
    return meny;
}

(:loper)
class LoypevalgDelegate extends WatchUi.Menu2InputDelegate {
    function initialize() {
        Menu2InputDelegate.initialize();
    }

    function onSelect(item as WatchUi.MenuItem) as Void {
        var id = item.getId();
        WatchUi.popView(WatchUi.SLIDE_RIGHT);
        if (id instanceof Lang.Number) {
            // Så klassen, og spørsmålet om sporet, før aktiviteten starter.
            etterLoype(id, WatchUi.SLIDE_LEFT);
        }
        WatchUi.requestUpdate();
    }
}

// Strekktidene etter målgang, for det siste løpet som er over
// (`Lop.forrige`): hver post med strekket, tiden så langt, og — når
// serveren har svart — hvor langt bak den beste og plassen på strekket.
// Har serveren sporet, er tidene flyttet dit du var nærmest posten
// (`klokkestrekk` på serveren); stemplinger for hånd står som de var.
// Svaret kan komme mens lista står oppe: da tegnes den på nytt.
(:loper)
var strekkApen as Lang.Boolean = false;

(:loper)
function visStrekktider(overgang as WatchUi.SlideType, bytt as Lang.Boolean) as Void {
    // Hent på nytt: de andre kan ha kommet i mål siden sist.
    if (!Lop.iGang()) {
        Lop.strekkFersk = false;
        (Application.getApp() as KlokkeApp).getSynk().kjorNaa();
    }
    strekkApen = true;
    if (bytt) {
        WatchUi.switchToView(lagStrekktider(), new StrekktiderDelegate(), overgang);
    } else {
        WatchUi.pushView(lagStrekktider(), new StrekktiderDelegate(), overgang);
    }
}

// Svaret fra serveren kom: lista tegnes på nytt, om den står oppe.
(:loper)
function oppdaterStrekktider() as Void {
    if (strekkApen) {
        WatchUi.switchToView(lagStrekktider(), new StrekktiderDelegate(), WatchUi.SLIDE_IMMEDIATE);
    }
}

(:loper)
function lagStrekktider() as WatchUi.Menu2 {
    var f = Lop.forrige;
    var navn0 = f != null && f["n"] instanceof Lang.String ? f["n"] as Lang.String : "";
    var meny = new WatchUi.Menu2({ :title => navn0.length() > 0 ? navn0 : "Strekktider" });
    if (f == null) {
        return meny;
    }
    var p = f["p"] as Lang.Array<Lang.Array>;
    var tider = (f["bt"] instanceof Lang.Array ? f["bt"] : f["ti"]) as Lang.Array<Lang.Number>;
    var bak = f["bb"] instanceof Lang.Array ? f["bb"] as Lang.Array<Lang.Number> : null;
    var plass = f["bp"] instanceof Lang.Array ? f["bp"] as Lang.Array<Lang.Number> : null;
    var manuelle = f["m"] instanceof Lang.Array ? f["m"] as Lang.Array<Lang.Number> : [] as Lang.Array<Lang.Number>;
    var hjelp = f["h"] instanceof Lang.Array ? f["h"] as Lang.Array<Lang.Number> : [] as Lang.Array<Lang.Number>;
    var kilde = f["bs"];
    if (kilde instanceof Lang.Number && kilde > 0) {
        meny.addItem(new WatchUi.MenuItem("Strekktider",
            kilde == 2 ? "Brikketider" : "Midt i ringene", :info, {}));
    } else if (!(f["pv"] instanceof Lang.Boolean && f["pv"] == true) && bak == null) {
        meny.addItem(new WatchUi.MenuItem("Strekktider",
            Lop.strekkFersk ? "Klokkas stemplinger" : "Henter...", :info, {}));
    }
    // Dragene i en intervalløype, uten pausene. Strekktidene under er det også.
    var dt = f["dt"];
    for (var di = 0; dt instanceof Lang.Array && di < dt.size(); di++) {
        var dtid = dt[di] as Lang.Number;
        meny.addItem(new WatchUi.MenuItem("Drag " + (di + 1) + "   " + (dtid < 0 ? "mangler" : Lop.tidTekst(dtid)), null, :drag, {}));
    }
    var fra = 0;
    var harFra = true;
    var antall = p.size() < tider.size() ? p.size() : tider.size();
    var rekke = strekkrekkefolge(tider, antall);
    for (var ri = 0; ri < antall; ri++) {
        var i = rekke[ri];
        var maal = "m".equals(p[i][1] as Lang.String);
        var navn = maal ? "Mål" : (i + 1).toString() + "  " + (p[i][0] as Lang.String);
        var t = tider[i];
        var under = "mangler";
        if (t >= 0) {
            // Et strekk etter en post som mangler, er to strekk i ett.
            if (harFra) {
                navn = navn + "   " + Lop.tidTekst(t - fra);
            }
            under = "";
            if (bak != null && i < bak.size() && bak[i] >= 0) {
                under = bak[i] == 0 ? "Beste" : "+" + Lop.tidTekst(bak[i]);
                if (plass != null && i < plass.size() && plass[i] > 0) {
                    under = under + " (" + plass[i].toString() + ".)";
                }
                under = under + "  ";
            }
            under = under + Lop.tidTekst(t);
            if (manuelle.indexOf(i) >= 0) {
                under = under + " hånd";
            }
            fra = t;
            harFra = true;
        } else {
            harFra = false;
        }
        if (hjelp.indexOf(i) >= 0) {
            navn = navn + " †";
        }
        meny.addItem(new WatchUi.MenuItem(navn, under, i, {}));
    }
    return meny;
}

// Rekkefølgen postene står i blant strekktidene: løypas egen, eller den de
// ble tatt i når løperen gikk fritt, med dem som mangler, til slutt.
(:loper)
function strekkrekkefolge(tider as Lang.Array<Lang.Number>, antall as Lang.Number) as Lang.Array<Lang.Number> {
    var ut = [] as Lang.Array<Lang.Number>;
    var mangler = [] as Lang.Array<Lang.Number>;
    var iRekke = true;
    var sist = 0;
    for (var i = 0; i < antall; i++) {
        if (tider[i] < 0) {
            mangler.add(i);
            continue;
        }
        if (tider[i] < sist) {
            iRekke = false;
        }
        sist = tider[i];
        // Settes inn bak de som er tatt før (eller samtidig).
        var n = ut.size();
        ut.add(i);
        while (n > 0 && tider[ut[n - 1]] > tider[i]) {
            ut[n] = ut[n - 1];
            n--;
        }
        ut[n] = i;
    }
    if (iRekke) {
        for (var i = 0; i < antall; i++) {
            if (i < ut.size()) {
                ut[i] = i;
            } else {
                ut.add(i);
            }
        }
        return ut;
    }
    ut.addAll(mangler);
    return ut;
}

(:loper)
class StrekktiderDelegate extends WatchUi.Menu2InputDelegate {
    function initialize() {
        Menu2InputDelegate.initialize();
    }

    function onSelect(item as WatchUi.MenuItem) as Void {
        strekkApen = false;
        WatchUi.popView(WatchUi.SLIDE_RIGHT);
    }

    function onBack() as Void {
        strekkApen = false;
        WatchUi.popView(WatchUi.SLIDE_RIGHT);
    }
}

// Menyen i løpet, på langt trykk på OPP.
(:loper)
function visLopMeny() as Void {
    var meny = new WatchUi.Menu2({ :title => Lop.tittel.length() > 0 ? Lop.tittel : "Løp" });
    if (Opptak.erPause()) {
        meny.addItem(new WatchUi.MenuItem("Fortsett aktiviteten", "Gjenoppta opptaket", :fortsettOpptak, {}));
    } else if (Opptak.erIGang()) {
        meny.addItem(new WatchUi.MenuItem("Pause aktiviteten", "Sett klokka på pause", :pauseOpptak, {}));
    } else {
        meny.addItem(new WatchUi.MenuItem("Start aktiviteten", "Ta opp til Garmin Connect", :startOpptak, {}));
    }
    if (Lop.iGang()) {
        var post = Lop.nestePost();
        if (post != null) {
            var kode = post[Lop.KODE] as Lang.String;
            if (Drag.pause) {
                meny.addItem(new WatchUi.MenuItem("Start drag " + Drag.nr(), "Tida går fra nå", :drag, {}));
            }
            // Avbryt rekkefølgen: klokka stempler den posten du er ved. I en
            // poengløype er postene alltid frie.
            if (!Lop.erPoeng()) {
                meny.addItem(Lop.fri
                    ? new WatchUi.MenuItem("Følg rekkefølgen", "Videre i løypa", :fri, {})
                    : new WatchUi.MenuItem("Fri rekkefølge", "Ta postene som du vil", :fri, {}));
            }
            meny.addItem(new WatchUi.MenuItem("Stemple " + kode, "For hånd", :stemple, {}));
            // Med fri rekkefølge er det ingenting å hoppe over.
            if (!Lop.friRekke()) {
                meny.addItem(new WatchUi.MenuItem("Hopp over " + kode, "Mangler i resultatet", :hopp, {}));
            }
        }
        meny.addItem(new WatchUi.MenuItem("Gi opp", "Avslutter løpet", :giOpp, {}));
    } else if (Lop.oversikt != null && (Lop.oversikt as Lang.Array).size() > 0) {
        meny.addItem(new WatchUi.MenuItem(Lop.ferdig ? "Løp på nytt" : "Velg løype",
            Lop.loypeNavn.length() > 0 ? Lop.loypeNavn : null, :velg, {}));
    }
    // Hjelp, når verten tillater det. Underveis merkes strekket med †.
    if (Lop.kanHjelpe()) {
        var merke = Lop.iGang() ? "Strekket merkes †" : "Til starten";
        meny.addItem(new WatchUi.MenuItem("Vis vei", merke, :vei, {}));
        if ((WatchUi has :MapView) || harFlisKart(true)) {
            var ks = kartstatus();
            meny.addItem(new WatchUi.MenuItem("Kart",
                ks != null && ks < 100 ? kartTekst(ks) + (Lop.iGang() ? ", †" : "") : merke, :kart, {}));
        }
    }
    // Etter målgang, og når du har løpt det samme løpet før.
    if (Lop.harStrekktider()) {
        var fl = Lop.forrige as Lang.Dictionary;
        var ln = fl["n"];
        meny.addItem(new WatchUi.MenuItem("Strekktider",
            Lop.ferdig ? null : (ln instanceof Lang.String && ln.length() > 0 ? "Forrige gang: " + ln : "Forrige gang"),
            :strekk, {}));
    }
    var navnNaa = Modell.hentLopernavn();
    meny.addItem(new WatchUi.MenuItem("Navnet ditt", navnNaa.length() > 0 ? navnNaa : "Ikke satt", :navn, {}));
    meny.addItem(new WatchUi.ToggleMenuItem("Pip ved poster", Modell.pipPost ? "Dirrer og piper" : "Stille",
        :pip, Modell.pipPost, {}));
    meny.addItem(new WatchUi.ToggleMenuItem("Lyst tema", "Bedre i sollys", :lys, Modell.lystTema, {}));
    meny.addItem(new WatchUi.MenuItem("Synkroniser nå", Lop.usendt() ? "Resultatet er ikke sendt" : null, :synk, {}));
    meny.addItem(new WatchUi.MenuItem("Avslutt appen", "Lagre eller forkast", :avsluttApp, {}));
    meny.addItem(new WatchUi.MenuItem("Avslutt løpet", "Tilbake til postutsetting", :avsluttLop, {}));
    WatchUi.pushView(meny, new LopMenyDelegate(), WatchUi.SLIDE_UP);
}

// Et ja/nei-spørsmål i løpet, med «Nei» først og valgt, som `visJaNei`.
(:loper)
function visLopJaNei(tittel as Lang.String, jaTekst as Lang.String, jaUnder as Lang.String,
        handling as Lang.Symbol) as Void {
    var meny = new WatchUi.Menu2({ :title => tittel });
    meny.addItem(new WatchUi.MenuItem("Nei", "Tilbake", :nei, {}));
    meny.addItem(new WatchUi.MenuItem(jaTekst, jaUnder, handling, {}));
    WatchUi.pushView(meny, new LopMenyDelegate(), WatchUi.SLIDE_UP);
}

(:loper)
class LopMenyDelegate extends WatchUi.Menu2InputDelegate {
    function initialize() {
        Menu2InputDelegate.initialize();
    }

    function onSelect(item as WatchUi.MenuItem) as Void {
        var id = item.getId();
        var synk = (Application.getApp() as KlokkeApp).getSynk();
        if (id == :lys && item instanceof WatchUi.ToggleMenuItem) {
            Modell.lystTema = item.isEnabled();
            Modell.lagreInnstillinger();
            return;
        }
        if (id == :pip && item instanceof WatchUi.ToggleMenuItem) {
            Modell.pipPost = item.isEnabled();
            item.setSubLabel(Modell.pipPost ? "Dirrer og piper" : "Stille");
            Modell.lagreInnstillinger();
            return;
        }
        if (id == :pauseOpptak) {
            WatchUi.popView(WatchUi.SLIDE_IMMEDIATE);
            Opptak.pause();
            visPauseMeny();
            return;
        }
        if (id == :fortsettOpptak) {
            Opptak.fortsett();
            Modell.visBeskjed("Aktiviteten går");
            WatchUi.popView(WatchUi.SLIDE_DOWN);
            WatchUi.requestUpdate();
            return;
        }
        if (id == :startOpptak) {
            Opptak.startMed("O-løp");
            WatchUi.popView(WatchUi.SLIDE_DOWN);
            WatchUi.requestUpdate();
            return;
        }
        if (id == :navn) {
            WatchUi.popView(WatchUi.SLIDE_IMMEDIATE);
            aapneNavnevelger(WatchUi.SLIDE_LEFT);
            return;
        }
        if (id == :velg) {
            if (Lop.ferdig && Lop.usendt()) {
                // Et nytt løp ville tatt plassen til resultatet som ikke er sendt.
                Modell.visBeskjed("Send resultatet først");
                WatchUi.popView(WatchUi.SLIDE_DOWN);
                synk.kjorNaa();
                return;
            }
            WatchUi.switchToView(lagLoypevalg(), new LoypevalgDelegate(), WatchUi.SLIDE_LEFT);
            return;
        }
        if (id == :strekk) {
            visStrekktider(WatchUi.SLIDE_LEFT, true);
            return;
        }
        if (id == :hopp) {
            WatchUi.popView(WatchUi.SLIDE_DOWN);
            var post = Lop.nestePost();
            if (post != null) {
                visLopJaNei("Hoppe over?", "Hopp over " + (post[Lop.KODE] as Lang.String),
                    "Mangler i resultatet", :hoppJa);
            }
            return;
        }
        if (id == :giOpp) {
            WatchUi.popView(WatchUi.SLIDE_DOWN);
            visLopJaNei("Gi opp?", "Gi opp", "Postene som er igjen mangler", :giOppJa);
            return;
        }
        if (id == :vei) {
            WatchUi.popView(WatchUi.SLIDE_IMMEDIATE);
            visVei();
            return;
        }
        if (id == :kart) {
            WatchUi.popView(WatchUi.SLIDE_IMMEDIATE);
            visLopKart();
            return;
        }
        if (id == :avsluttApp) {
            WatchUi.popView(WatchUi.SLIDE_IMMEDIATE);
            visAvslutt();
            return;
        }
        if (id == :avsluttLop) {
            WatchUi.popView(WatchUi.SLIDE_DOWN);
            visLopJaNei(Lop.usendt() ? "Ikke sendt! Avslutte?" : "Avslutte løpet?",
                "Avslutt løpet", Lop.usendt() ? "Resultatet går tapt" : "Glemmer løpet", :avsluttJa);
            return;
        }
        WatchUi.popView(WatchUi.SLIDE_DOWN);
        if (id == :drag) {
            Drag.startNaa();
            synk.kjorNaa();
        } else if (id == :fri) {
            Lop.settFri(!Lop.fri);
            Modell.visBeskjed(Lop.fri ? "Fri rekkefølge" : "Følger løypa");
        } else if (id == :stemple) {
            Lop.stemple(true);
            synk.kjorNaa();
        } else if (id == :hoppJa) {
            Lop.hoppOver();
            synk.kjorNaa();
        } else if (id == :giOppJa) {
            Lop.giOpp();
            synk.kjorNaa();
        } else if (id == :synk) {
            synk.kjorNaa();
        } else if (id == :avsluttJa) {
            Lop.glem();
            synk.feil = null;
            Sider.side = Sider.HOVED;
            Sider.vis(WatchUi.SLIDE_IMMEDIATE);
            synk.kjorNaa();
        }
        WatchUi.requestUpdate();
    }
}
