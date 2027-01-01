import { extract } from '../../index.js';

// ─── Extraction — params rendering ───────────────────────────────────────────

describe('destructure params — extraction', () => {
  it('single destructure renders in iface.params (key only; the destructure is a binding)', () => {
    const { interface: iface } = extract(`
      use :Point = "./geometry"
    `);
    expect(iface.params).toBe('(\n  "./geometry":\n)');
  });

  it('multiple destructures render in iface.params', () => {
    const { interface: iface } = extract(`
      use :Element, :div, :p = "./dom"
    `);
    expect(iface.params).toContain('./dom');
  });

  it('aliased destructure renders in iface.params', () => {
    const { interface: iface } = extract(`
      use Func: fn, CONFIG: cfg Text = "./service"
    `);
    expect(iface.params).toContain('./service');
  });

  it('destructured member appears in constructor block with qualified path', () => {
    const { interface: iface } = extract(`
      use :Point = "./geometry"

      @go = (p Point) -> p
    `);
    expect(iface.service.public.go).toEqual(['=f', { args: './geometry:Point', re: './geometry:Point', writes: false }]);
  });
});
