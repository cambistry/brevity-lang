import { compileTree } from '../helpers.js';
import { domDocument as HTML_MANIFEST } from '../../../src/codegen/browser/runtime.js';

describe('XML text interpolation `#{expr}`', () => {
  // ── Compile errors on unsupported escapes ──────────────────────────────

  describe('invalid escapes are compile errors', () => {
    const mustFail = (body) => {
      expect(() => compileTree(`
        use HTML::div
        @create = () -> <div>${body}</div>
      `, {
        remotes: [{ path: 'HTML', service: HTML_MANIFEST }],
      })).toThrow();
    };

    it('`\\n` is rejected', () => mustFail('a\\nb'));
    it('`\\t` is rejected', () => mustFail('a\\tb'));
    it('`\\"` is rejected', () => mustFail('a\\"b'));
    it('`\\#` without `{` is rejected', () => mustFail('a\\#b'));
    it('trailing lone `\\` is rejected', () => mustFail('a\\'));
  });
});
