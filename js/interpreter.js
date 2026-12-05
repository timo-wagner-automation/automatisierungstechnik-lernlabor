// interpreter.js - Auswertung und Zyklusausführung für vereinfachtes SCL
'use strict';

function evaluate(node, env) {
    if (node.kind === 'lit') return node.value;

    if (node.kind === 'var') {
        if (!Object.prototype.hasOwnProperty.call(env, node.name)) {
            throw new SclError('Unbekannte Variable: ' + node.name, node.line, 1);
        }
        return env[node.name];
    }

    if (node.kind === 'unary') {
        const x = evaluate(node.x, env);
        if (node.op === 'NOT') {
            if (typeof x !== 'boolean') {
                throw new SclError('NOT benötigt BOOL', node.line, 1);
            }
            return !x;
        }
        if (typeof x !== 'number') {
            throw new SclError('Numerischer Wert erwartet', node.line, 1);
        }
        return node.op === '-' ? -x : x;
    }

    const op = node.op;
    const a = evaluate(node.a, env);

    if (['AND', 'OR', 'XOR'].includes(op)) {
        if (typeof a !== 'boolean') {
            throw new SclError(op + ' benötigt BOOL-Operanden', node.line, 1);
        }
        if (op === 'AND' && !a) return false;
        if (op === 'OR' && a) return true;
    }

    const b = evaluate(node.b, env);

    if (['AND', 'OR', 'XOR'].includes(op)) {
        if (typeof b !== 'boolean') {
            throw new SclError(op + ' benötigt BOOL-Operanden', node.line, 1);
        }
        return op === 'AND' ? a && b : op === 'OR' ? a || b : a !== b;
    }

    if (['=', '<>'].includes(op)) {
        if (typeof a !== typeof b) {
            throw new SclError('Vergleich benötigt gleiche Datentypen', node.line, 1);
        }
        return op === '=' ? a === b : a !== b;
    }

    if (typeof a !== 'number' || typeof b !== 'number') {
        throw new SclError('Zahlen für Rechenoperation/Vergleich erforderlich', node.line, 1);
    }

    switch (op) {
        case '+': return a + b;
        case '-': return a - b;
        case '*': return a * b;
        case '/':
        case 'DIV':
        case 'MOD':
            if (b === 0) throw new SclError('Division durch null', node.line, 1);
            return op === '/' ? a / b : op === 'DIV' ? Math.trunc(a / b) : a % b;
        case '<': return a < b;
        case '>': return a > b;
        case '<=': return a <= b;
        case '>=': return a >= b;
    }

    throw new Error('Unbekannter Operator');
}

