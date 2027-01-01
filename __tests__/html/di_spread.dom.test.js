import { extract, compile } from '../../index.js';
import { domDocument as HTML_MANIFEST } from '../../src/codegen/browser/runtime.js';

// ═══════════════════════════════════════════════════════════════════════════════
// DI spread operator — `use ... = HTML`
//
// `...` flattens the module's full public interface into local scope, consuming
// the module's own name. Explicit entries before `...` let you alias or discard
// specific names; `...` then supplies "everything else" from the remote manifest.
//
//   use ... = HTML                      // all HTML ops in scope, HTML name gone
//   use div: D, p: Para, ... = HTML     // div→D, p→Para, everything else as-is
//   use div: _, ... = HTML              // :div consumed/discarded, rest spread
//
// Spread is expanded by the shared validator using options.remotes, so downstream
// (HTML tag check, codegen) sees a fully-resolved destructure list.
// ═══════════════════════════════════════════════════════════════════════════════

function compileWithHTML(source, extraRemotes = []) {
  const { ast } = extract(source);
  return compile(ast, {
    remotes: [{ path: 'HTML', service: HTML_MANIFEST }, ...extraRemotes],
  });
}

describe('DI spread operator — use ... = HTML', () => {
  it('`(...)` spreads the full manifest — any manifest tag compiles', () => {
    const source = `
      use ... = HTML
      @create = () -> <div><h1>Title</h1><p>body</p><span>x</span></div>
    `;
    expect(() => compileWithHTML(source)).not.toThrow();
  });

  it('tag not in manifest still errors even with spread', () => {
    // Spread only pulls in what the manifest declares; tags the manifest doesn't
    // define remain a compile error.
    const source = `
      use ... = HTML
      @create = () -> <marquee>nope</marquee>
    `;
    expect(() => compileWithHTML(source)).toThrow(/<marquee>.*:marquee.*HTML/);
  });

  it('aliases before `...` rebind specific names; spread supplies the rest', () => {
    // With `div: D`, the template `<div>` should still compile because the tag
    // check uses the remote name of the destructure entry (div), not the local
    // alias (D). This is existing behavior for explicit destructures.
    const source = `
      use div: D, ... = HTML
      @create = () -> <div><p>body</p></div>
    `;
    expect(() => compileWithHTML(source)).not.toThrow();
  });

  it('`name: _` discards before `...` — discarded tag cannot be used', () => {
    // div is consumed by _, so the spread does not supply it, and the tag
    // check should reject `<div>`.
    const source = `
      use div: _, ... = HTML
      @create = () -> <div>nope</div>
    `;
    expect(() => compileWithHTML(source)).toThrow(/<div>.*:div.*HTML/);
  });

  it('`name: _` discards but other tags from spread still work', () => {
    const source = `
      use div: _, ... = HTML
      @create = () -> <p>ok</p>
    `;
    expect(() => compileWithHTML(source)).not.toThrow();
  });

  it('spread without a remote manifest is a compile error', () => {
    // No options.remotes for HTML → the pre-existing interface check catches
    // the missing manifest before spread expansion even runs. Same root cause,
    // same outcome: compile fails naming the dependency.
    const source = `
      use ... = HTML
      @create = () -> <div>x</div>
    `;
    const { ast } = extract(source);
    expect(() => compile(ast, {})).toThrow(/HTML.*has no type|spread.*HTML.*manifest/i);
  });

  it('two spread injections sharing a name is a compile error', () => {
    const OTHER = {
      ':div': {
        public: {
          $new: ['=f', { args: { inner_html: ['=or', 'Text', null] }, re: ['&', ':div'], writes: false }],
        },
        instance: {},
      },
      ':section': {
        public: {
          $new: ['=f',
            {
              args: { inner_html: ['=or', 'Text', null] },
              re: ['&', ':section'],
              writes: false,
            },
          ],
        },
        instance: {},
      },
    };
    const source = `
      use ... = HTML
      use ... = "OTHER"
      @create = () -> <div>x</div>
    `;
    const { ast } = extract(source);
    expect(() => compile(ast, {
      remotes: [
        { path: 'HTML', service: HTML_MANIFEST },
        { path: 'OTHER', service: OTHER },
      ],
    })).toThrow(/collision.*div/i);
  });
});
