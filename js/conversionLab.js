// conversionLab.js - Datentyp- & Bitmuster-Labor für SCL Zyklus Lab
'use strict';

const convTypes = {
    BOOL:  { bits: 1,  signed: false, kind: 'bool' },
    BYTE:  { bits: 8,  signed: false, kind: 'bits' },
    WORD:  { bits: 16, signed: false, kind: 'bits' },
    DWORD: { bits: 32, signed: false, kind: 'bits' },
    SINT:  { bits: 8,  signed: true,  kind: 'num'  },
    USINT: { bits: 8,  signed: false, kind: 'num'  },
    INT:   { bits: 16, signed: true,  kind: 'num'  },
    UINT:  { bits: 16, signed: false, kind: 'num'  },
    DINT:  { bits: 32, signed: true,  kind: 'num'  },
    UDINT: { bits: 32, signed: false, kind: 'num'  }
};

/**
 * Ermittelt die minimalen und maximalen Werte eines numerischen Datentyps.
 */
function convBounds(t) {
    const d = convTypes[t];
    const b = BigInt(d.bits);
    return d.signed
        ? { min: -(1n << (b - 1n)), max: (1n << (b - 1n)) - 1n }
        : { min: 0n, max: (1n << b) - 1n };
}

/**
 * Formatiert BigInt in Hexadezimalschreibweise (z. B. 16#FFFF).
 */
function convHex(n, bits) {
    return '16#' + BigInt.asUintN(bits, n).toString(16).toUpperCase().padStart(Math.ceil(bits / 4), '0');
}

/**
 * Formatiert BigInt in Binärschreibweise mit 4er-Gruppierung.
 */
function convBinary(n, bits) {
    return BigInt.asUintN(bits, n).toString(2).padStart(bits, '0').replace(/(.{4})(?=.)/g, '$1 ');
}

/**
 * Parst den eingegebenen String-Wert passend zum angegebenen Quelltyp.
 */
function convParse(raw, type) {
    const v = raw.trim();
    const d = convTypes[type];

    if (d.kind === 'bool' && /^(TRUE|FALSE)$/i.test(v)) {
        return /^TRUE$/i.test(v) ? 1n : 0n;
    }

    if (!/^(?:[-+]?\d+|16#[0-9a-f]+)$/i.test(v)) {
        throw new Error('Bitte eine ganze Dezimalzahl oder 16#-Hexzahl eingeben.');
    }

    const n = /^16#/i.test(v) ? BigInt('0x' + v.slice(3)) : BigInt(v);
    const { min, max } = convBounds(type);

    if (n < min || n > max) {
        throw new Error(`Quellwert liegt außerhalb des Wertebereichs von ${type} (${min} bis ${max}).`);
    }
    return n;
}

/**
 * Führt die Analyse durch und rendert das Ergebnis im Konvertierungs-Labor.
 */
function convRender() {
    const from = document.getElementById('convFrom').value;
    const to = document.getElementById('convTo').value;
    const mode = document.getElementById('convMode').value;
    const a = convTypes[from];
    const b = convTypes[to];
    const el = document.getElementById('convResult');

    if (!el) return;

    try {
        const rawInput = document.getElementById('convValue').value;
        const n = convParse(rawInput, from);
        const sourceBits = BigInt.asUintN(a.bits, n);
        const warnings = [];

        const isSame = from === to;
        const implicitOK = isSame || (a.kind === 'num' && b.kind === 'num' && a.signed === b.signed && b.bits >= a.bits);
        const example = mode === 'explicit' ? `#Ziel := ${from}_TO_${to}(#Quelle);` : '#Ziel := #Quelle;';

        if (mode === 'implicit' && !implicitOK) {
            el.className = 'notice warn';
            el.innerHTML = '<strong>Im strengen Lernmodus nicht implizit zugelassen</strong>' +
                `<p><code>${escHtml(example)}</code></p>` +
                '<p>Eine explizite Umwandlung ist erforderlich. Ob die konkrete Kombination in TIA Portal zulässig ist, muss anhand der Siemens-Dokumentation geprüft werden.</p>' +
                `<p>Quell-Bitmuster: <code>${escHtml(convBinary(sourceBits, a.bits))}</code> (${escHtml(convHex(sourceBits, a.bits))})</p>`;
            return;
        }

        const { min, max } = convBounds(to);
        let result = null;

        if (n < min || n > max) {
            warnings.push('Wertebereich des Zieltyps überschritten: numerische Übernahme nicht verlustfrei möglich.');
        } else {
            result = n;
        }

        if (a.bits > b.bits) {
            warnings.push('Zieltyp hat weniger Bits: bei einer Bitmusterübernahme würden höherwertige Bits abgeschnitten.');
        }
        if (a.signed !== b.signed) {
            warnings.push('Vorzeicheninterpretation beachten: das höchstwertige Bit kann beim vorzeichenbehafteten Ziel ein Vorzeichenbit sein.');
        }
        if (a.kind === 'bits' || b.kind === 'bits') {
            warnings.push('Bitfolge und Zahlenwert sind nicht dasselbe. Eine reine Bitmusterinterpretation kann ein anderes Ergebnis als eine numerische Konvertierung liefern.');
        }
        if (a.kind === 'bool' || b.kind === 'bool') {
            warnings.push('BOOL ist ein Wahrheitswert. Eine beliebige Ganzzahl ist nicht automatisch ein einzelnes BOOL-Bit.');
        }

        const rawTarget = BigInt.asUintN(b.bits, sourceBits);
        const interpreted = b.signed ? BigInt.asIntN(b.bits, rawTarget) : rawTarget;

        el.className = 'notice' + (warnings.length ? ' warn' : '');
        el.innerHTML =
            `<strong>Ausgangswert (${escHtml(from)})</strong>: ${escHtml(String(n))}` +
            `<p>Bitmuster: <code>${escHtml(convBinary(sourceBits, a.bits))}</code> · ${escHtml(convHex(sourceBits, a.bits))}</p>` +
            `<p><strong>Schreibweise:</strong> <code>${escHtml(example)}</code></p>` +
            `<p><strong>Numerische Übernahme nach ${escHtml(to)}:</strong> ${result === null ? 'nicht verlustfrei möglich' : escHtml(String(result))}</p>` +
            `<p><strong>Nur zum Vergleich – dieselben unteren Bits als ${escHtml(to)} interpretiert:</strong> ${escHtml(String(interpreted))} · <code>${escHtml(convHex(rawTarget, b.bits))}</code></p>` +
            (warnings.length
                ? `<strong>Risiken / Hinweise:</strong><ul style="margin:6px 0 0;padding-left:22px">${warnings.map(w => `<li>${escHtml(w)}</li>`).join('')}</ul>`
                : '<p>Für diesen Beispielwert ist die numerische Übernahme im Lernmodell verlustfrei.</p>') +
            '<p class="muted">Die Schreibweise ist ein Lernbeispiel; nicht jede *_TO_*-Funktion ist auf jeder Siemens-CPU verfügbar. Bei Überlauf wird hier bewusst kein CPU-spezifisches Ersatzresultat behauptet.</p>';
    } catch (e) {
        el.className = 'notice error';
        el.textContent = e.message;
    }
}