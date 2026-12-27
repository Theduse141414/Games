# Games

## Behalt – Karteikarten

Karteikarten-App zum Auswendiglernen nach dem Vorbild von Noji (früher AnkiPro), im Ordner
`behalt/`. Ohne Abhängigkeiten und ohne Build-Schritt, für Handy und Computer, hell und dunkel.

**Starten:** `behalt/index.html` im Browser öffnen. Über einen Webserver (z. B. GitHub Pages)
lässt sie sich auf dem Startbildschirm installieren und läuft offline.

- **Zeitplan mit FSRS-6:** Jede Karte kommt wieder, kurz bevor du sie vergisst. Vier Antworten
  (Nochmal, Schwer, Gut, Einfach), die Behaltensquote ist einstellbar, die letzte Antwort lässt
  sich zurücknehmen.
- **Vier Kartenarten:** normal, beidseitig, Lückentext (`{{c1::Wort}}`), Bild mit abgedeckten Stellen.
- **Lernen:** aufdecken oder eintippen (mit Tippfehler-Erkennung), dazu Quiz und freies Üben.
  Vorlesen in 18 Sprachen, Wischen, Tastenkürzel.
- **Karten bekommen:** 11 fertige Stapel, Import aus Quizlet, Anki (Textexport), Excel und CSV,
  Karten von einer KI, Stapel teilen als Datei oder Text.
- **Statistik:** Lerntage, Serie, Behaltensquote, Vorschau auf 14 Tage.

Karten liegen im Browser (IndexedDB). Als Claude-Artefakt veröffentlicht, liegen sie privat in
dessen Datenbank und sind auf allen Geräten gleich; dort schreibt Claude auch direkt Karten.
In der Sicherungsdatei fehlen Bilder. Anki-Pakete (`.apkg`) kann die App nicht lesen.

### Android-App

Im Ordner `behalt/android/`. Sie zeigt dieselben Dateien wie die Web-App und ergänzt, was Android
dafür braucht: tägliche Erinnerung, Vorlesen, Zurück-Taste, Teilen von und zu anderen Apps,
Sicherung über die Dateiauswahl. Ab Android 8, ohne Internetberechtigung.

- **Bauen:** `behalt/android` in Android Studio öffnen oder dort `./gradlew assembleRelease`
  ausführen (JDK 17+ und Android-SDK 36 nötig). Ergebnis: `app/build/outputs/apk/release/`.
- **Signieren:** `schluessel.properties` mit `datei`, `alias` und `passwort` neben `settings.gradle.kts`
  legen. Beide Dateien stehen in `.gitignore`. Updates lassen sich nur mit demselben Schlüssel
  über die alte Version installieren.
- **Neue Version:** `versionCode` in `app/build.gradle.kts` erhöhen.

**Aufbau:** `js/fsrs.js` Zeitplan, `js/cards.js` Karten und Import, `js/model.js` Stapel und Auswahl,
`js/store.js` Speicher, `js/ai.js` KI, `js/native.js` Brücke zur Android-App, der Rest ist Oberfläche. **Tests:** `node behalt/tests/run.js`

## Pong

Ein klassisches Pong-Spiel im Browser – eine einzelne HTML-Datei, keine Abhängigkeiten.
Läuft am Computer und auf dem Handy.

**Starten:** `pong/index.html` im Browser öffnen.

### Am Computer
- **1 Spieler** gegen den Computer (Schwierigkeit: leicht / mittel / schwer)
  – Steuerung: `W`/`A`/`S`/`D`, Pfeiltasten oder Maus
- **2 Spieler** an einer Tastatur – Spieler 1: `W`/`A`/`S`/`D`, Spieler 2: Pfeiltasten
  (hoch/runter bewegt den Schläger, links/rechts vor und zurück)
- `P` / `Esc` = Pause, `M` = Menü, `F` = Vollbild (auch als Buttons oben rechts)

### Auf dem Handy (Touch)
- **2 Spieler an einem Bildschirm:** Jeder Spieler steuert mit dem Finger auf seiner
  Bildschirmhälfte – beide gleichzeitig (Multitouch).
  - **Hochformat:** Spieler 1 unten, Spieler 2 oben – ideal, wenn das Handy zwischen
    beiden auf dem Tisch liegt. Punktestand, Pause- und Endbildschirm erscheinen für
    jeden Spieler richtig herum.
  - **Querformat:** Spieler 1 links, Spieler 2 rechts.
- **1 Spieler:** einfach auf dem Bildschirm wischen.
- Menü, Pause und „Nochmal“ per Antippen; kurze Vibration bei Treffern (wenn unterstützt).

### Vorschieben & Schwung
- Die Schläger lassen sich bis zu **1/10 der Feldlänge** ins Feld schieben (die helle Zone
  an beiden Enden). Am Handy: Finger Richtung Gegner bewegen.
- Wer den Ball **mit Schwung** trifft – also den Schläger im Moment des Treffers nach vorne
  bewegt –, macht ihn deutlich schneller (bis +70 %). Schwung-Bälle leuchten orange.
  Der nächste normale Treffer nimmt das Tempo wieder heraus.
- Der Computer holt auf „mittel“ und „schwer“ ebenfalls manchmal Schwung.

Wer zuerst 7 Punkte hat, gewinnt. Der Ball wird mit jedem Treffer schneller; der
Abprallwinkel hängt davon ab, wo er den Schläger trifft.
