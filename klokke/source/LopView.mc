using Toybox.Activity;
using Toybox.Application;
using Toybox.Attention;
using Toybox.Graphics;
using Toybox.Lang;
using Toybox.Position;
using Toybox.System;
using Toybox.Timer;
using Toybox.WatchUi;

// Skjermen mens du løper en løype (se Lop.mc). Før start er avstanden til
// starttrekanten stor, underveis tida, med posten klokka venter på under, og i
// mål tida igjen, med plassen når serveren har svart. Hva knappene gjør, står
// som buer ved dem (`Skjerm.knapp`).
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
        var h = dc.getHeight();
        var synk = (Application.getApp() as KlokkeApp).getSynk();
        var lys = Modell.lystTema;
        var fg = lys ? Graphics.COLOR_BLACK : Graphics.COLOR_WHITE;
        var dempet = Skjerm.dempet(lys);

        dc.setColor(fg, lys ? Graphics.COLOR_WHITE : Graphics.COLOR_BLACK);
        dc.clear();
        Skjerm.topp(dc, synk);

        if (Lop.poster != null) {
            if (Lop.ferdig) {
                tegnFerdig(dc, h, synk, fg, dempet);
            } else if (Lop.start > 0) {
                tegnUnderveis(dc, h, synk, fg, dempet);
            } else {
                tegnForStart(dc, h, synk, fg, dempet);
            }
            return;
        }

        // Før postene er hentet, trengs telefonen, og da står det med ord når
        // den er borte.
        if (!tegnBeskjed(dc, h, synk.feil)) {
            dc.setColor(dempet, Graphics.COLOR_TRANSPARENT);
            Skjerm.linje(dc, (h * LINJE_Y).toNumber(), Graphics.FONT_XTINY, Lop.tittel);
        }
        dc.setColor(fg, Graphics.COLOR_TRANSPARENT);
        if (Lop.oversikt == null) {
            Skjerm.linje(dc, h / 2, Graphics.FONT_SMALL, "Henter løpet...");
        } else if (Lop.loype < 0) {
            Skjerm.linje(dc, h / 2, Graphics.FONT_SMALL, "Velg løype");
            Skjerm.knapp(dc, Skjerm.START, "velg", Skjerm.gronn(lys), true);
        } else {
            Skjerm.linje(dc, (h * 0.40).toNumber(), Graphics.FONT_MEDIUM, loypenavn()[0]);
            dc.setColor(dempet, Graphics.COLOR_TRANSPARENT);
            Skjerm.linje(dc, (h * 0.58).toNumber(), Graphics.FONT_XTINY, "Henter postene...");
        }
    }

    // Plassene på skjermen, i andeler av høyden. Én ting er stor, resten er
    // dempet, og det som ikke hjelper løperen akkurat nå, står ikke der.
    const LINJE_Y = 0.19;
    const STORT_Y = 0.40;
    // Det store når det har et merke under seg.
    const STORT_MED_MERKE_Y = 0.35;
    const MERKE_Y = 0.495;
    const NESTE_Y = 0.60;
    const STATUS_Y = 0.70;

    // Klassen og løypa: «H21 · A-løypa», eller bare det ene når de er like eller
    // begge ikke får plass. I en gaflet løype er løypa gaflingen løperen har valgt.
    function loypenavn() as Lang.Array<Lang.String> {
        if (Lop.klasse.length() == 0 || Lop.klasse.equals(Lop.loypeNavn)) {
            return [ Lop.loypeNavn ] as Lang.Array<Lang.String>;
        }
        return [ Lop.klasse + " · " + Lop.loypeNavn, Lop.klasse ] as Lang.Array<Lang.String>;
    }

    // En beskjed (posten som nettopp ble stemplet) eller en feil mot serveren,
    // der klassen og løypa ellers står. Svarer om det var noe.
    function tegnBeskjed(dc as Graphics.Dc, h as Lang.Number, feil as Lang.String or Null) as Lang.Boolean {
        var lys = Modell.lystTema;
        var beskjed = Modell.gjeldendeBeskjed();
        var tekst = beskjed != null ? beskjed : feil;
        if (tekst == null) {
            return false;
        }
        Skjerm.beskjed(dc, (h * LINJE_Y).toNumber(), tekst as Lang.String,
            beskjed != null ? Skjerm.gronn(lys) : Skjerm.varsel(lys), lys);
        return true;
    }

    // At telefonen er borte, er ingen feil i et løp: ikonet øverst viser det.
    function feilIOrd(synk as Synk) as Lang.String or Null {
        return synk.uteAvKontakt() ? null : synk.feil;
    }

    function tegnLinja(dc as Graphics.Dc, h as Lang.Number, synk as Synk, farge as Lang.Number) as Void {
        if (!tegnBeskjed(dc, h, feilIOrd(synk))) {
            dc.setColor(farge, Graphics.COLOR_TRANSPARENT);
            Skjerm.linjeVedKnapp(dc, (h * LINJE_Y).toNumber(), Graphics.FONT_TINY, loypenavn(), false, 6);
        }
    }

    function tekst(dc as Graphics.Dc, h as Lang.Number, y as Lang.Float, font as Graphics.FontType, hva as Lang.String,
            farge as Lang.Number) as Void {
        dc.setColor(farge, Graphics.COLOR_TRANSPARENT);
        Skjerm.linje(dc, (h * y).toNumber(), font, hva);
    }

    // Før start: hvor langt det er til starttrekanten, og et felt som kjennes
    // igjen på et blikk når løperen er i den. Tida starter når hen løper ut
    // av den (siste gang før første post).
    function tegnForStart(dc as Graphics.Dc, h as Lang.Number, synk as Synk, fg as Lang.Number,
            dempet as Lang.Number) as Void {
        var lys = Modell.lystTema;
        var varsel = Skjerm.varsel(lys);
        tegnLinja(dc, h, synk, fg);
        Skjerm.opptak(dc);

        // Etter LAP spør klokka om løpet skal startes nå.
        if (Lop.erKlar()) {
            tekst(dc, h, 0.50, Graphics.FONT_MEDIUM, "Start løpet?", varsel);
            spor(dc, fg, lys);
            return;
        }

        var stortY = (h * 0.42).toNumber();
        var ned = Skjerm.ORDPLASS / 100.0;
        var start = Lop.startPost;
        var gpsOk = Modell.kvalitet >= Position.QUALITY_USABLE;
        var d = Lop.tilStart();
        if (gpsOk && Lop.iStart && start != null) {
            var w = dc.getWidth();
            dc.setColor(Skjerm.gronn(lys), Graphics.COLOR_TRANSPARENT);
            dc.fillRoundedRectangle(w * 19 / 100, h * 32 / 100, w * 62 / 100, h / 4, h / 20);
            dc.setColor(lys ? Graphics.COLOR_WHITE : Graphics.COLOR_BLACK, Graphics.COLOR_TRANSPARENT);
            dc.drawText(w / 2, h * 445 / 1000, Graphics.FONT_LARGE, "LØP!", Skjerm.SENTER);
            tekst(dc, h, 0.65 - ned / 2, Graphics.FONT_XTINY, "Tida går når du drar", dempet);
        } else {
            if (start == null) {
                dc.setColor(fg, Graphics.COLOR_TRANSPARENT);
                Skjerm.avsnitt(dc, stortY + (h * ned).toNumber(), Graphics.FONT_SMALL, "Trykk LAP når\ndu starter");
            } else if (!gpsOk || d == null) {
                dc.setColor(varsel, Graphics.COLOR_TRANSPARENT);
                Skjerm.avsnitt(dc, stortY, Graphics.FONT_MEDIUM, "Venter på GPS");
            } else {
                dc.setColor(fg, Graphics.COLOR_TRANSPARENT);
                Skjerm.avstand(dc, stortY, d as Lang.Double, true, Graphics.FONT_NUMBER_MEDIUM);
                tekst(dc, h, 0.58, Graphics.FONT_TINY, "til start", dempet);
            }
            // Om o-kartet ikke er på klokka ennå, så det virker uten telefonen.
            var kart = kartstatus();
            if (kart != null && kart < 100) {
                tekst(dc, h, STATUS_Y, Graphics.FONT_XTINY, kartTekst(kart), kart < 0 ? dempet : varsel);
            }
            Skjerm.knapp(dc, Skjerm.START,
                Opptak.erPause() ? "fortsett" : Opptak.erIGang() ? "pause" : "start",
                Opptak.erPause() ? fg : dempet, false);
        }
        // Uten starttrekant er LAP den eneste måten å starte på.
        Skjerm.knapp(dc, Skjerm.BACK, "start nå", start == null ? fg : dempet, false);
    }

    // Knappene under et spørsmål etter LAP.
    function spor(dc as Graphics.Dc, fg as Lang.Number, lys as Lang.Boolean) as Void {
        Skjerm.knapp(dc, Skjerm.START, "ja", Skjerm.gronn(lys), true);
        Skjerm.knapp(dc, Skjerm.BACK, "nei", fg, true);
    }

    // Underveis: tida, posten klokka venter på, og distansen og pulsen nederst.
    // De to viker når noe må gjøres.
    function tegnUnderveis(dc as Graphics.Dc, h as Lang.Number, synk as Synk, fg as Lang.Number,
            dempet as Lang.Number) as Void {
        var lys = Modell.lystTema;
        var varsel = Skjerm.varsel(lys);
        var okFarge = Skjerm.gronn(lys);
        var gpsOk = Modell.kvalitet >= Position.QUALITY_USABLE;
        var pause = Opptak.erPause();
        var post = Lop.nestePost();
        var maal = post != null && "m".equals(post[Lop.ART] as Lang.String);
        tegnLinja(dc, h, synk, dempet);

        // Den store tida. I en poengløype er det tida som er igjen av makstida,
        // og i en intervalløype tida på draget eller i pausen: da står det
        // under hva den er.
        var vist = Lop.tid();
        var merke = "";
        var farge = fg;
        if (Lop.erPoeng()) {
            vist = Lop.makstid - vist;
            merke = vist < 0 ? "OVER TIDA" : "IGJEN";
            farge = vist < 0 ? varsel : fg;
        } else if (Drag.aktiv()) {
            vist = Drag.tidNaa();
            merke = Drag.pause ? "PAUSE" : "DRAG " + Drag.nr() + " AV " + Drag.antall();
            farge = Drag.pause ? dempet : fg;
        }
        var tid = Lop.tidTekst(vist < 0 ? -vist : vist);

        // Etter LAP spør klokka om posten skal stemples (eller draget startes).
        if (post != null && Lop.erKlar()) {
            dc.setColor(dempet, Graphics.COLOR_TRANSPARENT);
            Skjerm.stort(dc, (h * STORT_MED_MERKE_Y).toNumber(), tid, true, Graphics.FONT_NUMBER_MILD);
            tekst(dc, h, 0.55, Graphics.FONT_MEDIUM, Drag.pause ? "Start drag " + Drag.nr() + "?"
                : maal ? "Stemple mål?" : "Stemple " + (post[Lop.KODE] as Lang.String) + "?", varsel);
            spor(dc, fg, lys);
            return;
        }

        dc.setColor(farge, Graphics.COLOR_TRANSPARENT);
        var medMerke = merke.length() > 0;
        Skjerm.stort(dc, (h * (medMerke ? STORT_MED_MERKE_Y : STORT_Y)).toNumber(), tid, pause, Graphics.FONT_NUMBER_MEDIUM);
        if (medMerke) {
            tekst(dc, h, MERKE_Y, Graphics.FONT_XTINY, merke, farge == varsel ? varsel : dempet);
        }

        var neste = "";
        if (Drag.pause) {
            neste = "Drag " + (Drag.nr() - 1) + ": " + Lop.tidTekst(Drag.sisteTid());
        } else if (Lop.erPoeng()) {
            neste = Lop.poengstatus()[0] + " poeng";
        } else if (Lop.fri) {
            var tatt = Lop.antallTatt();
            neste = tatt[0] + " av " + tatt[1] + " poster";
        } else if (post != null) {
            neste = maal ? "Mål" : "Post " + (Lop.neste + 1) + " · " + (post[Lop.KODE] as Lang.String);
        }
        tekst(dc, h, NESTE_Y, Graphics.FONT_MEDIUM, neste, fg);

        // Statuslinja: hvor posten som nettopp ble stemplet, står i løypa
        // (Lop.etterStempling), eller hvilken som er nærmest.
        var der = Lop.etterStempling();
        if (gpsOk && Lop.iStart && !Lop.manuellStart && !Lop.harStempletPost()) {
            tekst(dc, h, STATUS_Y, Graphics.FONT_XTINY, "I starten: løp!", okFarge);
        } else if (gpsOk && der != null && !Drag.pause) {
            tekst(dc, h, STATUS_Y, Graphics.FONT_XTINY, der as Lang.String, okFarge);
        } else if (gpsOk && post != null && Lop.friRekke()) {
            tekst(dc, h, STATUS_Y, Graphics.FONT_XTINY,
                maal ? "Til mål" : "Nærmest " + (post[Lop.KODE] as Lang.String), dempet);
        }

        // Nederst: det løperen må gjøre noe med, ellers distansen og pulsen.
        var nedersteY = 0.75 + Skjerm.ORDPLASS / 100.0;
        if (pause) {
            tegnPause(dc, h, gpsOk, varsel, dempet);
            Skjerm.knapp(dc, Skjerm.START, "fortsett", fg, false);
        } else if (!gpsOk) {
            tekst(dc, h, nedersteY, Graphics.FONT_TINY, "Svak GPS", varsel);
        } else if (Drag.pause) {
            tekst(dc, h, nedersteY, Graphics.FONT_TINY, "Løp for drag " + Drag.nr(), okFarge);
        } else {
            tegnFelt(dc, h, fg, dempet);
        }
        if (Drag.pause) {
            Skjerm.knapp(dc, Skjerm.BACK, "start nå", gpsOk ? dempet : fg, false);
        } else if (!gpsOk) {
            Skjerm.knapp(dc, Skjerm.BACK, "stemple", fg, false);
        }
    }

    // Aktiviteten står på pause, men tida i løypa går: i orientering stopper
    // den aldri. Er GPS-en svak også, er det viktigere å vite.
    function tegnPause(dc as Graphics.Dc, h as Lang.Number, gpsOk as Lang.Boolean, varsel as Lang.Number,
            dempet as Lang.Number) as Void {
        var font = Graphics.FONT_XTINY;
        var hva = "Aktivitet pauset";
        var y = (h * 0.76).toNumber();
        // Står «stemple» vannrett ved BACK, er det bare plass til én linje.
        var en = !gpsOk && Skjerm.ordVannrett();
        if (en) {
            hva = "Svak GPS";
            y += h * Skjerm.ORDPLASS / 100;
        }
        var plass = Skjerm.maal(dc, 14);
        if (dc.getTextWidthInPixels(hva, font) + 2 * plass > Skjerm.plass(dc, y, font)) {
            hva = "Pauset";
        }
        dc.setColor(varsel, Graphics.COLOR_TRANSPARENT);
        var midt = dc.getWidth() / 2;
        Skjerm.pausestreker(dc, midt - dc.getTextWidthInPixels(hva, font) / 2, y);
        dc.drawText(midt + plass / 2, y, font, hva, Skjerm.SENTER);
        if (en) {
            return;
        }
        tekst(dc, h, 0.85, font, gpsOk ? "Tida i løpet går" : "Svak GPS", gpsOk ? dempet : varsel);
    }

    // Distansen i løypa og pulsen, som to felt.
    function tegnFelt(dc as Graphics.Dc, h as Lang.Number, fg as Lang.Number, dempet as Lang.Number) as Void {
        var w = dc.getWidth();
        var info = Activity.getActivityInfo();
        var puls = info != null ? info.currentHeartRate : null;
        var verdier = [ Modell.kmTekst(Lop.distanse(info)), puls != null ? puls.toString() : "--" ] as Lang.Array<Lang.String>;
        var navn = [ "KM", "PULS" ] as Lang.Array<Lang.String>;
        for (var i = 0; i < 2; i++) {
            var x = w * (i == 0 ? 36 : 64) / 100;
            dc.setColor(fg, Graphics.COLOR_TRANSPARENT);
            dc.drawText(x, h * 79 / 100, Graphics.FONT_SMALL, verdier[i], Skjerm.SENTER);
            dc.setColor(dempet, Graphics.COLOR_TRANSPARENT);
            dc.drawText(x, h * 88 / 100, Graphics.FONT_XTINY, navn[i], Skjerm.SENTER);
        }
    }

    // I mål: tida (eller poengene), hva som mangler, og plassen når serveren har
    // svart. Tida i løypa står, men aktiviteten går videre til den lagres,
    // med nedjoggen, og løper nederst.
    function tegnFerdig(dc as Graphics.Dc, h as Lang.Number, synk as Synk, fg as Lang.Number,
            dempet as Lang.Number) as Void {
        var lys = Modell.lystTema;
        var varsel = Skjerm.varsel(lys);
        var mangler = Lop.antallMangler();
        var gyldig = Lop.erPoeng() || Lop.iRekkefolge();
        var topp = [ "Fullført" ] as Lang.Array<Lang.String>;
        var stort = Lop.tidTekst(Lop.sluttid());
        if (Lop.erPoeng()) {
            // Poengene stort, og tida med trekket over. Ikke i mål, eller
            // for sent, gir ingen plass (se poengFor i src/lib/klokkelop.ts).
            var ps = Lop.poengstatus();
            var antTider = Lop.tider.size();
            mangler = (antTider > 0 && Lop.tider[antTider - 1] < 0) ? 1 : 0;
            topp = [ mangler > 0 ? "Ikke i mål" : stort + (ps[1] > 0 ? "  -" + ps[1] + " poeng" : ""),
                stort + "  -" + ps[1] + " p", stort ] as Lang.Array<Lang.String>;
            stort = ps[2].toString();
        } else if (mangler > 0) {
            topp = [ mangler == 1 ? "1 post mangler" : mangler + " poster mangler", mangler + " mangler" ] as Lang.Array<Lang.String>;
        } else if (!gyldig) {
            topp = [ "Fri rekkefølge" ] as Lang.Array<Lang.String>;
        } else if (Lop.klasse.length() > 0) {
            topp = [ "Fullført · " + Lop.klasse, "Fullført" ] as Lang.Array<Lang.String>;
        }
        dc.setColor(mangler == 0 ? Skjerm.gronn(lys) : varsel, Graphics.COLOR_TRANSPARENT);
        Skjerm.linjeVedKnapp(dc, (h * LINJE_Y).toNumber(), Graphics.FONT_TINY, topp, true, 6);

        dc.setColor(fg, Graphics.COLOR_TRANSPARENT);
        Skjerm.stort(dc, (h * (Lop.erPoeng() ? STORT_MED_MERKE_Y : STORT_Y)).toNumber(), stort, true,
            Graphics.FONT_NUMBER_MEDIUM);
        if (Lop.erPoeng()) {
            tekst(dc, h, MERKE_Y, Graphics.FONT_XTINY, "POENG", dempet);
        }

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
        tekst(dc, h, NESTE_Y, Graphics.FONT_SMALL, linje, fg);

        // Statuslinja. START er strekktidene her, så en pause oppheves med et
        // langt trykk.
        var beskjed = Modell.gjeldendeBeskjed();
        var feil = feilIOrd(synk);
        // Nedenfor «lukk» når det står vannrett.
        var statusY = Skjerm.ordVannrett() ? 0.81 : STATUS_Y;
        if (beskjed != null) {
            tekst(dc, h, statusY, Graphics.FONT_XTINY, beskjed as Lang.String, Skjerm.gronn(lys));
        } else if (feil != null) {
            tekst(dc, h, statusY, Graphics.FONT_XTINY, feil as Lang.String, varsel);
        } else if (Opptak.erPause()) {
            // Der START har en linje med ord rett under, står ordet ved BACK her.
            dc.setColor(varsel, Graphics.COLOR_TRANSPARENT);
            Skjerm.enAv(dc, (h * statusY).toNumber(), Graphics.FONT_XTINY,
                [ "Hold START: fortsett", "Hold: fortsett" ]);
        }
        Skjerm.knapp(dc, Skjerm.START, "strekk", fg, false);
        Skjerm.knapp(dc, Skjerm.BACK, "lukk", dempet, false);
        if (Opptak.erIGang()) {
            Skjerm.opptak(dc);
        }
    }
}

