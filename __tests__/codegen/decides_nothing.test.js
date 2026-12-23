import { readFileSync } from 'fs';
import { join } from 'path';
import { ROOT, ALLOWLIST, places, placesIn, against } from '../../scripts/codegen_reads.mjs';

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
});
