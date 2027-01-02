import { compileSource } from '../helpers.js';
import { loadTestPage as loadPage } from '../../src/codegen/browser/harness.js';

import { domDocument as HTML_MANIFEST, documentDocument as DOC_MANIFEST } from '../../src/codegen/browser/runtime.js';

// ═══════════════════════════════════════════════════════════════════════════════
// HTML element — compile-time, service-side, actor-side
//
// HTML is a browser affordance, so all element tests live alongside the
// browser-runtime tests in this file. Three layers, in order:
//
//   1. Compile-time discipline — typed class (`div(...)`) validates
//      attribute types against Element + Aria via the manifest, no browser
//      involved. Drives via compileSource.
//
//   2. Service-side runtime — sending raw Wire `$new` messages directly to
//      `HTML:div` and asserting the runtime mints addresses, increments
//      per-tag counters, and surfaces innerHTML.
//
//   3. Actor-side runtime — a Brevity actor file using `<div>...</div>`
//      XML syntax should emit the right Wire `$new` and forward the
//      element address back to its caller.
//
// The compile-time tests run against the real manifest (domDocument; see
// section 1), one row per attribute of the ~35-attribute Element surface.
// ═══════════════════════════════════════════════════════════════════════════════

// ── Step-list helper for runtime sections (matches expectActorBehavior) ──────

async function expectBehavior(actor, ...steps) {
  let postIndex = 0;
  for (const step of steps) {
    if (step.input && step.output) throw new Error('Cannot include both input and output in the same step.');
    if (step.input) {
      await actor.sendAsync(step.input);
    } else if (step.output) {
      expect(actor.posts[postIndex]).toEqual(step.output);
      postIndex++;
    }
  }
}

// ═══════════════════════════════════════════════════════════════════════════════
// 1. Compile-time discipline — typed class against Element + Aria
//
// `use :div, :Aria = HTML` destructures into local scope and consumes the HTML
// name. Canonical call form is therefore bare: `div(...)` and `Aria(...)`,
// not `HTML.div(...)`.
//
// Manifest fields marked optional — bracketed in its text — are slots callers
// can omit, and the runtime supplies a default (null for unset attributes).
// Source-level actor params declare optionality by a default value.
//
// Tests import domDocument directly — the same document the browser runtime
// registers at startup — so we exercise the real ~35-attribute Element and
// ~50-attribute Aria surface, not a hand-rolled trimmed copy.
// ═══════════════════════════════════════════════════════════════════════════════

const compileWithHTML = (src) =>
  compileSource(src, { remotes: [{ path: 'HTML', service: HTML_MANIFEST }] });

// Some compile tests need `use document` to resolve — the document service
// declares `document` as a Document, whose parent Node is in HTML.
// Both manifests must be registered together for cross-service inheritance
// to walk Node's accessor surface up from the singleton.
const compileWithDocAndHTML = (src) =>
  compileSource(src, { remotes: [
    { path: 'document', service: DOC_MANIFEST },
    { path: 'HTML', service: HTML_MANIFEST },
  ] });

describe('HTML element compile — happy path', () => {
  it('div() with no args (all params nullable)', () => {
    expect(() => compileWithHTML(`
      use HTML::div
      @test. = { d = div() }
    `)).not.toThrow();
  });

  it('div(id: Text) — inherited Text attr', () => {
    expect(() => compileWithHTML(`
      use HTML::div
      @test. = { d = div(id: "header") }
    `)).not.toThrow();
  });

  it('div(hidden: Boolean) — inherited Boolean attr', () => {
    expect(() => compileWithHTML(`
      use HTML::div
      @test. = { d = div(hidden: true) }
    `)).not.toThrow();
  });

  it('div(tabindex: Integer) — inherited Integer attr', () => {
    expect(() => compileWithHTML(`
      use HTML::div
      @test. = { d = div(tabindex: 0) }
    `)).not.toThrow();
  });

  it('div(aria: Aria) — bucketed nested class call', () => {
    expect(() => compileWithHTML(`
      use :div, :Aria = HTML
      @test. = {
        a = Aria(label: "Close")
        d = div(aria: a)
      }
    `)).not.toThrow();
  });

  it('div with multiple inherited attrs at once', () => {
    expect(() => compileWithHTML(`
      use HTML::div
      @test. = { d = div(id: "x", hidden: true, tabindex: 1) }
    `)).not.toThrow();
  });

  it('div(:children) — content via structured children', () => {
    expect(() => compileWithHTML(`
      use HTML::div
      @test. = { d = div(children: ["Hello"]) }
    `)).not.toThrow();
  });

  it('Aria(level: Integer) — own attr on bucketed type', () => {
    expect(() => compileWithHTML(`
      use HTML::Aria
      @test. = { a = Aria(level: 2) }
    `)).not.toThrow();
  });

  it('Aria(valuenow: Decimal) — Decimal attr', () => {
    expect(() => compileWithHTML(`
      use HTML::Aria
      @test. = { a = Aria(valuenow: 0.5) }
    `)).not.toThrow();
  });
});