// Kartet på klokka (`kartstatus`) med ord, på løpeskjermen og i menyen. Er det
// klart, står det ingenting.
(:loper)
function kartTekst(prosent as Lang.Number) as Lang.String {
    return prosent < 0 ? "Uten o-kart" : "Kart " + prosent + " %";
}

// Knappene mens løpet står på skjermen.
//
// START gjør det neste: velg løype, start, stemple for hånd (med et spørsmål
// først) eller vis strekktidene. OPP/NED blar til treningsdataene, langt
// trykk på OPP er menyen, og BACK avslutter som ellers.
//
// Bygger på SideDelegate, som skiller kort og langt trykk: langt trykk på
// START setter aktiviteten på pause (`pauseIAktiviteten` i Sider.mc), OPP/NED
// blar, og langt trykk på OPP er menyen i løpet. Etter LAP hører START til
// spørsmålet, kort eller langt, og setter aldri på pause (`fangStart`).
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
        if (fangStart()) {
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
            Lop.vern();
            (Application.getApp() as KlokkeApp).getSynk().kjorNaa();
            WatchUi.requestUpdate();
            return;
        }
        startILop();
    }

    function langStart() as Void {
        if (Lop.erKlar()) {
            kortStart();
        } else if (!fangStart()) {
            SideDelegate.langStart();
        }
    }

    // BACK er LAP-knappen. Før start gjør den klar til å starte løpet for hånd
    // (LAP + START), og underveis gjør den klar til å stemple for hånd.
    function onBack() as Lang.Boolean {
        if (Lop.iGang() || Lop.gpsNettopp()) {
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

// START like etter LAP, når spørsmålet er besvart eller borte: trykket
// gjaldt det, og skal ikke sette aktiviteten på pause. Står den alt på pause,
// eller er den ikke startet, gjør START som skjermen sier. Svarer om trykket
// er tatt.
(:loper)
function fangStart() as Lang.Boolean {
    if (Lop.erKlar() || !Lop.vernet() || !Opptak.erIGang() || Opptak.erPause()) {
        return false;
    }
    // Står det alt at posten er stemplet, får det stå.
    if (Modell.gjeldendeBeskjed() == null) {
        Modell.visBeskjed("Aktiviteten går");
    }
    WatchUi.requestUpdate();
    return true;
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

// START i et klokkeløp, når knappen ikke hører til noe annet på skjermen:
// aktiviteten starter, settes på pause med menyen, eller går igjen, slik løpere
// forventer under oppvarming og løp. Lik på løpsskjermen og datasiden. Svarer om
// klokka er i et løp.
(:loper)
function startILop() as Lang.Boolean {
    if (!Lop.aktiv()) {
        return false;
    }
    if (!Opptak.erIGang()) {
        Opptak.start();
    } else if (Opptak.erPause()) {
        Opptak.fortsett();
        Modell.visBeskjed("Aktiviteten går");
        Opptak.dirrSkift();
    } else {
        pauseMedMeny();
    }
    WatchUi.requestUpdate();
    return true;
}

// Aktiviteten på pause, med menyen. «Aktiviteten går» fra like før gjelder
// ikke lenger.
(:loper)
function pauseMedMeny() as Void {
    Opptak.pause();
    Modell.beskjed = null;
    Opptak.dirrSkift();
    visPauseMeny();
}

// Pausemeny når løperen trykker START mens aktiviteten tas opp.
// «Fortsett» står øverst og er valgt, så et nytt trykk på START setter i gang igjen.
(:loper)
function visPauseMeny() as Void {
    var meny = Skjerm.meny("Pause");
    meny.addItem(new WatchUi.MenuItem("Fortsett", "Aktiviteten går videre", :fortsett, {}));
    if (Lop.start <= 0) {
        meny.addItem(new WatchUi.MenuItem("Lagre oppvarming", "Klar for ny aktivitet", :lagreOppvarming, {}));
        meny.addItem(new WatchUi.MenuItem("Forkast oppvarming", "Sletter oppvarming", :forkastOppvarming, {}));
        meny.addItem(new WatchUi.MenuItem("Lagre og lukk appen", "Aktiviteten til Connect", :lagre, {}));
    } else {
        leggTilLukk(meny);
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
            lagreOgLukk();
            return;
        }
        if (id == :forkast) {
            sporOmForkast();
            return;
        }
        WatchUi.popView(WatchUi.SLIDE_DOWN);
    }
}

// «Navnet ditt» i menyene. Bare klokkeløpene bruker navnet på klokka: i
// postutsettingen er det navnet fra koden i appen som føres på postene.
(:loper)
function leggTilNavn(meny as WatchUi.Menu2) as Void {
    var navn = Modell.hentLopernavn();
    meny.addItem(new WatchUi.MenuItem("Navnet ditt", navn.length() > 0 ? navn : "Ikke satt", :navn, {}));
}

// Åpner navnevelgeren direkte på klokka, og synker med én gang hvis et løp er i gang.
(:loper)
function aapneNavnevelger(overgang as WatchUi.SlideType) as Void {
    var velger = new TekstView("Navnet ditt", Modell.hentLopernavn());
    WatchUi.pushView(velger, new TekstDelegate(velger, new NavnLagrer().method(:lagre)), overgang);
}

(:loper)
class NavnLagrer {
    function initialize() {
    }

    function lagre(navn as Lang.String) as Void {
        Modell.settLopernavn(navn);
        var lagret = Modell.hentLopernavn();
        if (lagret.length() > 0) {
            Modell.visBeskjed("Navn: " + lagret);
        }
        // Midt i et løp sendes det nye navnet med en gang.
        if (Lop.aktiv() && Lop.start > 0) {
            Lop.endret();
            (Application.getApp() as KlokkeApp).getSynk().kjorNaa();
        }
        WatchUi.requestUpdate();
    }
}

// Det appen leser inn om klokkeløpene når den åpnes.
(:loper)
function lastLop() as Void {
    Lop.last();
    Lopsspor.last();
    Lopsspor.slaaPaaPuls();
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
    if (Lop.iGang() || Lop.gpsNettopp()) {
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

// LAP midt i løpet: gjør klar til å stemple neste post, eller angrer. Tok
// GPS-en posten i det samme, er det den trykket gjaldt.
(:loper)
function vedLap() as Void {
    if (Lop.erKlar()) {
        Lop.avbrytKlar();
    } else if (Lop.gpsNettopp()) {
        Lop.vern();
        Modell.visBeskjed(Lop.gpsPost + " er stemplet");
        if (Attention has :vibrate) {
            Attention.vibrate([ new Attention.VibeProfile(60, 80) ]);
        }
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
    var meny = Skjerm.meny("Hvem ser løpet?");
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
        var meny = Skjerm.meny("Velg klasse");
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
        // Første gang et spor skal sendes: skal pulsen være med?
        if (!Lop.privat && Lopsspor.sendPuls == null) {
            WatchUi.pushView(lagPulsvalg(), new PulsvalgDelegate(), WatchUi.SLIDE_LEFT);
        }
        WatchUi.requestUpdate();
    }
}

// Pulsen er en helseopplysning, så klokka spør før den sendes med sporet:
// én gang, og svaret huskes. BACK er ikke noe svar, og da spør den igjen neste
// gang. Det endres med «Puls i sporet» i løpemenyen.
(:loper)
function lagPulsvalg() as WatchUi.Menu2 {
    var meny = Skjerm.meny("Send pulsen?");
    meny.addItem(new WatchUi.MenuItem("Nei", "Bare tider og spor", :nei, {}));
    meny.addItem(new WatchUi.MenuItem("Ja", "Klubben kan se den", :ja, {}));
    return meny;
}

(:loper)
class PulsvalgDelegate extends WatchUi.Menu2InputDelegate {
    function initialize() {
        Menu2InputDelegate.initialize();
    }

    function onSelect(item as WatchUi.MenuItem) as Void {
        Lopsspor.settPuls(item.getId() == :ja);
        WatchUi.popView(WatchUi.SLIDE_RIGHT);
        WatchUi.requestUpdate();
    }
}

// Under «Puls i sporet» i løpemenyen.
(:loper)
function pulsUnder() as Lang.String {
    return Lopsspor.sendPuls == true ? "Klubben kan se den" : "Sendes ikke";
}

// Løypene i løpet, med antall poster og lengde.
(:loper)
function lagLoypevalg() as WatchUi.Menu2 {
    var meny = Skjerm.meny("Velg løype");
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
    var meny = Skjerm.meny(navn0.length() > 0 ? navn0 : "Strekktider");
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
    var meny = Skjerm.meny(Lop.tittel.length() > 0 ? Lop.tittel : "Løp");
    // Underveis står det løperen trenger der og da, først. Ellers er det
    // aktiviteten og løypa.
    var iGang = Lop.iGang();
    if (!iGang) {
        leggTilAktiviteten(meny);
        if (Lop.oversikt != null && (Lop.oversikt as Lang.Array).size() > 0) {
            meny.addItem(new WatchUi.MenuItem(Lop.ferdig ? "Løp på nytt" : "Velg løype",
                Lop.loypeNavn.length() > 0 ? Lop.loypeNavn : null, :velg, {}));
        }
    }
    var post = iGang ? Lop.nestePost() : null;
    if (post != null) {
        var kode = post[Lop.KODE] as Lang.String;
        if (Drag.pause) {
            meny.addItem(new WatchUi.MenuItem("Start drag " + Drag.nr(), "Tida går fra nå", :drag, {}));
        }
        meny.addItem(new WatchUi.MenuItem("Stemple " + kode, "For hånd", :stemple, {}));
        // Med fri rekkefølge er det ingenting å hoppe over.
        if (!Lop.friRekke()) {
            meny.addItem(new WatchUi.MenuItem("Hopp over " + kode, "Mangler i resultatet", :hopp, {}));
        }
    }
    // Hjelp, når verten tillater det. Underveis merkes strekket med †.
    if (Lop.kanHjelpe()) {
        var merke = iGang ? "Strekket merkes †" : "Til starten";
        meny.addItem(new WatchUi.MenuItem("Vis vei", merke, :vei, {}));
        if ((WatchUi has :MapView) || harFlisKart(true)) {
            var ks = kartstatus();
            meny.addItem(new WatchUi.MenuItem("Kart",
                ks != null && ks < 100 ? kartTekst(ks) + (iGang ? ", †" : "") : merke, :kart, {}));
        }
    }
    if (iGang) {
        // Avbryt rekkefølgen: klokka stempler den posten du er ved. I en
        // poengløype er postene alltid frie.
        if (post != null && !Lop.erPoeng()) {
            meny.addItem(Lop.fri
                ? new WatchUi.MenuItem("Følg rekkefølgen", "Videre i løypa", :fri, {})
                : new WatchUi.MenuItem("Fri rekkefølge", "Ta postene som du vil", :fri, {}));
        }
        meny.addItem(new WatchUi.MenuItem("Gi opp", "Resten av postene mangler", :giOpp, {}));
        leggTilAktiviteten(meny);
    }
    // Etter målgang, og når du har løpt det samme løpet før.
    if (Lop.harStrekktider()) {
        var fl = Lop.forrige as Lang.Dictionary;
        var ln = fl["n"];
        meny.addItem(new WatchUi.MenuItem("Strekktider",
            Lop.ferdig ? null : (ln instanceof Lang.String && ln.length() > 0 ? "Forrige gang: " + ln : "Forrige gang"),
            :strekk, {}));
    }
    leggTilKnappene(meny);
    leggTilNavn(meny);
    meny.addItem(new WatchUi.ToggleMenuItem("Pip ved poster", Modell.pipPost ? "Dirrer og piper" : "Stille",
        :pip, Modell.pipPost, {}));
    meny.addItem(new WatchUi.ToggleMenuItem("Puls i sporet", pulsUnder(), :puls, Lopsspor.sendPuls == true, {}));
    meny.addItem(new WatchUi.ToggleMenuItem("Lyst tema", "Bedre i sollys", :lys, Modell.lystTema, {}));
    meny.addItem(new WatchUi.MenuItem("Synkroniser nå", Lop.usendt() ? "Resultatet er ikke sendt" : null, :synk, {}));
    meny.addItem(new WatchUi.MenuItem("Lukk appen", "Lagre eller forkast", :avsluttApp, {}));
    // Uten et arrangement å gå tilbake til, står klokka der koden tastes.
    meny.addItem(new WatchUi.MenuItem("Forlat løpet",
        Modell.nokkel != null ? "Tilbake til postutsetting" : "Tilbake til koden", :avsluttLop, {}));
    WatchUi.pushView(meny, new LopMenyDelegate(), WatchUi.SLIDE_UP);
}

// Det START ellers gjør med aktiviteten, i løpemenyen.
(:loper)
function leggTilAktiviteten(meny as WatchUi.Menu2) as Void {
    if (Opptak.erPause()) {
        meny.addItem(new WatchUi.MenuItem("Fortsett aktiviteten", "Den er pauset", :fortsettOpptak, {}));
    } else if (Opptak.erIGang()) {
        meny.addItem(new WatchUi.MenuItem("Pause aktiviteten",
            Lop.iGang() ? "Tida i løypa går" : "Til du fortsetter", :pauseOpptak, {}));
    } else {
        meny.addItem(new WatchUi.MenuItem("Start aktiviteten", "Til Garmin Connect", :startOpptak, {}));
    }
}

// Et ja/nei-spørsmål i løpet, med «Nei» først og valgt, som `visJaNei`.
(:loper)
function visLopJaNei(tittel as Lang.String, jaTekst as Lang.String, jaUnder as Lang.String,
        handling as Lang.Symbol) as Void {
    var meny = Skjerm.meny(tittel);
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
        if (id == :puls && item instanceof WatchUi.ToggleMenuItem) {
            Lopsspor.settPuls(item.isEnabled());
            item.setSubLabel(pulsUnder());
            return;
        }
        if (id == :pauseOpptak) {
            WatchUi.popView(WatchUi.SLIDE_IMMEDIATE);
            pauseMedMeny();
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
            Opptak.start();
            WatchUi.popView(WatchUi.SLIDE_DOWN);
            WatchUi.requestUpdate();
            return;
        }
        if (id == :navn) {
            WatchUi.popView(WatchUi.SLIDE_IMMEDIATE);
            aapneNavnevelger(WatchUi.SLIDE_LEFT);
            return;
        }
        if (id == :knappene) {
            visKnappene();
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
            visLopJaNei("Gi opp?", "Gi opp", "Resten av postene mangler", :giOppJa);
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
            visLopJaNei(Lop.usendt() ? "Ikke sendt!" : "Forlate løpet?",
                "Forlat løpet", Lop.usendt() ? "Resultatet går tapt" : "Glemmer løpet", :avsluttJa);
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
