// pulseLab.js - Impuls- & Abtast-Labor für SCL Zyklus Lab
'use strict';

/**
 * Führt die Abtastprüfung durch und gibt das Resultat im Impuls-Labor aus.
 */
function pulse() {
    const cycleInput = document.getElementById('cycleMs');
    const pulseInput = document.getElementById('pulseMs');
    const resultEl = document.getElementById('pulseResult');
    const infoEl = document.getElementById('pulseInfo');

    if (!cycleInput || !pulseInput || !resultEl || !infoEl) return;

    const cycle = Number(cycleInput.value);
    const duration = Number(pulseInput.value);

    if (!(cycle > 0 && duration > 0) || !Number.isFinite(cycle) || !Number.isFinite(duration)) {
        resultEl.textContent = 'Bitte positive, endliche Zeiten eingeben.';
        return;
    }

    infoEl.textContent = `Ein ${duration}-ms-Impuls bei ${cycle}-ms-Zykluszeit: Entscheidend ist, ob der Eingang zum Abtastzeitpunkt TRUE ist. Das Modell betrachtet einen einzelnen Impuls und eine einzelne Abtastung.`;

    const phases = [0, cycle * 0.25, cycle * 0.5, cycle * 0.75].map(p => ({
        phase: p,
        detected: p < duration
    }));

    resultEl.innerHTML = phases.map(p =>
        `<span class="chip">Impuls startet ${p.phase.toFixed(2)} ms vor der Abtastung: ${p.detected ? 'ERKANNT' : 'VERPASST'}</span>`
    ).join('') +
    '<p>Modell: Impuls beginnt vor dem Abtastzeitpunkt und dauert die eingestellte Zeit. Der Impuls beginnt jeweils vor der Abtastung; die angezeigte Phase ist die seit Impulsbeginn vergangene Zeit. Bei Phase 0 gilt der Impuls als gerade aktiv. Am Pulsende gilt er als inaktiv. Keine Eingangsfilter oder Hardware-Interrupts simuliert.</p>' +
    pulseTimeline(cycle, duration);
}

/**
 * Generiert die dynamische SVG-Visualisierung für Signalverlauf und Abtastpositionen.
 */
function pulseTimeline(cycle, duration) {
    const windowMs = Math.max(cycle, duration, 1);
    const w = 560;
    const h = 126;
    const left = 42;
    const right = 540;

    const x = t => left + (t / windowMs) * (right - left);
    const end = Math.min(duration, windowMs);
    const ticks = [0, cycle * 0.25, cycle * 0.5, cycle * 0.75];

    return `<svg viewBox="0 0 ${w} ${h}" role="img" aria-label="Impuls von 0 bis ${escHtml(duration)} Millisekunden und Abtastpositionen" style="width:100%;max-width:700px;background:#0b1320;border-radius:8px;margin-top:10px">
    <text x="12" y="22" fill="#b7c6d7" font-size="12">TRUE</text>
    <text x="12" y="77" fill="#b7c6d7" font-size="12">FALSE</text>
    <path d="M${left} 78 V35 H${x(end)} V78 H${right}" fill="none" stroke="#34d399" stroke-width="3"/>
    <line x1="${left}" y1="95" x2="${right}" y2="95" stroke="#9badc1"/>
    ${ticks.map(t => `<line x1="${x(t)}" y1="29" x2="${x(t)}" y2="100" stroke="${t < duration ? '#fbbf24' : '#fb7185'}" stroke-dasharray="3 4"/><text x="${x(t)}" y="116" fill="#e4edf6" text-anchor="middle" font-size="10">${escHtml(t.toFixed(1))}</text>`).join('')}
    <text x="${right}" y="16" text-anchor="end" fill="#9badc1" font-size="11">Zeit seit Impulsbeginn (ms)</text>
</svg>
<p class="muted">Grün: Eingangssignal · Gelb: erkannt · Rot: verpasst. Die Markierungen zeigen alternative Abtastpositionen, nicht vier aufeinanderfolgende SPS-Zyklen.</p>`;
}