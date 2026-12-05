# Automatisierungstechnik · LERNLABOR — SCL-Code-Checker & SPS-Zyklus-Lab

**Version:** 4.1  
**Urheber:** Timo Wagner · Dozent für MSR-Technik / Automatisierungstechnik  
**Lizenz:** CC BY-NC-ND 4.0

Browserbasierter Lernsimulator zur Veranschaulichung des SPS-Zyklus (`PAE → OB1 → PAA`), typischer SCL-Strukturen sowie grundlegender Zusammenhänge bei Datentyp-Konvertierungen und Impulsabtastung.

---

## Funktionsbereiche

* **Programm & SPS-Zyklus:** OB1-SCL-Editor mit Lernbeispielen, interaktiven Hardware-Eingängen (PAE), Code-Prüfung und Selbsttest, Einzelschritt-Debugger, `CASE`-Schrittanzeige sowie Anzeige des Variablenspeichers und der Ausgangszustände (PAA).
* **Konvertierungs-Labor:** Untersuchung von Bitmustern, Wertebereichen und Unterschieden zwischen expliziter und impliziter Umwandlung im Lernmodus.
* **Impuls-Labor:** Vergleich von Zykluszeit und Impulsdauer zur Veranschaulichung von Abtastung und möglichen Impulsverlusten.

---

## Schnellstart

1. Projektverzeichnis lokal öffnen.
2. `index.html` über einen lokalen Webserver starten (z. B. mit der *Live Server*-Erweiterung in VS Code oder über `python -m http.server` im Projektordner) und im Browser aufrufen.

---

## Projektstruktur

* `index.html` – Einstiegspunkt und Benutzeroberfläche
* `css/style.css` – Layout, Farbschema und Responsive-Regeln
* `js/` – Module für Parser, Interpreter, Debugger, Konvertierungs-Labor, Impuls-Labor und App-Steuerung
* `docs/` – Vertiefende Dokumentation (`Konzept.md`, `Änderungsverlauf.md`, `Lizenz.md`)
* `assets/icons/` – Projektspezifische Icons
* `release/` – Gebündelte Release-Fassungen

---

## Dokumentation, Lizenz und Hinweise

* **Konzept:** [docs/Konzept.md](docs/Konzept.md)
* **Änderungsverlauf:** [docs/Änderungsverlauf.md](docs/Änderungsverlauf.md)
* **Lizenz:** [docs/Lizenz.md](docs/Lizenz.md) (`CC BY-NC-ND 4.0`)

> **Hinweis:** Das Projekt ist ein didaktisches Lernmodell für Aus- und Weiterbildung und **kein** Werkzeug für funktionale Sicherheit oder den direkten Einsatz an realen Anlagensteuerungen.