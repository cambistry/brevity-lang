import { readFileSync } from 'fs';
import { join } from 'path';
import { ROOT, ALLOWLIST, places, placesIn, against, helperReaders } from '../../scripts/codegen_reads.mjs';

// Codegen decides nothing (notes/codegen-decides-nothing-2026-12-22.md, decision 6): what it reads
// of a type besides `ty`, itself or through a front-end function that reads it, the `'Anything'` it
// gives a missing type, and the front-end typers it calls, held to the allowlist, each place naming the ticket that removes it. A new place fails;
// a place removed is taken off the allowlist (`node scripts/codegen_reads.mjs --write`).
const allowed = JSON.parse(readFileSync(ALLOWLIST, 'utf8'));
const { over, under } = against(places(), allowed);

describe('what codegen reads and decides', () => {
  it('holds no place the allowlist does not', () => {
    expect(over).toEqual([]);
  });

  it('is allowed no place it has given up', () => {
    expect(under).toEqual([]);
  });

  it('names a ticket for each allowed place', () => {
    expect(allowed.filter(p => !/^[a-z0-9-]+$/.test(p.ticket ?? ''))).toEqual([]);
  });
});

describe('the scan', () => {
  it('finds each kind of place, by the function it stands in, a call of a helper that reads a type field among them', () => {
    const file = join(ROOT, 'src', 'codegen', 'rust', 'scan_sample.js');
    const source = `
      import { returnShapes, bodyValue } from '../../return_shapes.js';
      import { isFn, listElement } from '../../type_enc.js';
      import { rustNameTy, heldTy } from '../../shape_holds.js';
      export function genA(s) {
        const { typeEnc } = s;
        return s.typeNameEnc ?? s.value.resultTypeEnc ?? typeEnc;
      }
      const genB = (s, t = 'Anything') => (s.ty ?? 'Anything') + (isFn(s.ty) ? '' : t);
      const table = { genC(s) { return returnShapes(s).length + bodyValue(s.body) + s['outerTypeEnc']; } };
      export const keys = ['typeEnc'];
      function genD(n) { return rustNameTy(n) + heldTy(n.value) + listElement(n.ty); }
      const genE = (n) => ({ ...n, typeNameEnc: 'Anything', ty: 'Anything' });
    `;
    expect(placesIn(source, file)).toEqual([
      { fn: 'genA', kind: 'field:typeEnc', n: 1 },
      { fn: 'genA', kind: 'field:typeNameEnc', n: 1 },
      { fn: 'genA', kind: 'field:resultTypeEnc', n: 1 },
      { fn: 'genB', kind: 'anything', n: 2 },
      { fn: 'genC', kind: 'typer:returnShapes', n: 1 },
      { fn: 'genC', kind: 'field:outerTypeEnc', n: 1 },
      { fn: '(module)', kind: 'field:typeEnc', n: 1 },
      { fn: 'genD', kind: 'helper:rustNameTy', n: 1 },
      { fn: 'genE', kind: 'anything', n: 2 },
    ]);
  });

  it("counts an 'Anything' given as a type wherever it stands, and not one that names the type", () => {
    const file = join(ROOT, 'src', 'codegen', 'js', 'scan_sample.js');
    const source = `
      function given(n, xs) {
        if (!n.ty) return 'Anything';
        held(n, 'Anything');
        return [[n.name, 'Anything'], ...xs];
      }
      function named(t) {
        if (t === 'Anything' || ['Integer', 'Anything'].includes(t)) return 1;
        switch (t) { case 'Anything': return 2; }
        return { Anything: 3 }[t] ?? SCALARS.has('Anything');
      }
    `;
    expect(placesIn(source, file)).toEqual([{ fn: 'given', kind: 'anything', n: 3 }]);
  });

  it('counts a typer or helper through a namespace, an alias, or handed on as a value', () => {
    const file = join(ROOT, 'src', 'codegen', 'rust', 'scan_sample.js');
    const source = `
      import * as TI from '../../type_infer.js';
      import * as SH from '../../shape_holds.js';
      import { rustNameTy } from '../../shape_holds.js';
      const viaSpace = (n) => TI.oneTy(n) + SH.rustNameTy(n) + SH.heldTy(n);
      function viaAlias(n) {
        const f = rustNameTy;
        const { rustNameTy: g } = SH;
        return f(n) + g(n);
      }
      const handedOn = (xs) => xs.map(rustNameTy);
      const shadowed = (rustNameTy, n) => rustNameTy(n);
      function otherScope(n) { const f = n.go; return f(n); }
    `;
    expect(placesIn(source, file)).toEqual([
      { fn: 'viaSpace', kind: 'typer:oneTy', n: 1 },
      { fn: 'viaSpace', kind: 'helper:rustNameTy', n: 1 },
      { fn: 'viaAlias', kind: 'helper:rustNameTy', n: 2 },
      { fn: 'handedOn', kind: 'helper:rustNameTy', n: 1 },
    ]);
  });

  it("finds a front-end function that reads a type field through another module's, by a namespace or an alias, or through a cycle of calls", () => {
    const readers = helperReaders({
      'a.js': `export const reads = (n) => n.typeEnc;
               export const plain = (n) => n.ty;`,
      'b.js': `import * as A from './a.js';
               export function viaSpace(n) { return A.reads(n); }
               export function viaAlias(n) { const r = A.reads; return r(n); }
               export const handsOn = (xs) => xs.map(A.reads);
               export const local = (n) => viaSpace(n);
               export const clean = (n) => A.plain(n);`,
      'c.js': `export const first = (n) => (n ? second(n.x) : 0);
               const second = (n) => (n ? first(n.x) : third(n));
               const third = (n) => n.typeNameEnc;
               export const outside = (n) => first(n);`,
    });
    expect([...readers].sort()).toEqual([
      'a.js:reads', 'b.js:handsOn', 'b.js:local', 'b.js:viaAlias', 'b.js:viaSpace',
      'c.js:first', 'c.js:outside', 'c.js:second', 'c.js:third',
    ]);
  });
});
