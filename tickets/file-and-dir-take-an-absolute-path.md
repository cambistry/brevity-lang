---
created: 2026-12-16
commit: https://github.com/cambistry/brevity-lang/compare/main...t/file-and-dir-take-an-absolute-path
---
# `File` and `Dir` take an absolute path

`File(path)` and `Dir(glob)` take `./` and `../` from the file that names them and `/` from the
app's root (opre/file.mjs, opre/dir.mjs; notes/file-and-dir-are-host-services-2026-11-29.md). A
path a program is given on its command line is outside the app: the board's folder in
`board-should-take-a-file-path-and-run-multiple-instances`, built as
`"#{Command.cwd}/#{board}"`. They need a form for a path from the file system's root.

## Decisions (2026-12-16)

- **`/` in `File` and `Dir` is the file system's root.** `File("/Users/ada/boards/x/columns")`,
  `Dir("#{Command.cwd}/#{board}/tickets/*.md")`. A path from the command line, or one handed to
  Git or a shell, is the same string a File takes: one spelling per folder.
- **The app's root has no spelling in `File` and `Dir`:** `./` and `../` from the file cover an
  app's own files. Should something want the root, `Application.root` (an absolute folder) is
  the shape, not a path form.
- **`use` paths keep `/` as the app's root** (`use Process = "/system/process"`): they name actors
  in the app, not files.
- **A File's and a Dir's `path` read is its absolute path.**
- **Trust: any program may open any absolute path,** as a Node script may. A capability model is
  `file-and-dir-reach-only-what-the-host-grants` (To Do).

## Work

- `/` the file system's root in `File` and `Dir` alike (a glob's base too), on every target (the
  host answers them); the two `File("/…")` fixtures in `__tests__/opre/files` move to `./`.
- `path` answers the absolute path.
- The note: notes/file-and-dir-are-host-services-2026-11-29.md and its successors say `/` is the
  app's root; a dated note supersedes that for File and Dir.
- A representative per absolute path, shared with one reached relatively.
- Tests: read, write and a Dir's names through an absolute path outside the app, on js, erlang
  and rust through opre.

## Done

- `opre/file.mjs`, `opre/dir.mjs`: a path is resolved from the file that names it, `/` the file
  system's root (a glob's base too; `/*.md`'s is `/`). `path` answers the absolute path, the same
  whichever app asks. The host's `appRootOf` goes: nothing reads the app's root.
- `use` paths unchanged: `/` the app's root (`resolveActor`, `opre/host.mjs`).
- Note: notes/file-and-dir-absolute-paths-2026-12-16.md; the 2026-11-29 note's `/` line points to
  it.
- Tests: `__tests__/opre/files/absolute.test.js`, js, erlang and rust through opre: read and
  write a file outside the app, a Dir of a glob outside it, a file's absolute `path`.
  `files.test.js`: the representative reached by an absolute path is the one a relative path
  reaches; a file outside the app read; `path` the absolute path, for either app. `dir.test.js`:
  a glob by its absolute path is the relative one's Dir; a Dir outside the app; `path` absolute.
  The fixtures' two `File("/…")` paths move to `./` and an absolute path the test passes.

### Probed

One app, absolute paths under a scratch folder outside it (`P/far`), run on `main` and the branch
(rust, both, without the lambda, which fails its build: ²).

| Shape | main js | main erlang | main rust | branch js | branch erlang | branch rust |
|---|---|---|---|---|---|---|
| file level `top = File("/…/one.txt")`, read as Text | ✗¹ | ✗¹ | ✗¹ | ✓ | ✓ | ✓ |
| in a handler, interpolated `File("#{far}/two.txt")` | ✗¹ | ✗¹ | ✗¹ | ✓ | ✓ | ✓ |
| `:path = top` | `null`¹ | `null`¹ | `null`¹ | ✓ absolute | ✓ absolute | ✓ absolute |
| file level `Dir("/…/*.txt")`, `:names` | `[]`¹ | `[]`¹ | `[]`¹ | ✓ | ✓ | ✓ |
| in a lambda's body, `File("#{far}/#{n}")` read as Text | ✗ ex | ✗ ex | no build² | ✓ | ✓ | no build² |
| relative `File("../far/one.txt")`, its `path` | `/../far/one.txt` | same | same | ✓ absolute | ✓ absolute | ✓ absolute |

¹ `main` reads `/` from the app's root: the file is `<app>/…/one.txt`, which doesn't exist.
² `rust-a-file-read-as-text-in-a-lambda-doesn-t-build` (Exterminate): the as-Text bind in a
lambda's body, not the path.

Not probed: a class's function, a guard, named and positional args (`File` takes one, a path);
the deferred path. A `use` path with `/` is unchanged code.
