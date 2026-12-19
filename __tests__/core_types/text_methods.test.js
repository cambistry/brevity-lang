import { expectBehavior, compileSource } from '../helpers.js';

describe('Text methods', () => {
  const script = String.raw`
      \ Text.upper / Text.lower
      @upper = () -> result: Text.upper("hello")
      @lower = () -> result: Text.lower("HELLO")
      @upperRef = { t *Text = "hello"; return result: t.upper }
      @lowerRef = { t *Text = "HELLO"; return result: t.lower }
      @upperConst = { t Text = "world"; return result: Text.upper(t) }

      \ Text.trim / trim_start / trim_end
      @trim = () -> result: Text.trim("  hi  ")
      @trimStart = () -> result: Text.trim_start("  hi  ")
      @trimEnd = () -> result: Text.trim_end("  hi  ")
      @trimRef = { t *Text = "  ok  "; return result: t.trim }

      \ Text.first / Text.last
      @first = () -> result: Text.first("hello")
      @last = () -> result: Text.last("hello")
      @firstEmpty = () -> result: Text.first("")
      @firstEmoji = () -> result: Text.first("😀abc")
      @lastRef = { t *Text = "world"; return result: t.last }

      \ Text.repeat
      @repeat = () -> result: Text.repeat("ab", 3)
      @repeatRef = { t *Text = "x"; return result: t.repeat(4) }
      @repeatZero = () -> result: Text.repeat("abc", 0)

      \ Text.empty?
      @emptyTrue = () -> result: Text.empty?("")
      @emptyFalse = () -> result: Text.empty?("x")
      @emptyRef = { t *Text = ""; return result: t.empty? }

      \ Text.slice
      @sliceFrom = () -> result: Text.slice("hello", 1)
      @sliceRange = () -> result: Text.slice("hello", 1, 3)
      @sliceRef = { t *Text = "abcde"; return result: t.slice(0, 2) }
      @sliceEmoji = () -> result: Text.slice("a😀b", 1, 2)

      \ Text.contains / starts_with / ends_with
      @containsYes = () -> result: Text.contains("hello world", "world")
      @containsNo = () -> result: Text.contains("hello", "xyz")
      @startsWith = () -> result: Text.starts_with("hello", "hel")
      @startsNo = () -> result: Text.starts_with("hello", "ell")
      @endsWith = () -> result: Text.ends_with("hello", "llo")
      @endsNo = () -> result: Text.ends_with("hello", "hel")
      @containsRef = { t *Text = "foobar"; return result: t.contains("bar") }

      \ Text.index_of
      @found = () -> result: Text.index_of("hello world", "world")
      @notFound = () -> result: Text.index_of("hello", "xyz")
      @indexRef = { t *Text = "abcde"; return result: t.index_of("cd") }

      \ Text.size of a Text that may be null, guarded
      @sizeGuarded = (v Text | null) -> { k Integer = if (v != null) Text.size(v) else 0; return result: k }

      \ Text.before / Text.after
      @before = () -> result: Text.before("hello-world", "-")
      @after = () -> result: Text.after("hello-world", "-")
      @beforeMiss = () -> result: Text.before("hello", "x")
      @afterMiss = () -> result: Text.after("hello", "x")
      @beforeRef = { t *Text = "foo:bar"; return result: t.before(":") }

      \ Text.replace / Text.replace_first
      @replaceAll = () -> result: Text.replace("aabaa", "a", "x")
      @replaceFirst = () -> result: Text.replace_first("aabaa", "a", "x")
      @replaceRef = { t *Text = "hello world"; return result: t.replace("o", "0") }

      \ Regex arguments
      @containsRe = () -> result: Text.contains("hello 123 world", /\d+/)
      @containsReNo = () -> result: Text.contains("hello world", /\d+/)
      @indexRe = () -> result: Text.index_of("abc 42 def", /\d+/)
      @replaceRe = () -> result: Text.replace("a1b2c3", /\d/, "x")
      @replaceFirstRe = () -> result: Text.replace_first("a1b2c3", /\d/, "x")
      @startsRe = () -> result: Text.starts_with("123abc", /\d+/)
      @endsRe = () -> result: Text.ends_with("abc123", /\d+/)
      @beforeRe = () -> result: Text.before("hello 42 world", /\d+/)
      @afterRe = () -> result: Text.after("hello 42 world", /\d+/)

      \ Bang methods — mutation
      @bangUpper = () -->
        t *Text = "hello"
        t.upper!
        return result: t
      end @bangUpper

      @bangLower = () -->
        t *Text = "HELLO"
        t.lower!
        return result: t
      end @bangLower

      @bangTrim = () -->
        t *Text = "  hi  "
        t.trim!
        return result: t
      end @bangTrim

      @bangSlice = () -->
        t *Text = "hello world"
        t.slice!(0, 5)
        return result: t
      end @bangSlice

      @bangReplace = () -->
        t *Text = "aabaa"
        t.replace!("a", "x")
        return result: t
      end @bangReplace

      \ Text.reverse
      @rev = () -> result: Text.reverse("hello")
      @revRef = { t *Text = "abcde"; return result: t.reverse }
      @revEmoji = () -> result: Text.reverse("a😀b")
      @revEmpty = () -> result: Text.reverse("")
      @revBare = { t Text = "xyz"; return result: Text.reverse(t) }

      \ Bang methods — additional
      @bangReverse = () -->
        t *Text = "hello"
        t.reverse!
        return result: t
      end @bangReverse

      @bangTrimStart = () -->
        t *Text = "  hi  "
        t.trim_start!
        return result: t
      end @bangTrimStart

      @bangTrimEnd = () -->
        t *Text = "  hi  "
        t.trim_end!
        return result: t
      end @bangTrimEnd

      @bangBefore = () -->
        t *Text = "hello-world"
        t.before!("-")
        return result: t
      end @bangBefore

      @bangAfter = () -->
        t *Text = "hello-world"
        t.after!("-")
        return result: t
      end @bangAfter

      @bangReplaceFirst = () -->
        t *Text = "aabaa"
        t.replace_first!("a", "x")
        return result: t
      end @bangReplaceFirst

      \ Text.concat
      @concatFunc = () -> result: Text.concat("hello", " world")
      @concatRef = { t *Text = "hello"; return result: t.concat(" world") }

      \ Text.append!
      @appendBang = () -->
        t *Text = "hello"
        t.append!(" world")
        return result: t
      end @appendBang

      \ Text.at
      @atFunc = () -> result: Text.at("hello", 1)
      @atRef = { t *Text = "hello"; return result: t.at(0) }
      @atEmoji = () -> result: Text.at("a😀b", 1)

      \ Text bang forms — same-type-returning mutators
      @upperBang   = { t *Text = "hi";        t.upper!; return result: t }
      @lowerBang   = { t *Text = "HI";        t.lower!; return result: t }
      @trimBang    = { t *Text = "  hi  ";    t.trim!; return result: t }
      @reverseBang = { t *Text = "abc";       t.reverse!; return result: t }
      @repeatBang  = { t *Text = "ab";        t.repeat!(3); return result: t }
      @replaceBang = { t *Text = "aabaa";     t.replace!("a","x"); return result: t }
      @replaceFirstBang = { t *Text = "aaa";  t.replace_first!("a","X"); return result: t }
      @beforeBang  = { t *Text = "hello bye"; t.before!(" "); return result: t }
      @afterBang   = { t *Text = "hello bye"; t.after!(" "); return result: t }
      @sliceBang   = { t *Text = "abcde";     t.slice!(1, 4); return result: t }
      @concatBang  = { t *Text = "hello";     t.concat!(" world"); return result: t }
  `;

  // ═══════════════════════════════════════════════════════════════════════════════
  // Text methods — simple (no regex, no List return)
  // ═══════════════════════════════════════════════════════════════════════════════

  it('Text.upper / Text.lower — Text.upper literal', async () => {
    await expectBehavior(script, { input: { id: '1', op: 'upper', fr: 'c' } }, { output: { id: '1', 'ty': { result: 'Text' }, re: { result: 'HELLO' }, to: 'c' } });
  });
  it('Text.upper / Text.lower — Text.lower literal', async () => {
    await expectBehavior(script, { input: { id: '2', op: 'lower', fr: 'c' } }, { output: { id: '2', 'ty': { result: 'Text' }, re: { result: 'hello' }, to: 'c' } });
  });
  it('Text.upper / Text.lower — ref.upper', async () => {
    await expectBehavior(script, { input: { id: '3', op: 'upperRef', fr: 'c' } }, { output: { id: '3', 'ty': { result: 'Text' }, re: { result: 'HELLO' }, to: 'c' } });
  });
  it('Text.upper / Text.lower — ref.lower', async () => {
    await expectBehavior(script, { input: { id: '4', op: 'lowerRef', fr: 'c' } }, { output: { id: '4', 'ty': { result: 'Text' }, re: { result: 'hello' }, to: 'c' } });
  });
  it('Text.upper / Text.lower — Text.upper on a constant', async () => {
    await expectBehavior(script, { input: { id: '5', op: 'upperConst', fr: 'c' } }, { output: { id: '5', 'ty': { result: 'Text' }, re: { result: 'WORLD' }, to: 'c' } });
  });

  it('Text.trim / trim_start / trim_end — trim both sides', async () => {
    await expectBehavior(script, { input: { id: '1', op: 'trim', fr: 'c' } }, { output: { id: '1', 'ty': { result: 'Text' }, re: { result: 'hi' }, to: 'c' } });
  });
  it('Text.trim / trim_start / trim_end — trim_start', async () => {
    await expectBehavior(script, { input: { id: '2', op: 'trimStart', fr: 'c' } }, { output: { id: '2', 'ty': { result: 'Text' }, re: { result: 'hi  ' }, to: 'c' } });
  });
  it('Text.trim / trim_start / trim_end — trim_end', async () => {
    await expectBehavior(script, { input: { id: '3', op: 'trimEnd', fr: 'c' } }, { output: { id: '3', 'ty': { result: 'Text' }, re: { result: '  hi' }, to: 'c' } });
  });
  it('Text.trim / trim_start / trim_end — ref.trim', async () => {
    await expectBehavior(script, { input: { id: '4', op: 'trimRef', fr: 'c' } }, { output: { id: '4', 'ty': { result: 'Text' }, re: { result: 'ok' }, to: 'c' } });
  });

  it('Text.first / Text.last — first scalar', async () => {
    await expectBehavior(script, { input: { id: '1', op: 'first', fr: 'c' } }, { output: { id: '1', 'ty': { result: 'Text' }, re: { result: 'h' }, to: 'c' } });
  });
  it('Text.first / Text.last — last scalar', async () => {
    await expectBehavior(script, { input: { id: '2', op: 'last', fr: 'c' } }, { output: { id: '2', 'ty': { result: 'Text' }, re: { result: 'o' }, to: 'c' } });
  });
  it('Text.first / Text.last — first of empty', async () => {
    await expectBehavior(script, { input: { id: '3', op: 'firstEmpty', fr: 'c' } }, { output: { id: '3', 'ty': { result: 'Text' }, re: { result: '' }, to: 'c' } });
  });
  it('Text.first / Text.last — first of emoji string — full scalar', async () => {
    await expectBehavior(script, { input: { id: '4', op: 'firstEmoji', fr: 'c' } }, { output: { id: '4', 'ty': { result: 'Text' }, re: { result: '\u{1F600}' }, to: 'c' } });
  });
  it('Text.first / Text.last — ref.last', async () => {
    await expectBehavior(script, { input: { id: '5', op: 'lastRef', fr: 'c' } }, { output: { id: '5', 'ty': { result: 'Text' }, re: { result: 'd' }, to: 'c' } });
  });

  it('Text.repeat — repeat 3 times', async () => {
    await expectBehavior(script, { input: { id: '1', op: 'repeat', fr: 'c' } }, { output: { id: '1', 'ty': { result: 'Text' }, re: { result: 'ababab' }, to: 'c' } });
  });
  it('Text.repeat — ref.repeat', async () => {
    await expectBehavior(script, { input: { id: '2', op: 'repeatRef', fr: 'c' } }, { output: { id: '2', 'ty': { result: 'Text' }, re: { result: 'xxxx' }, to: 'c' } });
  });
  it('Text.repeat — repeat 0 times', async () => {
    await expectBehavior(script, { input: { id: '3', op: 'repeatZero', fr: 'c' } }, { output: { id: '3', 'ty': { result: 'Text' }, re: { result: '' }, to: 'c' } });
  });

  it('Text.empty? — empty string is true', async () => {
    await expectBehavior(script, { input: { id: '1', op: 'emptyTrue', fr: 'c' } }, { output: { id: '1', 'ty': { result: 'Boolean' }, re: { result: true }, to: 'c' } });
  });
  it('Text.empty? — non-empty is false', async () => {
    await expectBehavior(script, { input: { id: '2', op: 'emptyFalse', fr: 'c' } }, { output: { id: '2', 'ty': { result: 'Boolean' }, re: { result: false }, to: 'c' } });
  });
  it('Text.empty? — ref.empty?', async () => {
    await expectBehavior(script, { input: { id: '3', op: 'emptyRef', fr: 'c' } }, { output: { id: '3', 'ty': { result: 'Boolean' }, re: { result: true }, to: 'c' } });
  });

  it('Text.slice — slice(1) — from index to end', async () => {
    await expectBehavior(script, { input: { id: '1', op: 'sliceFrom', fr: 'c' } }, { output: { id: '1', 'ty': { result: 'Text' }, re: { result: 'ello' }, to: 'c' } });
  });
  it('Text.slice — slice(1, 3) — range', async () => {
    await expectBehavior(script, { input: { id: '2', op: 'sliceRange', fr: 'c' } }, { output: { id: '2', 'ty': { result: 'Text' }, re: { result: 'el' }, to: 'c' } });
  });
  it('Text.slice — ref.slice(0, 2)', async () => {
    await expectBehavior(script, { input: { id: '3', op: 'sliceRef', fr: 'c' } }, { output: { id: '3', 'ty': { result: 'Text' }, re: { result: 'ab' }, to: 'c' } });
  });
  it('Text.slice — slice across emoji — scalar indexed', async () => {
    await expectBehavior(script, { input: { id: '4', op: 'sliceEmoji', fr: 'c' } }, { output: { id: '4', 'ty': { result: 'Text' }, re: { result: '\u{1F600}' }, to: 'c' } });
  });

  // ═══════════════════════════════════════════════════════════════════════════════
  // Pattern-accepting methods (string args)
  // ═══════════════════════════════════════════════════════════════════════════════

  it('Text.contains / starts_with / ends_with — contains match', async () => {
    await expectBehavior(script, { input: { id: '1', op: 'containsYes', fr: 'c' } }, { output: { id: '1', 'ty': { result: 'Boolean' }, re: { result: true }, to: 'c' } });
  });
  it('Text.contains / starts_with / ends_with — contains no match', async () => {
    await expectBehavior(script, { input: { id: '2', op: 'containsNo', fr: 'c' } }, { output: { id: '2', 'ty': { result: 'Boolean' }, re: { result: false }, to: 'c' } });
  });
  it('Text.contains / starts_with / ends_with — starts_with match', async () => {
    await expectBehavior(script, { input: { id: '3', op: 'startsWith', fr: 'c' } }, { output: { id: '3', 'ty': { result: 'Boolean' }, re: { result: true }, to: 'c' } });
  });
  it('Text.contains / starts_with / ends_with — starts_with no match', async () => {
    await expectBehavior(script, { input: { id: '4', op: 'startsNo', fr: 'c' } }, { output: { id: '4', 'ty': { result: 'Boolean' }, re: { result: false }, to: 'c' } });
  });
  it('Text.contains / starts_with / ends_with — ends_with match', async () => {
    await expectBehavior(script, { input: { id: '5', op: 'endsWith', fr: 'c' } }, { output: { id: '5', 'ty': { result: 'Boolean' }, re: { result: true }, to: 'c' } });
  });
  it('Text.contains / starts_with / ends_with — ends_with no match', async () => {
    await expectBehavior(script, { input: { id: '6', op: 'endsNo', fr: 'c' } }, { output: { id: '6', 'ty': { result: 'Boolean' }, re: { result: false }, to: 'c' } });
  });
  it('Text.contains / starts_with / ends_with — ref.contains', async () => {
    await expectBehavior(script, { input: { id: '7', op: 'containsRef', fr: 'c' } }, { output: { id: '7', 'ty': { result: 'Boolean' }, re: { result: true }, to: 'c' } });
  });

  it('Text.index_of — index_of found', async () => {
    await expectBehavior(script, { input: { id: '1', op: 'found', fr: 'c' } }, { output: { id: '1', 'ty': { result: 'Integer' }, re: { result: 6 }, to: 'c' } });
  });
  it('Text.size — of a Text that may be null, guarded', async () => {
    await expectBehavior(script, { input: { id: '1', op: { sizeGuarded: 'abc' }, ty: 'Text', fr: 'c' } }, { output: { id: '1', 'ty': { result: 'Integer' }, re: { result: 3 }, to: 'c' } });
  });
  it('Text.index_of — index_of not found returns -1', async () => {
    await expectBehavior(script, { input: { id: '2', op: 'notFound', fr: 'c' } }, { output: { id: '2', 'ty': { result: 'Integer' }, re: { result: -1 }, to: 'c' } });
  });
  it('Text.index_of — ref.index_of', async () => {
    await expectBehavior(script, { input: { id: '3', op: 'indexRef', fr: 'c' } }, { output: { id: '3', 'ty': { result: 'Integer' }, re: { result: 2 }, to: 'c' } });
  });

  it('Text.before / Text.after — before separator', async () => {
    await expectBehavior(script, { input: { id: '1', op: 'before', fr: 'c' } }, { output: { id: '1', 'ty': { result: 'Text' }, re: { result: 'hello' }, to: 'c' } });
  });
  it('Text.before / Text.after — after separator', async () => {
    await expectBehavior(script, { input: { id: '2', op: 'after', fr: 'c' } }, { output: { id: '2', 'ty': { result: 'Text' }, re: { result: 'world' }, to: 'c' } });
  });
  it('Text.before / Text.after — before no match returns whole text', async () => {
    await expectBehavior(script, { input: { id: '3', op: 'beforeMiss', fr: 'c' } }, { output: { id: '3', 'ty': { result: 'Text' }, re: { result: 'hello' }, to: 'c' } });
  });
  it('Text.before / Text.after — after no match returns empty', async () => {
    await expectBehavior(script, { input: { id: '4', op: 'afterMiss', fr: 'c' } }, { output: { id: '4', 'ty': { result: 'Text' }, re: { result: '' }, to: 'c' } });
  });
  it('Text.before / Text.after — ref.before', async () => {
    await expectBehavior(script, { input: { id: '5', op: 'beforeRef', fr: 'c' } }, { output: { id: '5', 'ty': { result: 'Text' }, re: { result: 'foo' }, to: 'c' } });
  });

  it('Text.replace / Text.replace_first — replace all occurrences', async () => {
    await expectBehavior(script, { input: { id: '1', op: 'replaceAll', fr: 'c' } }, { output: { id: '1', 'ty': { result: 'Text' }, re: { result: 'xxbxx' }, to: 'c' } });
  });
  it('Text.replace / Text.replace_first — replace_first — only first occurrence', async () => {
    await expectBehavior(script, { input: { id: '2', op: 'replaceFirst', fr: 'c' } }, { output: { id: '2', 'ty': { result: 'Text' }, re: { result: 'xabaa' }, to: 'c' } });
  });
  it('Text.replace / Text.replace_first — ref.replace', async () => {
    await expectBehavior(script, { input: { id: '3', op: 'replaceRef', fr: 'c' } }, { output: { id: '3', 'ty': { result: 'Text' }, re: { result: 'hell0 w0rld' }, to: 'c' } });
  });

  // split and lines tests deferred — List return type integration

  // ═══════════════════════════════════════════════════════════════════════════════
  // Regex literal arguments
  // ═══════════════════════════════════════════════════════════════════════════════

  it('Regex arguments — contains with regex', async () => {
    await expectBehavior(script, { input: { id: '1', op: 'containsRe', fr: 'c' } }, { output: { id: '1', 'ty': { result: 'Boolean' }, re: { result: true }, to: 'c' } });
  });
  it('Regex arguments — contains with regex — no match', async () => {
    await expectBehavior(script, { input: { id: '2', op: 'containsReNo', fr: 'c' } }, { output: { id: '2', 'ty': { result: 'Boolean' }, re: { result: false }, to: 'c' } });
  });
  it('Regex arguments — index_of with regex', async () => {
    await expectBehavior(script, { input: { id: '3', op: 'indexRe', fr: 'c' } }, { output: { id: '3', 'ty': { result: 'Integer' }, re: { result: 4 }, to: 'c' } });
  });
  it('Regex arguments — replace with regex (all)', async () => {
    await expectBehavior(script, { input: { id: '4', op: 'replaceRe', fr: 'c' } }, { output: { id: '4', 'ty': { result: 'Text' }, re: { result: 'axbxcx' }, to: 'c' } });
  });
  it('Regex arguments — replace_first with regex', async () => {
    await expectBehavior(script, { input: { id: '5', op: 'replaceFirstRe', fr: 'c' } }, { output: { id: '5', 'ty': { result: 'Text' }, re: { result: 'axb2c3' }, to: 'c' } });
  });
  it('Regex arguments — starts_with regex', async () => {
    await expectBehavior(script, { input: { id: '6', op: 'startsRe', fr: 'c' } }, { output: { id: '6', 'ty': { result: 'Boolean' }, re: { result: true }, to: 'c' } });
  });
  it('Regex arguments — ends_with regex', async () => {
    await expectBehavior(script, { input: { id: '7', op: 'endsRe', fr: 'c' } }, { output: { id: '7', 'ty': { result: 'Boolean' }, re: { result: true }, to: 'c' } });
  });
  it('Regex arguments — before regex', async () => {
    await expectBehavior(script, { input: { id: '8', op: 'beforeRe', fr: 'c' } }, { output: { id: '8', 'ty': { result: 'Text' }, re: { result: 'hello ' }, to: 'c' } });
  });
  it('Regex arguments — after regex', async () => {
    await expectBehavior(script, { input: { id: '9', op: 'afterRe', fr: 'c' } }, { output: { id: '9', 'ty': { result: 'Text' }, re: { result: ' world' }, to: 'c' } });
  });

  // ═══════════════════════════════════════════════════════════════════════════════
  // Bang methods — mutate ref in place
  // ═══════════════════════════════════════════════════════════════════════════════

  it('Bang methods — mutation — t.upper! mutates ref', async () => {
    await expectBehavior(script, { input: { id: '1', op: 'bangUpper', fr: 'c' } }, { output: { id: '1', 'ty': { result: 'Text' }, re: { result: 'HELLO' }, to: 'c' } });
  });

  it('Bang methods — mutation — t.lower! mutates ref', async () => {
    await expectBehavior(script, { input: { id: '2', op: 'bangLower', fr: 'c' } }, { output: { id: '2', 'ty': { result: 'Text' }, re: { result: 'hello' }, to: 'c' } });
  });

  it('Bang methods — mutation — t.trim! mutates ref', async () => {
    await expectBehavior(script, { input: { id: '3', op: 'bangTrim', fr: 'c' } }, { output: { id: '3', 'ty': { result: 'Text' }, re: { result: 'hi' }, to: 'c' } });
  });

  it('Bang methods — mutation — t.slice!(0, 5) mutates ref', async () => {
    await expectBehavior(script, { input: { id: '4', op: 'bangSlice', fr: 'c' } }, { output: { id: '4', 'ty': { result: 'Text' }, re: { result: 'hello' }, to: 'c' } });
  });

  it('Bang methods — mutation — t.replace!("a", "x") mutates ref', async () => {
    await expectBehavior(script, { input: { id: '5', op: 'bangReplace', fr: 'c' } }, { output: { id: '5', 'ty': { result: 'Text' }, re: { result: 'xxbxx' }, to: 'c' } });
  });

  it('Text.reverse — reverse ascii', async () => {
    await expectBehavior(script, { input: { id: '1', op: 'rev', fr: 'c' } }, { output: { id: '1', 'ty': { result: 'Text' }, re: { result: 'olleh' }, to: 'c' } });
  });
  it('Text.reverse — ref.reverse', async () => {
    await expectBehavior(script, { input: { id: '2', op: 'revRef', fr: 'c' } }, { output: { id: '2', 'ty': { result: 'Text' }, re: { result: 'edcba' }, to: 'c' } });
  });
  it('Text.reverse — reverse with emoji — scalar-level', async () => {
    await expectBehavior(script, { input: { id: '3', op: 'revEmoji', fr: 'c' } }, { output: { id: '3', 'ty': { result: 'Text' }, re: { result: 'b\u{1F600}a' }, to: 'c' } });
  });
  it('Text.reverse — reverse empty', async () => {
    await expectBehavior(script, { input: { id: '4', op: 'revEmpty', fr: 'c' } }, { output: { id: '4', 'ty': { result: 'Text' }, re: { result: '' }, to: 'c' } });
  });
  it('Text.reverse — bare reverse(const)', async () => {
    await expectBehavior(script, { input: { id: '5', op: 'revBare', fr: 'c' } }, { output: { id: '5', 'ty': { result: 'Text' }, re: { result: 'zyx' }, to: 'c' } });
  });

  it('Bang methods — additional — t.reverse!', async () => {
    await expectBehavior(script, { input: { id: '1', op: 'bangReverse', fr: 'c' } }, { output: { id: '1', 'ty': { result: 'Text' }, re: { result: 'olleh' }, to: 'c' } });
  });
  it('Bang methods — additional — t.trim_start!', async () => {
    await expectBehavior(script, { input: { id: '2', op: 'bangTrimStart', fr: 'c' } }, { output: { id: '2', 'ty': { result: 'Text' }, re: { result: 'hi  ' }, to: 'c' } });
  });
  it('Bang methods — additional — t.trim_end!', async () => {
    await expectBehavior(script, { input: { id: '3', op: 'bangTrimEnd', fr: 'c' } }, { output: { id: '3', 'ty': { result: 'Text' }, re: { result: '  hi' }, to: 'c' } });
  });
  it('Bang methods — additional — t.before!("-")', async () => {
    await expectBehavior(script, { input: { id: '4', op: 'bangBefore', fr: 'c' } }, { output: { id: '4', 'ty': { result: 'Text' }, re: { result: 'hello' }, to: 'c' } });
  });
  it('Bang methods — additional — t.after!("-")', async () => {
    await expectBehavior(script, { input: { id: '5', op: 'bangAfter', fr: 'c' } }, { output: { id: '5', 'ty': { result: 'Text' }, re: { result: 'world' }, to: 'c' } });
  });
  it('Bang methods — additional — t.replace_first!("a", "x")', async () => {
    await expectBehavior(script, { input: { id: '6', op: 'bangReplaceFirst', fr: 'c' } }, { output: { id: '6', 'ty': { result: 'Text' }, re: { result: 'xabaa' }, to: 'c' } });
  });

  // ═══════════════════════════════════════════════════════════════════════════════
  // Text.concat / Text.append! / Text.at
  // ═══════════════════════════════════════════════════════════════════════════════

  it('Text.concat — Text.concat(a, b)', async () => {
    await expectBehavior(script, { input: { id: '1', op: 'concatFunc', fr: 'c' } }, { output: { id: '1', 'ty': { result: 'Text' }, re: { result: 'hello world' }, to: 'c' } });
  });
  it('Text.concat — ref.concat(b)', async () => {
    await expectBehavior(script, { input: { id: '2', op: 'concatRef', fr: 'c' } }, { output: { id: '2', 'ty': { result: 'Text' }, re: { result: 'hello world' }, to: 'c' } });
  });

  it('Text.append! — t.append!(b) mutates ref', async () => {
    await expectBehavior(script, { input: { id: '1', op: 'appendBang', fr: 'c' } }, { output: { id: '1', 'ty': { result: 'Text' }, re: { result: 'hello world' }, to: 'c' } });
  });

  it('Text.at — Text.at(text, 1)', async () => {
    await expectBehavior(script, { input: { id: '1', op: 'atFunc', fr: 'c' } }, { output: { id: '1', 'ty': { result: 'Text' }, re: { result: 'e' }, to: 'c' } });
  });
  it('Text.at — ref.at(0)', async () => {
    await expectBehavior(script, { input: { id: '2', op: 'atRef', fr: 'c' } }, { output: { id: '2', 'ty': { result: 'Text' }, re: { result: 'h' }, to: 'c' } });
  });
  it('Text.at — at emoji — scalar indexed', async () => {
    await expectBehavior(script, { input: { id: '3', op: 'atEmoji', fr: 'c' } }, { output: { id: '3', 'ty': { result: 'Text' }, re: { result: '\u{1F600}' }, to: 'c' } });
  });

  // ═══════════════════════════════════════════════════════════════════════════════
  // Bang-form coverage — representative sample.
  //
  // The bang transform in pushExprOrBang is generic across all same-type-returning
  // methods, so we don't need to exercise every one. These cover the categories:
  // transform-of-self (upper!, reverse!), trim family, replace, before/after,
  // slice, repeat. If the bang machinery breaks, at least one of these will fail.
  // ═══════════════════════════════════════════════════════════════════════════════

  it('Text bang forms — same-type-returning mutators — upper! mutates ref to upper-cased', async () => {
    await expectBehavior(script, { input: { id: '1', op: 'upperBang', fr: 'c' } }, { output: { id: '1', 'ty': { result: 'Text' }, re: { result: 'HI' }, to: 'c' } });
  });
  it('Text bang forms — same-type-returning mutators — lower! mutates ref to lower-cased', async () => {
    await expectBehavior(script, { input: { id: '2', op: 'lowerBang', fr: 'c' } }, { output: { id: '2', 'ty': { result: 'Text' }, re: { result: 'hi' }, to: 'c' } });
  });
  it('Text bang forms — same-type-returning mutators — trim! mutates ref to trimmed', async () => {
    await expectBehavior(script, { input: { id: '3', op: 'trimBang', fr: 'c' } }, { output: { id: '3', 'ty': { result: 'Text' }, re: { result: 'hi' }, to: 'c' } });
  });
  it('Text bang forms — same-type-returning mutators — reverse! mutates ref to reversed', async () => {
    await expectBehavior(script, { input: { id: '4', op: 'reverseBang', fr: 'c' } }, { output: { id: '4', 'ty': { result: 'Text' }, re: { result: 'cba' }, to: 'c' } });
  });
  it('Text bang forms — same-type-returning mutators — repeat! mutates ref to repeated', async () => {
    await expectBehavior(script, { input: { id: '5', op: 'repeatBang', fr: 'c' } }, { output: { id: '5', 'ty': { result: 'Text' }, re: { result: 'ababab' }, to: 'c' } });
  });
  it('Text bang forms — same-type-returning mutators — replace! mutates all occurrences', async () => {
    await expectBehavior(script, { input: { id: '6', op: 'replaceBang', fr: 'c' } }, { output: { id: '6', 'ty': { result: 'Text' }, re: { result: 'xxbxx' }, to: 'c' } });
  });
  it('Text bang forms — same-type-returning mutators — replace_first! mutates first occurrence', async () => {
    await expectBehavior(script, { input: { id: '7', op: 'replaceFirstBang', fr: 'c' } }, { output: { id: '7', 'ty': { result: 'Text' }, re: { result: 'Xaa' }, to: 'c' } });
  });
  it('Text bang forms — same-type-returning mutators — before! mutates ref to prefix', async () => {
    await expectBehavior(script, { input: { id: '8', op: 'beforeBang', fr: 'c' } }, { output: { id: '8', 'ty': { result: 'Text' }, re: { result: 'hello' }, to: 'c' } });
  });
  it('Text bang forms — same-type-returning mutators — after! mutates ref to suffix', async () => {
    await expectBehavior(script, { input: { id: '9', op: 'afterBang', fr: 'c' } }, { output: { id: '9', 'ty': { result: 'Text' }, re: { result: 'bye' }, to: 'c' } });
  });
  it('Text bang forms — same-type-returning mutators — slice! mutates ref to range', async () => {
    await expectBehavior(script, { input: { id: '10', op: 'sliceBang', fr: 'c' } }, { output: { id: '10', 'ty': { result: 'Text' }, re: { result: 'bcd' }, to: 'c' } });
  });
  it('Text bang forms — same-type-returning mutators — concat! mutates ref to concatenated', async () => {
    await expectBehavior(script, { input: { id: '11', op: 'concatBang', fr: 'c' } }, { output: { id: '11', 'ty': { result: 'Text' }, re: { result: 'hello world' }, to: 'c' } });
  });
});

