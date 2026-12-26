using Toybox.Application;
using Toybox.Background;
using Toybox.Lang;
using Toybox.Position;
using Toybox.Sensor;
using Toybox.System;
using Toybox.Time;
using Toybox.Timer;
using Toybox.WatchUi;

// Postutsetting på klokka.
//
// Klokka viser vei til nærmeste post som gjenstår (utsetting, kontroll,
// innhenting m.m.), dirrer når du er framme, og lar deg krysse den av.
// Postene og avkryssingene går mellom klokka og løypeleggingsserveren gjennom
// Garmin Connect på telefonen; se README.md og server/src/klokke.ts.
//
// Klassen lastes også i bakgrunnen (`Bakgrunn.mc`), som får `initialize`,
// `onStart`, `getServiceDelegate` og `onStop`, men ingen av de andre modulene.
// Alt appen gjør i forgrunnen, starter derfor i `getInitialView`, og
// `onStop` gjør ingenting i bakgrunnen.
(:background)
class KlokkeApp extends Application.AppBase {

    // Hvor ofte klokka sjekker om den skal synke, i millisekunder.
    // Under et aktivt klokkeløp med telefon brukes 15 s for sanntidssporing;
    // ellers holder Synk seg til 30 s (`BASE_INTERVALL_MS`).
    const SYNK_MS = 15000;

    var synk as Synk or Null = null;
    (:arrangor)
    var kartbilder as Kartbilder or Null = null;
    // Om appen er startet i forgrunnen, og ikke bare som bakgrunnstjenesten.
    var forgrunn as Lang.Boolean = false;
    var synkTimer as Timer.Timer or Null = null;

    function initialize() {
        AppBase.initialize();
    }

    function onStart(state as Lang.Dictionary or Null) as Void {
    }

    // Det appen gjør når den åpnes på klokka. Ikke i `onStart`, som også
    // kjøres i bakgrunnen.
    (:typecheck(disableBackgroundCheck))
    function startForgrunn() as Void {
        forgrunn = true;
        lagKartbilder();
        // Bakgrunnen er meldt av så lenge appen er åpen: det er appen som sender.
        try {
            Background.deleteTemporalEvent();
        } catch (e) {
        }
        Modell.last();
        Modell.flyttLopernavn();
        lastLop();
        synk = new Synk();
        startPosisjon();
        // Ingenting tas opp før du har valgt hva du gjør: modusen i
        // postutsettingen (HovedView.sporOmModus) eller løypa i et klokkeløp
        // (Lop.velg). Bare et løp som alt var i gang da appen ble lukket, tas
        // opp videre.
        if (Lop.iGang()) {
            Opptak.startMed("O-løp");
        }
        Sensor.enableSensorEvents(method(:onSensor));
        synkTimer = new Timer.Timer();
        (synkTimer as Timer.Timer).start(method(:onTikk), SYNK_MS, true);
        // En ny løpskode i innstillingene kobler før noe annet sendes.
        (synk as Synk).kobleFraInnstilling();
        (synk as Synk).kjorNaa();
    }

    (:typecheck(disableBackgroundCheck))
    function startPosisjon() as Void {
        // Flere satellittsystemer, og helst to frekvenser, gir bedre treff i
        // tett skog. Det beste enheten har, velges først: alle systemer på
        // L1+L5 (FR 255/265/955/965), alle på L1 (FR 165), SatIQ på klokker
        // som bare har det (FR 970), og til slutt GPS med Galileo eller
        // GLONASS. At konstanten finnes betyr ikke at enheten støtter den —
        // fēnix 6X Pro kaster «Unsupported configuration option» — så enheten
        // spørres først, og vanlig GPS er reserven.
        if (Position has :hasConfigurationSupport) {
            if ((Position has :CONFIGURATION_GPS_GLONASS_GALILEO_BEIDOU_L1_L5
                        && provOppsett(Position.CONFIGURATION_GPS_GLONASS_GALILEO_BEIDOU_L1_L5))
                    || (Position has :CONFIGURATION_GPS_GLONASS_GALILEO_BEIDOU_L1
                        && provOppsett(Position.CONFIGURATION_GPS_GLONASS_GALILEO_BEIDOU_L1))
                    || (Position has :CONFIGURATION_SAT_IQ_MAX_ACCURACY
                        && provOppsett(Position.CONFIGURATION_SAT_IQ_MAX_ACCURACY))
                    || (Position has :CONFIGURATION_SAT_IQ
                        && provOppsett(Position.CONFIGURATION_SAT_IQ))
                    || (Position has :CONFIGURATION_GPS_GALILEO
                        && provOppsett(Position.CONFIGURATION_GPS_GALILEO))
                    || (Position has :CONFIGURATION_GPS_GLONASS
                        && provOppsett(Position.CONFIGURATION_GPS_GLONASS))) {
                return;
            }
        }
        Position.enableLocationEvents(Position.LOCATION_CONTINUOUS, method(:onPosisjon));
    }

