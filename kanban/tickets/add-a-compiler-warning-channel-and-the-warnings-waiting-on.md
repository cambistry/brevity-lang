---
created: 2026-11-01
---
# Add a compiler warning channel and the warnings waiting on it

Today: the compiler can only throw errors. These agreed warnings aren't built:

- A `!` or `.` function that has no definite write and rests only on a `~>` call. It compiles silently today.
- A `!` that returns its receiver's class without being the receiver, which is the one misread chain that still type-checks.
- The `add_child!` case from the session note.

**Want:** `compile` returns warnings alongside its output, and tests can assert on them. Decide how the CLI and Tensile display them.

**Tests:** a validation case for each warning, plus a check that clean code produces none.

## Decision (2026-11-30)

The user took each leaning:

1. **The channel:** the caller passes a list, `compile(ast, { warnings })`, and the compiler pushes
   `{ message, line }` onto it. No caller has to change.
2. **The CLI:** `opre build` prints each on stderr after a successful build, as
   `warning: <message> (<file>:<line>)`. Warnings never fail the build. The browser compiler logs
   them with `console.warn`.
3. **Tensile** reads the same list. How its UI shows them is its own ticket, in its repo.
4. **Two warnings,** at the declaration:
   - a `!` or `.` function with no definite write that rests only on a `~>` call;
   - a `!` that returns its receiver's class but isn't the receiver (`add_child!` returning the
     child; notes/mutation-suffix-2026-10-31.md, "Compile-time checks").

Each with a test, plus one that clean code gives none.
