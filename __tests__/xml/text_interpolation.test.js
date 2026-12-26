import { extract, compile } from '../../index.js';
import { domDocument as HTML_MANIFEST } from '../../src/codegen/browser/runtime.js';

// ═══════════════════════════════════════════════════════════════════════════════
// XML text interpolation — `#{expr}` inside element bodies (language level)
//
// In the text body of an XML element, `#{expr}` is pure string interpolation:
// the expression evaluates once when the parent element is constructed and
// is spliced inline as a text run (no closure synthesis, no reactivity).
//
// Contrast with `{{expr}}` (reactive closure) which the template synthesis pass
// (synthesizeTemplateClosures, run by extract) lifts into a `@N` handler; `#{}` passes through as a plain `strinterp`
// child and any backend that implements XML element emission stringifies
// the expression inline.
//
// A lone `{` or `}` is literal text (CSS, prose); only `{{ … }}` opens a closure.
//
// Escapes in raw XML text are narrow:
//   \\   → literal backslash
//   \{   → literal `{` (`\{{` writes a literal `{{`)
//   \#{  → literal `#{` (would otherwise open an interpolation)
//   anything else after a backslash → compile error
//
// These rules live in the lexer (src/lexer.js parseDomChildren), so they
// apply on every backend. This file runs under the target-agnostic project
// set — it exercises lex + parse + validate (via compile's early stages)
// and checks AST shape; it does not run the emitted code.
// ═══════════════════════════════════════════════════════════════════════════════

describe('XML text interpolation — lex + parse + AST shape', () => {

  // ── End-to-end compile: valid shapes compile with HTML manifest ──────────

  describe('compile with HTML manifest — valid interpolations succeed', () => {
    it('bare `#{expr}` compiles', () => {
      expect(() => compile(extract(`
        use HTML::div
        name *Text = "x"
        @create = () -> <div>#{ name }</div>
      `).ast, { remotes: [{ path: 'HTML', service: HTML_MANIFEST }] })).not.toThrow();
    });

    it('mixed static text, `#{}` and `{{}}` compiles', () => {
      expect(() => compile(extract(`
        use HTML::div
        a *Text = "a"
        b *Text = "b"
        @create = () -> <div>pre #{ a } mid {{ b }} end</div>
      `).ast, { remotes: [{ path: 'HTML', service: HTML_MANIFEST }] })).not.toThrow();
    });

    it('valid escapes compile', () => {
      expect(() => compile(extract(`
        use HTML::div
        @create = () -> <div>\\\\ \\{ \\#{ literal</div>
      `).ast, { remotes: [{ path: 'HTML', service: HTML_MANIFEST }] })).not.toThrow();
    });
  });
});