// Text.split and Text.lines give a List of Text.
describe('Text methods — split and lines', () => {
  const script = `
    @split = () -> result: Text.split("a,b,c", ",")
    @lines = () -> result: Text.lines("x\\ny")
    @count = { xs List[Text] = Text.split("a b", " "); return result: List.size(xs) }
  `;

  it('split gives a List of Text', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'split', fr: 'c' } },
      { output: { id: '1', re: { result: ['a', 'b', 'c'] }, ty: { result: ['%t', 'List', ['Text', 'Text', 'Text']] }, to: 'c' } },
    );
  });

  it('lines splits at line breaks', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'lines', fr: 'c' } },
      { output: { id: '1', re: { result: ['x', 'y'] }, ty: { result: ['%t', 'List', ['Text', 'Text']] }, to: 'c' } },
    );
  });

  it('the List is a List to the List functions', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'count', fr: 'c' } },
      { output: { id: '1', re: { result: 2 }, ty: { result: 'Integer' }, to: 'c' } },
    );
  });
});

// A Text or Blob function takes its subject and its other args by type: a value
// known to be something else is an error. A literal takes the form its slot asks for.
describe('Text methods — args are checked by type', () => {
  it("a subject that isn't Text", () => {
    expect(() => compileSource(`
      @f = (n Integer) -> { t Text = Text.slice(n, 0, 1); return t }
    `)).toThrow("'Text.slice' takes a Text, got an Integer");
  });

  it("Text.size of a value that isn't Text", () => {
    expect(() => compileSource(`
      @f = (n Integer) -> { k Integer = Text.size(n); return k }
    `)).toThrow("'Text.size' takes a Text, got an Integer");
  });

  it('a union with a member that isn\'t Text, as a param', () => {
    expect(() => compileSource(`
      @f = (v Text | Integer) -> Text.size(v)
    `)).toThrow("'Text.size' takes a Text, got Text | Integer");
  });

  it('an if of a Text and an Integer', () => {
    expect(() => compileSource(`
      @f = (n Integer) -> Text.size(if (n == 0) "z" else n)
    `)).toThrow("'Text.size' takes a Text, got Text | Integer");
  });

  it('a call replying a Text or an Integer', () => {
    expect(() => compileSource(`
      g = (n Integer) -> if (n == 0) "z" else n
      @f = (n Integer) -> Text.size(g(n))
    `)).toThrow("'Text.size' takes a Text, got Text | Integer");
  });

  it('a Text that may be null, guarded: fine', () => {
    expect(() => compileSource(`
      @f = (v Text | null) -> if (v != null) Text.size(v) else 0
    `)).not.toThrow();
  });

  it("an index that isn't an Integer", () => {
    expect(() => compileSource(`
      @f = (t Text) -> { u Text = Text.slice(t, "a", 1); return u }
    `)).toThrow("'Text.slice' arg 2 takes an Integer, got a Text");
  });

  it("a Text arg that isn't Text", () => {
    expect(() => compileSource(`
      @f = (t Text, n Integer) -> { b Boolean = Text.contains(t, n); return b }
    `)).toThrow("'Text.contains' arg 2 takes a Text, got an Integer");
  });

  it('a lambda param typed by its slot is checked', () => {
    expect(() => compileSource(`
      xs *List[Integer] = [1]
      @f = { r List = over(xs) (x) -> { Text.slice(x, 0, 1) }; return r }
    `)).toThrow("'Text.slice' takes a Text, got an Integer");
  });

  it('a Text literal fills a Blob slot', () => {
    expect(() => compileSource(`
      @f = () -> result: Blob.first("hello")
    `)).not.toThrow();
  });
});