describe('HTML element compile — type mismatches (sad path)', () => {
  it('div(tabindex: Text) is rejected — expects Integer', () => {
    expect(() => compileWithHTML(`
      use HTML::div
      @test. = { d = div(tabindex: "1") }
    `)).toThrow(/named arg 'tabindex'.*'Text' is not assignable to 'Integer'/);
  });

  it('Aria(level: Text) is rejected — expects Integer', () => {
    expect(() => compileWithHTML(`
      use HTML::Aria
      @test. = { a = Aria(level: "high") }
    `)).toThrow(/named arg 'level'.*'Text' is not assignable to 'Integer'/);
  });

  it('div(aria: Text) is rejected — expects Aria', () => {
    expect(() => compileWithHTML(`
      use HTML::div
      @test. = { d = div(aria: "Close") }
    `)).toThrow(/named arg 'aria'.*'Text' is not assignable to 'HTML::Aria'/);
  });

  it('div(spellcheck: Integer) is rejected — expects Boolean', () => {
    expect(() => compileWithHTML(`
      use HTML::div
      @test. = { d = div(spellcheck: 1) }
    `)).toThrow(/named arg 'spellcheck'.*'Integer' is not assignable to 'Boolean'/);
  });

  it('div(:inner_html ...) is rejected — inner_html is a method, not a class attr', () => {
    expect(() => compileWithHTML(`
      use HTML::div
      @test. = { d = div(inner_html: "Hello") }
    `)).toThrow(/Got named: inner_html/);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// Compile-time happy path — every Element attribute on HTML.div
//
// `div` adds no own params, so it's the cleanest probe for Element's full
// surface. One row per attribute, naming the type the manifest declares.
// Union'd attributes get their own block below; here we cover only the
// single-type slots so each row tests exactly one path through isAssignable.
// ═══════════════════════════════════════════════════════════════════════════════

describe('HTML.div compile — every single-type Element attribute', () => {
  const cases = [
    ['id Text',                 'id: "header"'],
    ['style Text',              'style: "color:red"'],
    ['title Text',              'title: "tooltip"'],
    ['lang Text',               'lang: "en"'],
    ['dir Text',                'dir: "ltr"'],
    ['translate Text',          'translate: "yes"'],
    ['tabindex Integer',        'tabindex: 0'],
    ['accesskey Text',          'accesskey: "k"'],
    ['draggable Boolean',       'draggable: true'],
    ['spellcheck Boolean',      'spellcheck: true'],
    ['inert Boolean',           'inert: true'],
    ['autofocus Boolean',       'autofocus: true'],
    ['autocapitalize Text',     'autocapitalize: "sentences"'],
    ['autocorrect Text',        'autocorrect: "on"'],
    ['inputmode Text',          'inputmode: "text"'],
    ['enterkeyhint Text',       'enterkeyhint: "send"'],
    ['is Text',                 'is: "my-button"'],
    ['nonce Text',              'nonce: "abc"'],
    ['slot Text',               'slot: "main"'],
    ['part Text',               'part: "highlight"'],
    ['exportparts Text',        'exportparts: "a,b"'],
    ['itemid Text',             'itemid: "#x"'],
    ['itemprop Text',           'itemprop: "name"'],
    ['itemref Text',            'itemref: "id1"'],
    ['itemscope Boolean',       'itemscope: true'],
    ['itemtype Text',           'itemtype: "https://schema.org"'],
    ['writingsuggestions Text', 'writingsuggestions: "true"'],
    ['virtualkeyboardpolicy Text', 'virtualkeyboardpolicy: "auto"'],
  ];
  it.each(cases)('div(%s) compiles', (_label, kw) => {
    expect(() => compileWithHTML(`
      use HTML::div
      @test. = { d = div(${kw}) }
    `)).not.toThrow();
  });

  it('div(data: Map[Text, Text]) compiles', () => {
    expect(() => compileWithHTML(`
      use HTML::div
      @test. = { d = div(data: { "role" => "main" }) }
    `)).not.toThrow();
  });

  it('div(data:) of a tuple is refused: it takes a Map', () => {
    expect(() => compileWithHTML(`
      use HTML::div
      @test. = { d = div(data: (role: "main")) }
    `)).toThrow();
  });

  it('div(data:) of a Map of other than Text values is refused', () => {
    expect(() => compileWithHTML(`
      use HTML::div
      @test. = { d = div(data: { "n" => 1 }) }
    `)).toThrow();
  });

  it('div(aria: Aria) compiles', () => {
    expect(() => compileWithHTML(`
      use :div, :Aria = HTML
      @test. = {
        a = Aria(label: "Close")
        d = div(aria: a)
      }
    `)).not.toThrow();
  });

  it('div(children: List[Text]) compiles', () => {
    expect(() => compileWithHTML(`
      use HTML::div
      @test. = { d = div(children: ["Hello"]) }
    `)).not.toThrow();
  });

  it('div with every single-type attribute combined compiles', () => {
    const allKw = cases.map(([, kw]) => kw).join(', ');
    expect(() => compileWithHTML(`
      use HTML::div
      @test. = { d = div(${allKw}) }
    `)).not.toThrow();
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// Compile-time happy path — union overloads on Element attributes
//
// Four Element attributes carry unions where the HTML spec admits more
// than one value shape:
//   :hidden          Boolean | Text          (boolean attr OR "until-found")
//   :class           Text | List[Text]    (single string OR multi-class list)
//   :contenteditable Boolean | Text          (true/false OR "plaintext-only")
//   :popover         Boolean | Text          (boolean attr OR "auto"/"manual")
//
// For each union we exercise both members on the happy path (one literal
// per branch where literal inference covers it; for `List[Text]` we
// bind a typed local because list literals don't infer through to
// isAssignable), plus a sad-path arg whose type belongs to no member.
// ═══════════════════════════════════════════════════════════════════════════════

describe('HTML.div compile — :hidden Boolean | Text', () => {
  it('accepts Boolean (true)', () => {
    expect(() => compileWithHTML(`
      use HTML::div
      @test. = { d = div(hidden: true) }
    `)).not.toThrow();
  });

  it('accepts Text ("until-found")', () => {
    expect(() => compileWithHTML(`
      use HTML::div
      @test. = { d = div(hidden: "until-found") }
    `)).not.toThrow();
  });

  it('rejects Integer (not in union)', () => {
    expect(() => compileWithHTML(`
      use HTML::div
      @test. = { d = div(hidden: 1) }
    `)).toThrow(/named arg 'hidden'.*'Integer' is not assignable to 'Boolean \| Text'/);
  });
});

describe('HTML.div compile — :class Text | List[Text]', () => {
  it('accepts Text (single class)', () => {
    expect(() => compileWithHTML(`
      use HTML::div
      @test. = { d = div(class: "header active") }
    `)).not.toThrow();
  });

  it('accepts List[Text] via typed local', () => {
    expect(() => compileWithHTML(`
      use HTML::div
      @test. = {
        classes List[Text] = ["header", "active"]
        d = div(class: classes)
      }
    `)).not.toThrow();
  });

  it('rejects Integer (not in union)', () => {
    expect(() => compileWithHTML(`
      use HTML::div
      @test. = { d = div(class: 42) }
    `)).toThrow(/named arg 'class'.*'Integer' is not assignable to 'Text \| List\[Text\]'/);
  });

  it('rejects List[Integer] via typed local', () => {
    expect(() => compileWithHTML(`
      use HTML::div
      @test. = {
        nums List[Integer] = [1, 2]
        d = div(class: nums)
      }
    `)).toThrow(/named arg 'class'.*'List\[Integer\]' is not assignable to 'Text \| List\[Text\]'/);
  });
});

describe('HTML.div compile — :contenteditable Boolean | Text', () => {
  it('accepts Boolean (true)', () => {
    expect(() => compileWithHTML(`
      use HTML::div
      @test. = { d = div(contenteditable: true) }
    `)).not.toThrow();
  });

  it('accepts Text ("plaintext-only")', () => {
    expect(() => compileWithHTML(`
      use HTML::div
      @test. = { d = div(contenteditable: "plaintext-only") }
    `)).not.toThrow();
  });

  it('rejects Integer (not in union)', () => {
    expect(() => compileWithHTML(`
      use HTML::div
      @test. = { d = div(contenteditable: 0) }
    `)).toThrow(/named arg 'contenteditable'.*'Integer' is not assignable to 'Boolean \| Text'/);
  });
});

describe('HTML.div compile — :popover Boolean | Text', () => {
  it('accepts Boolean (true)', () => {
    expect(() => compileWithHTML(`
      use HTML::div
      @test. = { d = div(popover: true) }
    `)).not.toThrow();
  });

  it('accepts Text ("auto")', () => {
    expect(() => compileWithHTML(`
      use HTML::div
      @test. = { d = div(popover: "auto") }
    `)).not.toThrow();
  });

  it('rejects Integer (not in union)', () => {
    expect(() => compileWithHTML(`
      use HTML::div
      @test. = { d = div(popover: 0) }
    `)).toThrow(/named arg 'popover'.*'Integer' is not assignable to 'Boolean \| Text'/);
  });
});

describe('HTML element compile — unknown attrs (sad path)', () => {
  it('div(:nope ...) is rejected — :nope is not on Element', () => {
    expect(() => compileWithHTML(`
      use HTML::div
      @test. = { d = div(nope: "x") }
    `)).toThrow(/Got named: nope/);
  });

  it('div(:label ...) is rejected — :label belongs on Aria, not Element', () => {
    expect(() => compileWithHTML(`
      use HTML::div
      @test. = { d = div(label: "Close") }
    `)).toThrow(/Got named: label/);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// Compile-time discipline — void / text / parent split
//
// Element is the abstract base. Tags are classified by content model:
//
//   - Void elements (br, hr, img, input) extend Element directly. They
//     cannot accept :children at all — the slot doesn't exist on Element.
//
//   - TextElement < Element accepts `:children List[Text]` only. The
//     class rejects element references in the list at compile time.
//     `<textarea>` and `<style>` are the manifest tags in this bucket.
//
//   - ParentElement < Element accepts `:children List` (List[Anything]),
//     leaving room for the wire-token mix (texts, address strings) that
//     children carry today. Most tags extend ParentElement.
// ═══════════════════════════════════════════════════════════════════════════════

describe('HTML element compile — void elements reject :children', () => {
  for (const tag of ['br', 'hr', 'img', 'input']) {
    it(`${tag}(:children ...) is rejected — ${tag} is a void element`, () => {
      expect(() => compileWithHTML(`
        use :${tag} = HTML
        @test. = { e = ${tag}(children: ["x"]) }
      `)).toThrow(/Got named: children/);
    });
  }
});

describe('HTML element compile — a TextElement\'s children are one Text', () => {
  it('textarea(children: Text) compiles', () => {
    expect(() => compileWithHTML(`
      use HTML::textarea
      @test. = { t = textarea(children: "initial value") }
    `)).not.toThrow();
  });

  it('textarea(children: Integer) is rejected: its children are a Text', () => {
    expect(() => compileWithHTML(`
      use HTML::textarea
      @test. = {
        n Integer = 1
        t = textarea(children: n)
      }
    `)).toThrow(/named arg 'children'.*'Integer' is not assignable to 'Text'/);
  });
});

describe('HTML element compile — a ParentElement\'s children are nodes (Text or an element)', () => {
  it('div(children: [Text, element]) compiles', () => {
    expect(() => compileWithHTML(`
      use :div, :span = HTML
      @test. = {
        s = <span>x</span>
        d = div(children: ["Hello", s])
      }
    `)).not.toThrow();
  });

  it('div(children: [Integer]) is refused: an Integer is no node', () => {
    expect(() => compileWithHTML(`
      use HTML::div
      @test. = { d = div(children: [1]) }
    `)).toThrow(/named arg 'children': 'List\[Integer\]' is not assignable to 'List\[Text \| HTML::Element\]'/);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// Compile-time discipline — methods on void / parent / text classifications
//
// The validator resolves `b.method!()` against the manifest-declared body of
// b's static type. A void tag inherits Element only, so it carries the
// sibling-affecting mutators (before!, after!, replace_with!, remove!) but
// NOT the children-affecting ones (append_child!, append!, etc.). Calling
// a children mutator on a void tag is a compile-time error.
// ═══════════════════════════════════════════════════════════════════════════════

describe('HTML element compile — children mutators on void tags rejected', () => {
  it('br.append_child!(...) is rejected — void tag has no append_child!', () => {
    expect(() => compileWithHTML(`
      use :br, :div = HTML
      @test. = {
        b = br()
        c = div()
        b.append_child!(child: c)
      }
    `)).toThrow(/'br' has no method 'append_child!'/);
  });

  it('input.append!(...) is rejected — void tag has no append!', () => {
    expect(() => compileWithHTML(`
      use HTML::input
      @test. = {
        i = input()
        i.append!(items: ["x"])
      }
    `)).toThrow(/'input' has no method 'append!'/);
  });

  it('br.remove!() compiles — sibling-affecting mutator IS on Element', () => {
    expect(() => compileWithHTML(`
      use HTML::br
      @test. = {
        b = br()
        b.remove!()
      }
    `)).not.toThrow();
  });

  it('div.bogus_method!() is rejected — method does not exist anywhere', () => {
    expect(() => compileWithHTML(`
      use HTML::div
      @test. = {
        d = div()
        d.bogus_method!()
      }
    `)).toThrow(/'div' has no method 'bogus_method!'/);
  });

  it('div.append_child!(...) compiles — ParentElement supplies the method', () => {
    expect(() => compileWithHTML(`
      use :div, :span = HTML
      @test. = {
        d = div()
        s = span()
        d.append_child!(child: s)
      }
    `)).not.toThrow();
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// Compile-time discipline — unannotated element binds are typed
//
// `el = <div>…</div>` is a `div`, and `b = document.body()` is a `body`, so
// calls on them are checked like calls on an annotated bind. `append!` takes
// one item or a List, as the DOM's `append` does.
// ═══════════════════════════════════════════════════════════════════════════════

describe('HTML element compile — unannotated element binds are typed', () => {
  it('a template bind compiles without an annotation', () => {
    expect(() => compileWithHTML(`
      use HTML::div
      @test = { d = <div>x</div>; d }
    `)).not.toThrow();
  });

  it('a method a template bind lacks is rejected', () => {
    expect(() => compileWithHTML(`
      use HTML::div
      @test. = {
        d = <div>x</div>
        d.apend!("y")
      }
    `)).toThrow(/'div' has no method 'apend!'/);
  });

  it('document.body() appends one element', () => {
    expect(() => compileWithDocAndHTML(`
      use document
      use HTML::div
      @test. = {
        el = <div>x</div>
        body = document.body()
        body.append!(el)
      }
    `)).not.toThrow();
  });

  it('document.body() appends Text, a List, and a child', () => {
    expect(() => compileWithDocAndHTML(`
      use document
      use HTML::div
      @test. = {
        el = <div>x</div>
        body = document.body()
        body.append!("y")
        body.append!([el, "z"])
        body.append_child!(el)
      }
    `)).not.toThrow();
  });

  it('append! with two positional args is rejected', () => {
    expect(() => compileWithDocAndHTML(`
      use document
      use HTML::div
      @test. = {
        el = <div>x</div>
        body = document.body()
        body.append!(el, el)
      }
    `)).toThrow(/'body.append!\(\)' call doesn't match any signature/);
  });

  it('append! of an Integer is rejected', () => {
    expect(() => compileWithDocAndHTML(`
      use document
      use HTML::div
      @test. = {
        body = document.body()
        body.append!(5)
      }
    `)).toThrow(/'Integer' is not assignable to 'HTML::Element'/);
  });

  it('in the constructor block, a method the body element lacks is rejected', () => {
    expect(() => compileWithDocAndHTML(`
      use document
      use HTML::div
      body = document.body()
      body.apend!(<div>x</div>)
    `)).toThrow(/'body' has no method 'apend!'/);
  });

  it('in the constructor block, a document method that does not exist is rejected', () => {
    expect(() => compileWithDocAndHTML(`
      use document
      b = document.bdoy()
    `)).toThrow(/'document' has no function 'bdoy'/);
  });

  it('a TextElement rejects an element child', () => {
    expect(() => compileWithHTML(`
      use :div, :textarea = HTML
      @test. = {
        el = <div>x</div>
        t = <textarea>a</textarea>
        t.append!(el)
      }
    `)).toThrow(/'textarea.append!\(\)' .*expected Text, got div/);
  });
});

describe('HTML element runtime — append! takes one item; body is a full element', () => {
  const html = `<html><head>
    <script type="module" src="/src/codegen/browser/brevity.js"></script>
    <script type="text/brevity" src="/builder.bv"></script>
    </head><body></body></html>`;

  const builderSource = `use document
use :div, :p = HTML
@build. = {
  d = <div></div>
  d.append!(<p>one</p>)
  d.append!("two")
  body = document.body()
  body.append_child!(d)
}
`;

  it('one element and one Text land in the div, and the div lands in body', async () => {
    const page = await loadPage(html, { sources: { '/builder.bv': builderSource } });
    const actor = await page.connectActor('/builder');
    await actor.sendAsync({ id: '1', op: 'build.' });
    const bodyHtml = await page.evaluate(() => document.body.innerHTML);
    expect(bodyHtml).toBe('<div><p>one</p>two</div>');
  });
});

// A file binding typed by its value: an element it holds is sent as the element, not as Text.
describe('HTML element runtime — an element a file binding holds', () => {
  const html = `<html><head>
    <script type="module" src="/src/codegen/browser/brevity.js"></script>
    <script type="text/brevity" src="/held.bv"></script>
    </head><body></body></html>`;

  const heldSource = `use document
use :div = HTML
el = <div id="t">x</div>
body = document.body()
@go! = { body.append!(el) }
`;

  it('a function sends it to the body as the element', async () => {
    const page = await loadPage(html, { sources: { '/held.bv': heldSource } });
    const actor = await page.connectActor('/held');
    await actor.sendAsync({ id: '1', op: 'go!' });
    const bodyHtml = await page.evaluate(() => document.body.innerHTML);
    expect(bodyHtml).toBe('<div id="t">x</div>');
  });
});

// An element a function binds is sent as the element, as a file binding's is: by a loop,
// to a file binding's element or to one the function looked up, made by a template or a constructor.
describe('HTML element runtime — an element a function binds', () => {
  const html = `<html><head>
    <script type="module" src="/src/codegen/browser/brevity.js"></script>
    <script type="text/brevity" src="/bound.bv"></script>
    </head><body></body></html>`;

  const boundSource = `use document
use :ul, :li, :p = HTML
list = <ul id="list"></ul>
body = document.body()
body.append!(list)
fill! = (items List[Text]) -> {
  i *Integer = 0
  repeat while i < List.size(items) {
    t = List.at(items, i) as Text
    card = li(children: [t])
    list.append!(card)
    i <- i + 1
  }
}
fill!(["a", "b"])
@note! = (t Text) -> {
  b = document.body()
  line = p(class: "note", children: [t])
  b.append!(line)
}
`;

  it('a loop in a function the file calls appends each to a file binding\'s element', async () => {
    const page = await loadPage(html, { sources: { '/bound.bv': boundSource } });
    const listHtml = await page.evaluate(() => document.getElementById('list').innerHTML);
    expect(listHtml).toBe('<li>a</li><li>b</li>');
  });

  it('a handler appends a constructed one to the body it looked up', async () => {
    const page = await loadPage(html, { sources: { '/bound.bv': boundSource } });
    const actor = await page.connectActor('/bound');
    await actor.sendAsync({ id: '1', op: { 'note!': 'hi' }, ty: 'Text' });
    const bodyHtml = await page.evaluate(() => document.body.innerHTML);
    expect(bodyHtml).toBe('<ul id="list"><li>a</li><li>b</li></ul><p class="note">hi</p>');
  });
});

// `el.f <- v` sets the element's field, at file level and in a function: `inner_html` as
// markup, `text_content` as text, a value made in the function by its type.
describe('HTML element runtime — setting a field (`el.f <- v`)', () => {
  const html = `<html><head>
    <script type="module" src="/src/codegen/browser/brevity.js"></script>
    <script type="text/brevity" src="/set.bv"></script>
    </head><body></body></html>`;

  const setSource = `use document
use :div, :p = HTML
a = <div id="a"></div>
b = <div id="b"></div>
c = <p id="c"></p>
body = document.body()
body.append!(a)
body.append!(b)
body.append!(c)
a.inner_html <- "<b>file</b>"
@fill! = (t Text) -> {
  b.inner_html <- "<i>#{t}</i>"
  c.text_content <- "<not markup>"
}
`;

  it('at file level, inner_html is set as markup', async () => {
    const page = await loadPage(html, { sources: { '/set.bv': setSource } });
    const a = await page.evaluate(() => document.getElementById('a').innerHTML);
    expect(a).toBe('<b>file</b>');
  });

  it('in a function, inner_html and text_content are set', async () => {
    const page = await loadPage(html, { sources: { '/set.bv': setSource } });
    const actor = await page.connectActor('/set');
    await actor.sendAsync({ id: '1', op: { 'fill!': 'fn' }, ty: 'Text' });
    const [b, c] = await page.evaluate(() => [document.getElementById('b').innerHTML, document.getElementById('c').innerHTML]);
    expect(b).toBe('<i>fn</i>');
    expect(c).toBe('&lt;not markup&gt;');
  });
});

describe('HTML element compile — settable-field discipline (`obj.f <- v`)', () => {
  it('div.inner_html <- "..." compiles — declared on ParentElement', () => {
    expect(() => compileWithHTML(`
      use HTML::div
      @test. = { d = div(); d.inner_html <- "Hi" }
    `)).not.toThrow();
  });

  it('div.text_content <- "..." compiles', () => {
    expect(() => compileWithHTML(`
      use HTML::div
      @test. = { d = div(); d.text_content <- "Hi" }
    `)).not.toThrow();
  });

  it('div.inner_text <- "..." compiles', () => {
    expect(() => compileWithHTML(`
      use HTML::div
      @test. = { d = div(); d.inner_text <- "Hi" }
    `)).not.toThrow();
  });

  it('textarea.inner_html <- "..." compiles — declared on TextElement', () => {
    expect(() => compileWithHTML(`
      use HTML::textarea
      @test. = { t = textarea(); t.inner_html <- "Hi" }
    `)).not.toThrow();
  });

  it('div.inner_html <- 5 rejected — a settable field takes its type', () => {
    expect(() => compileWithHTML(`
      use HTML::div
      @test. = { d = div(); d.inner_html <- 5 }
    `)).toThrow("Cannot set 'd.inner_html *Text' to a value that is Integer");
  });

  it('div.id <- "..." rejected — id is a reader, not declared settable', () => {
    expect(() => compileWithHTML(`
      use HTML::div
      @test. = { d = div(); d.id <- "x" }
    `)).toThrow(/'div' has no settable field 'id'/);
  });

  it('br.inner_html <- "..." rejected — void tag has no children-bearing surface', () => {
    expect(() => compileWithHTML(`
      use HTML::br
      @test. = { b = br(); b.inner_html <- "x" }
    `)).toThrow(/'br' has no settable field 'inner_html'/);
  });

  it('br.inner_html() compiles — every element reads its content', () => {
    expect(() => compileWithHTML(`
      use HTML::br
      @test = { b = br(); return b.inner_html(), b.text_content() }
    `)).not.toThrow();
  });

  it('div.bogus_field <- v rejected — unknown field name', () => {
    expect(() => compileWithHTML(`
      use HTML::div
      @test. = { d = div(); d.bogus_field <- "x" }
    `)).toThrow(/'div' has no settable field 'bogus_field'/);
  });
});

describe('HTML element compile — content + generic-attribute methods', () => {
  it('div.tag_name() compiles — Element-level reader', () => {
    expect(() => compileWithHTML(`
      use HTML::div
      @test. = { d = div(); name = d.tag_name() }
    `)).not.toThrow();
  });

  it('div.outer_html() compiles', () => {
    expect(() => compileWithHTML(`
      use HTML::div
      @test. = { d = div(); h = d.outer_html() }
    `)).not.toThrow();
  });

  it('div.get_attribute("data-x") compiles', () => {
    expect(() => compileWithHTML(`
      use HTML::div
      @test. = { d = div(); v = d.get_attribute("data-x") }
    `)).not.toThrow();
  });

  it('div.set_attribute!("data-x", "1") compiles — every classification', () => {
    expect(() => compileWithHTML(`
      use HTML::div
      @test. = { d = div(); d.set_attribute!("data-x", "1") }
    `)).not.toThrow();
  });

  it('br.set_attribute!("data-x", "1") compiles — Element layer applies to void tags too', () => {
    expect(() => compileWithHTML(`
      use HTML::br
      @test. = { b = br(); b.set_attribute!("data-x", "1") }
    `)).not.toThrow();
  });

  it('div.toggle_attribute!("hidden") compiles', () => {
    expect(() => compileWithHTML(`
      use HTML::div
      @test. = { d = div(); d.toggle_attribute!("hidden") }
    `)).not.toThrow();
  });
});

describe('HTML element compile — Node traversal', () => {
  it('div.parent_element() compiles — Node-level reader inherited via Element', () => {
    expect(() => compileWithHTML(`
      use HTML::div
      @test. = { d = div(); p = d.parent_element() }
    `)).not.toThrow();
  });

  it('div.children() compiles — Element-narrowed traversal', () => {
    expect(() => compileWithHTML(`
      use HTML::div
      @test. = { d = div(); cs = d.children() }
    `)).not.toThrow();
  });

  it('div.first_child() compiles — Node-level returns Node | null', () => {
    expect(() => compileWithHTML(`
      use HTML::div
      @test. = { d = div(); c = d.first_child() }
    `)).not.toThrow();
  });

  it('div.is_connected() compiles', () => {
    expect(() => compileWithHTML(`
      use HTML::div
      @test. = { d = div(); c = d.is_connected() }
    `)).not.toThrow();
  });

  it('div.contains(other: e) compiles — takes Node arg', () => {
    expect(() => compileWithHTML(`
      use :div, :span = HTML
      @test. = { d = div(); s = span(); b = d.contains(other: s) }
    `)).not.toThrow();
  });

  it('br.parent_element() compiles — Node body inherited even on void tags', () => {
    expect(() => compileWithHTML(`
      use HTML::br
      @test. = { b = br(); p = b.parent_element() }
    `)).not.toThrow();
  });

  it('div.bogus_traversal() rejected', () => {
    expect(() => compileWithHTML(`
      use HTML::div
      @test. = { d = div(); d.bogus_traversal() }
    `)).toThrow(/'div' has no method 'bogus_traversal'/);
  });
});

describe('HTML element compile — query methods', () => {
  it('div.query_selector("p") compiles', () => {
    expect(() => compileWithHTML(`
      use HTML::div
      @test. = { d = div(); m = d.query_selector("p") }
    `)).not.toThrow();
  });

  it('div.query_selector_all("p") compiles', () => {
    expect(() => compileWithHTML(`
      use HTML::div
      @test. = { d = div(); ms = d.query_selector_all("p") }
    `)).not.toThrow();
  });

  it('div.closest("section") compiles', () => {
    expect(() => compileWithHTML(`
      use HTML::div
      @test. = { d = div(); m = d.closest("section") }
    `)).not.toThrow();
  });

  it('div.matches(".foo") compiles', () => {
    expect(() => compileWithHTML(`
      use HTML::div
      @test. = { d = div(); b = d.matches(".foo") }
    `)).not.toThrow();
  });

  it('div.get_elements_by_tag_name("li") compiles', () => {
    expect(() => compileWithHTML(`
      use HTML::div
      @test. = { d = div(); ms = d.get_elements_by_tag_name("li") }
    `)).not.toThrow();
  });

  it('div.get_elements_by_class_name("foo") compiles', () => {
    expect(() => compileWithHTML(`
      use HTML::div
      @test. = { d = div(); ms = d.get_elements_by_class_name("foo") }
    `)).not.toThrow();
  });

  it('br.matches("br") compiles — query methods inherited via Element on void tags', () => {
    expect(() => compileWithHTML(`
      use HTML::br
      @test. = { b = br(); m = b.matches("br") }
    `)).not.toThrow();
  });

  it('div.bogus_query() rejected', () => {
    expect(() => compileWithHTML(`
      use HTML::div
      @test. = { d = div(); d.bogus_query("x") }
    `)).toThrow(/'div' has no method 'bogus_query'/);
  });

  it('document.query_selector("p") compiles — Document inherits from Node, declares queries', () => {
    expect(() => compileWithDocAndHTML(`
      use document
      @test. = { m = document.query_selector("p") }
    `)).not.toThrow();
  });

  it('document.parent_node() compiles — inherited from Node via Document', () => {
    expect(() => compileWithDocAndHTML(`
      use document
      @test. = { p = document.parent_node() }
    `)).not.toThrow();
  });
});

describe('HTML element compile — geometry / scroll / focus / cloning', () => {
  it('div.client_width() compiles — Integer reader', () => {
    expect(() => compileWithHTML(`
      use HTML::div
      @test. = { d = div(); w = d.client_width() }
    `)).not.toThrow();
  });

  it('div.bounding_client_rect() compiles — a tuple return, held by its spread', () => {
    expect(() => compileWithHTML(`
      use HTML::div
      @test. = { d = div(); ...r = d.bounding_client_rect() }
    `)).not.toThrow();
  });

  it('div.client_rects() compiles — List[Structures]', () => {
    expect(() => compileWithHTML(`
      use HTML::div
      @test. = { d = div(); rs = d.client_rects() }
    `)).not.toThrow();
  });

  it('div.offset_parent() compiles — Element | null reader', () => {
    expect(() => compileWithHTML(`
      use HTML::div
      @test. = { d = div(); p = d.offset_parent() }
    `)).not.toThrow();
  });

  it('div.scroll_top <- 100 compiles — settable field', () => {
    expect(() => compileWithHTML(`
      use HTML::div
      @test. = { d = div(); d.scroll_top <- 100.0 }
    `)).not.toThrow();
  });

  it('div.scroll_left <- 50 compiles', () => {
    expect(() => compileWithHTML(`
      use HTML::div
      @test. = { d = div(); d.scroll_left <- 50.0 }
    `)).not.toThrow();
  });

  it('div.client_width <- v rejected — read-only', () => {
    expect(() => compileWithHTML(`
      use HTML::div
      @test. = { d = div(); d.client_width <- 100 }
    `)).toThrow(/'div' has no settable field 'client_width'/);
  });

  it('div.scroll_to!(0.0, 100.0) compiles — positional Decimal pair', () => {
    expect(() => compileWithHTML(`
      use HTML::div
      @test. = { d = div(); d.scroll_to!(0.0, 100.0) }
    `)).not.toThrow();
  });

  it('div.scroll_to!(top: 100, behavior: "smooth") compiles — named options form', () => {
    expect(() => compileWithHTML(`
      use HTML::div
      @test. = { d = div(); d.scroll_to!(top: 100.0, behavior: "smooth") }
    `)).not.toThrow();
  });

  it('div.scroll_into_view!() compiles — no-arg overload', () => {
    expect(() => compileWithHTML(`
      use HTML::div
      @test. = { d = div(); d.scroll_into_view!() }
    `)).not.toThrow();
  });

  it('div.focus!() compiles', () => {
    expect(() => compileWithHTML(`
      use HTML::div
      @test. = { d = div(); d.focus!() }
    `)).not.toThrow();
  });

  it('div.focus!(prevent_scroll: true) compiles — named option', () => {
    expect(() => compileWithHTML(`
      use HTML::div
      @test. = { d = div(); d.focus!(prevent_scroll: true) }
    `)).not.toThrow();
  });

  it('div.click!() compiles', () => {
    expect(() => compileWithHTML(`
      use HTML::div
      @test. = { d = div(); d.click!() }
    `)).not.toThrow();
  });

  it('div.clone_node() compiles — Node return inherited', () => {
    expect(() => compileWithHTML(`
      use HTML::div
      @test. = { d = div(); c = d.clone_node() }
    `)).not.toThrow();
  });

  it('div.clone_node(true) compiles — deep flag', () => {
    expect(() => compileWithHTML(`
      use HTML::div
      @test. = { d = div(); c = d.clone_node(true) }
    `)).not.toThrow();
  });

  it('div.is_same_node(other: e) compiles — Boolean return', () => {
    expect(() => compileWithHTML(`
      use HTML::div
      @test. = { a = div(); b = div(); eq = a.is_same_node(other: b) }
    `)).not.toThrow();
  });

  it('div.normalize!() compiles — Node-level mutator', () => {
    expect(() => compileWithHTML(`
      use HTML::div
      @test. = { d = div(); d.normalize!() }
    `)).not.toThrow();
  });

  it('br.client_width() compiles — geometry inherited via Element on void tags', () => {
    expect(() => compileWithHTML(`
      use HTML::br
      @test. = { b = br(); w = b.client_width() }
    `)).not.toThrow();
  });

  it('document.normalize!() compiles', () => {
    expect(() => compileWithDocAndHTML(`
      use document
      @test. = { document.normalize!() }
    `)).not.toThrow();
  });
});

describe('HTML element compile — ClassList + Dataset sub-reps', () => {
  it('div.class_list() compiles — ClassList sub-rep accessor', () => {
    expect(() => compileWithHTML(`
      use HTML::div
      @test. = { d = div(); cl = d.class_list() }
    `)).not.toThrow();
  });

  it('class_list().add!("foo") compiles — single Text token form', () => {
    expect(() => compileWithHTML(`
      use HTML::div
      @test. = { d = div(); d.class_list().add!("foo") }
    `)).not.toThrow();
  });

  it('class_list().toggle!("hi", true) compiles — positional Text + Boolean', () => {
    expect(() => compileWithHTML(`
      use HTML::div
      @test. = { d = div(); b = d.class_list().toggle!("hi", true) }
    `)).not.toThrow();
  });

  it('class_list().replace!(old_token: "a", new_token: "b") compiles — named form', () => {
    expect(() => compileWithHTML(`
      use HTML::div
      @test. = { d = div(); b = d.class_list().replace!(old_token: "a", new_token: "b") }
    `)).not.toThrow();
  });

  it('cl.value <- "a b" compiles — settable value field on a bound ClassList', () => {
    expect(() => compileWithHTML(`
      use HTML::div
      @test. = { d = div(); cl = d.class_list(); cl.value <- "a b" }
    `)).not.toThrow();
  });

  it('div.dataset() compiles — Dataset sub-rep accessor', () => {
    expect(() => compileWithHTML(`
      use HTML::div
      @test. = { d = div(); ds = d.dataset() }
    `)).not.toThrow();
  });

  it('dataset().get("fooBar") compiles', () => {
    expect(() => compileWithHTML(`
      use HTML::div
      @test. = { d = div(); v = d.dataset().get("fooBar") }
    `)).not.toThrow();
  });

  it('dataset().put!(key: "k", value: "v") compiles — named form (put! avoids `set` keyword)', () => {
    expect(() => compileWithHTML(`
      use HTML::div
      @test. = { d = div(); d.dataset().put!(key: "k", value: "v") }
    `)).not.toThrow();
  });

  it('dataset().keys() compiles — List[Text]', () => {
    expect(() => compileWithHTML(`
      use HTML::div
      @test. = { d = div(); ks = d.dataset().keys() }
    `)).not.toThrow();
  });

  it('br.class_list() compiles — sub-reps work on void tags too', () => {
    expect(() => compileWithHTML(`
      use HTML::br
      @test. = { b = br(); cl = b.class_list() }
    `)).not.toThrow();
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// 2. Service-side runtime — raw Wire `$new` to `HTML:tag`
//
// connectActor establishes a com channel to an existing address (like
// "HTML:div") so we can send messages and assert replies.
// ═══════════════════════════════════════════════════════════════════════════════

describe('HTML element runtime — service side', () => {
  const html = `<html><head>
    <script type="module" src="/src/codegen/browser/brevity.js"></script>
    </head><body></body></html>`;

  it('HTML div new creates a <div> and responds with element address', async () => {
    const page = await loadPage(html);
    const dom = await page.connectActor('HTML:div');

    await expectBehavior(dom,
      { input: { id: '1', op: { $new: { children: 'Hello' } }, ty: { children: ['%t', 'List', 'Text'] } } },
      { output: expect.objectContaining({ id: '1', re: '#<HTML:div:1>', 'ty': 'HTML:div', fr: 'HTML' }) },
    );
  });

  it('created element is addressable and has correct content', async () => {
    const page = await loadPage(html);
    const dom = await page.connectActor('HTML:div');

    await expectBehavior(dom,
      { input: { id: '1', op: { $new: { children: 'Hello' } }, ty: { children: ['%t', 'List', 'Text'] } } },
      { output: expect.objectContaining({ re: '#<HTML:div:1>' }) },
    );

    const el = await page.connectActor('HTML:div:1');
    await expectBehavior(el,
      { input: { id: '2', op: 'inner_html' } },
      { output: expect.objectContaining({ re: 'Hello' }) },
    );
  });

  it('counter increments sequentially within a single tag', async () => {
    const page = await loadPage(html);
    const domDiv = await page.connectActor('HTML:div');

    await expectBehavior(domDiv,
      { input: { id: '1', op: { $new: { children: 'First' } }, ty: { children: ['%t', 'List', 'Text'] } } },
      { output: expect.objectContaining({ id: '1', re: '#<HTML:div:1>', 'ty': 'HTML:div' }) },
      { input: { id: '2', op: { $new: { children: 'Second' } }, ty: { children: ['%t', 'List', 'Text'] } } },
      { output: expect.objectContaining({ id: '2', re: '#<HTML:div:2>', 'ty': 'HTML:div' }) },
      { input: { id: '3', op: { $new: { children: 'Third' } }, ty: { children: ['%t', 'List', 'Text'] } } },
      { output: expect.objectContaining({ id: '3', re: '#<HTML:div:3>', 'ty': 'HTML:div' }) },
    );
  });

  it('counters are per-tag — div and p number independently', async () => {
    const page = await loadPage(html);
    const domDiv = await page.connectActor('HTML:div');
    const domP = await page.connectActor('HTML:p');

    // Interleave div/p/div/p so a unified counter would produce
    // /1, /2, /3, /4 — per-tag counters instead produce /1, /1, /2, /2.
    await domDiv.sendAsync({ id: '1', op: { $new: { children: 'd1' } }, ty: { children: ['%t', 'List', 'Text'] } });
    await domP.sendAsync({ id: '2', op: { $new: { children: 'p1' } }, ty: { children: ['%t', 'List', 'Text'] } });
    await domDiv.sendAsync({ id: '3', op: { $new: { children: 'd2' } }, ty: { children: ['%t', 'List', 'Text'] } });
    await domP.sendAsync({ id: '4', op: { $new: { children: 'p2' } }, ty: { children: ['%t', 'List', 'Text'] } });

    expect(domDiv.posts).toEqual([
      expect.objectContaining({ id: '1', re: '#<HTML:div:1>', 'ty': 'HTML:div' }),
      expect.objectContaining({ id: '3', re: '#<HTML:div:2>', 'ty': 'HTML:div' }),
    ]);
    expect(domP.posts).toEqual([
      expect.objectContaining({ id: '2', re: '#<HTML:p:1>', 'ty': 'HTML:p' }),
      expect.objectContaining({ id: '4', re: '#<HTML:p:2>', 'ty': 'HTML:p' }),
    ]);
  });

  // Mint a tagged element AND attach it to <body>, returning the element
  // address (bracketed) and a connected actor handle. Most content/setter
  // tests need DOM-side verification, so they always read after attaching.
  // A payload's tags are given with it (\`ty\`, its fields').
  async function makeAttached(page, tag, payload = {}, ty = {}) {
    const dom = await page.connectActor(`HTML:${tag}`);
    await dom.sendAsync(Object.keys(payload).length > 0 ? { id: 'n', op: { $new: payload }, ty } : { id: 'n', op: '$new' });
    const elementAddr = dom.posts[0].re;
    const docActor = await page.connectActor('document');
    await docActor.sendAsync({ id: 'b', op: 'body' });
    const bodyAddr = docActor.posts[0].re.slice(2, -1);
    const body = await page.connectActor(bodyAddr);
    await body.sendAsync({ id: 'a', op: { 'append!': elementAddr }, ty: '*' });
    const inner = elementAddr.slice(2, -1);
    const el = await page.connectActor(inner);
    return { elementAddr, inner, el };
  }

  // An op with args and no tags is malformed, as a compiled actor takes it
  // (notes/untyped-messages-are-suspect-2026-11-27.md): an element's args are read by their ty alone.
  it('an op with args and no ty is refused, at the tag and at an element', async () => {
    const page = await loadPage(html);
    const dom = await page.connectActor('HTML:div');
    await expectBehavior(dom,
      { input: { id: 'n', op: { $new: { children: ['x'] } } } },
      { output: expect.objectContaining({ id: 'n', ex: { $new: 'schema_required' } }) },
    );
    const { el } = await makeAttached(page, 'div');
    await expectBehavior(el,
      { input: { id: 'g', op: { get_attribute: 'data-x' } } },
      { output: expect.objectContaining({ id: 'g', ex: { get_attribute: 'schema_required' } }) },
    );
  });

  it('node-identity readers (tag_name, node_name, node_type, local_name)', async () => {
    const page = await loadPage(html);
    const { el } = await makeAttached(page, 'div');
    await expectBehavior(el,
      { input: { id: 't', op: 'tag_name' } },
      { output: expect.objectContaining({ re: 'DIV' }) },
      { input: { id: 'n', op: 'node_name' } },
      { output: expect.objectContaining({ re: 'DIV' }) },
      { input: { id: 'l', op: 'local_name' } },
      { output: expect.objectContaining({ re: 'div' }) },
      { input: { id: 'k', op: 'node_type' } },
      { output: expect.objectContaining({ re: 1 }) },
    );
  });

  it('outer_html() reads the element\'s serialized form', async () => {
    const page = await loadPage(html);
    const { el } = await makeAttached(page, 'div', { id: 'wrap', children: 'hi' }, { id: 'Text', children: ['%t', 'List', 'Text'] });
    await expectBehavior(el,
      { input: { id: 'oh', op: 'outer_html' } },
      { output: expect.objectContaining({ re: '<div id="wrap">hi</div>' }) },
    );
  });

  it('get_attribute / has_attribute / has_attributes round-trip via direct DOM set', async () => {
    const page = await loadPage(html);
    const { el } = await makeAttached(page, 'div');
    await page.evaluate(() => document.querySelector('div').setAttribute('data-x', 'one'));
    await expectBehavior(el,
      { input: { id: 'g',  op: { get_attribute: 'data-x' }, ty: 'Text' } },
      { output: expect.objectContaining({ re: 'one' }) },
      { input: { id: 'gn', op: { get_attribute: 'data-missing' }, ty: 'Text' } },
      { output: expect.objectContaining({ re: null }) },
      { input: { id: 'h',  op: { has_attribute: 'data-x' }, ty: 'Text' } },
      { output: expect.objectContaining({ re: true }) },
      { input: { id: 'hm', op: { has_attribute: 'data-missing' }, ty: 'Text' } },
      { output: expect.objectContaining({ re: false }) },
      { input: { id: 'ha', op: 'has_attributes' } },
      { output: expect.objectContaining({ re: true }) },
    );
  });

  it('get_attribute_names() returns the attribute list', async () => {
    const page = await loadPage(html);
    const { el } = await makeAttached(page, 'div', { id: 'one', class: 'two' }, { id: 'Text', class: 'Text' });
    await expectBehavior(el,
      { input: { id: 'gn', op: 'get_attribute_names' } },
      { output: expect.objectContaining({ re: expect.arrayContaining(['id', 'class']) }) },
    );
  });

  it('set_attribute! lands an attribute and replies self', async () => {
    const page = await loadPage(html);
    const { el } = await makeAttached(page, 'div');
    await expectBehavior(el,
      { input: { id: 's', op: { 'set_attribute!': ['data-x', 'one'] }, ty: ['Text', 'Text'] } },
      { output: expect.objectContaining({ re: expect.stringMatching(/^#<HTML:div:[0-9]+>$/), 'ty': 'HTML:div' }) },
    );
    const value = await page.evaluate(() => document.querySelector('div').getAttribute('data-x'));
    expect(value).toBe('one');
  });

  it('remove_attribute! drops the attribute', async () => {
    const page = await loadPage(html);
    const { el } = await makeAttached(page, 'div', { id: 'wrap' }, { id: 'Text' });
    await el.sendAsync({ id: 'r', op: { 'remove_attribute!': 'id' }, ty: 'Text' });
    expect(el.posts[0]).toEqual(expect.objectContaining({ re: expect.stringMatching(/^#<(HTML:|document).*>$/) }));
    const has = await page.evaluate(() => document.querySelector('div').hasAttribute('id'));
    expect(has).toBe(false);
  });

  it('toggle_attribute! flips presence; (name, force) form pins it', async () => {
    const page = await loadPage(html);
    const { el } = await makeAttached(page, 'div');
    await el.sendAsync({ id: 't1', op: { 'toggle_attribute!': 'hidden' }, ty: 'Text' });
    let has = await page.evaluate(() => document.querySelector('div').hasAttribute('hidden'));
    expect(has).toBe(true);
    await el.sendAsync({ id: 't2', op: { 'toggle_attribute!': ['hidden', false] }, ty: ['Text', 'Boolean'] });
    has = await page.evaluate(() => document.querySelector('div').hasAttribute('hidden'));
    expect(has).toBe(false);
  });

  it('set inner_html via `<-` wire form updates the DOM and replies self', async () => {
    const page = await loadPage(html);
    const { inner } = await makeAttached(page, 'div');

    const inbox = [];
    await page.register('__t_set_inner', m => inbox.push(m));
    await page.send({
      id: 's', op: { $set: '<b>hi</b>' }, ty: 'Text',
      to: `${inner}:inner_html`, fr: '__t_set_inner',
    });
    // Two ticks for round-trip + dispatch.
    await page.evaluate(() => new Promise(r => setTimeout(r, 0)));
    await page.evaluate(() => new Promise(r => setTimeout(r, 0)));
    const html_ = await page.evaluate(() => document.querySelector('div').innerHTML);
    expect(html_).toBe('<b>hi</b>');
    expect(inbox[0]).toEqual(expect.objectContaining({ re: expect.stringMatching(/^#<(HTML:|document).*>$/) }));
  });

  it('set text_content via `<-` writes textContent (escapes HTML)', async () => {
    const page = await loadPage(html);
    const { inner } = await makeAttached(page, 'div');

    const inbox = [];
    await page.register('__t_set_tc', m => inbox.push(m));
    await page.send({
      id: 's', op: { $set: '<b>raw</b>' }, ty: 'Text',
      to: `${inner}:text_content`, fr: '__t_set_tc',
    });
    await page.evaluate(() => new Promise(r => setTimeout(r, 0)));
    await page.evaluate(() => new Promise(r => setTimeout(r, 0)));
    const html_ = await page.evaluate(() => document.querySelector('div').innerHTML);
    expect(html_).toBe('&lt;b&gt;raw&lt;/b&gt;');
    expect(inbox[0]).toEqual(expect.objectContaining({ re: expect.stringMatching(/^#<(HTML:|document).*>$/) }));
  });

  it('set on a void tag\'s content field is silently ignored (no DOM write, no reply)', async () => {
    const page = await loadPage(html);
    const { inner } = await makeAttached(page, 'br');

    const inbox = [];
    await page.register('__t_set_void', m => inbox.push(m));
    await page.send({
      id: 's', op: { $set: 'ignored' }, ty: 'Text',
      to: `${inner}:inner_html`, fr: '__t_set_void',
    });
    await page.evaluate(() => new Promise(r => setTimeout(r, 0)));
    await page.evaluate(() => new Promise(r => setTimeout(r, 0)));
    expect(inbox).toEqual([]);
  });

  describe('Node traversal accessors', () => {
    it('parent_element returns the body — same addr as document.body() (identity preserved)', async () => {
      const page = await loadPage(html);
      const { el } = await makeAttached(page, 'div');
      const docActor = await page.connectActor('document');
      await docActor.sendAsync({ id: 'b', op: 'body' });
      const bodyToken = docActor.posts[0].re;
      await el.sendAsync({ id: 'p', op: 'parent_element' });
      expect(el.posts[0].re).toBe(bodyToken);
    });

    it('parent_element returns null when detached', async () => {
      const page = await loadPage(html);
      const dom = await page.connectActor('HTML:div');
      await dom.sendAsync({ id: '1', op: '$new' });
      const inner = dom.posts[0].re.slice(2, -1);
      const el = await page.connectActor(inner);
      await el.sendAsync({ id: 'p', op: 'parent_element' });
      expect(el.posts[0]).toEqual(expect.objectContaining({ re: null }));
    });

    it('children returns an array of element wire tokens (skips text nodes)', async () => {
      const page = await loadPage(html);
      // div with two element children and a text node interleaved.
      const { el } = await makeAttached(page, 'div');
      const sp = await page.connectActor('HTML:span');
      await sp.sendAsync({ id: 'a', op: '$new' });
      await sp.sendAsync({ id: 'b', op: '$new' });
      const span1Addr = sp.posts[0].re;
      const span2Addr = sp.posts[1].re;
      await el.sendAsync({ id: 'app', op: { 'append!': [span1Addr, ' middle ', span2Addr] }, ty: ['%t', 'List', ['*', 'Text', '*']] });
      await el.sendAsync({ id: 'c', op: 'children' });
      const last = el.posts[el.posts.length - 1];
      expect(last.re).toEqual([span1Addr, span2Addr]);
    });

    it('child_nodes includes text-node tokens; text nodes get @text/N addresses', async () => {
      const page = await loadPage(html);
      const { el } = await makeAttached(page, 'div', { children: 'just text' }, { children: ['%t', 'List', 'Text'] });
      await el.sendAsync({ id: 'cn', op: 'child_nodes' });
      // A List of one is that node, its tag saying it's a List.
      expect(el.posts[0].ty).toEqual(['%t', 'List', '*']);
      expect(el.posts[0].re).toMatch(/^#<HTML:text:\d+>$/);
    });

    it('first_element_child / last_element_child / sibling pointers preserve identity', async () => {
      const page = await loadPage(html);
      const { el } = await makeAttached(page, 'div');
      const sp = await page.connectActor('HTML:span');
      await sp.sendAsync({ id: 'a', op: '$new' });
      await sp.sendAsync({ id: 'b', op: '$new' });
      const span1Addr = sp.posts[0].re;
      const span2Addr = sp.posts[1].re;
      await el.sendAsync({ id: 'app', op: { 'append!': [span1Addr, span2Addr] }, ty: ['%t', 'List', ['*', '*']] });

      await el.sendAsync({ id: 'fec', op: 'first_element_child' });
      expect(el.posts[el.posts.length - 1].re).toBe(span1Addr);
      await el.sendAsync({ id: 'lec', op: 'last_element_child' });
      expect(el.posts[el.posts.length - 1].re).toBe(span2Addr);

      const span1 = await page.connectActor(span1Addr.slice(2, -1));
      await span1.sendAsync({ id: 'nes', op: 'next_element_sibling' });
      expect(span1.posts[0].re).toBe(span2Addr);
      await span1.sendAsync({ id: 'pes', op: 'previous_element_sibling' });
      expect(span1.posts[1]).toEqual(expect.objectContaining({ re: null }));
    });

    it('child_element_count returns Integer (BigInt → Number boundary)', async () => {
      const page = await loadPage(html);
      const { el } = await makeAttached(page, 'div');
      const sp = await page.connectActor('HTML:span');
      await sp.sendAsync({ id: 'a', op: '$new' });
      await sp.sendAsync({ id: 'b', op: '$new' });
      const span1Addr = sp.posts[0].re;
      const span2Addr = sp.posts[1].re;
      await el.sendAsync({ id: 'app', op: { 'append!': [span1Addr, span2Addr] }, ty: ['%t', 'List', ['*', '*']] });
      await el.sendAsync({ id: 'cec', op: 'child_element_count' });
      expect(el.posts[el.posts.length - 1].re).toBe(2);
    });

    it('is_connected reflects DOM attachment state', async () => {
      const page = await loadPage(html);
      const { el } = await makeAttached(page, 'div');
      await el.sendAsync({ id: 'c', op: 'is_connected' });
      expect(el.posts[0]).toEqual(expect.objectContaining({ re: true }));

      const dom = await page.connectActor('HTML:p');
      await dom.sendAsync({ id: 'n', op: '$new' });
      const detachedAddr = dom.posts[0].re.slice(2, -1);
      const detached = await page.connectActor(detachedAddr);
      await detached.sendAsync({ id: 'c', op: 'is_connected' });
      expect(detached.posts[0]).toEqual(expect.objectContaining({ re: false }));
    });

    it('owner_document returns the document singleton address', async () => {
      const page = await loadPage(html);
      const { el } = await makeAttached(page, 'div');
      await el.sendAsync({ id: 'od', op: 'owner_document' });
      expect(el.posts[0]).toEqual(expect.objectContaining({ re: '#<document>' }));
    });

    it('contains(other) returns true for descendants, false otherwise', async () => {
      const page = await loadPage(html);
      const { el } = await makeAttached(page, 'div');
      const sp = await page.connectActor('HTML:span');
      await sp.sendAsync({ id: 'a', op: '$new' });
      await sp.sendAsync({ id: 'b', op: '$new' });
      const spanAddr = sp.posts[0].re;
      const otherAddr = sp.posts[1].re;
      await el.sendAsync({ id: 'app', op: { 'append_child!': { child: spanAddr } }, ty: { child: '*' } });
      await el.sendAsync({ id: 'c', op: { contains: { other: spanAddr } }, ty: { other: '*' } });
      expect(el.posts[el.posts.length - 1]).toEqual(expect.objectContaining({ re: true }));
      await el.sendAsync({ id: 'c2', op: { contains: { other: otherAddr } }, ty: { other: '*' } });
      expect(el.posts[el.posts.length - 1]).toEqual(expect.objectContaining({ re: false }));
    });

    it('identity preservation: parent_element of two siblings returns the same parent address', async () => {
      const page = await loadPage(html);
      const { inner: divAddr, el } = await makeAttached(page, 'div');
      const sp = await page.connectActor('HTML:span');
      await sp.sendAsync({ id: 'a', op: '$new' });
      await sp.sendAsync({ id: 'b', op: '$new' });
      const span1Addr = sp.posts[0].re;
      const span2Addr = sp.posts[1].re;
      await el.sendAsync({ id: 'app', op: { 'append!': [span1Addr, span2Addr] }, ty: ['%t', 'List', ['*', '*']] });

      const span1 = await page.connectActor(span1Addr.slice(2, -1));
      await span1.sendAsync({ id: 'p', op: 'parent_element' });
      const span2 = await page.connectActor(span2Addr.slice(2, -1));
      await span2.sendAsync({ id: 'p', op: 'parent_element' });
      expect(span1.posts[0].re).toBe(span2.posts[0].re);
      expect(span1.posts[0].re).toBe('#<' + divAddr + '>');
    });

    it('on-demand minting: an element inserted via insert_adjacent_html surfaces under its tag', async () => {
      const page = await loadPage(html);
      const { el } = await makeAttached(page, 'div');
      await el.sendAsync({
        id: 'h', op: { 'insert_adjacent_html!': { position: 'beforeend', html: '<em>x</em>' } },
        ty: { position: 'Text', html: 'Text' },
      });
      await el.sendAsync({ id: 'fec', op: 'first_element_child' });
      const reply = el.posts[el.posts.length - 1].re;
      expect(typeof reply).toBe('string');
      expect(reply).toMatch(/^#<HTML:em:\d+>$/);
    });

    it('text-node actor exposes Node accessors (node_type=3, node_value reads text)', async () => {
      const page = await loadPage(html);
      const { el } = await makeAttached(page, 'div', { children: 'hello world' }, { children: ['%t', 'List', 'Text'] });
      await el.sendAsync({ id: 'fc', op: 'first_child' });
      const textAddr = el.posts[0].re;
      expect(textAddr).toMatch(/^#<HTML:text:\d+>$/);
      const textActor = await page.connectActor(textAddr.slice(2, -1));
      await textActor.sendAsync({ id: 'nt', op: 'node_type' });
      expect(textActor.posts[0]).toEqual(expect.objectContaining({ re: 3 }));
      await textActor.sendAsync({ id: 'nv', op: 'node_value' });
      expect(textActor.posts[1]).toEqual(expect.objectContaining({ re: 'hello world' }));
      await textActor.sendAsync({ id: 'nn', op: 'node_name' });
      expect(textActor.posts[2]).toEqual(expect.objectContaining({ re: '#text' }));
    });

    it('node_value on an Element returns null (DOM spec)', async () => {
      const page = await loadPage(html);
      const { el } = await makeAttached(page, 'div');
      await el.sendAsync({ id: 'nv', op: 'node_value' });
      expect(el.posts[0]).toEqual(expect.objectContaining({ re: null }));
    });

    it('parent_node mirrors parent_element for normal elements, but reaches document above <html>', async () => {
      const page = await loadPage(html);
      const { el } = await makeAttached(page, 'div');
      // Body's parent_node is <html>; parent_element is also <html>.
      const docActor = await page.connectActor('document');
      await docActor.sendAsync({ id: 'b', op: 'body' });
      const bodyAddr = docActor.posts[0].re.slice(2, -1);
      const body = await page.connectActor(bodyAddr);
      await body.sendAsync({ id: 'pn', op: 'parent_node' });
      const bodyParent = body.posts[0].re;
      expect(bodyParent).toMatch(/^#<HTML:html:\d+>$/);

      // <html>.parent_node === document (Node form) but parent_element === null.
      const htmlActor = await page.connectActor(bodyParent.slice(2, -1));
      await htmlActor.sendAsync({ id: 'pn', op: 'parent_node' });
      expect(htmlActor.posts[0]).toEqual(expect.objectContaining({ re: '#<document>' }));
      await htmlActor.sendAsync({ id: 'pe', op: 'parent_element' });
      expect(htmlActor.posts[1]).toEqual(expect.objectContaining({ re: null }));

      // div's parent_node === parent_element (both are <body>).
      await el.sendAsync({ id: 'pn', op: 'parent_node' });
      await el.sendAsync({ id: 'pe', op: 'parent_element' });
      expect(el.posts[0].re).toBe(el.posts[1].re);
    });

    it('last_child returns the last child Node (text or element)', async () => {
      const page = await loadPage(html);
      const { el } = await makeAttached(page, 'div');
      const sp = await page.connectActor('HTML:span');
      await sp.sendAsync({ id: 'a', op: '$new' });
      const spanAddr = sp.posts[0].re;
      // Children: [<span>, ' tail']. last_child is the trailing text node.
      await el.sendAsync({ id: 'app', op: { 'append!': [spanAddr, ' tail'] }, ty: ['%t', 'List', ['*', 'Text']] });
      await el.sendAsync({ id: 'lc', op: 'last_child' });
      expect(el.posts[el.posts.length - 1].re).toMatch(/^#<HTML:text:\d+>$/);

      // Now flip: text first, span last.
      const { el: el2 } = await makeAttached(page, 'div');
      await sp.sendAsync({ id: 'b', op: '$new' });
      const span2Addr = sp.posts[1].re;
      await el2.sendAsync({ id: 'app', op: { 'append!': ['head ', span2Addr] }, ty: ['%t', 'List', ['Text', '*']] });
      await el2.sendAsync({ id: 'lc', op: 'last_child' });
      expect(el2.posts[el2.posts.length - 1].re).toBe(span2Addr);
    });

    it('next_sibling / previous_sibling cross text↔element boundaries', async () => {
      const page = await loadPage(html);
      const { el } = await makeAttached(page, 'div');
      const sp = await page.connectActor('HTML:span');
      await sp.sendAsync({ id: 'a', op: '$new' });
      const spanAddr = sp.posts[0].re;
      // Layout: ['head ', <span>, ' tail']
      await el.sendAsync({ id: 'app', op: { 'append!': ['head ', spanAddr, ' tail'] }, ty: ['%t', 'List', ['Text', '*', 'Text']] });

      const span = await page.connectActor(spanAddr.slice(2, -1));
      await span.sendAsync({ id: 'ps', op: 'previous_sibling' });
      const prev = span.posts[0].re;
      expect(prev).toMatch(/^#<HTML:text:\d+>$/);
      await span.sendAsync({ id: 'ns', op: 'next_sibling' });
      const next = span.posts[1].re;
      expect(next).toMatch(/^#<HTML:text:\d+>$/);
      expect(prev).not.toBe(next);

      // The text node before the span has next_sibling === span.
      const prevText = await page.connectActor(prev.slice(2, -1));
      await prevText.sendAsync({ id: 'ns', op: 'next_sibling' });
      expect(prevText.posts[0].re).toBe(spanAddr);
    });

    it('get_root_node returns document when attached, the topmost ancestor when detached', async () => {
      const page = await loadPage(html);
      const { el } = await makeAttached(page, 'div');
      await el.sendAsync({ id: 'gr', op: 'get_root_node' });
      expect(el.posts[0]).toEqual(expect.objectContaining({ re: '#<document>' }));

      // Detached subtree: build outer > inner, never attach to body. Root
      // should be the outer div (not document).
      const outerDom = await page.connectActor('HTML:section');
      await outerDom.sendAsync({ id: 'o', op: '$new' });
      const outerAddr = outerDom.posts[0].re;
      const innerDom = await page.connectActor('HTML:article');
      await innerDom.sendAsync({ id: 'i', op: '$new' });
      const innerAddr = innerDom.posts[0].re;
      const outer = await page.connectActor(outerAddr.slice(2, -1));
      await outer.sendAsync({ id: 'app', op: { 'append_child!': { child: innerAddr } }, ty: { child: '*' } });

      const inner = await page.connectActor(innerAddr.slice(2, -1));
      await inner.sendAsync({ id: 'gr', op: 'get_root_node' });
      expect(inner.posts[0]).toEqual(expect.objectContaining({ re: outerAddr }));
    });

    it('compare_document_position reports FOLLOWING / PRECEDING / CONTAINS / CONTAINED_BY', async () => {
      const page = await loadPage(html);
      const { el } = await makeAttached(page, 'div');
      const sp = await page.connectActor('HTML:span');
      await sp.sendAsync({ id: 'a', op: '$new' });
      await sp.sendAsync({ id: 'b', op: '$new' });
      const span1Addr = sp.posts[0].re;
      const span2Addr = sp.posts[1].re;
      await el.sendAsync({ id: 'app', op: { 'append!': [span1Addr, span2Addr] }, ty: ['%t', 'List', ['*', '*']] });

      // span1 vs span2 → span2 is FOLLOWING (4). span1 vs span1's parent → CONTAINS+PRECEDING (10).
      const span1 = await page.connectActor(span1Addr.slice(2, -1));
      await span1.sendAsync({ id: 'cp', op: { compare_document_position: { other: span2Addr } }, ty: { other: '*' } });
      const sib = span1.posts[0].re;
      expect(sib & 4).toBe(4);   // DOCUMENT_POSITION_FOLLOWING
      expect(sib & 16).toBe(0);  // not CONTAINED_BY

      // div.compareDocumentPosition(span1) → span1 is FOLLOWING + CONTAINED_BY (4|16=20).
      await el.sendAsync({ id: 'cp', op: { compare_document_position: { other: span1Addr } }, ty: { other: '*' } });
      const containment = el.posts[el.posts.length - 1].re;
      expect(containment & 4).toBe(4);
      expect(containment & 16).toBe(16);
    });

    it('child_nodes / children return empty arrays on a leaf element', async () => {
      const page = await loadPage(html);
      const { el } = await makeAttached(page, 'div');
      await el.sendAsync({ id: 'cn', op: 'child_nodes' });
      expect(el.posts[0]).toEqual(expect.objectContaining({ re: [] }));
      await el.sendAsync({ id: 'c', op: 'children' });
      expect(el.posts[1]).toEqual(expect.objectContaining({ re: [] }));
      await el.sendAsync({ id: 'cec', op: 'child_element_count' });
      expect(el.posts[2]).toEqual(expect.objectContaining({ re: 0 }));
      await el.sendAsync({ id: 'fc', op: 'first_child' });
      expect(el.posts[3]).toEqual(expect.objectContaining({ re: null }));
      await el.sendAsync({ id: 'lc', op: 'last_child' });
      expect(el.posts[4]).toEqual(expect.objectContaining({ re: null }));
    });

    it('text-node identity preserved: querying first_child twice returns the same @text/N address', async () => {
      const page = await loadPage(html);
      const { el } = await makeAttached(page, 'div', { children: 'hi' }, { children: ['%t', 'List', 'Text'] });
      await el.sendAsync({ id: 'fc1', op: 'first_child' });
      await el.sendAsync({ id: 'fc2', op: 'first_child' });
      expect(el.posts[0].re).toBe(el.posts[1].re);
      expect(el.posts[0].re).toMatch(/^#<HTML:text:\d+>$/);
    });

    it('comment-node round-trip: insert via insertAdjacentHTML, surface via child_nodes', async () => {
      const page = await loadPage(html);
      const { el } = await makeAttached(page, 'div');
      await page.evaluate(() => {
        const d = document.querySelector('div');
        d.appendChild(document.createComment('a comment'));
      });
      await el.sendAsync({ id: 'cn', op: 'child_nodes' });
      // A List of one is that node.
      const node = el.posts[0].re;
      expect(el.posts[0].ty).toEqual(['%t', 'List', '*']);
      expect(node).toMatch(/^#<HTML:comment:\d+>$/);

      const commentActor = await page.connectActor(node.slice(2, -1));
      await commentActor.sendAsync({ id: 'nt', op: 'node_type' });
      expect(commentActor.posts[0]).toEqual(expect.objectContaining({ re: 8 }));
      await commentActor.sendAsync({ id: 'nv', op: 'node_value' });
      expect(commentActor.posts[1]).toEqual(expect.objectContaining({ re: 'a comment' }));
      await commentActor.sendAsync({ id: 'nn', op: 'node_name' });
      expect(commentActor.posts[2]).toEqual(expect.objectContaining({ re: '#comment' }));
      // Comment also participates in traversal — its parent is the div.
      const divAddr = await el.sendAsync({ id: 'noop', op: 'is_connected' }).then(() => null);
      expect(divAddr).toBeNull();  // pacify lint; the meaningful check is below
      await commentActor.sendAsync({ id: 'pe', op: 'parent_element' });
      expect(commentActor.posts[3].re).toMatch(/^#<HTML:div:\d+>$/);
    });

    it('contains is reflexive (a node contains itself)', async () => {
      const page = await loadPage(html);
      const { el, elementAddr } = await makeAttached(page, 'div');
      await el.sendAsync({ id: 'c', op: { contains: { other: elementAddr } }, ty: { other: '*' } });
      expect(el.posts[0]).toEqual(expect.objectContaining({ re: true }));
    });

    it('text-node Node accessors: parent_element + previous_sibling', async () => {
      const page = await loadPage(html);
      const { el, elementAddr } = await makeAttached(page, 'div');
      const sp = await page.connectActor('HTML:span');
      await sp.sendAsync({ id: 'a', op: '$new' });
      const spanAddr = sp.posts[0].re;
      // Children: [<span>, ' tail'] — text node sits AFTER the span.
      await el.sendAsync({ id: 'app', op: { 'append!': [spanAddr, ' tail'] }, ty: ['%t', 'List', ['*', 'Text']] });
      await el.sendAsync({ id: 'lc', op: 'last_child' });
      const textAddr = el.posts[el.posts.length - 1].re;
      const textActor = await page.connectActor(textAddr.slice(2, -1));
      await textActor.sendAsync({ id: 'pe', op: 'parent_element' });
      expect(textActor.posts[0].re).toBe(elementAddr);
      await textActor.sendAsync({ id: 'ps', op: 'previous_sibling' });
      expect(textActor.posts[1].re).toBe(spanAddr);
      await textActor.sendAsync({ id: 'ns', op: 'next_sibling' });
      expect(textActor.posts[2]).toEqual(expect.objectContaining({ re: null }));
    });
  });

  describe('Bare-set on text + comment nodes (`node <- "value"`)', () => {
    // Wire form: `{op: { $set: v }, to: '<node-addr>'}`, bare, with no field
    // selector in `to`. route() delivers it to the node with `to: undefined`;
    // the dispatcher recognizes that as the object-level
    // form and writes nodeValue. Distinct from element field-set, which
    // carries `to: ':<field>'`.

    it('text node accepts bare set; nodeValue updates and reply self', async () => {
      const page = await loadPage(html);
      // Mint a div with a text child via insertAdjacentHTML so the text
      // node enters the tree without a Wire addr — addrForNode mints one
      // on first traversal lookup.
      const dom = await page.connectActor('HTML:div');
      await dom.sendAsync({ id: 'n', op: '$new' });
      const elementAddr = dom.posts[0].re;
      const docActor = await page.connectActor('document');
      await docActor.sendAsync({ id: 'b', op: 'body' });
      const bodyAddr = docActor.posts[0].re.slice(2, -1);
      const body = await page.connectActor(bodyAddr);
      await body.sendAsync({ id: 'a', op: { 'append!': elementAddr }, ty: '*' });
      const el = await page.connectActor(elementAddr.slice(2, -1));
      await el.sendAsync({ id: 'iah', op: { 'insert_adjacent_html!': { position: 'beforeend', html: 'original' } }, ty: { position: 'Text', html: 'Text' } });
      await el.sendAsync({ id: 'fc', op: 'first_child' });
      const textAddr = el.posts[el.posts.length - 1].re;
      const textInner = textAddr.slice(2, -1);

      // Send bare-set targeting the text node itself.
      const inbox = [];
      await page.register('__t_node_set', m => inbox.push(m));
      await page.send({
        id: 's', op: { $set: 'updated' }, ty: 'Text',
        to: textInner, fr: '__t_node_set',
      });
      await page.evaluate(() => new Promise(r => setTimeout(r, 0)));
      await page.evaluate(() => new Promise(r => setTimeout(r, 0)));
      expect(inbox[0]).toEqual(expect.objectContaining({ id: 's', re: expect.stringMatching(/^#<(HTML:|document).*>$/) }));

      // Verify the DOM took the write.
      const live = await page.evaluate(() => document.querySelector('div').firstChild.nodeValue);
      expect(live).toBe('updated');

      // And node_value() reads back the new value.
      const text = await page.connectActor(textInner);
      await text.sendAsync({ id: 'r', op: 'node_value' });
      expect(text.posts[0]).toEqual(expect.objectContaining({ re: 'updated' }));
    });

    it('comment node accepts bare set the same way', async () => {
      const page = await loadPage(html);
      const dom = await page.connectActor('HTML:div');
      await dom.sendAsync({ id: 'n', op: '$new' });
      const elementAddr = dom.posts[0].re;
      const docActor = await page.connectActor('document');
      await docActor.sendAsync({ id: 'b', op: 'body' });
      const bodyAddr = docActor.posts[0].re.slice(2, -1);
      const body = await page.connectActor(bodyAddr);
      await body.sendAsync({ id: 'a', op: { 'append!': elementAddr }, ty: '*' });
      // Plant a comment node directly via DOM.
      await page.evaluate(() => {
        const d = document.querySelector('div');
        d.appendChild(document.createComment('before'));
      });
      const el = await page.connectActor(elementAddr.slice(2, -1));
      await el.sendAsync({ id: 'fc', op: 'first_child' });
      const commentAddr = el.posts[el.posts.length - 1].re;

      const inbox = [];
      await page.register('__t_comm_set', m => inbox.push(m));
      await page.send({
        id: 's', op: { $set: 'after' }, ty: 'Text',
        to: commentAddr.slice(2, -1), fr: '__t_comm_set',
      });
      await page.evaluate(() => new Promise(r => setTimeout(r, 0)));
      await page.evaluate(() => new Promise(r => setTimeout(r, 0)));
      expect(inbox[0]).toEqual(expect.objectContaining({ re: expect.stringMatching(/^#<(HTML:|document).*>$/) }));

      const live = await page.evaluate(() => document.querySelector('div').firstChild.nodeValue);
      expect(live).toBe('after');
    });

    it('null payload coerces to empty string (matches inner_html setter convention)', async () => {
      const page = await loadPage(html);
      const dom = await page.connectActor('HTML:div');
      await dom.sendAsync({ id: 'n', op: '$new' });
      const elementAddr = dom.posts[0].re;
      const docActor = await page.connectActor('document');
      await docActor.sendAsync({ id: 'b', op: 'body' });
      const bodyAddr = docActor.posts[0].re.slice(2, -1);
      const body = await page.connectActor(bodyAddr);
      await body.sendAsync({ id: 'a', op: { 'append!': elementAddr }, ty: '*' });
      const el = await page.connectActor(elementAddr.slice(2, -1));
      await el.sendAsync({ id: 'iah', op: { 'insert_adjacent_html!': { position: 'beforeend', html: 'starting' } }, ty: { position: 'Text', html: 'Text' } });
      await el.sendAsync({ id: 'fc', op: 'first_child' });
      const textAddr = el.posts[el.posts.length - 1].re;

      const inbox = [];
      await page.register('__t_null_set', m => inbox.push(m));
      await page.send({
        id: 's', op: { $set: null }, ty: 'null',
        to: textAddr.slice(2, -1), fr: '__t_null_set',
      });
      await page.evaluate(() => new Promise(r => setTimeout(r, 0)));
      await page.evaluate(() => new Promise(r => setTimeout(r, 0)));
      expect(inbox[0]).toEqual(expect.objectContaining({ re: expect.stringMatching(/^#<(HTML:|document).*>$/) }));
      const live = await page.evaluate(() => document.querySelector('div').firstChild.nodeValue);
      expect(live).toBe('');
    });

    it('bare set on an element is silently ignored (no nodeValue meaning)', async () => {
      // Element dispatcher's existing `set` branch requires a field
      // selector via ELEMENT_SETTERS; a bare set targeting the element
      // itself has no declared semantic and falls through with no reply.
      const page = await loadPage(html);
      const dom = await page.connectActor('HTML:div');
      await dom.sendAsync({ id: 'n', op: '$new' });
      const elementAddr = dom.posts[0].re;
      const inbox = [];
      await page.register('__t_el_bare_set', m => inbox.push(m));
      await page.send({
        id: 's', op: { $set: 'ignored' }, ty: 'Text',
        to: elementAddr.slice(2, -1), fr: '__t_el_bare_set',
      });
      await page.evaluate(() => new Promise(r => setTimeout(r, 0)));
      await page.evaluate(() => new Promise(r => setTimeout(r, 0)));
      expect(inbox).toEqual([]); // no reply, no DOM write
    });

    it('an op it has no answer for, an `$as` or a name it hasn\'t, is refused: unhandled', async () => {
      const page = await loadPage(html);
      const dom = await page.connectActor('HTML:div');
      await dom.sendAsync({ id: 'n', op: '$new' });
      const elementAddr = dom.posts[0].re;
      const inbox = [];
      await page.register('__t_el_unhandled', m => inbox.push(m));
      await page.send({ id: 'a', op: { $as: 'Text | Element' }, ty: 'Type', to: elementAddr.slice(2, -1), fr: '__t_el_unhandled' });
      await page.send({ id: 'b', op: 'no_such', to: elementAddr.slice(2, -1), fr: '__t_el_unhandled' });
      expect(inbox).toEqual([
        { id: 'a', ex: { $as: 'unhandled' }, fr: elementAddr.slice(2, -1), to: '__t_el_unhandled' },
        { id: 'b', ex: { no_such: 'unhandled' }, fr: elementAddr.slice(2, -1), to: '__t_el_unhandled' },
      ]);
    });
  });

  describe('Selector queries', () => {
    // Build a parent <div> containing two <p>s, one classed "hit", one with
    // a nested <span class="hit">. Returns the parent's actor handle plus
    // the wire addresses of every element so identity assertions can refer
    // back to known wrappers.
    async function makeQueryFixture(page) {
      const dom = await page.connectActor('HTML:div');
      // Use insertAdjacentHTML to plant the whole subtree at once — none of
      // these nodes have Wire addresses yet, exercising on-demand minting.
      await dom.sendAsync({ id: 'n', op: { $new: { children: 'x' } }, ty: { children: ['%t', 'List', 'Text'] } });
      const parentAddr = dom.posts[0].re;
      const docActor = await page.connectActor('document');
      await docActor.sendAsync({ id: 'b', op: 'body' });
      const bodyAddr = docActor.posts[0].re.slice(2, -1);
      const body = await page.connectActor(bodyAddr);
      await body.sendAsync({ id: 'a', op: { 'append!': parentAddr }, ty: '*' });
      const parent = await page.connectActor(parentAddr.slice(2, -1));
      // Replace the placeholder 'x' with the real subtree.
      await parent.sendAsync({ id: 'iah', op: { 'insert_adjacent_html!': { position: 'beforeend', html: '<p class="hit">one</p><p>two<span class="hit">deep</span></p>' } }, ty: { position: 'Text', html: 'Text' } });
      return { parent, parentAddr };
    }

    it('query_selector finds first descendant match — addr resolves to element', async () => {
      const page = await loadPage(html);
      const { parent } = await makeQueryFixture(page);
      await parent.sendAsync({ id: 'q', op: { query_selector: 'p' }, ty: 'Text' });
      // Mints HTML:p:N for the matched element on first lookup.
      expect(parent.posts[parent.posts.length - 1].re).toMatch(/^#<HTML:p:\d+>$/);
    });

    it('query_selector returns null when nothing matches', async () => {
      const page = await loadPage(html);
      const { parent } = await makeQueryFixture(page);
      await parent.sendAsync({ id: 'q', op: { query_selector: 'nope' }, ty: 'Text' });
      expect(parent.posts[parent.posts.length - 1]).toEqual(expect.objectContaining({ re: null }));
    });

    it('query_selector_all returns every match — list of element addrs', async () => {
      const page = await loadPage(html);
      const { parent } = await makeQueryFixture(page);
      await parent.sendAsync({ id: 'qa', op: { query_selector_all: 'p' }, ty: 'Text' });
      const re = parent.posts[parent.posts.length - 1].re;
      expect(re).toEqual([
        expect.stringMatching(/^#<HTML:p:\d+>$/),
        expect.stringMatching(/^#<HTML:p:\d+>$/),
      ]);
      expect(re[0]).not.toBe(re[1]); // distinct elements
    });

    it('query_selector_all returns empty list when nothing matches', async () => {
      const page = await loadPage(html);
      const { parent } = await makeQueryFixture(page);
      await parent.sendAsync({ id: 'qa', op: { query_selector_all: 'nope' }, ty: 'Text' });
      expect(parent.posts[parent.posts.length - 1]).toEqual(expect.objectContaining({ re: [] }));
    });

    it('query_selector identity — repeated calls return the same address', async () => {
      const page = await loadPage(html);
      const { parent } = await makeQueryFixture(page);
      await parent.sendAsync({ id: 'q1', op: { query_selector: '.hit' }, ty: 'Text' });
      const first = parent.posts[parent.posts.length - 1].re;
      await parent.sendAsync({ id: 'q2', op: { query_selector: '.hit' }, ty: 'Text' });
      const second = parent.posts[parent.posts.length - 1].re;
      expect(first).toBe(second);
    });

    it('closest walks self-or-ancestor — finds the parent', async () => {
      const page = await loadPage(html);
      const { parent, parentAddr } = await makeQueryFixture(page);
      // Drill down to the nested span, then closest("div") should hit the parent.
      await parent.sendAsync({ id: 'qs', op: { query_selector: 'span' }, ty: 'Text' });
      const spanAddr = parent.posts[parent.posts.length - 1].re;
      const span = await page.connectActor(spanAddr.slice(2, -1));
      await span.sendAsync({ id: 'cl', op: { closest: 'div' }, ty: 'Text' });
      expect(span.posts[span.posts.length - 1].re).toBe(parentAddr);
    });

    it('closest returns null when no ancestor matches', async () => {
      const page = await loadPage(html);
      const { parent } = await makeQueryFixture(page);
      await parent.sendAsync({ id: 'cl', op: { closest: 'nav' }, ty: 'Text' });
      expect(parent.posts[parent.posts.length - 1]).toEqual(expect.objectContaining({ re: null }));
    });

    it('matches returns true/false against a CSS selector', async () => {
      const page = await loadPage(html);
      const { parent } = await makeQueryFixture(page);
      await parent.sendAsync({ id: 'm1', op: { matches: 'div' }, ty: 'Text' });
      expect(parent.posts[parent.posts.length - 1]).toEqual(expect.objectContaining({ re: true }));
      await parent.sendAsync({ id: 'm2', op: { matches: 'span' }, ty: 'Text' });
      expect(parent.posts[parent.posts.length - 1]).toEqual(expect.objectContaining({ re: false }));
    });

    it('get_elements_by_tag_name returns descendants by tag — snapshot list', async () => {
      const page = await loadPage(html);
      const { parent } = await makeQueryFixture(page);
      await parent.sendAsync({ id: 't', op: { get_elements_by_tag_name: 'p' }, ty: 'Text' });
      expect(parent.posts[parent.posts.length - 1].re).toEqual([
        expect.stringMatching(/^#<HTML:p:\d+>$/),
        expect.stringMatching(/^#<HTML:p:\d+>$/),
      ]);
    });

    it('get_elements_by_class_name filters by class — both .hit elements', async () => {
      const page = await loadPage(html);
      const { parent } = await makeQueryFixture(page);
      await parent.sendAsync({ id: 'c', op: { get_elements_by_class_name: 'hit' }, ty: 'Text' });
      const re = parent.posts[parent.posts.length - 1].re;
      expect(re).toHaveLength(2);
      expect(re[0]).toMatch(/^#<HTML:(p|span):\d+>$/);
      expect(re[1]).toMatch(/^#<HTML:(p|span):\d+>$/);
    });

    it('invalid CSS selector replies with ex (not re) — runtime-error convention', async () => {
      const page = await loadPage(html);
      const { parent } = await makeQueryFixture(page);
      await parent.sendAsync({ id: 'bad', op: { query_selector: '?? not valid' }, ty: 'Text' });
      const last = parent.posts[parent.posts.length - 1];
      expect(last).toEqual(expect.objectContaining({ id: 'bad', ex: { 'query_selector': 'error' } }));
      expect(last.re).toBeUndefined();
    });

    it('document.query_selector matches elements anywhere in the page', async () => {
      const page = await loadPage(html);
      const { parentAddr } = await makeQueryFixture(page);
      const docActor = await page.connectActor('document');
      // First, find the parent div via its known object.
      await docActor.sendAsync({ id: 'q', op: { query_selector: { selector: 'body > div' } }, ty: { selector: 'Text' } });
      // Identity: same address as the one minted at construction time.
      expect(docActor.posts[docActor.posts.length - 1].re).toBe(parentAddr);
    });

    it('document.query_selector_all on body returns the body element', async () => {
      const page = await loadPage(html);
      await makeQueryFixture(page);
      const docActor = await page.connectActor('document');
      await docActor.sendAsync({ id: 'qa', op: { query_selector_all: { selector: 'body' } }, ty: { selector: 'Text' } });
      // A List of one is that element.
      const post = docActor.posts[docActor.posts.length - 1];
      expect(post.ty).toEqual(['%t', 'List', '*']);
      expect(post.re).toMatch(/^#<HTML:body:\d+>$/);
    });

    it('document with invalid selector emits ex reply', async () => {
      const page = await loadPage(html);
      const docActor = await page.connectActor('document');
      await docActor.sendAsync({ id: 'bad', op: { query_selector: { selector: '?? bogus' } }, ty: { selector: 'Text' } });
      const last = docActor.posts[docActor.posts.length - 1];
      expect(last).toEqual(expect.objectContaining({ id: 'bad', ex: { 'query_selector': 'error' } }));
    });
  });

  describe('Layout / geometry / scrolling / focus / cloning', () => {
    // Reused fixture: a 100×80 attached div whose oversized child forces
    // the scroll-dimension paths to disagree from client-dimension paths.
    // Geometry/scroll measurements need a real layout, so the element is
    // appended to <body> before any reads. Inline CSS keeps the test
    // self-contained without plumbing a stylesheet.
    async function makeMeasured(page) {
      const dom = await page.connectActor('HTML:div');
      await dom.sendAsync({ id: 'n', op: { $new: {
        style: 'width: 100px; height: 80px; overflow: auto; padding: 10px; border: 2px solid black; box-sizing: content-box;',
      } }, ty: { style: 'Text' } });
      const elementAddr = dom.posts[0].re;
      const docActor = await page.connectActor('document');
      await docActor.sendAsync({ id: 'b', op: 'body' });
      const bodyAddr = docActor.posts[0].re.slice(2, -1);
      const body = await page.connectActor(bodyAddr);
      await body.sendAsync({ id: 'a', op: { 'append!': elementAddr }, ty: '*' });
      const el = await page.connectActor(elementAddr.slice(2, -1));
      await el.sendAsync({ id: 'iah', op: { 'insert_adjacent_html!': { position: 'beforeend', html: '<p style="height: 500px; width: 500px;">tall</p>' } }, ty: { position: 'Text', html: 'Text' } });
      return { el, elementAddr };
    }

    it('client_width/client_height return the inner box as Integers', async () => {
      const page = await loadPage(html);
      const { el } = await makeMeasured(page);
      await el.sendAsync({ id: 'w', op: 'client_width' });
      await el.sendAsync({ id: 'h', op: 'client_height' });
      // 100px width + 10px padding × 2 = 120, but scrollbar steals some;
      // assert it's a positive Integer (BigInt → Number via harness) and
      // sits in a generous-but-bounded range.
      const w = el.posts[el.posts.length - 2].re;
      const h = el.posts[el.posts.length - 1].re;
      expect(typeof w).toBe('number');
      expect(typeof h).toBe('number');
      expect(w).toBeGreaterThan(50);
      expect(w).toBeLessThan(140);
      expect(h).toBeGreaterThan(50);
      expect(h).toBeLessThan(120);
    });

    it('scroll_width/scroll_height exceed client dimensions when content overflows', async () => {
      const page = await loadPage(html);
      const { el } = await makeMeasured(page);
      await el.sendAsync({ id: 'sw', op: 'scroll_width' });
      await el.sendAsync({ id: 'sh', op: 'scroll_height' });
      const sw = el.posts[el.posts.length - 2].re;
      const sh = el.posts[el.posts.length - 1].re;
      // Inner content is 500×500 → both dimensions clearly exceed the box.
      expect(sw).toBeGreaterThan(400);
      expect(sh).toBeGreaterThan(400);
    });

    it('client_top/client_left return the border thickness', async () => {
      const page = await loadPage(html);
      const { el } = await makeMeasured(page);
      await el.sendAsync({ id: 't', op: 'client_top' });
      await el.sendAsync({ id: 'l', op: 'client_left' });
      // 2px border on each side per the inline style.
      expect(el.posts[el.posts.length - 2].re).toBe(2);
      expect(el.posts[el.posts.length - 1].re).toBe(2);
    });

    it('offset_parent returns body for an attached div — identity preserved', async () => {
      const page = await loadPage(html);
      const { el } = await makeMeasured(page);
      const docActor = await page.connectActor('document');
      await docActor.sendAsync({ id: 'b', op: 'body' });
      const bodyToken = docActor.posts[docActor.posts.length - 1].re;
      await el.sendAsync({ id: 'op', op: 'offset_parent' });
      expect(el.posts[el.posts.length - 1].re).toBe(bodyToken);
    });

    it('bounding_client_rect returns a tuple with all 8 spec fields', async () => {
      const page = await loadPage(html);
      const { el } = await makeMeasured(page);
      await el.sendAsync({ id: 'r', op: 'bounding_client_rect' });
      const r = el.posts[el.posts.length - 1].re[0];
      expect(r).toEqual(expect.objectContaining({
        x: expect.any(Number),
        y: expect.any(Number),
        width: expect.any(Number),
        height: expect.any(Number),
        top: expect.any(Number),
        right: expect.any(Number),
        bottom: expect.any(Number),
        left: expect.any(Number),
      }));
      // Geometry sanity: right === left + width, bottom === top + height.
      expect(r.right - r.left).toBeCloseTo(r.width, 5);
      expect(r.bottom - r.top).toBeCloseTo(r.height, 5);
    });

    it('client_rects returns a list (single rect for a block element)', async () => {
      const page = await loadPage(html);
      const { el } = await makeMeasured(page);
      await el.sendAsync({ id: 'rs', op: 'client_rects' });
      // A List of one is that rect, its tag saying it's a List.
      const post = el.posts[el.posts.length - 1];
      expect(post.ty).toEqual(['%t', 'List', 'Anything']);
      expect(post.re).toEqual(expect.objectContaining({ width: expect.any(Number) }));
    });

    it('scroll_top setter writes scrollLeft/scrollTop through to the DOM', async () => {
      const page = await loadPage(html);
      const { elementAddr } = await makeMeasured(page);
      const inner = elementAddr.slice(2, -1);
      const inbox = [];
      await page.register('__t_scroll', m => inbox.push(m));
      await page.send({
        id: 's', op: { $set: 100 }, ty: 'Integer',
        to: `${inner}:scroll_top`, fr: '__t_scroll',
      });
      await page.evaluate(() => new Promise(r => setTimeout(r, 0)));
      await page.evaluate(() => new Promise(r => setTimeout(r, 0)));
      const t = await page.evaluate(() => document.querySelector('div').scrollTop);
      expect(t).toBe(100);
      expect(inbox[0]).toEqual(expect.objectContaining({ re: expect.stringMatching(/^#<(HTML:|document).*>$/) }));
    });

    it('scroll_to! moves scroll position; scroll_top reads it back', async () => {
      const page = await loadPage(html);
      const { el } = await makeMeasured(page);
      await el.sendAsync({ id: 'sto', op: { 'scroll_to!': { top: 80, left: 50 } }, ty: { top: 'Integer', left: 'Integer' } });
      expect(el.posts[el.posts.length - 1]).toEqual(expect.objectContaining({ re: expect.stringMatching(/^#<(HTML:|document).*>$/) }));
      await el.sendAsync({ id: 'st', op: 'scroll_top' });
      await el.sendAsync({ id: 'sl', op: 'scroll_left' });
      expect(el.posts[el.posts.length - 2].re).toBe(80);
      expect(el.posts[el.posts.length - 1].re).toBe(50);
    });

    it('scroll_by! shifts relative to current position', async () => {
      const page = await loadPage(html);
      const { el } = await makeMeasured(page);
      await el.sendAsync({ id: 's1', op: { 'scroll_to!': { top: 50 } }, ty: { top: 'Integer' } });
      await el.sendAsync({ id: 's2', op: { 'scroll_by!': { top: 30 } }, ty: { top: 'Integer' } });
      await el.sendAsync({ id: 'r',  op: 'scroll_top' });
      expect(el.posts[el.posts.length - 1].re).toBe(80);
    });

    it('scroll_by! accepts positional Decimal pair', async () => {
      const page = await loadPage(html);
      const { el } = await makeMeasured(page);
      await el.sendAsync({ id: 's', op: { 'scroll_by!': [20, 40] }, ty: ['Integer', 'Integer'] });
      await el.sendAsync({ id: 'l', op: 'scroll_left' });
      await el.sendAsync({ id: 't', op: 'scroll_top' });
      expect(el.posts[el.posts.length - 2].re).toBe(20);
      expect(el.posts[el.posts.length - 1].re).toBe(40);
    });

    it('scroll_into_view! replies self with no args', async () => {
      const page = await loadPage(html);
      const { el } = await makeMeasured(page);
      await el.sendAsync({ id: 'siv', op: 'scroll_into_view!' });
      expect(el.posts[el.posts.length - 1]).toEqual(expect.objectContaining({ re: expect.stringMatching(/^#<(HTML:|document).*>$/) }));
    });

    it('focus! focuses a tabbable element; activeElement matches', async () => {
      const page = await loadPage(html);
      const dom = await page.connectActor('HTML:input');
      await dom.sendAsync({ id: 'n', op: { $new: { type: 'text' } }, ty: { type: 'Text' } });
      const inputAddr = dom.posts[0].re;
      const docActor = await page.connectActor('document');
      await docActor.sendAsync({ id: 'b', op: 'body' });
      const bodyAddr = docActor.posts[0].re.slice(2, -1);
      const body = await page.connectActor(bodyAddr);
      await body.sendAsync({ id: 'a', op: { 'append!': inputAddr }, ty: '*' });
      const input = await page.connectActor(inputAddr.slice(2, -1));
      await input.sendAsync({ id: 'f', op: 'focus!' });
      expect(input.posts[input.posts.length - 1]).toEqual(expect.objectContaining({ re: expect.stringMatching(/^#<(HTML:|document).*>$/) }));
      const isFocused = await page.evaluate(() => document.activeElement === document.querySelector('input'));
      expect(isFocused).toBe(true);
    });

    it('blur! drops focus', async () => {
      const page = await loadPage(html);
      const dom = await page.connectActor('HTML:input');
      await dom.sendAsync({ id: 'n', op: { $new: { type: 'text' } }, ty: { type: 'Text' } });
      const inputAddr = dom.posts[0].re;
      const docActor = await page.connectActor('document');
      await docActor.sendAsync({ id: 'b', op: 'body' });
      const bodyAddr = docActor.posts[0].re.slice(2, -1);
      const body = await page.connectActor(bodyAddr);
      await body.sendAsync({ id: 'a', op: { 'append!': inputAddr }, ty: '*' });
      const input = await page.connectActor(inputAddr.slice(2, -1));
      await input.sendAsync({ id: 'f', op: 'focus!' });
      await input.sendAsync({ id: 'b', op: 'blur!' });
      const isFocused = await page.evaluate(() => document.activeElement === document.querySelector('input'));
      expect(isFocused).toBe(false);
    });

    it('click! fires a click event on the element', async () => {
      const page = await loadPage(html);
      const { el } = await makeMeasured(page);
      // Wire a JS-side counter and verify click! triggers it.
      await page.evaluate(() => {
        window.__clickCount = 0;
        document.querySelector('div').addEventListener('click', () => { window.__clickCount += 1; });
      });
      await el.sendAsync({ id: 'c', op: 'click!' });
      const count = await page.evaluate(() => window.__clickCount);
      expect(count).toBe(1);
    });

    it('clone_node returns a fresh address; original retains identity', async () => {
      const page = await loadPage(html);
      const { el, elementAddr } = await makeMeasured(page);
      await el.sendAsync({ id: 'cl', op: { clone_node: true }, ty: 'Boolean' });
      const cloneAddr = el.posts[el.posts.length - 1].re;
      expect(cloneAddr).toMatch(/^#<HTML:div:\d+>$/);
      expect(cloneAddr).not.toBe(elementAddr); // distinct DOM nodes → distinct actors
    });

    it('is_same_node is reflexive (self) and false across distinct elements', async () => {
      const page = await loadPage(html);
      const { el, elementAddr } = await makeMeasured(page);
      // Mint a sibling div for the cross-comparison.
      const dom2 = await page.connectActor('HTML:div');
      await dom2.sendAsync({ id: 'n', op: '$new' });
      const otherAddr = dom2.posts[0].re;
      await el.sendAsync({ id: 's1', op: { is_same_node: { other: elementAddr } }, ty: { other: '*' } });
      await el.sendAsync({ id: 's2', op: { is_same_node: { other: otherAddr } }, ty: { other: '*' } });
      expect(el.posts[el.posts.length - 2]).toEqual(expect.objectContaining({ re: true }));
      expect(el.posts[el.posts.length - 1]).toEqual(expect.objectContaining({ re: false }));
    });

    it('is_equal_node distinguishes structural vs identity equality', async () => {
      const page = await loadPage(html);
      const { el, elementAddr } = await makeMeasured(page);
      // Clone the element — clone is structurally equal but a different node.
      await el.sendAsync({ id: 'cl', op: { clone_node: true }, ty: 'Boolean' });
      const cloneAddr = el.posts[el.posts.length - 1].re;
      await el.sendAsync({ id: 'eq', op: { is_equal_node: { other: cloneAddr } }, ty: { other: '*' } });
      await el.sendAsync({ id: 'sm', op: { is_same_node: { other: cloneAddr } }, ty: { other: '*' } });
      expect(el.posts[el.posts.length - 2]).toEqual(expect.objectContaining({ re: true }));
      expect(el.posts[el.posts.length - 1]).toEqual(expect.objectContaining({ re: false }));
      // Sanity: identity vs identity matches by both rules.
      await el.sendAsync({ id: 'eq2', op: { is_equal_node: { other: elementAddr } }, ty: { other: '*' } });
      expect(el.posts[el.posts.length - 1]).toEqual(expect.objectContaining({ re: true }));
    });

    it('normalize! merges adjacent text nodes; replies self', async () => {
      const page = await loadPage(html);
      const dom = await page.connectActor('HTML:div');
      await dom.sendAsync({ id: 'n', op: '$new' });
      const elementAddr = dom.posts[0].re;
      const docActor = await page.connectActor('document');
      await docActor.sendAsync({ id: 'b', op: 'body' });
      const bodyAddr = docActor.posts[0].re.slice(2, -1);
      const body = await page.connectActor(bodyAddr);
      await body.sendAsync({ id: 'a', op: { 'append!': elementAddr }, ty: '*' });
      const inner = elementAddr.slice(2, -1);
      const el = await page.connectActor(inner);
      // Plant two adjacent text nodes via direct DOM manipulation.
      await page.evaluate(() => {
        const d = document.querySelector('div');
        d.appendChild(document.createTextNode('a'));
        d.appendChild(document.createTextNode('b'));
      });
      const before = await page.evaluate(() => document.querySelector('div').childNodes.length);
      expect(before).toBe(2);
      await el.sendAsync({ id: 'norm', op: 'normalize!' });
      expect(el.posts[el.posts.length - 1]).toEqual(expect.objectContaining({ re: expect.stringMatching(/^#<(HTML:|document).*>$/) }));
      const after = await page.evaluate(() => document.querySelector('div').childNodes.length);
      expect(after).toBe(1);
    });

    it('void tag rejects scroll_top setter? — not declared voidReject, write happens (no-op effect)', async () => {
      // Guard that the new ELEMENT_SETTERS shape doesn't accidentally
      // reject scroll_top on void tags. The IDL property is harmless
      // there; we want the runtime to accept and reply self.
      const page = await loadPage(html);
      const dom = await page.connectActor('HTML:br');
      await dom.sendAsync({ id: 'n', op: '$new' });
      const inner = dom.posts[0].re.slice(2, -1);
      const inbox = [];
      await page.register('__t_void_scroll', m => inbox.push(m));
      await page.send({
        id: 's', op: { $set: 10 }, ty: 'Integer',
        to: `${inner}:scroll_top`, fr: '__t_void_scroll',
      });
      await page.evaluate(() => new Promise(r => setTimeout(r, 0)));
      await page.evaluate(() => new Promise(r => setTimeout(r, 0)));
      expect(inbox[0]).toEqual(expect.objectContaining({ re: expect.stringMatching(/^#<(HTML:|document).*>$/) }));
    });
  });

  describe('ClassList + Dataset sub-reps', () => {
    // Mint a div, attach to body, fetch the ClassList sub-rep address.
    // Returns both the parent element actor handle and a connected handle
    // to the ClassList sub-rep, ready for direct Wire messaging.
    async function makeWithClassList(page) {
      const dom = await page.connectActor('HTML:div');
      await dom.sendAsync({ id: 'n', op: '$new' });
      const elementAddr = dom.posts[0].re;
      const docActor = await page.connectActor('document');
      await docActor.sendAsync({ id: 'b', op: 'body' });
      const bodyAddr = docActor.posts[0].re.slice(2, -1);
      const body = await page.connectActor(bodyAddr);
      await body.sendAsync({ id: 'a', op: { 'append!': elementAddr }, ty: '*' });
      const el = await page.connectActor(elementAddr.slice(2, -1));
      await el.sendAsync({ id: 'cl', op: 'class_list' });
      const clAddr = el.posts[el.posts.length - 1].re;
      const cl = await page.connectActor(clAddr.slice(2, -1));
      return { el, elementAddr, cl, clAddr };
    }

    it('class_list() returns a ClassList sub-rep with the expected address shape', async () => {
      const page = await loadPage(html);
      const { clAddr } = await makeWithClassList(page);
      expect(clAddr).toMatch(/^#<HTML:classlist:\d+>$/);
    });

    it('class_list() identity — repeated calls return the same address', async () => {
      const page = await loadPage(html);
      const { el, clAddr } = await makeWithClassList(page);
      await el.sendAsync({ id: 'cl2', op: 'class_list' });
      const second = el.posts[el.posts.length - 1].re;
      expect(second).toBe(clAddr);
    });

    it('add!/remove!/contains round-trip through the live DOM', async () => {
      const page = await loadPage(html);
      const { cl } = await makeWithClassList(page);
      await cl.sendAsync({ id: 'a', op: { 'add!': 'foo' }, ty: 'Text' });
      expect(cl.posts[cl.posts.length - 1]).toEqual(expect.objectContaining({ re: expect.stringMatching(/^#<(HTML:|document).*>$/) }));
      const cls = await page.evaluate(() => document.querySelector('div').className);
      expect(cls).toBe('foo');
      await cl.sendAsync({ id: 'c', op: { contains: 'foo' }, ty: 'Text' });
      expect(cl.posts[cl.posts.length - 1]).toEqual(expect.objectContaining({ re: true }));
      await cl.sendAsync({ id: 'r', op: { 'remove!': 'foo' }, ty: 'Text' });
      const after = await page.evaluate(() => document.querySelector('div').className);
      expect(after).toBe('');
    });

    it('add! accepts a List[Text] to add multiple tokens at once', async () => {
      const page = await loadPage(html);
      const { cl } = await makeWithClassList(page);
      await cl.sendAsync({ id: 'a', op: { 'add!': ['a', 'b', 'c'] }, ty: ['%t', 'List', ['Text', 'Text', 'Text']] });
      const cls = await page.evaluate(() => document.querySelector('div').classList.value);
      expect(cls).toBe('a b c');
    });

    it('toggle! returns the new presence state (Boolean), not self', async () => {
      const page = await loadPage(html);
      const { cl } = await makeWithClassList(page);
      await cl.sendAsync({ id: 't1', op: { 'toggle!': 'hi' }, ty: 'Text' });
      expect(cl.posts[cl.posts.length - 1]).toEqual(expect.objectContaining({ re: true }));
      await cl.sendAsync({ id: 't2', op: { 'toggle!': 'hi' }, ty: 'Text' });
      expect(cl.posts[cl.posts.length - 1]).toEqual(expect.objectContaining({ re: false }));
    });

    it('toggle!(token, force) pins state regardless of current presence', async () => {
      const page = await loadPage(html);
      const { cl } = await makeWithClassList(page);
      await cl.sendAsync({ id: 't1', op: { 'toggle!': ['hi', false] }, ty: ['Text', 'Boolean'] });
      expect(cl.posts[cl.posts.length - 1]).toEqual(expect.objectContaining({ re: false }));
      await cl.sendAsync({ id: 't2', op: { 'toggle!': ['hi', true] }, ty: ['Text', 'Boolean'] });
      expect(cl.posts[cl.posts.length - 1]).toEqual(expect.objectContaining({ re: true }));
    });

    it('replace! returns true when old token is present, false otherwise', async () => {
      const page = await loadPage(html);
      const { cl } = await makeWithClassList(page);
      await cl.sendAsync({ id: 'a', op: { 'add!': 'x' }, ty: 'Text' });
      await cl.sendAsync({ id: 'r1', op: { 'replace!': ['x', 'y'] }, ty: ['Text', 'Text'] });
      expect(cl.posts[cl.posts.length - 1]).toEqual(expect.objectContaining({ re: true }));
      // After replacement, x is gone — second replace returns false.
      await cl.sendAsync({ id: 'r2', op: { 'replace!': ['x', 'z'] }, ty: ['Text', 'Text'] });
      expect(cl.posts[cl.posts.length - 1]).toEqual(expect.objectContaining({ re: false }));
    });

    it('length and item read the live DOMTokenList', async () => {
      const page = await loadPage(html);
      const { cl } = await makeWithClassList(page);
      await cl.sendAsync({ id: 'a', op: { 'add!': ['a', 'b'] }, ty: ['%t', 'List', ['Text', 'Text']] });
      await cl.sendAsync({ id: 'l', op: 'length' });
      expect(cl.posts[cl.posts.length - 1]).toEqual(expect.objectContaining({ re: 2 }));
      await cl.sendAsync({ id: 'i', op: { item: 0 }, ty: 'Integer' });
      expect(cl.posts[cl.posts.length - 1]).toEqual(expect.objectContaining({ re: 'a' }));
      await cl.sendAsync({ id: 'i2', op: { item: 5 }, ty: 'Integer' });
      expect(cl.posts[cl.posts.length - 1]).toEqual(expect.objectContaining({ re: null }));
    });

    it('value reader and `set value` writer round-trip', async () => {
      const page = await loadPage(html);
      const { cl, clAddr } = await makeWithClassList(page);
      const inner = clAddr.slice(2, -1);
      const inbox = [];
      await page.register('__t_cl_set', m => inbox.push(m));
      await page.send({
        id: 's', op: { $set: 'foo bar' }, ty: 'Text',
        to: `${inner}:value`, fr: '__t_cl_set',
      });
      await page.evaluate(() => new Promise(r => setTimeout(r, 0)));
      await page.evaluate(() => new Promise(r => setTimeout(r, 0)));
      expect(inbox[0]).toEqual(expect.objectContaining({ re: expect.stringMatching(/^#<(HTML:|document).*>$/) }));
      await cl.sendAsync({ id: 'v', op: 'value' });
      expect(cl.posts[cl.posts.length - 1]).toEqual(expect.objectContaining({ re: 'foo bar' }));
    });

    // ── Dataset ───────────────────────────────────────────────────────────
    async function makeWithDataset(page) {
      const { el, elementAddr } = await makeWithClassList(page);
      await el.sendAsync({ id: 'ds', op: 'dataset' });
      const dsAddr = el.posts[el.posts.length - 1].re;
      const ds = await page.connectActor(dsAddr.slice(2, -1));
      return { el, elementAddr, ds, dsAddr };
    }

    it('dataset() returns a Dataset sub-rep; identity preserved across calls', async () => {
      const page = await loadPage(html);
      const { el, dsAddr } = await makeWithDataset(page);
      expect(dsAddr).toMatch(/^#<HTML:dataset:\d+>$/);
      await el.sendAsync({ id: 'ds2', op: 'dataset' });
      expect(el.posts[el.posts.length - 1].re).toBe(dsAddr);
    });

    it('put!/get/has/remove! mutate and read live data-* attributes', async () => {
      const page = await loadPage(html);
      const { ds } = await makeWithDataset(page);
      await ds.sendAsync({ id: 'p', op: { 'put!': ['fooBar', 'one'] }, ty: ['Text', 'Text'] });
      expect(ds.posts[ds.posts.length - 1]).toEqual(expect.objectContaining({ re: expect.stringMatching(/^#<(HTML:|document).*>$/) }));
      // camelCase ↔ kebab-case translation is the DOM proxy's job.
      const attr = await page.evaluate(() => document.querySelector('div').getAttribute('data-foo-bar'));
      expect(attr).toBe('one');
      await ds.sendAsync({ id: 'g', op: { get: 'fooBar' }, ty: 'Text' });
      expect(ds.posts[ds.posts.length - 1]).toEqual(expect.objectContaining({ re: 'one' }));
      await ds.sendAsync({ id: 'h', op: { has: 'fooBar' }, ty: 'Text' });
      expect(ds.posts[ds.posts.length - 1]).toEqual(expect.objectContaining({ re: true }));
      await ds.sendAsync({ id: 'r', op: { 'remove!': 'fooBar' }, ty: 'Text' });
      const after = await page.evaluate(() => document.querySelector('div').hasAttribute('data-foo-bar'));
      expect(after).toBe(false);
    });

    it('get on an unset key returns null (not undefined)', async () => {
      const page = await loadPage(html);
      const { ds } = await makeWithDataset(page);
      await ds.sendAsync({ id: 'g', op: { get: 'nope' }, ty: 'Text' });
      expect(ds.posts[ds.posts.length - 1]).toEqual(expect.objectContaining({ re: null }));
    });

    it('keys/values/entries enumerate every data-* key set on the element', async () => {
      const page = await loadPage(html);
      const { ds } = await makeWithDataset(page);
      await ds.sendAsync({ id: 'p1', op: { 'put!': ['one', '1'] }, ty: ['Text', 'Text'] });
      await ds.sendAsync({ id: 'p2', op: { 'put!': ['twoWord', '2'] }, ty: ['Text', 'Text'] });
      await ds.sendAsync({ id: 'k', op: 'keys' });
      const keys = ds.posts[ds.posts.length - 1].re;
      expect(keys.sort()).toEqual(['one', 'twoWord']);
      await ds.sendAsync({ id: 'v', op: 'values' });
      const values = ds.posts[ds.posts.length - 1].re;
      expect(values.sort()).toEqual(['1', '2']);
      await ds.sendAsync({ id: 'e', op: 'entries' });
      const entries = ds.posts[ds.posts.length - 1].re;
      // Order isn't guaranteed; check both are present.
      expect(entries).toEqual(expect.arrayContaining([
        { key: 'one', value: '1' },
        { key: 'twoWord', value: '2' },
      ]));
      await ds.sendAsync({ id: 's', op: 'size' });
      expect(ds.posts[ds.posts.length - 1]).toEqual(expect.objectContaining({ re: 2 }));
    });

    // ── Aria sub-rep dedup retrofit ─────────────────────────────────────
    it('aria() identity — repeated calls return the same sub-rep address', async () => {
      const page = await loadPage(html);
      const dom = await page.connectActor('HTML:div');
      await dom.sendAsync({ id: 'n', op: { $new: { aria: { label: 'X' } } }, ty: { aria: [{ label: 'Text' }] } });
      const elementAddr = dom.posts[0].re;
      const el = await page.connectActor(elementAddr.slice(2, -1));
      await el.sendAsync({ id: 'a1', op: 'aria' });
      const first = el.posts[el.posts.length - 1].re;
      await el.sendAsync({ id: 'a2', op: 'aria' });
      const second = el.posts[el.posts.length - 1].re;
      expect(first).toBe(second);
    });
  });

  it('each tag-specific element is independently addressable', async () => {
    const page = await loadPage(html);
    const domDiv = await page.connectActor('HTML:div');
    const domP = await page.connectActor('HTML:p');

    await domDiv.sendAsync({ id: '1', op: { $new: { children: 'div-one' } }, ty: { children: ['%t', 'List', 'Text'] } });
    await domP.sendAsync({ id: '2', op: { $new: { children: 'p-one' } }, ty: { children: ['%t', 'List', 'Text'] } });
    await domDiv.sendAsync({ id: '3', op: { $new: { children: 'div-two' } }, ty: { children: ['%t', 'List', 'Text'] } });

    // HTML:div:1 and HTML:p:1 are distinct elements despite sharing the ":1" suffix.
    const div1 = await page.connectActor('HTML:div:1');
    const p1 = await page.connectActor('HTML:p:1');
    const div2 = await page.connectActor('HTML:div:2');

    await expectBehavior(div1,
      { input: { id: 'q1', op: 'inner_html' } },
      { output: expect.objectContaining({ re: 'div-one' }) },
    );
    await expectBehavior(p1,
      { input: { id: 'q2', op: 'inner_html' } },
      { output: expect.objectContaining({ re: 'p-one' }) },
    );
    await expectBehavior(div2,
      { input: { id: 'q3', op: 'inner_html' } },
      { output: expect.objectContaining({ re: 'div-two' }) },
    );
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// 3. Actor-side runtime — Brevity actor file using <div> XML syntax
//
// A .bv file uses HTML's div and issues <div>Hello</div>.
// The actor should emit the correct Wire `$new` message and forward the
// address from the HTML service response.
// ═══════════════════════════════════════════════════════════════════════════════

describe('HTML element runtime — actor side', () => {
  const html = `<html><head>
    <script type="module" src="/src/codegen/browser/brevity.js"></script>
    <script type="text/brevity" src="/tester.bv"></script>
    </head><body></body></html>`;

  const testerSource = `use HTML::div
@createDiv = () -> <div>Hello</div>
`;

  it('actor sends Wire $new to HTML:div and returns element address', async () => {
    const page = await loadPage(html, { sources: { '/tester.bv': testerSource } });
    const actor = await page.connectActor('/tester');

    await expectBehavior(actor,
      { input: { id: '1', op: 'createDiv' } },
      { output: expect.objectContaining({ id: '1', re: '#<HTML:div:1>' }) },
    );
  });

  it('actor-constructed element is addressable and has correct content', async () => {
    const page = await loadPage(html, { sources: { '/tester.bv': testerSource } });
    const actor = await page.connectActor('/tester');

    await expectBehavior(actor,
      { input: { id: '1', op: 'createDiv' } },
      { output: expect.objectContaining({ re: '#<HTML:div:1>' }) },
    );

    const el = await page.connectActor('HTML:div:1');
    await expectBehavior(el,
      { input: { id: '2', op: 'inner_html' } },
      { output: expect.objectContaining({ re: 'Hello' }) },
    );
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// 4. DOM render — element actually lands on the page with the right attrs
//
// Sends a raw Wire `$new` to `HTML:div` with the attribute payload, then sends
// `append!` to the document's body so the constructed element joins the live
// document tree. Asserts the resulting DOM via Playwright's page.evaluate
// (Jest sees a plain object back). Each test starts with a fresh page so the
// per-tag counters reset and `HTML:<tag>:1` is reliably the just-built node.
// ═══════════════════════════════════════════════════════════════════════════════

describe('HTML.div DOM render — every Element attribute lands on the element', () => {
  const html = `<html><head>
    <script type="module" src="/src/codegen/browser/brevity.js"></script>
    </head><body></body></html>`;

  // Construct `HTML:<tag>` with `payload` (the named-args bag of the `$new`
  // op), append the result to <body>, then run `queryFn` inside the page and
  // return its value. queryFn receives no args and runs in browser context.
  async function renderAndQuery(page, tag, payload, ty, queryFn) {
    const dom = await page.connectActor('HTML:' + tag);
    await dom.sendAsync(Object.keys(payload).length > 0 ? { id: 'n', op: { $new: payload }, ty } : { id: 'n', op: '$new' });
    const elementAddr = dom.posts[0].re; // '#<HTML:<tag>:1>'

    const docActor = await page.connectActor('document');
    await docActor.sendAsync({ id: 'b', op: 'body' });
    const bodyAddrWrapped = docActor.posts[0].re; // '#<document:body>'
    const bodyAddr = bodyAddrWrapped.slice(2, -1); // 'document:body'

    const body = await page.connectActor(bodyAddr);
    await body.sendAsync({ id: 'a', op: { 'append!': elementAddr }, ty: '*' });

    return page.evaluate(queryFn);
  }

  it('every single-type attribute is present with the exact serialised value', async () => {
    const page = await loadPage(html);
    // One element carrying every single-type Element slot, then assert all
    // attributes at once. Using one render keeps the page-load cost flat
    // while still proving each slot reaches the DOM.
    const payload = {
      id: 'header',
      style: 'color:red',
      title: 'tooltip',
      lang: 'en',
      dir: 'ltr',
      translate: 'yes',
      tabindex: 0,
      accesskey: 'k',
      draggable: true,
      spellcheck: true,
      inert: true,
      autofocus: true,
      autocapitalize: 'sentences',
      autocorrect: 'on',
      inputmode: 'text',
      enterkeyhint: 'send',
      is: 'my-button',
      nonce: 'abc',
      slot: 'main',
      part: 'highlight',
      exportparts: 'a,b',
      itemid: '#x',
      itemprop: 'name',
      itemref: 'id1',
      itemscope: true,
      itemtype: 'https://schema.org',
      writingsuggestions: 'true',
      virtualkeyboardpolicy: 'auto',
    };
    const ty = {
      id: 'Text', style: 'Text', title: 'Text', lang: 'Text', dir: 'Text', translate: 'Text', tabindex: 'Integer',
      accesskey: 'Text', draggable: 'Boolean', spellcheck: 'Boolean', inert: 'Boolean', autofocus: 'Boolean',
      autocapitalize: 'Text', autocorrect: 'Text', inputmode: 'Text', enterkeyhint: 'Text', is: 'Text', nonce: 'Text',
      slot: 'Text', part: 'Text', exportparts: 'Text', itemid: 'Text', itemprop: 'Text', itemref: 'Text',
      itemscope: 'Boolean', itemtype: 'Text', writingsuggestions: 'Text', virtualkeyboardpolicy: 'Text',
    };
    const attrs = await renderAndQuery(page, 'div', payload, ty, () => {
      const el = document.querySelector('div');
      const out = { _tagName: el.tagName };
      for (const a of el.getAttributeNames()) out[a] = el.getAttribute(a);
      return out;
    });
    expect(attrs._tagName).toBe('DIV');
    // Boolean-true → present with empty value (boolean-attribute convention).
    expect(attrs.draggable).toBe('');
    expect(attrs.spellcheck).toBe('');
    expect(attrs.inert).toBe('');
    expect(attrs.autofocus).toBe('');
    expect(attrs.itemscope).toBe('');
    // Integer → string form.
    expect(attrs.tabindex).toBe('0');
    // Text values pass through.
    expect(attrs.id).toBe('header');
    expect(attrs.style).toBe('color:red');
    expect(attrs.title).toBe('tooltip');
    expect(attrs.lang).toBe('en');
    expect(attrs.dir).toBe('ltr');
    expect(attrs.translate).toBe('yes');
    expect(attrs.accesskey).toBe('k');
    expect(attrs.autocapitalize).toBe('sentences');
    expect(attrs.autocorrect).toBe('on');
    expect(attrs.inputmode).toBe('text');
    expect(attrs.enterkeyhint).toBe('send');
    expect(attrs.is).toBe('my-button');
    expect(attrs.nonce).toBe('abc');
    expect(attrs.slot).toBe('main');
    expect(attrs.part).toBe('highlight');
    expect(attrs.exportparts).toBe('a,b');
    expect(attrs.itemid).toBe('#x');
    expect(attrs.itemprop).toBe('name');
    expect(attrs.itemref).toBe('id1');
    expect(attrs.itemtype).toBe('https://schema.org');
    expect(attrs.writingsuggestions).toBe('true');
    expect(attrs.virtualkeyboardpolicy).toBe('auto');
  });

  it('Boolean false omits the attribute entirely', async () => {
    const page = await loadPage(html);
    const has = await renderAndQuery(page, 'div', { hidden: false, draggable: false }, { hidden: 'Boolean', draggable: 'Boolean' }, () => {
      const el = document.querySelector('div');
      return { hidden: el.hasAttribute('hidden'), draggable: el.hasAttribute('draggable') };
    });
    expect(has).toEqual({ hidden: false, draggable: false });
  });

  it(':children — text run renders as the element textContent', async () => {
    const page = await loadPage(html);
    const text = await renderAndQuery(page, 'div', { children: 'Hello, world' }, { children: ['%t', 'List', 'Text'] }, () => {
      return document.querySelector('div').textContent;
    });
    expect(text).toBe('Hello, world');
  });

  it(':aria — fields become aria-* attributes, :role drops the prefix', async () => {
    const page = await loadPage(html);
    const attrs = await renderAndQuery(page, 'div',
      { aria: { role: 'button', label: 'Close', describedby: 'hint', expanded: true } },
      { aria: [{ role: 'Text', label: 'Text', describedby: 'Text', expanded: 'Boolean' }] },
      () => {
        const el = document.querySelector('div');
        return {
          role: el.getAttribute('role'),
          'aria-label': el.getAttribute('aria-label'),
          'aria-describedby': el.getAttribute('aria-describedby'),
          'aria-expanded': el.getAttribute('aria-expanded'),
          // The literal "aria-role" form must NOT be set.
          'aria-role': el.getAttribute('aria-role'),
        };
      });
    expect(attrs).toEqual({
      role: 'button',
      'aria-label': 'Close',
      'aria-describedby': 'hint',
      'aria-expanded': '',
      'aria-role': null,
    });
  });

  it(':data — a Map[Text, Text], its entries data-* attributes', async () => {
    const page = await loadPage(html);
    const attrs = await renderAndQuery(page, 'div',
      { data: [['count', '7'], ['foo', 'bar']] },
      { data: ['%t', 'Map', [['Text', 'Text'], ['Text', 'Text']]] },
      () => {
        const el = document.querySelector('div');
        return { foo: el.getAttribute('data-foo'), count: el.getAttribute('data-count') };
      });
    expect(attrs).toEqual({ foo: 'bar', count: '7' });
  });
});

// ─── Union variants — each member of every union'd Element slot lands ─────

describe('HTML.div DOM render — :hidden Boolean | Text', () => {
  const html = `<html><head>
    <script type="module" src="/src/codegen/browser/brevity.js"></script>
    </head><body></body></html>`;

  async function renderHiddenDiv(page, value, ty) {
    const dom = await page.connectActor('HTML:div');
    await dom.sendAsync({ id: 'n', op: { $new: { hidden: value } }, ty: { hidden: ty } });
    const elementAddr = dom.posts[0].re;
    const docActor = await page.connectActor('document');
    await docActor.sendAsync({ id: 'b', op: 'body' });
    const bodyAddr = docActor.posts[0].re.slice(2, -1);
    const body = await page.connectActor(bodyAddr);
    await body.sendAsync({ id: 'a', op: { 'append!': elementAddr }, ty: '*' });
    return page.evaluate(() => {
      const el = document.querySelector('div');
      return { has: el.hasAttribute('hidden'), value: el.getAttribute('hidden') };
    });
  }

  it('Boolean true → hidden present with empty value', async () => {
    const page = await loadPage(html);
    expect(await renderHiddenDiv(page, true, 'Boolean')).toEqual({ has: true, value: '' });
  });

  it('Text "until-found" → hidden="until-found"', async () => {
    const page = await loadPage(html);
    expect(await renderHiddenDiv(page, 'until-found', 'Text')).toEqual({ has: true, value: 'until-found' });
  });

  it('Boolean false → hidden absent', async () => {
    const page = await loadPage(html);
    expect(await renderHiddenDiv(page, false, 'Boolean')).toEqual({ has: false, value: null });
  });
});

describe('HTML.div DOM render — :class Text | List[Text]', () => {
  const html = `<html><head>
    <script type="module" src="/src/codegen/browser/brevity.js"></script>
    </head><body></body></html>`;

  async function renderClassDiv(page, value, ty) {
    const dom = await page.connectActor('HTML:div');
    await dom.sendAsync({ id: 'n', op: { $new: { class: value } }, ty: { class: ty } });
    const elementAddr = dom.posts[0].re;
    const docActor = await page.connectActor('document');
    await docActor.sendAsync({ id: 'b', op: 'body' });
    const bodyAddr = docActor.posts[0].re.slice(2, -1);
    const body = await page.connectActor(bodyAddr);
    await body.sendAsync({ id: 'a', op: { 'append!': elementAddr }, ty: '*' });
    return page.evaluate(() => {
      const el = document.querySelector('div');
      return { value: el.getAttribute('class'), list: [...el.classList] };
    });
  }

  it('Text "header active" → class="header active"', async () => {
    const page = await loadPage(html);
    expect(await renderClassDiv(page, 'header active', 'Text')).toEqual({
      value: 'header active', list: ['header', 'active'],
    });
  });

  it('List[Text] ["header","active"] → class="header active"', async () => {
    const page = await loadPage(html);
    expect(await renderClassDiv(page, ['header', 'active'], ['%t', 'List', ['Text', 'Text']])).toEqual({
      value: 'header active', list: ['header', 'active'],
    });
  });
});

describe('HTML.div DOM render — :contenteditable Boolean | Text', () => {
  const html = `<html><head>
    <script type="module" src="/src/codegen/browser/brevity.js"></script>
    </head><body></body></html>`;

  async function renderCeDiv(page, value, ty) {
    const dom = await page.connectActor('HTML:div');
    await dom.sendAsync({ id: 'n', op: { $new: { contenteditable: value } }, ty: { contenteditable: ty } });
    const elementAddr = dom.posts[0].re;
    const docActor = await page.connectActor('document');
    await docActor.sendAsync({ id: 'b', op: 'body' });
    const bodyAddr = docActor.posts[0].re.slice(2, -1);
    const body = await page.connectActor(bodyAddr);
    await body.sendAsync({ id: 'a', op: { 'append!': elementAddr }, ty: '*' });
    return page.evaluate(() => document.querySelector('div').getAttribute('contenteditable'));
  }

  it('Boolean true → contenteditable=""', async () => {
    const page = await loadPage(html);
    expect(await renderCeDiv(page, true, 'Boolean')).toBe('');
  });

  it('Text "plaintext-only" → contenteditable="plaintext-only"', async () => {
    const page = await loadPage(html);
    expect(await renderCeDiv(page, 'plaintext-only', 'Text')).toBe('plaintext-only');
  });
});

describe('HTML.div DOM render — :popover Boolean | Text', () => {
  const html = `<html><head>
    <script type="module" src="/src/codegen/browser/brevity.js"></script>
    </head><body></body></html>`;

  async function renderPopoverDiv(page, value, ty) {
    const dom = await page.connectActor('HTML:div');
    await dom.sendAsync({ id: 'n', op: { $new: { popover: value } }, ty: { popover: ty } });
    const elementAddr = dom.posts[0].re;
    const docActor = await page.connectActor('document');
    await docActor.sendAsync({ id: 'b', op: 'body' });
    const bodyAddr = docActor.posts[0].re.slice(2, -1);
    const body = await page.connectActor(bodyAddr);
    await body.sendAsync({ id: 'a', op: { 'append!': elementAddr }, ty: '*' });
    return page.evaluate(() => document.querySelector('div').getAttribute('popover'));
  }

  it('Boolean true → popover=""', async () => {
    const page = await loadPage(html);
    expect(await renderPopoverDiv(page, true, 'Boolean')).toBe('');
  });

  it('Text "auto" → popover="auto"', async () => {
    const page = await loadPage(html);
    expect(await renderPopoverDiv(page, 'auto', 'Text')).toBe('auto');
  });

  it('Text "manual" → popover="manual"', async () => {
    const page = await loadPage(html);
    expect(await renderPopoverDiv(page, 'manual', 'Text')).toBe('manual');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// 5. Accessors — read attributes back through Brevity's HTML.Element interface
//
// Each accessor is declared in the manifest body alongside the class param
// slot it reads. Storage is the proxied DOM element itself — no per-rep
// memoization — so we prove the read by setting the attribute directly via
// page.evaluate (bypassing construction entirely) and asserting the
// accessor's return value comes back from the live DOM.
//
// Read mechanics by declared return type:
//   - Text accessors  → getAttribute(name), pass through unchanged
//   - Boolean attrs   → bare presence ⇒ true (HTML's boolean-attribute form)
//   - Integer attrs   → parseInt → BigInt (normalized to Number across CDP)
//   - Aria sub-rep    → mints an Aria-tagged address backed by the same
//                       element; null when no aria-* surface is present
//
// Aria's own booleans differ — they use "true"/"false" string content, not
// bare presence — so the Aria reader has its own truthiness rule.
// ═══════════════════════════════════════════════════════════════════════════════

describe('HTML.Element accessors — read attribute through Brevity service', () => {
  const html = `<html><head>
    <script type="module" src="/src/codegen/browser/brevity.js"></script>
    </head><body></body></html>`;

  // Mint an attribute-free element, append it to <body> so it's locatable
  // via querySelector, optionally pre-set one attribute on the live DOM,
  // and return an actor handle on the element. The set happens with raw
  // setAttribute (not through Brevity construction) so the accessor must
  // read live DOM state to return the right value.
  async function setupElement(page, tag, attrName, attrValue) {
    const dom = await page.connectActor('HTML:' + tag);
    await dom.sendAsync({ id: 'n', op: '$new' });
    const elementAddr = dom.posts[0].re.slice(2, -1);

    const docActor = await page.connectActor('document');
    await docActor.sendAsync({ id: 'b', op: 'body' });
    const bodyAddr = docActor.posts[0].re.slice(2, -1);
    const body = await page.connectActor(bodyAddr);
    await body.sendAsync({ id: 'a', op: { 'append!': '#<' + elementAddr + '>' }, ty: '*' });

    if (attrName !== undefined) {
      await page.evaluate(({ sel, name, value }) => {
        document.querySelector(sel).setAttribute(name, value);
      }, { sel: tag, name: attrName, value: attrValue });
    }
    return page.connectActor(elementAddr);
  }

  // ── Per-slot accessor reads — every Element accessor exercised once ─────
  describe('Element accessors read live DOM attributes', () => {
    const cases = [
      // Text — raw string round-trip via getAttribute
      ['id',                    'id',                    'header',             'header'],
      ['class',                 'class',                 'header active',      'header active'],
      ['style',                 'style',                 'color: red',         'color: red'],
      ['title',                 'title',                 'tooltip',            'tooltip'],
      ['lang',                  'lang',                  'en-US',              'en-US'],
      ['dir',                   'dir',                   'ltr',                'ltr'],
      ['translate',             'translate',             'yes',                'yes'],
      ['accesskey',             'accesskey',             'k',                  'k'],
      ['contenteditable',       'contenteditable',       'true',               'true'],
      ['autocapitalize',        'autocapitalize',        'sentences',          'sentences'],
      ['autocorrect',           'autocorrect',           'on',                 'on'],
      ['inputmode',             'inputmode',             'text',               'text'],
      ['enterkeyhint',          'enterkeyhint',          'send',               'send'],
      ['is',                    'is',                    'my-button',          'my-button'],
      ['nonce',                 'nonce',                 'abc',                'abc'],
      ['popover',               'popover',               'auto',               'auto'],
      ['slot',                  'slot',                  'main',               'main'],
      ['part',                  'part',                  'highlight',          'highlight'],
      ['exportparts',           'exportparts',           'a,b',                'a,b'],
      ['itemid',                'itemid',                '#x',                 '#x'],
      ['itemprop',              'itemprop',              'name',               'name'],
      ['itemref',               'itemref',               'id1',                'id1'],
      ['itemtype',              'itemtype',              'https://schema.org', 'https://schema.org'],
      ['writingsuggestions',    'writingsuggestions',    'true',               'true'],
      ['virtualkeyboardpolicy', 'virtualkeyboardpolicy', 'auto',               'auto'],
      // Boolean — bare-presence convention; value-string is irrelevant
      ['hidden',                'hidden',                '',                   true],
      ['draggable',             'draggable',             'true',               true],
      ['spellcheck',            'spellcheck',            '',                   true],
      ['inert',                 'inert',                 '',                   true],
      ['autofocus',             'autofocus',             '',                   true],
      ['itemscope',             'itemscope',             '',                   true],
      // Integer — parseInt → BigInt → Number across CDP
      ['tabindex',              'tabindex',              '7',                  7],
    ];

    it.each(cases)('div.%s() reads attribute set directly on the DOM',
      async (accessor, attrName, setValue, expected) => {
        const page = await loadPage(html);
        const el = await setupElement(page, 'div', attrName, setValue);
        await el.sendAsync({ id: 'q', op: accessor });
        expect(el.posts[0].re).toBe(expected);
      });
  });

  // ── Null-when-unset — every return-type family represented ──────────────
  describe('accessors return null when attribute is unset', () => {
    const cases = [
      ['id'],         // Text
      ['hidden'],     // Boolean
      ['tabindex'],   // Integer
      ['class'],      // Text (union'd slot collapses to Text on read)
    ];

    it.each(cases)('div.%s() returns null when not set', async (accessor) => {
      const page = await loadPage(html);
      const el = await setupElement(page, 'div');
      await el.sendAsync({ id: 'q', op: accessor });
      expect(el.posts[0].re).toBeNull();
    });
  });

  // ── Aria sub-rep round-trip ─────────────────────────────────────────────
  describe('aria() returns a sub-rep backed by the same element', () => {
    it('div.aria() returns null when no aria-* surface is present', async () => {
      const page = await loadPage(html);
      const el = await setupElement(page, 'div');
      await el.sendAsync({ id: 'q', op: 'aria' });
      expect(el.posts[0].re).toBeNull();
    });

    it('div.aria().label() reads aria-label set on the live DOM', async () => {
      const page = await loadPage(html);
      const el = await setupElement(page, 'div', 'aria-label', 'Close');
      await el.sendAsync({ id: 'q1', op: 'aria' });
      const ariaAddr = el.posts[0].re.slice(2, -1);
      const aria = await page.connectActor(ariaAddr);
      await aria.sendAsync({ id: 'q2', op: 'label' });
      expect(aria.posts[0].re).toBe('Close');
    });

    it('aria().role() reads the bare role attribute (no aria- prefix)', async () => {
      const page = await loadPage(html);
      const el = await setupElement(page, 'div', 'role', 'button');
      await el.sendAsync({ id: 'q1', op: 'aria' });
      const ariaAddr = el.posts[0].re.slice(2, -1);
      const aria = await page.connectActor(ariaAddr);
      await aria.sendAsync({ id: 'q2', op: 'role' });
      expect(aria.posts[0].re).toBe('button');
    });

    it('aria booleans use "true" string, not bare-presence', async () => {
      const page = await loadPage(html);
      const el = await setupElement(page, 'div', 'aria-expanded', 'true');
      await el.sendAsync({ id: 'q1', op: 'aria' });
      const ariaAddr = el.posts[0].re.slice(2, -1);
      const aria = await page.connectActor(ariaAddr);
      await aria.sendAsync({ id: 'q2', op: 'expanded' });
      expect(aria.posts[0].re).toBe(true);
    });

    it('aria booleans return false when the value-string is "false"', async () => {
      const page = await loadPage(html);
      const el = await setupElement(page, 'div', 'aria-expanded', 'false');
      await el.sendAsync({ id: 'q1', op: 'aria' });
      const ariaAddr = el.posts[0].re.slice(2, -1);
      const aria = await page.connectActor(ariaAddr);
      await aria.sendAsync({ id: 'q2', op: 'expanded' });
      expect(aria.posts[0].re).toBe(false);
    });

    it('aria integer accessor reads aria-level as Integer', async () => {
      const page = await loadPage(html);
      const el = await setupElement(page, 'div', 'aria-level', '3');
      await el.sendAsync({ id: 'q1', op: 'aria' });
      const ariaAddr = el.posts[0].re.slice(2, -1);
      const aria = await page.connectActor(ariaAddr);
      await aria.sendAsync({ id: 'q2', op: 'level' });
      expect(aria.posts[0].re).toBe(3);
    });

    it('aria.label() returns null when aria-label is unset', async () => {
      const page = await loadPage(html);
      // Need *some* aria-* attribute or aria() returns null itself.
      const el = await setupElement(page, 'div', 'aria-expanded', 'true');
      await el.sendAsync({ id: 'q1', op: 'aria' });
      const ariaAddr = el.posts[0].re.slice(2, -1);
      const aria = await page.connectActor(ariaAddr);
      await aria.sendAsync({ id: 'q2', op: 'label' });
      expect(aria.posts[0].re).toBeNull();
    });
  });

  // ── Subclass-specific accessors — at least one tag's own slot ────────────
  describe('subclass-specific accessors', () => {
    it('a.href() reads the href attribute', async () => {
      const page = await loadPage(html);
      const el = await setupElement(page, 'a', 'href', 'https://example.com');
      await el.sendAsync({ id: 'q', op: 'href' });
      expect(el.posts[0].re).toBe('https://example.com');
    });

    it('input.checked() reads bare-presence boolean', async () => {
      const page = await loadPage(html);
      const el = await setupElement(page, 'input', 'checked', '');
      await el.sendAsync({ id: 'q', op: 'checked' });
      expect(el.posts[0].re).toBe(true);
    });

    it('li.value() reads Integer-typed attribute', async () => {
      const page = await loadPage(html);
      const el = await setupElement(page, 'li', 'value', '5');
      await el.sendAsync({ id: 'q', op: 'value' });
      expect(el.posts[0].re).toBe(5);
    });

    it('input.value() reads Text-typed attribute (union collapsed on read)', async () => {
      const page = await loadPage(html);
      const el = await setupElement(page, 'input', 'value', '5');
      await el.sendAsync({ id: 'q', op: 'value' });
      expect(el.posts[0].re).toBe('5');
    });

    // An input's value and checked are what it holds now: typed or ticked since, not its attribute.
    it("input.value() and checked() read what's typed and ticked, not the attribute", async () => {
      const page = await loadPage(html);
      const el = await setupElement(page, 'input', 'value', '5');
      await page.evaluate(() => {
        const box = document.querySelector('input');
        box.value = 'typed';
        box.type = 'checkbox';
        box.checked = true;
      });
      await el.sendAsync({ id: 'q', op: 'value' });
      await el.sendAsync({ id: 'r', op: 'checked' });
      expect(el.posts.map(m => m.re)).toEqual(['typed', true]);
    });
  });

  // ── Content reads — inner_html / text_content on every element ──────────
  describe('content reads on every element, the void, text and parent classes alike', () => {
    // Small helper specialised to nested children (ParentElement only).
    async function setupParentDivWithText(page, text) {
      const dom = await page.connectActor('HTML:div');
      await dom.sendAsync({ id: 'n', op: { $new: { children: text } }, ty: { children: ['%t', 'List', 'Text'] } });
      const elementAddr = dom.posts[0].re.slice(2, -1);
      const docActor = await page.connectActor('document');
      await docActor.sendAsync({ id: 'b', op: 'body' });
      const bodyAddr = docActor.posts[0].re.slice(2, -1);
      const body = await page.connectActor(bodyAddr);
      await body.sendAsync({ id: 'a', op: { 'append!': '#<' + elementAddr + '>' }, ty: '*' });
      return page.connectActor(elementAddr);
    }

    it('div.text_content() reads textContent for ParentElement', async () => {
      const page = await loadPage(html);
      const el = await setupParentDivWithText(page, 'Hello, world');
      await el.sendAsync({ id: 'q', op: 'text_content' });
      expect(el.posts[0].re).toBe('Hello, world');
    });

    it('div.inner_html() reads innerHTML for ParentElement', async () => {
      const page = await loadPage(html);
      const el = await setupParentDivWithText(page, 'Hi');
      await el.sendAsync({ id: 'q', op: 'inner_html' });
      expect(el.posts[0].re).toBe('Hi');
    });

    it('textarea.text_content() reads textContent for TextElement', async () => {
      const page = await loadPage(html);
      const dom = await page.connectActor('HTML:textarea');
      await dom.sendAsync({ id: 'n', op: { $new: { children: 'default text' } }, ty: { children: ['%t', 'List', 'Text'] } });
      const elementAddr = dom.posts[0].re.slice(2, -1);
      const docActor = await page.connectActor('document');
      await docActor.sendAsync({ id: 'b', op: 'body' });
      const bodyAddr = docActor.posts[0].re.slice(2, -1);
      const body = await page.connectActor(bodyAddr);
      await body.sendAsync({ id: 'a', op: { 'append!': '#<' + elementAddr + '>' }, ty: '*' });
      const el = await page.connectActor(elementAddr);
      await el.sendAsync({ id: 'q', op: 'text_content' });
      expect(el.posts[0].re).toBe('default text');
    });

    // Every element reads its content, as the DOM's every element does: a void tag's is "".
    it('br.inner_html() and br.text_content() read "" for a void element', async () => {
      const page = await loadPage(html);
      const dom = await page.connectActor('HTML:br');
      await dom.sendAsync({ id: 'n', op: '$new' });
      const el = await page.connectActor('HTML:br:1');
      await el.sendAsync({ id: 'q', op: 'inner_html' });
      await el.sendAsync({ id: 'r', op: 'text_content' });
      expect(el.posts.map(p => p.re)).toEqual(['', '']);
    });
  });

  // ── Tree mutators — DOM-side effects, self reply ────────────────────────
  describe('tree mutators wrap DOM mutation methods, returning self', () => {
    // Mint two parented divs and append the second to body so the first
    // is initially detached. Many mutator tests start from this shape:
    // a target attached to body and a candidate child to thread in.
    async function setupParentAndChild(page) {
      const dom = await page.connectActor('HTML:div');
      await dom.sendAsync({ id: 'p', op: '$new' });
      const parentAddr = dom.posts[0].re.slice(2, -1);
      await dom.sendAsync({ id: 'c', op: '$new' });
      const childAddrWrapped = dom.posts[1].re;

      const docActor = await page.connectActor('document');
      await docActor.sendAsync({ id: 'b', op: 'body' });
      const bodyAddr = docActor.posts[0].re.slice(2, -1);
      const body = await page.connectActor(bodyAddr);
      await body.sendAsync({ id: 'a', op: { 'append!': '#<' + parentAddr + '>' }, ty: '*' });

      const parent = await page.connectActor(parentAddr);
      return { parent, parentAddr, childAddrWrapped };
    }

    it('append_child! attaches the child to the parent', async () => {
      const page = await loadPage(html);
      const { parent, childAddrWrapped } = await setupParentAndChild(page);
      await parent.sendAsync({ id: 'm', op: { 'append_child!': { child: childAddrWrapped } }, ty: { child: '*' } });
      expect(parent.posts[0]).toEqual(expect.objectContaining({ re: expect.stringMatching(/^#<(HTML:|document).*>$/) }));
      const childCount = await page.evaluate(() => document.querySelector('div').childElementCount);
      expect(childCount).toBe(1);
    });

    it('append! takes a List positional and lands every child in order', async () => {
      const page = await loadPage(html);
      const { parent } = await setupParentAndChild(page);
      const dom = await page.connectActor('HTML:span');
      await dom.sendAsync({ id: 's1', op: '$new' });
      await dom.sendAsync({ id: 's2', op: '$new' });
      const spanA = dom.posts[0].re;
      const spanB = dom.posts[1].re;
      await parent.sendAsync({
        id: 'm', op: { 'append!': [spanA, ' between ', spanB] }, ty: ['%t', 'List', ['*', 'Text', '*']],
      });
      const tagSequence = await page.evaluate(() => {
        const el = document.querySelector('div');
        return [...el.childNodes].map(n => n.nodeType === 1 ? n.tagName.toLowerCase() : `#${n.nodeValue}`);
      });
      expect(tagSequence).toEqual(['span', '# between ', 'span']);
    });

    it('replace_child! swaps an existing child for a new one (named args)', async () => {
      const page = await loadPage(html);
      const { parent } = await setupParentAndChild(page);
      const dom = await page.connectActor('HTML:span');
      await dom.sendAsync({ id: 'a', op: '$new' });
      await dom.sendAsync({ id: 'b', op: '$new' });
      const oldEl = dom.posts[0].re;
      const newEl = dom.posts[1].re;
      await parent.sendAsync({ id: 'attach', op: { 'append_child!': { child: oldEl } }, ty: { child: '*' } });
      await parent.sendAsync({
        id: 'swap', op: { 'replace_child!': { new_child: newEl, old_child: oldEl } }, ty: { new_child: '*', old_child: '*' },
      });
      const child = await page.evaluate(() => document.querySelector('div').firstElementChild?.tagName);
      expect(child).toBe('SPAN');
    });

    it('replace_child! also accepts positional args (DOM order: new, old)', async () => {
      const page = await loadPage(html);
      const { parent } = await setupParentAndChild(page);
      const dom = await page.connectActor('HTML:span');
      await dom.sendAsync({ id: 'a', op: '$new' });
      await dom.sendAsync({ id: 'b', op: '$new' });
      const oldEl = dom.posts[0].re;
      const newEl = dom.posts[1].re;
      await parent.sendAsync({ id: 'attach', op: { 'append_child!': { child: oldEl } }, ty: { child: '*' } });
      await parent.sendAsync({ id: 'swap', op: { 'replace_child!': [newEl, oldEl] }, ty: ['*', '*'] });
      const child = await page.evaluate(() => document.querySelector('div').firstElementChild?.tagName);
      expect(child).toBe('SPAN');
    });

    it('remove! detaches self from the document', async () => {
      const page = await loadPage(html);
      const { parent } = await setupParentAndChild(page);
      await parent.sendAsync({ id: 'r', op: 'remove!' });
      expect(parent.posts[0]).toEqual(expect.objectContaining({ re: expect.stringMatching(/^#<(HTML:|document).*>$/) }));
      const stillThere = await page.evaluate(() => document.body.querySelector('div'));
      expect(stillThere).toBeNull();
    });

    it('replace_with! swaps self for a sibling list', async () => {
      const page = await loadPage(html);
      const { parent } = await setupParentAndChild(page);
      const dom = await page.connectActor('HTML:span');
      await dom.sendAsync({ id: 's', op: '$new' });
      const spanAddr = dom.posts[0].re;
      await parent.sendAsync({ id: 'rw', op: { 'replace_with!': [spanAddr, ' tail'] }, ty: ['%t', 'List', ['*', 'Text']] });
      const summary = await page.evaluate(() => ({
        firstTag: document.body.firstChild?.tagName,
        nextText: document.body.firstChild?.nextSibling?.nodeValue,
        divsLeft: document.body.querySelectorAll('div').length,
      }));
      expect(summary).toEqual({ firstTag: 'SPAN', nextText: ' tail', divsLeft: 0 });
    });

    it('replace_children! wipes existing children and installs new ones', async () => {
      const page = await loadPage(html);
      const { parent } = await setupParentAndChild(page);
      // Pre-populate with two children.
      await parent.sendAsync({ id: 'pre', op: { 'append!': ['old1', 'old2'] }, ty: ['%t', 'List', ['Text', 'Text']] });
      await parent.sendAsync({ id: 'wipe', op: { 'replace_children!': 'new' }, ty: ['%t', 'List', 'Text'] });
      const text = await page.evaluate(() => document.querySelector('div').textContent);
      expect(text).toBe('new');
    });

    it('insert_adjacent_html! at "afterbegin" parses HTML into the parent (Parent-class only)', async () => {
      const page = await loadPage(html);
      const { parent } = await setupParentAndChild(page);
      await parent.sendAsync({
        id: 'h', op: { 'insert_adjacent_html!': { position: 'afterbegin', html: '<span>x</span>' } },
        ty: { position: 'Text', html: 'Text' },
      });
      const tag = await page.evaluate(() => document.querySelector('div').firstElementChild?.tagName);
      expect(tag).toBe('SPAN');
    });

    it('insert_adjacent_html! at "beforebegin" works on void elements (sibling position)', async () => {
      const page = await loadPage(html);
      const dom = await page.connectActor('HTML:br');
      await dom.sendAsync({ id: 'n', op: '$new' });
      const brAddr = dom.posts[0].re.slice(2, -1);

      const docActor = await page.connectActor('document');
      await docActor.sendAsync({ id: 'b', op: 'body' });
      const bodyAddr = docActor.posts[0].re.slice(2, -1);
      const body = await page.connectActor(bodyAddr);
      await body.sendAsync({ id: 'a', op: { 'append!': '#<' + brAddr + '>' }, ty: '*' });

      const br = await page.connectActor(brAddr);
      await br.sendAsync({
        id: 'h', op: { 'insert_adjacent_html!': { position: 'beforebegin', html: '<span>before-br</span>' } },
        ty: { position: 'Text', html: 'Text' },
      });
      const summary = await page.evaluate(() => ({
        first: document.body.firstChild?.tagName,
        firstText: document.body.firstChild?.textContent,
      }));
      expect(summary).toEqual({ first: 'SPAN', firstText: 'before-br' });
    });

    it('insert_adjacent_html! at "afterbegin" silently rejected on void elements', async () => {
      const page = await loadPage(html);
      const dom = await page.connectActor('HTML:br');
      await dom.sendAsync({ id: 'n', op: '$new' });
      const br = await page.connectActor('HTML:br:1');
      await br.sendAsync({
        id: 'h', op: { 'insert_adjacent_html!': { position: 'afterbegin', html: '<span/>' } },
        ty: { position: 'Text', html: 'Text' },
      });
      // No reply: position is invalid for the tag classification.
      expect(br.posts).toEqual([]);
    });
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// An element written as a statement mid-body is built: its `$new` is sent, as a
// call's would be. Only the last one is the body's value. Each built element
// passes through document.createElement, which the page records.
// ═══════════════════════════════════════════════════════════════════════════════

describe('an element statement in a function body', () => {
  const html = `<html><head>
    <script>
      window.made = [];
      const create = document.createElement.bind(document);
      document.createElement = (tag, ...rest) => { window.made.push(tag); return create(tag, ...rest); };
    </script>
    <script type="module" src="/src/codegen/browser/brevity.js"></script>
    <script type="text/brevity" src="/builder.bv"></script>
    </head><body></body></html>`;

  const builderSource = `use document
use :div, :p, :span = HTML
@build. = {
  <p>first</p>
  body = document.body()
  body.append!(<div id="out">b</div>)
}
@nested. = {
  make = () -> {
    <span>inner</span>
    <div>last</div>
  }
  make()
}
`;

  const made = (page) => page.evaluate(() => window.made.splice(0));

  it('in a handler', async () => {
    const page = await loadPage(html, { sources: { '/builder.bv': builderSource } });
    const actor = await page.connectActor('/builder');
    await made(page);
    await actor.sendAsync({ id: '1', op: 'build.' });
    expect(await made(page)).toEqual(['p', 'div']);
  });

  it('in a function a handler declares', async () => {
    const page = await loadPage(html, { sources: { '/builder.bv': builderSource } });
    const actor = await page.connectActor('/builder');
    await made(page);
    await actor.sendAsync({ id: '1', op: 'nested.' });
    expect(await made(page)).toEqual(['span', 'div']);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// An actor's element projection (`as div`) binds through an annotation or
// `as`, naming the class as it's imported: `el div = t`, `el = t as div`.
// ═══════════════════════════════════════════════════════════════════════════════

describe('a reactive hole in an element a class instance makes', () => {
  const html = `<html><head>
    <script type="module" src="/src/codegen/browser/brevity.js"></script>
    <script type="text/brevity" src="/builder.bv"></script>
    </head><body></body></html>`;

  const builderSource = `use document
use HTML::div
TextDiv = (initial Text) -> *{
  text *Text = initial
  as HTML::div = () -> <div>{{ text }}</div>
  @retext! = (t Text) -> { text <- t }
  @make = () -> <div>{{ text }}</div>
}
@build. = {
  body = document.body()
  t = TextDiv("first")
  body.append!(t as div)
  body.append!(t.make())
  t.retext!("second")
}
`;

  it('in its projection and in its function\'s element, shows the cell and follows it', async () => {
    const page = await loadPage(html, { sources: { '/builder.bv': builderSource } });
    const actor = await page.connectActor('/builder');
    await actor.sendAsync({ id: '1', op: 'build.' });
    // The update reaches the div after the reply: wait for it, up to a second.
    await page.evaluate(async () => {
      const done = () => [...document.querySelectorAll('div')].every(d => d.textContent === 'second');
      for (let i = 0; i < 100 && !done(); i++) await new Promise(r => setTimeout(r, 10));
    });
    expect(await page.evaluate(() => [...document.body.querySelectorAll('div')].map(d => d.textContent))).toEqual(['second', 'second']);
  });
});

describe('binding an element projection', () => {
  const html = `<html><head>
    <script type="module" src="/src/codegen/browser/brevity.js"></script>
    <script type="text/brevity" src="/builder.bv"></script>
    </head><body></body></html>`;

  const builderSource = `use document
use HTML::div
TextDiv = (initial Text) -> *{
  text *Text = initial
  as HTML::div = () -> <div>made</div>
}
@build. = {
  body = document.body()
  first = TextDiv("by annotation")
  el div = first
  body.append!(el)
  second = TextDiv("by as")
  other = second as div
  body.append!(other)
  third = TextDiv("in an arg")
  body.append!(third as div)
}
`;

  it('by an annotation, by as, and by as in an arg', async () => {
    const page = await loadPage(html, { sources: { '/builder.bv': builderSource } });
    const actor = await page.connectActor('/builder');
    await actor.sendAsync({ id: '1', op: 'build.' });
    expect(await page.evaluate(() => [...document.body.querySelectorAll('div')].map(d => d.textContent))).toEqual(['made', 'made', 'made']);
  });
});
