# Didaktisches und technisches Konzept

**Projekt:** Automatisierungstechnik · LERNLABOR — SCL-Code-Checker & SPS-Zyklus-Lab (Version 4.1)  
**Urheber:** Timo Wagner · Dozent für MSR-Technik / Automatisierungstechnik  
**Lizenz:** CC BY-NC-ND 4.0

---

## 1. Zielsetzung und Lernziel

Das **SCL-Code-Checker & SPS-Zyklus-Lab** ist ein browserbasierter Lernsimulator für die Aus- und Weiterbildung in der MSR- und Automatisierungstechnik (u. a. Industriemeister Elektrotechnik). Ziel ist es, abstrakte Abläufe einer speicherprogrammierbaren Steuerung (SPS) nachvollziehbar, interaktiv und ohne aufwendige Hardware- oder Software-Vorbereitung im Browser erlebbar zu machen.

Im Mittelpunkt stehen das Verständnis für den zyklischen Programmablauf (**PAE → OB1 → PAA**), die Auswirkungen von Zuordnungen und Schrittketten über mehrere Zyklen hinweg sowie typische Fehlerbilder beim Schreiben von SCL-Code.

---

## 2. Lernbereiche und Funktionen

### 2.1 Programm & SPS-Zyklus
* **OB1 · SCL-Editor:** Bearbeiten und Formatieren von vereinfachtem SCL-Code mit vordefinierten Lernbeispielen (z. B. Typdeklaration, CASE-Schrittkette, Doppelzuweisung, Ausgangslogik, Selbsthaltung, Lichtschrankenimpuls, Syntaxfehler).
* **Hardware-Eingänge (PAE):** Interaktives Umschalten von Eingangssignalen vor dem nächsten Zyklusstart.
* **Prüfergebnis & Selbsttest:** Rückmeldungen zu Syntax, Typ-/Bedingungsprüfungen und typischen Programmierfehlern.
* **PAE → OB1 → PAA & Einzelschritt-Debugger:** Nachvollziehen des Eingangsabbilds, der einzelnen Ausführungsschritte, der Ausgangszustände (PAA), des aktiven `CASE`-Schritts sowie des Variablenspeichers.

### 2.2 Konvertierungs-Labor
* Gegenüberstellung von Quell- und Zieltypen sowie Bitmuster- und Wertebereichsbetrachtung.
* Vergleich zwischen expliziter und impliziter Umwandlung im Lernmodus, um Überläufe, Vorzeichen-/Bitinterpretationen und Wertebereichsrisiken sichtbar zu machen.

### 2.3 Impuls-Labor
* Gegenüberstellung von Zykluszeit und Impulsdauer zur Veranschaulichung, wie kurze Signale im zyklischen Betrieb erfasst werden oder zwischen Abtastzeitpunkten liegen können.

---

## 3. Didaktische Vereinfachungen und Grenzen des Lernmodells

* **Zyklusübergreifender Variablenspeicher:** Im Lernmodell bleiben Variablen zwischen Zyklen erhalten; zwischen Speicherbereichen wie `TEMP`, `STAT` oder Datenbausteinen wird didaktisch nicht unterschieden.
* **Strikte BOOL-Prüfung:** Bedingungen und logische Operatoren werden im Lernmodus strikt geprüft, um saubere Typenlogik zu fördern.
* **Kein Ersatz für reale Steuerungen oder Sicherheitsprüfungen:** Echte Industrie-Funktionsbausteine, Hardware-Timer, herstellerspezifische Sonderregeln und Sicherheitsfunktionen sind nicht Bestandteil des Simulators. Das Werkzeug dient ausschließlich zu Lern- und Visualisierungszwecken und ist kein Werkzeug für funktionale Sicherheit oder reale Anlagensteuerung.

---

## 4. Projektstruktur (Version 4.1)

* `index.html` – Einstiegspunkt und Benutzeroberfläche der Lernbereiche.
* `css/style.css` – Gestaltung, Grid-Layout und Responsive-Regeln.
* `js/parser.js` – Syntax- und Strukturprüfung des vereinfachten SCL-Codes.
* `js/interpreter.js` – Zyklische Ausführung (`PAE → OB1 → PAA`), Trace und Speicherzustand.
* `js/debugger.js` – Einzelschritt-Navigation und Zustandseinblicke.
* `js/conversionLab.js` – Logik für das Konvertierungs-Labor.
* `js/pulseLab.js` – Logik und Visualisierung für das Impuls-Labor.
* `js/app.js` – Steuerung der Oberfläche, Beispiele, Events und Prüfaktionen.
* `docs/` – Projektdokumentation (`Lizenz.md`, `Änderungsverlauf.md`, `Konzept.md`).
* `assets/icons/` – Projektspezifische Icons.
* `release/` – Gebündelte Release-Ausgabe (`SCL-Zyklus-Lab-4.0-CC-BY-NC-ND-4.0.html` bzw. künftige Release-Stände).
* `README.md` – Kurzübersicht und Einstieg für Nutzerinnen und Nutzer.