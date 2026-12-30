---
created: 2026-12-29
commit: https://github.com/cambistry/brevity-lang/compare/main...t/fix-a-catch-s-body-has-less-code-than-a-body-on-every-target
---
# Fix: a `catch`'s body has less code than a body, on every target

Found working the send-back of `each-target-decides-where-a-body-ends`, which it blocks: that ticket
lowers a silent function's bare `return` to a `catch` its body is (`catch #return { … #return … }`),
so the function's whole body goes through the `catch`'s code.

Problem: each target writes a `catch`'s body with a copy of a body's statement code of its own
(js `genCatchBodyStmt`, erlang `genErlCatchBodyExpr`, rust `genRustCatchBodyStmt`), holding less.

```brevity
n *Integer = 0
g. = { n <- n + 1 }
pair = () -> { return 1, k: 2 }
@rebind. = (k Integer) -> {
  catch #a {
    x = k
    if (k > 9) #a
    x = x + 1
    n <- x
  }
}
@destr. = (c Boolean) -> {
  catch #a {
    if (c) #a
    a, :k = pair()
    n <- a + k
  }
}
@launch. = (c Boolean) -> {
  catch #a {
    if (c) #a
    g...
  }
}
```

On `main` (a2e511fa6), each a new actor, then `n`:

| | js | erlang | rust |
|---|---|---|---|
| `rebind.(3)` | the module doesn't load (`const x` twice) | `n` 0 | the build fails |
| `destr.(false)` | refused ("catch body: unsupported statement DestructureAssign") | refused, the same | refused, the same |
| `launch.(false)` | refused (… LaunchStatement) | refused, the same | refused, the same |

A void `catch`'s last line is read as its value: an `over` written last is refused ("'over' maps each
element to its function's value, and this function may reply '()'"), where in a silent function's
body it's a statement.

Expect: a `catch`'s body is a body: each target writes its lines with the code a body's lines have
(its binds and rebinds, named as the body's are, destructures, launches, guards, writes, loops,
local functions), the label's exit the one thing its own; a void `catch`'s last line a statement.
Each row then replies `n` 4, 3 and 1.

Tests: a runtime test of each row and of the `over`, every target, in `__tests__/keywords/catch.test.js`.

## Done

On `t/a-body-ends-alike-on-every-target` (the parent's branch), commit "A catch's body is a body".

1. **A `catch`'s lines are a body's,** written by the code that writes the body it stands in, but
   the label's exit and a value `catch`'s last line, its value, which stay the `catch`'s own:
   - js: `genLocals` and `genFunctionBodyCode` lend their line functions (`localsLine`,
     `functionBodyLine`) as `ctx.bodyLine`, with the scope they mint names in; `genCatchStatement`
     writes its lines with it in that scope (a branch's names put in it while it runs), and puts the
     scope back after, the `catch`'s names its own. A branch of an `if` holding the exit
     (`genBranchAsStmts`) is written with it too, its names its own.
   - erlang: `genErlCatchStatement` writes the body with `genLocals`, as a branch's, its SSA
     environment the body's own (`branchSSAEnv`); a branch of an `if` holding the exit
     (`genErlBranchExpr`) the same. A label's exit written as a line carries its value
     (`#f(42)`), which only the `catch`'s code did.
   - rust: `genRustCatchBodyStmt` keeps the label's exit, an `if` holding it, a nested `catch` and a
     loop; any other line is `genRustBodyStatement`'s, as a branch's.
   - A `catch` as a statement in a branch: erlang's `genIfBlockBody` and rust's
     `genRustIfStatementLines` and inlined-call body take one.
2. **What a `catch` gives** (src/branch_order.js, src/type_infer.js `lowerBodyValues`): a line of it
   giving a value that isn't the `catch`'s is a statement, each but a value `catch`'s last (an `over`
   written last in a void one is one); a void `catch` written last in any body is a statement, and
   the body ends on no value, as past a lone `if`.
3. `__tests__/codegen/decides_nothing_allowlist.json`: three places moved with js's loops into
   `localsLine` and `functionBodyLine`, their tickets kept.

Tests, in `__tests__/keywords/catch.test.js`, every target: "a catch's body binds, rebinds, takes a
reply apart, launches and runs an over as a body does", "so does one in a branch, a loop's body, an
over's function and a lambda", "so do a value catch's lines but its last, and a branch holding the
exit"; in `__tests__/front/keywords/catch.front.test.js`, "a void catch's lines".

### Probed

Run on js, erlang and rust, on `main` (a2e511fa6) and the branch; `n`, or the reply, after each.

| Shape, in a `catch` | `main` js / erlang / rust | branch, all three |
|---|---|---|
| a bind, then its rebind (`rebind.(3)`) | the module doesn't load / `0` / the build fails | `4` |
| a reply taken apart (`destr.(false)`) | refused each ("unsupported statement DestructureAssign") | `3` |
| a launch (`launch.(false)`) | refused each (… LaunchStatement) | `1` |
| an `over` written last (`withOver!(3)`) | refused each ("'over' maps each element…") | `33` |
| an exit in an `if` nested in a branch (`inner.(false)`) | `100` each | `100` |
| in a writer lambda, a branch, a loop's body, an `over`'s function, a class's writer (`lam!`, `inBranch!`, `inLoop!`, `inOver!`, `box`) | js and erlang refused (the destructure), rust refused ("void catch #a carries no value") | `3`, `13`, `19`, `24`, `3` |
| a value `catch`'s rebind, destructure and launch, bound and as a body's value (`val!(3)`, `val!(10)`, `tail(3)`, `tail(10)`) | refused each (the destructure) | `8`, `1`, `6`, `0` |
| a destructure and a launch in a branch holding the exit (`exitBranch!`) | refused each | `4`, `100` |
| the `catch` tests (`keywords/catch`, `label`) | | pass, every target |