function execute(stmts, env, trace, writes, types, inputKeys = {}, depth = 0, hooks = {}) {
    if (depth > 60) throw new Error('Maximale Verschachtelung erreicht');

    for (const s of stmts) {
        if (s.kind === 'assign') {
            const val = evaluate(s.expr, env);
            const old = env[s.name];

            if (Object.prototype.hasOwnProperty.call(inputKeys, s.name)) {
                throw new SclError('Eingang ist schreibgeschützt: ' + s.name, s.line, 1);
            }
            if (types[s.name] === 'BOOL' && typeof val !== 'boolean') {
                throw new SclError('BOOL erwartet für ' + s.name, s.line, 1);
            }
            if (!types[s.name]) {
                types[s.name] = typeof val === 'boolean' ? 'BOOL' : 'INT';
            }
            if (types[s.name] === 'INT' && (!Number.isInteger(val) || val < -32768 || val > 32767)) {
                throw new SclError('INT-Wertebereich verletzt: ' + s.name, s.line, 1);
            }

            env[s.name] = val;
            if (/^A\d+_\d+$/i.test(s.name)) {
                (writes[s.name] ??= []).push(s.line);
            }

            trace.push({
                type: 'write',
                line: s.line,
                text: `Z${s.line}: ${s.name} := ${String(val)}${old !== undefined && old !== val ? ' (vorher ' + String(old) + ')' : ''}`,
                state: { ...env }
            });
        } else if (s.kind === 'if') {
            let matched = false;
            for (const b of s.branches) {
                const result = evaluate(b.cond, env);
                if (typeof result !== 'boolean') {
                    throw new SclError('IF-Bedingung muss BOOL sein', b.line, 1);
                }
                trace.push({
                    type: 'skip',
                    line: b.line,
                    text: `Z${b.line}: IF-Bedingung ${result ? 'TRUE' : 'FALSE'}`,
                    state: { ...env }
                });
                if (result) {
                    execute(b.body, env, trace, writes, types, inputKeys, depth + 1, hooks);
                    matched = true;
                    break;
                }
            }
            if (!matched && s.otherwise.length) {
                trace.push({
                    type: 'skip',
                    line: s.line,
                    text: `Z${s.line}: ELSE-Zweig`,
                    state: { ...env }
                });
                execute(s.otherwise, env, trace, writes, types, inputKeys, depth + 1, hooks);
            }
        } else if (s.kind === 'case') {
            const val = evaluate(s.expr, env);
            if (!Number.isInteger(val)) {
                throw new SclError('CASE-Ausdruck muss eine Ganzzahl sein', s.line, 1);
            }
            let matched = false;
            trace.push({
                type: 'skip',
                line: s.line,
                text: `Z${s.line}: CASE Auswertung (Variable = ${val})`,
                state: { ...env }
            });
            if (typeof hooks.onCaseEval === 'function') {
                hooks.onCaseEval(val, s);
            }

            for (const c of s.cases) {
                if (c.matchRanges.some(r => val >= r.start && val <= r.end)) {
                    trace.push({
                        type: 'skip',
                        line: c.line,
                        text: `Z${c.line}: CASE Zweig [${c.matchRanges.map(r => r.start === r.end ? String(r.start) : `${r.start}..${r.end}`).join(', ')}] aktiv`,
                        state: { ...env }
                    });
                    execute(c.body, env, trace, writes, types, inputKeys, depth + 1, hooks);
                    matched = true;
                    break;
                }
            }

            if (!matched && s.otherwise.length) {
                trace.push({
                    type: 'skip',
                    line: s.line,
                    text: `Z${s.line}: CASE ELSE-Zweig aktiv`,
                    state: { ...env }
                });
                execute(s.otherwise, env, trace, writes, types, inputKeys, depth + 1, hooks);
            }
        }
    }
}

function inspectVariables(stmts, reads = new Set(), writes = new Set()) {
    function expression(n) {
        if (!n) return;
        if (n.kind === 'var') reads.add(n.name);
        else if (n.kind === 'binary') {
            expression(n.a);
            expression(n.b);
        } else if (n.kind === 'unary') {
            expression(n.x);
        }
    }

    for (const s of stmts) {
        if (s.kind === 'assign') {
            writes.add(s.name);
            expression(s.expr);
        } else if (s.kind === 'if') {
            for (const b of s.branches) {
                expression(b.cond);
                inspectVariables(b.body, reads, writes);
            }
            inspectVariables(s.otherwise, reads, writes);
        } else if (s.kind === 'case') {
            expression(s.expr);
            for (const c of s.cases) inspectVariables(c.body, reads, writes);
            inspectVariables(s.otherwise, reads, writes);
        }
    }

    return { reads, writes };
}

function getStaticMessages(comp, memory = {}, inputs = {}) {
    const w = getAssignmentWarnings(comp.ast);
    const v = inspectVariables(comp.ast);
    const known = new Set([
        ...Object.keys(comp.types),
        ...Object.keys(memory),
        ...Object.keys(inputs),
        ...v.writes
    ]);

    for (const name of v.reads) {
        if (!known.has(name)) {
            w.push({
                kind: 'warn',
                text: 'Variable ' + name + ' wird gelesen, aber weder deklariert noch zugewiesen. Laufzeitfehler möglich.'
            });
        }
    }

    for (const name of v.writes) {
        if (!comp.types[name] && !Object.prototype.hasOwnProperty.call(memory, name) && !Object.prototype.hasOwnProperty.call(inputs, name)) {
            w.push({
                kind: 'warn',
                text: 'Variable ' + name + ' hat keine Typdeklaration (Lernmodus: Typ wird aus dem ersten Wert abgeleitet).'
            });
        }
        if (Object.prototype.hasOwnProperty.call(inputs, name)) {
            w.push({
                kind: 'warn',
                text: 'Eingang ' + name + ' darf nicht als Ausgang beschrieben werden.'
            });
        }
    }

    return w;
}