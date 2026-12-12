using Toybox.Activity;
using Toybox.ActivityRecording;
using Toybox.Attention;
using Toybox.Lang;

// Aktiviteten klokka tar opp mens appen er i bruk.
//
// En vanlig FIT-aktivitet (terrengløp) som Garmin Connect henter når den
// lagres, og sender videre til Strava og det andre den er koblet til. Opptaket
// starter når du har valgt hva du gjør: modusen i postutsettingen (eller
// med en gang, når det bare er én), eller løypa i et klokkeløp. START på
// dataskjermen og «Start aktiviteten» i menyen starter det også. Klokka sier
// fra og dirrer når det starter. Du velger Lagre eller Forkast når du
// avslutter appen. START på dataskjermen setter det siden på pause og i gang
// igjen. Blir appen lukket på annen måte, lagres
// det som er tatt opp — bortsett fra et par minutter, som bare er støy.
module Opptak {

    // Kortere enn dette forkastes når appen lukkes uten at du har valgt.
    const MIN_LAGRE_MS = 120000;

    var okt as ActivityRecording.Session or Null = null;
    // Om et opptak er startet siden appen ble åpnet. Etter Lagre eller
    // Forkast skal ikke et nytt modusvalg starte et nytt av seg selv.
    var begynt as Lang.Boolean = false;

    // Terrengløp, som FIT-verdiene: sport 1 (løping), undersport 3 (terreng).
    // Konstantene i ActivityRecording er utgått, og de som erstatter dem i
    // Activity, finnes først fra API 3.2.0, mens noen av klokkene (fēnix 5,
    // Forerunner 935, vívoactive 3 …) har 3.0 og 3.1. Et oppslag på et symbol
    // klokka ikke har, krasjer appen uten at try/catch fanger det, så tallene
    // står her. De er de samme i begge modulene og i FIT-formatet.
    function sport() as Activity.Sport {
        return 1 as Activity.Sport;
    }

    function underSport() as Activity.SubSport {
        return 3 as Activity.SubSport;
    }

    function start() as Void {
        startMed("Postutsetting");
    }

    // Starter opptaket om det ikke finnes et. Et opptak på pause får stå.
    function begynn(navn as Lang.String) as Void {
        if (okt == null) {
            startMed(navn);
        }
    }

    // Starter opptaket med et navn: «O-løp» når en løype løpes (Lop.mc).
    // Er et opptak alt i gang, fortsetter det med navnet det har.
    function startMed(navn as Lang.String) as Void {
        if (!(Toybox has :ActivityRecording)) {
            return;
        }
        try {
            var ny = okt == null;
            if (ny) {
                okt = ActivityRecording.createSession({
                    :name => navn,
                    :sport => sport(),
                    :subSport => underSport()
                });
            }
            var s = okt as ActivityRecording.Session;
            if (!s.isRecording()) {
                s.start();
            }
            if (ny) {
                begynt = true;
                varsleStart();
            }
        } catch (e) {
            okt = null;
        }
    }

    // Beskjed og et langt dirr: nå tas aktiviteten opp.
    function varsleStart() as Void {
        Modell.visBeskjed("Aktiviteten tas opp");
        if (Attention has :vibrate) {
            Attention.vibrate([ new Attention.VibeProfile(100, 400) ]);
        }
        if (Attention has :playTone) {
            Attention.playTone(Attention.TONE_START);
        }
    }

    // Om det finnes et opptak, også når det står på pause.
    function erIGang() as Lang.Boolean {
        return okt != null;
    }

    function erPause() as Lang.Boolean {
        return okt != null && !(okt as ActivityRecording.Session).isRecording();
    }

    function pause() as Void {
        if (okt == null) {
            return;
        }
        var s = okt as ActivityRecording.Session;
        try {
            if (s.isRecording()) {
                s.stop();
            }
        } catch (e) {
        }
    }

    function fortsett() as Void {
        if (okt == null) {
            start();
            return;
        }
        var s = okt as ActivityRecording.Session;
        try {
            if (!s.isRecording()) {
                s.start();
            }
        } catch (e) {
        }
    }

    // START på dataskjermen: pause, eller fortsett. Tid og distanse står
    // stille mens aktiviteten er på pause, som i en vanlig Garmin-aktivitet.
    function veksle() as Void {
        if (okt == null) {
            start();
            return;
        }
        var s = okt as ActivityRecording.Session;
        try {
            if (s.isRecording()) {
                s.stop();
            } else {
                s.start();
            }
        } catch (e) {
        }
    }

    // Ny runde, når en post er krysset av: hver post blir da en runde i
    // Garmin Connect og Strava, med tid og distanse fra forrige post. Står
    // aktiviteten på pause, blir det ingen runde.
    function runde() as Void {
        if (okt == null) {
            return;
        }
        var s = okt as ActivityRecording.Session;
        try {
            if (s.isRecording()) {
                s.addLap();
            }
        } catch (e) {
        }
    }

    // Lagrer aktiviteten. Garmin Connect henter den ved neste synk.
    function lagre() as Void {
        if (okt == null) {
            return;
        }
        var s = okt as ActivityRecording.Session;
        try {
            if (s.isRecording()) {
                s.stop();
            }
            s.save();
        } catch (e) {
        }
        okt = null;
    }

    function forkast() as Void {
        if (okt == null) {
            return;
        }
        var s = okt as ActivityRecording.Session;
        try {
            if (s.isRecording()) {
                s.stop();
            }
            s.discard();
        } catch (e) {
        }
        okt = null;
    }

    // Når appen lukkes uten at du har valgt: lagre det som er verdt å ha.
    function avsluttUtenValg() as Void {
        if (okt == null) {
            return;
        }
        var info = Activity.getActivityInfo();
        var tid = info != null ? info.timerTime : null;
        if (tid != null && tid >= MIN_LAGRE_MS) {
            lagre();
        } else {
            forkast();
        }
    }
}
