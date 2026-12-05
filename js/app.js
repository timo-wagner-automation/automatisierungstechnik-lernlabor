// app.js - State Management, Event-Handling und Initialisierung für SCL Zyklus Lab 4.0
'use strict';

// -----------------------------------------------------------------------------
// 1. Presets & Globale Variablen
// -----------------------------------------------------------------------------
const presets = {
    typed: `// Typdeklarationen und Ablaufsteuerung
VAR
    Schritt : INT := 0;
    Freigabe : BOOL := FALSE;
END_VAR
Freigabe := E0_1 AND E0_3;
IF Freigabe THEN
    Schritt := Schritt + 1;
END_IF;`,

    case_step: `// CASE-Anweisung: Schrittkette / Betriebsartensteuerung
// Schritt 0: Warten auf Start (E0.0)
// Schritt 1: Band einschalten (A0.1)
// Schritt 2: Auswurf betätigen (A0.2)

CASE Schritt OF
    0:
        A0_1 := FALSE;
        A0_2 := FALSE;
        IF E0_0 THEN
            Schritt := 1;
        END_IF;

    1:
        A0_1 := TRUE;
        A0_2 := FALSE;
        IF E0_2 THEN // Lichtschranke
            Schritt := 2;
        END_IF;

    2:
        A0_1 := FALSE;
        A0_2 := TRUE;
        IF NOT E0_2 THEN
            A0_2 := FALSE;
            Schritt := 0; // Zurück in Grundstellung
        END_IF;

    ELSE
        A0_1 := FALSE;
        A0_2 := FALSE;
        Schritt := 0; // Ungültigen Schritt abfangen
END_CASE;`,

    double: `// Doppelzuweisung: letzter ausgeführter Schreibzugriff gewinnt
IF E0_0 AND E0_1 THEN
    A0_1 := TRUE;
END_IF;
IF E0_3 THEN
    A0_1 := FALSE;
END_IF;`,

    correct: `// Ausgang wird in jedem Zyklus eindeutig gesetzt
StartFreigabe := E0_0 AND E0_1;
AusschaltWunsch := NOT E0_3;
IF StartFreigabe AND NOT AusschaltWunsch THEN
    A0_1 := TRUE;
ELSE
    A0_1 := FALSE;
END_IF;`,

    latch: `// Selbsthaltung über mehere SPS-Zyklen
IF NOT E0_1 THEN
    A0_1 := FALSE;
ELSIF E0_0 THEN
    A0_1 := TRUE;
END_IF;`,

    pulse: `// PAE liest nur den Wert am Abtastzeitpunkt
IF E0_2 THEN
    A0_2 := TRUE;
ELSE
    A0_2 := FALSE;
END_IF;`,

    syntax: `// Syntaxfehler in CASE-Anweisung
CASE Schritt OF
    1:
        A0_1 := TRUE
    // END_CASE fehlt`
};

const inputLabels = {
    E0_0: 'Starttaster',
    E0_1: 'Stopptaster (NC)',
    E0_2: 'Lichtschranke',
    E0_3: 'Freigabe'
};

const inputs = {
    E0_0: false,
    E0_1: true,
    E0_2: false,
    E0_3: true
};

let memory = { A0_1: false, A0_2: false, Schritt: 0 };
let memoryTypes = { A0_1: 'BOOL', A0_2: 'BOOL', Schritt: 'INT' };
let activeCaseRanges = [];
let cycles = 0;
let lastEvents = [];
let debugIndex = -1;
let lastCase = null;

const viewDescriptions = {
    program: 'SCL schreiben, Eingänge schalten und den Ablauf Schritt für Schritt verfolgen.',
    conversion: 'Bitmuster, Wertebereiche und explizite bzw. implizite Typumwandlung vergleichen.',
    pulse: 'Untersuchen, wann kurze Eingangssignale bei zyklischer Abtastung erkannt werden.'
};

// -----------------------------------------------------------------------------
// 2. UI Rendering & Zustand
// -----------------------------------------------------------------------------
function renderInputs() {
    const container = document.getElementById('inputs');
    if (!container) return;

    container.innerHTML = Object.entries(inputs).map(([k, v]) =>
        `<button type="button" class="io" data-key="${k}" aria-pressed="${v}">` +
        `<span><b>${k.replace('_', '.')}</b><br><small>${inputLabels[k]} · ${v ? 'TRUE' : 'FALSE'}</small></span>` +
        `<span class="led ${v ? 'on' : ''}"></span></button>`
    ).join('');

    container.querySelectorAll('button').forEach(b => {
        b.onclick = () => {
            inputs[b.dataset.key] = !inputs[b.dataset.key];
            renderInputs();
        };
    });
}