    // Slår på posisjon med satellittoppsettet, om enheten støtter det.
    (:typecheck(disableBackgroundCheck))
    function provOppsett(oppsett as Position.Configuration) as Lang.Boolean {
        try {
            if (!(Position has :hasConfigurationSupport)
                    || !Position.hasConfigurationSupport(oppsett)) {
                return false;
            }
            Position.enableLocationEvents(
                {
                    :acquisitionType => Position.LOCATION_CONTINUOUS,
                    :configuration => oppsett
                },
                method(:onPosisjon)
            );
            return true;
        } catch (e) {
            return false;
        }
    }

    (:typecheck(disableBackgroundCheck))
    function onStop(state as Lang.Dictionary or Null) as Void {
        if (!forgrunn) {
            return;
        }
        if (synkTimer != null) {
            (synkTimer as Timer.Timer).stop();
            synkTimer = null;
        }
        Sensor.enableSensorEvents(null);
        Lopsspor.vedStopp();
        Opptak.avsluttUtenValg();
        Position.enableLocationEvents(Position.LOCATION_DISABLE, method(:onPosisjon));
        planleggBakgrunn();
    }

    // Venter sporet eller tidene fra et klokkeløp, sendes de fra bakgrunnen
    // hvert femte minutt til alt er framme. Se Bakgrunn.mc.
    (:typecheck(disableBackgroundCheck))
    function planleggBakgrunn() as Void {
        if (Lopsspor.venter() == 0 && !Lop.usendt()) {
            return;
        }
        try {
            Background.registerForTemporalEvent(new Time.Duration(5 * 60));
        } catch (e) {
        }
    }

    (:loper)
    function getServiceDelegate() as [ System.ServiceDelegate ] {
        return [ new Bakgrunn() ];
    }

    // Uten klokkeløp er det ingenting å sende i bakgrunnen.
    (:ikkeLoper)
    function getServiceDelegate() as [ System.ServiceDelegate ] {
        return [ new System.ServiceDelegate() ];
    }

    (:typecheck(disableBackgroundCheck))
    function onSensor(info as Sensor.Info) as Void {
        // Holder magnetometeret/kompasset våkent; selve tegningen styres av
        // visningens egen oppdateringstimer.
    }

    (:typecheck(disableBackgroundCheck))
    function onPosisjon(info as Position.Info) as Void {
        // Sporet tas opp før løpet sjekkes, så punktet i mål kommer med.
        Lopsspor.vedPosisjon(info);
        if (Lop.aktiv()) {
            // Posisjonen leses som ellers, men det er løpet som stempler.
            Modell.settPosisjon(info);
            if (Lop.sjekk() && synk != null) {
                (synk as Synk).kjorNaa();
            }
            WatchUi.requestUpdate();
            return;
        }
        if (Modell.settPosisjon(info)) {
            Modell.dirrAnkomst();
        }
        WatchUi.requestUpdate();
    }

    (:typecheck(disableBackgroundCheck))
    function onSettingsChanged() as Void {
        if (synk != null) {
            (synk as Synk).nullstillServerUrl();
            (synk as Synk).feil = null;
            // En ny løpskode i innstillingene kobler med en gang.
            (synk as Synk).nullstillKodeforsok();
            (synk as Synk).kobleFraInnstilling();
        }
        WatchUi.requestUpdate();
    }

    (:typecheck(disableBackgroundCheck))
    function onTikk() as Void {
        if (synk != null) {
            (synk as Synk).tikk();
        }
        // Kartet til klokkeløpet, når en flis feilet eller telefonen kom tilbake.
        fyllKart();
    }

    (:typecheck(disableBackgroundCheck))
    function getSynk() as Synk {
        return synk as Synk;
    }

    (:arrangor :typecheck(disableBackgroundCheck))
    function getKartbilder() as Kartbilder {
        return kartbilder as Kartbilder;
    }

    (:arrangor :typecheck(disableBackgroundCheck))
    function lagKartbilder() as Void {
        kartbilder = new Kartbilder();
    }

    (:ikkeArrangor)
    function lagKartbilder() as Void {
    }

    (:typecheck(disableBackgroundCheck))
    function getInitialView() as [ WatchUi.Views ] or [ WatchUi.Views, WatchUi.InputDelegates ] {
        if (!forgrunn) {
            startForgrunn();
        }
        return forsteSkjerm();
    }
}
