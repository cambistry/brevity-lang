# The runtime shaken to what a program reaches (2026-12-04)

Carries out `bundle-size-stratification-2026-05-09.md`, mechanism 1 and 2 (per-feature gating, the
transitive use graph), by its reframe: packaging, not analysis.

## Decision

- **Units by text.** A target's runtime is cut into its top-level declarations: a line at column 0
  that declares something, to the next one, with the comments (and, on rust, the attributes) just
  above it. A unit is kept when one of its names appears as a word in what is kept already,
  starting from the program; to a fixed point. `src/codegen/shake.js`, one mechanism for each
  target, with its own reading of a declaration line.
- **No per-feature flags.** The flags it replaces (js `needsPreamble`, `needsListPreamble`) guessed
  at use from the AST; the program's own text says exactly what it calls.
- **A name in a string counts.** Conservative: a unit is only lost to a name built from parts at
  run time, which the runtime doesn't do.
- **js:** the preambles shaken against the program's classes. A hello-world's runtime goes from
  about 31 KB to 7.6 KB.
- **rust:** the whole file shaken from `fn main`. An `impl`, of a trait or not, belongs to the type
  it's for: a trait's methods are called with no word for the trait (`collect` builds through
  `FromIterator`), so a type brings each impl it has, and the impl names its trait. `use` lines
  are always kept. A hello-world goes from 112 KB to 75 KB; rustc type-checks only what's reached.
- **erlang:** nothing to do. Its runtime is one shared module (`brevity_rt`), compiled once and
  imported, so a program pays nothing for what it doesn't call.

## Open

- js per-member shaking inside a runtime object is not needed: `_List` holds only its core (cells,
  conversion, the async folds), and the List functions are top-level units already.
- The actor class's own dispatch and queue machinery is most of what's left of a js hello-world
  (about 36 KB). That is the note's stratification and direct-call work, not shaking.