function renderState(snapshot = inputs) {
    const paeEl = document.getElementById('pae');
    if (paeEl) {
        paeEl.innerHTML = Object.entries(snapshot)
            .map(([k, v]) => `<span class="chip">${escHtml(k.replace('_', '.'))}: ${v ? 'TRUE' : 'FALSE'}</span>`)
            .join('');
    }

    const outEl = document.getElementById('outputs');
    if (outEl) {
        outEl.innerHTML = ['A0_1', 'A0_2'].map(k =>
            `<div class="io notice"><span>${k.replace('_', '.')}<br><b>${memory[k] ? 'ON' : 'OFF'}</b></span>` +
            `<span class="led ${memory[k] ? 'on' : ''}"></span></div>`
        ).join('');
    }

    const memEl = document.getElementById('memory');
    if (memEl) {
        memEl.innerHTML = Object.entries(memory)
            .sort(([a], [b]) => a.localeCompare(b))
            .map(([k, v]) => `<span class="chip">${escHtml(k)} = ${escHtml(String(v))}</span>`)
            .join('') || 'Leer';
    }

    const counterEl = document.getElementById('counter');
    if (counterEl) counterEl.textContent = 'Zyklus ' + cycles;

    renderStepGraph(memory.Schritt, activeCaseRanges, document.getElementById('stepGraph'));
}

function displayMessages(messages, status, kind) {
    const statusEl = document.getElementById('status');
    if (statusEl) {
        statusEl.className = 'status ' + (kind || '');
        statusEl.textContent = status;
    }

    const msgEl = document.getElementById('messages');
    if (msgEl) {
        msgEl.innerHTML = messages.map(m =>
            `<div class="notice ${m.kind}">${escHtml(m.text)}</div>`
        ).join('');
    }
}

function updateDebugUI() {
    renderDebugState(lastEvents, debugIndex, {
        countEl: document.getElementById('debugCount'),
        textEl: document.getElementById('debugCurrent'),
        varsEl: document.getElementById('debugVars')
    });
}

// -----------------------------------------------------------------------------
// 3. Modul-Kompilierung & Zyklusausführung
// -----------------------------------------------------------------------------
function check() {
    try {
        const code = document.getElementById('code').value;
        const comp = compileSource(code, inputs);
        const w = getStaticMessages(comp, memory, inputs);

        displayMessages(
            w,
            w.length ? `Syntax im unterstützten Sprachumfang gültig · ${w.length} Hinweis(e)` : 'Syntax im unterstützten Sprachumfang gültig',
            w.length ? 'warn' : ''
        );
        return comp;
    } catch (e) {
        displayMessages(
            [{ kind: 'error', text: `Zeile ${e.line || '?'}:${e.col || '?'} – ${e.message}` }],
            'Prüfung fehlgeschlagen',
            'error'
        );
        return null;
    }
}

function runCycle() {
    const comp = check();
    if (!comp) return;

    const previousCase = lastCase;
    const snap = { ...inputs };
    const env = { ...memory, ...snap };
    const trace = [];
    const writes = {};
    const types = { ...memoryTypes, ...comp.types };

    for (const [name, type] of Object.entries(comp.types)) {
        if (memoryTypes[name] && memoryTypes[name] !== type) {
            displayMessages(
                [{ kind: 'error', text: `Deklaration von ${name} widerspricht dem gespeicherten Typ ${memoryTypes[name]}. Bitte Speicher zurücksetzen.` }],
                'Typkonflikt',
                'error'
            );
            return;
        }
    }

    for (const [name, value] of Object.entries(comp.initial)) {
        if (!Object.prototype.hasOwnProperty.call(env, name)) {
            env[name] = value;
        }
    }

    try {
        execute(comp.ast, env, trace, writes, types, inputs, 0, {
            onCaseEval: (val) => { lastCase = val; }
        });

        for (const k of Object.keys(snap)) {
            delete env[k];
        }

        memory = env;
        memoryTypes = { ...types };
        activeCaseRanges = extractCaseRanges(comp.ast);
        cycles++;
        lastEvents = trace;
        debugIndex = trace.length ? 0 : -1;

        renderState(snap);
        updateDebugUI();

        const traceEl = document.getElementById('trace');
        if (traceEl) {
            traceEl.innerHTML = renderTraceLog(trace, cycles);
        }

        const w = getStaticMessages(comp, memory, inputs);
        for (const [name, lines] of Object.entries(writes)) {
            if (lines.length > 1) {
                w.push({
                    kind: 'warn',
                    text: `Im aktuellen Zyklus wurde ${name} tatsächlich mehrfach beschrieben (Zeilen ${lines.join(', ')}).`
                });
            }
        }

        displayMessages(
            w,
            `Zyklus ${cycles} erfolgreich simuliert` + (w.length ? ' · Hinweise vorhanden' : ''),
            w.length ? 'warn' : ''
        );
    } catch (e) {
        lastCase = previousCase;
        displayMessages(
            [{ kind: 'error', text: `Laufzeitfehler in Zeile ${e.line || '?'}: ${e.message}. Kein Zustand übernommen.` }],
            'Simulation abgebrochen',
            'error'
        );

        const traceEl = document.getElementById('trace');
        if (traceEl) {
            traceEl.innerHTML = trace.map(t => `<div>${escHtml(t.text)}</div>`).join('');
        }
    }
}

