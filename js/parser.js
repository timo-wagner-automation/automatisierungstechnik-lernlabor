// parser.js - Tokenizer, Parser und statische Prüfung für vereinfachtes SCL
'use strict';

class SclError extends Error {
    constructor(message, line, col) {
        super(message);
        this.name = 'SclError';
        this.line = line;
        this.col = col;
    }
}

const canonicalName = s => {
    s = String(s).replace(/^#/, '');
    return /^[EA]\d+[._]\d+$/i.test(s) ? s.replace('.', '_').toUpperCase() : s;
};

function tokenize(source) {
    const tokens = [];
    let i = 0, line = 1, col = 1;
    const emit = (type, value, l = line, c = col) => tokens.push({ type, value, line: l, col: c });

    while (i < source.length) {
        const ch = source[i];
        if (ch === '\n') { i++; line++; col = 1; continue; }
        if (/\s/.test(ch)) { i++; col++; continue; }
        if (source.slice(i, i + 2) === '//') {
            while (i < source.length && source[i] !== '\n') { i++; col++; }
            continue;
        }

        const l = line, c = col;
        let m;

        if (source.slice(i, i + 2) === '..') {
            emit('..', '..', l, c);
            i += 2; col += 2;
            continue;
        }

        if ((m = /^#?[A-Za-z_][A-Za-z_0-9]*(?:\.\d+)?/.exec(source.slice(i)))) {
            const v = m[0];
            const u = v.toUpperCase();
            const isKeyword = !v.startsWith('#') && [
                'IF', 'THEN', 'ELSIF', 'ELSE', 'END_IF',
                'CASE', 'OF', 'END_CASE',
                'AND', 'OR', 'XOR', 'NOT',
                'TRUE', 'FALSE', 'MOD', 'DIV'
            ].includes(u);
            emit(isKeyword ? u : 'id', v, l, c);
            i += v.length; col += v.length;
            continue;
        }

        if ((m = /^\d+(?:\.(?!\.)\d+)?/.exec(source.slice(i)))) {
            emit('num', Number(m[0]), l, c);
            i += m[0].length; col += m[0].length;
            continue;
        }

        const op = [':=', '<=', '>=', '<>'].find(x => source.startsWith(x, i))
            || ('();,:+-*/=<>'.includes(ch) ? ch : null);
        if (!op) {
            throw new SclError('Unbekanntes Zeichen ' + JSON.stringify(ch), l, c);
        }

        emit(op, op, l, c);
        i += op.length; col += op.length;
    }

    emit('EOF', '', line, col);
    return tokens;
}

class Parser {
    constructor(tokens) {
        this.t = tokens;
        this.i = 0;
    }

    peek() {
        return this.t[this.i];
    }

    take(type) {
        const t = this.peek();
        if (t.type !== type) {
            throw new SclError(`Erwartet: ${type}, gefunden: ${t.type} ("${t.value}")`, t.line, t.col);
        }
        this.i++;
        return t;
    }

    accept(type) {
        return this.peek().type === type ? this.take(type) : null;
    }

    parse() {
        const body = this.block(['EOF']);
        this.take('EOF');
        return body;
    }

    block(ends) {
        const out = [];
        while (!ends.includes(this.peek().type)) {
            const t = this.peek();
            if (t.type === 'EOF') {
                throw new SclError('Unerwartetes Dateiende; Blockabschluss (z.B. END_IF / END_CASE) fehlt?', t.line, t.col);
            }
            if (t.type === 'IF') {
                out.push(this.ifStmt());
            } else if (t.type === 'CASE') {
                out.push(this.caseStmt());
            } else if (t.type === 'id') {
                const name = canonicalName(this.take('id').value);
                this.take(':=');
                const expr = this.expr();
                this.take(';');
                out.push({ kind: 'assign', name, expr, line: t.line });
            } else {
                throw new SclError('Anweisung erwartet', t.line, t.col);
            }
        }
        return out;
    }

    ifStmt() {
        const start = this.take('IF');
        const branches = [];
        const cond = this.expr();
        this.take('THEN');
        branches.push({ cond, body: this.block(['ELSIF', 'ELSE', 'END_IF']), line: start.line });

        while (this.accept('ELSIF')) {
            const line = this.t[this.i - 1].line;
            const elsifCond = this.expr();
            this.take('THEN');
            branches.push({ cond: elsifCond, body: this.block(['ELSIF', 'ELSE', 'END_IF']), line });
        }

        let otherwise = [];
        if (this.accept('ELSE')) {
            otherwise = this.block(['END_IF']);
        }

        this.take('END_IF');
        this.take(';');
        return { kind: 'if', branches, otherwise, line: start.line };
    }

    caseStmt() {
        const start = this.take('CASE');
        const expr = this.expr();
        this.take('OF');
        const cases = [];

        while (!['ELSE', 'END_CASE', 'EOF'].includes(this.peek().type)) {
            const matchRanges = [];
            do {
                const startToken = this.take('num');
                const startVal = startToken.value;
                const endVal = this.accept('..') ? this.take('num').value : startVal;
                if (!Number.isSafeInteger(startVal) || !Number.isSafeInteger(endVal) || startVal > endVal) {
                    throw new SclError('Ungültiger CASE-Bereich', startToken.line, startToken.col);
                }
                matchRanges.push({ start: startVal, end: endVal });
            } while (this.accept(','));

            const line = this.t[this.i - 1].line;
            this.take(':');
            const body = this.block(['num', 'ELSE', 'END_CASE']);
            cases.push({ matchRanges, body, line });
        }

        let otherwise = [];
        if (this.accept('ELSE')) {
            otherwise = this.block(['END_CASE']);
        }

        this.take('END_CASE');
        this.take(';');
        return { kind: 'case', expr, cases, otherwise, line: start.line };
    }

    expr(min = 0) {
        const t = this.peek();
        let left;

        if (['NOT', '-', '+'].includes(t.type)) {
            this.i++;
            left = { kind: 'unary', op: t.type, x: this.expr(6), line: t.line };
        } else if (this.accept('(')) {
            left = this.expr();
            this.take(')');
        } else if (t.type === 'num') {
            this.i++;
            left = { kind: 'lit', value: t.value };
        } else if (t.type === 'TRUE' || t.type === 'FALSE') {
            this.i++;
            left = { kind: 'lit', value: t.type === 'TRUE' };
        } else if (t.type === 'id') {
            this.i++;
            left = { kind: 'var', name: canonicalName(t.value), line: t.line };
        } else {
            throw new SclError('Ausdruck erwartet', t.line, t.col);
        }

        const precedence = {
            OR: 1, XOR: 1,
            AND: 2,
            '=': 3, '<>': 3, '<': 3, '>': 3, '<=': 3, '>=': 3,
            '+': 4, '-': 4,
            '*': 5, '/': 5, DIV: 5, MOD: 5
        };

        while ((precedence[this.peek().type] || 0) >= min && (precedence[this.peek().type] || 0) > 0) {
            const op = this.peek();
            this.i++;
            const right = this.expr(precedence[op.type] + 1);
            left = { kind: 'binary', op: op.type, a: left, b: right, line: op.line };
        }

        return left;
    }
}

function parseDeclarations(source) {
    const types = {}, initial = {};
    const cleaned = source.replace(/\bVAR\b([\s\S]*?)\bEND_VAR\s*;?/gi, (whole, body, offset) => {
        const baseLine = source.slice(0, offset).split('\n').length;
        body.split('\n').forEach((line, index) => {
            const raw = line.split('//')[0].trim();
            if (!raw) return;
            const m = /^([A-Za-z_][\w]*)\s*:\s*(BOOL|INT)(?:\s*:=\s*(TRUE|FALSE|[-+]?\d+))?\s*;$/i.exec(raw);
            if (!m) {
                throw new SclError('Ungültige VAR-Deklaration: ' + raw, baseLine + index, 1);
            }
            const name = canonicalName(m[1]);
            const type = m[2].toUpperCase();
            if (types[name]) {
                throw new SclError('Doppelte Deklaration: ' + name, baseLine + index, 1);
            }
            const val = m[3] === undefined
                ? (type === 'BOOL' ? false : 0)
                : (/^(TRUE|FALSE)$/i.test(m[3]) ? m[3].toUpperCase() === 'TRUE' : Number(m[3]));
            if ((type === 'BOOL' && typeof val !== 'boolean') || (type === 'INT' && (!Number.isInteger(val) || val < -32768 || val > 32767))) {
                throw new SclError('Ungültiger Startwert für ' + name, baseLine + index, 1);
            }
            types[name] = type;
            initial[name] = val;
        });
        return whole.replace(/[^\n]/g, ' ');
    });

    if (/\b(?:VAR|END_VAR)\b/i.test(cleaned.replace(/\/\/[^\n]*/g, ''))) {
        throw new SclError('VAR und END_VAR müssen paarweise auftreten', 1, 1);
    }

    return { cleaned, types, initial };
}

function collectOutputAssignments(stmts, counts = {}) {
    for (const s of stmts) {
        if (s.kind === 'assign' && /^A\d+_\d+$/i.test(s.name)) {
            (counts[s.name] ??= []).push(s.line);
        }
        if (s.kind === 'if') {
            for (const b of s.branches) collectOutputAssignments(b.body, counts);
            collectOutputAssignments(s.otherwise, counts);
        }
        if (s.kind === 'case') {
            for (const c of s.cases) collectOutputAssignments(c.body, counts);
            collectOutputAssignments(s.otherwise, counts);
        }
    }
    return counts;
}

function getAssignmentWarnings(ast) {
    return Object.entries(collectOutputAssignments(ast))
        .filter(([, lines]) => lines.length > 1)
        .map(([name, lines]) => ({
            kind: 'warn',
            text: `Mehrfachzuweisung auf ${name} in Zeilen ${lines.join(', ')}. Das ist nicht zwingend ein Fehler; entscheidend ist der tatsächlich ausgeführte Pfad.`
        }));
}

function compileSource(source, knownInputs = {}) {
    const declarations = parseDeclarations(source);
    for (const name of Object.keys(declarations.types)) {
        if (Object.prototype.hasOwnProperty.call(knownInputs, name) || /^A\d+_\d+$/i.test(name)) {
            throw new SclError('Hardwareadresse darf nicht als VAR deklariert werden: ' + name, 1, 1);
        }
    }
    const ast = new Parser(tokenize(declarations.cleaned)).parse();
    return { ast, ...declarations };
}