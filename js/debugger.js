// debugger.js - Einzelschritt-Debugger & CASE-Schrittkette-Visualisierung
'use strict';

/**
 * Rendert den aktuellen Schritt im Einzelschritt-Debugger.
 * @param {Array} events - Liste aller Trace-Events des letzten SPS-Zyklus
 * @param {number} currentIndex - Der aktuell ausgewählte Index im Debugger
 * @param {Object} domElements - HTML-Elemente ({ countEl, textEl, varsEl })
 */
function renderDebugState(events, currentIndex, domElements) {
    const { countEl, textEl, varsEl } = domElements;
    const n = events ? events.length : 0;

    if (countEl) {
        countEl.textContent = n > 0 ? `${currentIndex + 1} / ${n}` : '0 / 0';
    }

    const currentEvent = events && events[currentIndex] ? events[currentIndex] : null;

    if (textEl) {
        textEl.textContent = currentEvent ? currentEvent.text : 'Zyklus ausführen, um Schritte zu betrachten.';
    }

    if (varsEl) {
        if (currentEvent && currentEvent.state) {
            varsEl.innerHTML = Object.entries(currentEvent.state)
                .map(([k, v]) => `<span class="chip">${escHtml(k)}: ${escHtml(String(v))}</span>`)
                .join('');
        } else {
            varsEl.innerHTML = '';
        }
    }
}

/**
 * Hilfsfunktion zum Escapen von HTML-Sonderzeichen.
 */
function escHtml(str) {
    return String(str).replace(/[&<>"']/g, c => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;'
    }[c]));
}

/**
 * Extrahiert alle CASE-Bereiche (matchRanges) aus den Anweisungen.
 * Konzentriert sich bevorzugt auf die Variable "Schritt" zur Schrittketten visualisierung.
 */
function extractCaseRanges(stmts, out = []) {
    for (const stmt of stmts) {
        if (stmt.kind === 'case') {
            if (stmt.expr.kind === 'var' && stmt.expr.name === 'Schritt') {
                for (const branch of stmt.cases) {
                    out.push(...branch.matchRanges);
                }
            }
            for (const branch of stmt.cases) {
                extractCaseRanges(branch.body, out);
            }
            extractCaseRanges(stmt.otherwise, out);
        } else if (stmt.kind === 'if') {
            for (const branch of stmt.branches) {
                extractCaseRanges(branch.body, out);
            }
            extractCaseRanges(stmt.otherwise, out);
        }
    }
    return out;
}

/**
 * Rendert die graphische/Chip-basierte Übersicht der CASE-Schritte.
 * @param {number|undefined} currentStep - Aktueller Wert der Variable "Schritt"
 * @param {Array} activeRanges - Aus extractCaseRanges extrahierte Bereiche
 * @param {HTMLElement} containerEl - Das Ziel-Element im DOM
 */
function renderStepGraph(currentStep, activeRanges, containerEl) {
    if (!containerEl) return;

    const ranges = activeRanges && activeRanges.length
        ? activeRanges
        : [{ start: 0, end: 0 }, { start: 1, end: 1 }, { start: 2, end: 2 }];

    // Duplikate entfernen
    const uniqueRanges = [...new Map(ranges.map(r => [`${r.start}:${r.end}`, r])).values()];

    const htmlChips = uniqueRanges.map(r => {
        const isActive = typeof currentStep === 'number' && currentStep >= r.start && currentStep <= r.end;
        const label = r.start === r.end ? String(r.start) : `${r.start}..${r.end}`;
        const style = isActive ? 'border-color:var(--accent);background:#14504b;font-weight:700' : '';
        return `<span class="chip" style="${style}">Schritt ${escHtml(label)}${isActive ? ' ● aktiv' : ''}</span>`;
    }).join('');

    containerEl.innerHTML = htmlChips +
        `<p class="muted">Aktueller Schritt: ${escHtml(String(currentStep ?? 0))}. Anzeige aus CASE Schritt OF; Bereiche werden kompakt dargestellt. Zustand am Zyklusende.</p>`;
}

/**
 * Erzeugt das HTML für das PAE-PAA-Zyklusprotokoll (Trace).
 */
function renderTraceLog(traceEvents, cycleNumber) {
    if (!traceEvents || traceEvents.length === 0) {
        return 'Noch kein Zyklus ausgeführt.';
    }

    const header = `<div>PAE eingelesen · Zyklus ${cycleNumber}</div>`;
    const body = traceEvents.map(t => `<div class="${t.type}">${escHtml(t.text)}</div>`).join('');
    const footer = `<div>PAA an Ausgänge übertragen · Zyklusende</div>`;

    return header + body + footer;
}