// -----------------------------------------------------------------------------
// 4. Werkzeuge: Formatierung, Reset, Presets & Tests
// -----------------------------------------------------------------------------
function loadPreset() {
    const val = document.getElementById('preset').value;
    if (presets[val]) {
        document.getElementById('code').value = presets[val];
        check();
    }
}

function resetMemory() {
    memory = { A0_1: false, A0_2: false, Schritt: 0 };
    memoryTypes = { A0_1: 'BOOL', A0_2: 'BOOL', Schritt: 'INT' };
    activeCaseRanges = [];
    cycles = 0;
    lastEvents = [];
    debugIndex = -1;
    lastCase = null;

    renderState();
    updateDebugUI();

    const traceEl = document.getElementById('trace');
    if (traceEl) traceEl.textContent = 'Speicher zurückgesetzt. Bereit für Zyklus 1.';

    displayMessages([], 'Speicher zurückgesetzt', '');
}

function formatCode() {
    try {
        const comp = check();
        let indent = 0;
        const lines = [];

        for (const line of document.getElementById('code').value.split('\n')) {
            const t = line.trim();
            if (!t) {
                lines.push('');
                continue;
            }
            if (/^\b(END_IF|END_CASE|END_VAR|ELSE|ELSIF)\b/i.test(t) || /^\d+(?:\.\.\d+)?\s*:/.test(t)) {
                indent = Math.max(0, indent - 1);
            }
            lines.push('    '.repeat(indent) + t);
            if (/^\b(IF\b.*\bTHEN|CASE\b.*\bOF|VAR\b|ELSE\b|ELSIF\b)/i.test(t) || /^\d+(?:\.\.\d+)?\s*:/.test(t)) {
                indent++;
            }
        }
        document.getElementById('code').value = lines.join('\n');
        check();
    } catch (e) {
        check();
    }
}

function runTestSuite() {
    const cases = [
        { name: 'CASE-Bereich', code: 'CASE Schritt OF 2..4: A0_1 := TRUE; ELSE A0_1 := FALSE; END_CASE;', expect: 'ok' },
        { name: 'Großer CASE-Bereich', code: 'CASE Schritt OF 0..32767: A0_1 := TRUE; END_CASE;', expect: 'ok' },
        { name: 'Umgekehrter CASE-Bereich', code: 'CASE Schritt OF 4..2: A0_1 := TRUE; END_CASE;', expect: 'parse', message: 'CASE-Bereich' },
        { name: 'IF/ELSE', code: 'IF E0_0 THEN A0_1 := TRUE; ELSE A0_1 := FALSE; END_IF;', expect: 'ok' },
        { name: 'Fehlendes END_IF', code: 'IF E0_0 THEN A0_1 := TRUE;', expect: 'parse', message: 'Dateiende' },
        { name: 'Lokale # Variablen', code: 'VAR\n  Zahl1 : INT := 10;\n  Ergebnis : INT := 0;\nEND_VAR\n#Ergebnis := #Zahl1 + 20;', expect: 'ok' },
        { name: 'INT-Deklaration', code: 'VAR\n  Wert : INT := 2;\nEND_VAR\nWert := Wert + 1;', expect: 'ok' },
        { name: 'BOOL-Typfehler', code: 'VAR\n  Wert : BOOL := TRUE;\nEND_VAR\nWert := 3;', expect: 'runtime', message: 'BOOL erwartet' },
        { name: 'INT-Überlauf', code: 'VAR\n  Zahl : INT := 32767;\nEND_VAR\nZahl := Zahl + 1;', expect: 'runtime', message: 'INT-Wertebereich' },
        { name: 'Ungültige IF-Bedingung', code: 'IF 1 THEN A0_1 := TRUE; END_IF;', expect: 'runtime', message: 'IF-Bedingung' },
        { name: 'AND-Typfehler', code: 'A0_1 := 1 AND TRUE;', expect: 'runtime', message: 'BOOL-Operanden' },
        { name: 'AND-Kurzschluss-Typfehler', code: 'A0_1 := 0 AND TRUE;', expect: 'runtime', message: 'BOOL-Operanden' },
        { name: 'OR-Kurzschluss-Typfehler', code: 'A0_1 := 1 OR FALSE;', expect: 'runtime', message: 'BOOL-Operanden' },
        { name: 'CASE mit BOOL', code: 'CASE TRUE OF 1: A0_1 := TRUE; END_CASE;', expect: 'runtime', message: 'CASE' },
        { name: 'BOOL mit Zahl überschreiben', code: 'A0_1 := 1;', expect: 'runtime', message: 'BOOL erwartet' },
        { name: 'INT-Grenze gültig', code: 'VAR\n Zahl : INT := 32767;\nEND_VAR\nZahl := Zahl;', expect: 'ok' }
    ];

    const failures = [];
    let passed = 0;
    const savedCase = lastCase;

    for (const t of cases) {
        let stage = 'parse';
        try {
            const d = parseDeclarations(t.code);
            const ast = new Parser(tokenize(d.cleaned)).parse();
            stage = 'runtime';

            const env = { A0_1: false, A0_2: false, Schritt: 0, ...d.initial, ...inputs };
            execute(ast, env, [], {}, { A0_1: 'BOOL', A0_2: 'BOOL', Schritt: 'INT', ...d.types }, inputs);

            if (t.expect === 'ok') passed++;
            else failures.push(t.name + ': erwarteter Fehler blieb aus');
        } catch (e) {
            if (t.expect === stage && e instanceof SclError && e.message.includes(t.message || '')) {
                passed++;
            } else {
                failures.push(`${t.name}: ${stage} – ${e.message}`);
            }
        }
    }

    lastCase = savedCase;
    const ok = passed === cases.length;
    displayMessages(
        [{ kind: ok ? 'warn' : 'error', text: `${passed}/${cases.length} isolierte Parser- und Laufzeittests bestanden.` }, ...failures.map(text => ({ kind: 'error', text }))],
        `Selbsttest: ${passed}/${cases.length}`,
        ok ? 'warn' : 'error'
    );
}

// -----------------------------------------------------------------------------
// 5. Navigation & Initialisierung
// -----------------------------------------------------------------------------
function showWorkspace(name) {
    if (!Object.prototype.hasOwnProperty.call(viewDescriptions, name)) return;

    for (const view of Object.keys(viewDescriptions)) {
        const el = document.getElementById('view-' + view);
        if (el) el.hidden = view !== name;
    }

    document.querySelectorAll('.nav-tab').forEach(tab => {
        const active = tab.dataset.target === name;
        tab.classList.toggle('active', active);
        if (active) tab.setAttribute('aria-current', 'page');
        else tab.removeAttribute('aria-current');
        tab.setAttribute('aria-pressed', String(active));
    });

    const introEl = document.getElementById('workspaceIntro');
    if (introEl) introEl.textContent = viewDescriptions[name];
}

document.addEventListener('DOMContentLoaded', () => {
    // Nav-Tabs
    document.querySelectorAll('.nav-tab').forEach(tab => {
        tab.addEventListener('click', () => showWorkspace(tab.dataset.target));
    });

    // Main Buttons
    document.getElementById('load').onclick = loadPreset;
    document.getElementById('check').onclick = check;
    document.getElementById('step').onclick = runCycle;
    document.getElementById('reset').onclick = resetMemory;
    document.getElementById('format').onclick = formatCode;
    document.getElementById('tests').onclick = runTestSuite;

    // Debugger Controls
    document.getElementById('debugPrev').onclick = () => {
        debugIndex = Math.max(0, debugIndex - 1);
        updateDebugUI();
    };
    document.getElementById('debugNext').onclick = () => {
        debugIndex = Math.min(lastEvents.length - 1, debugIndex + 1);
        updateDebugUI();
    };
    document.getElementById('debugAll').onclick = () => {
        debugIndex = lastEvents.length - 1;
        updateDebugUI();
    };

    // Keyboard Shortcuts
    document.getElementById('code').addEventListener('keydown', e => {
        if (e.ctrlKey && e.key === 'Enter') {
            e.preventDefault();
            runCycle();
        }
    });

    // Event Listener für Labore
    const convBtn = document.getElementById('convRun');
    if (convBtn) convBtn.onclick = convRender;

    ['convFrom', 'convTo', 'convMode'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.addEventListener('change', convRender);
    });

    const convVal = document.getElementById('convValue');
    if (convVal) convVal.addEventListener('input', convRender);

    const pulseBtn = document.getElementById('pulseTest');
    if (pulseBtn) pulseBtn.onclick = pulse;

    // Initialer Aufruf
    showWorkspace('program');
    renderInputs();
    renderState();
    updateDebugUI();
    loadPreset();
    pulse();
    convRender();
});