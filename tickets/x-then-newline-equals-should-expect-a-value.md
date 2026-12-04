---
created: 2026-12-02
commit: https://github.com/cambistry/brevity-lang/commit/2d3cbf047f4f6e4e7417422e612a2b81b2035267
---
# `x` then `=` on its own line should expect a value

After the lineal rework lands. `a-fence-where-a-value-is-expected-should-be-text` made `x =` at
the end of a line expect a value, and left `x` then `=` on its own line as the opener of the
lineal form.

Want: `x` then `=` on its own line expects a value too, as `x =` does. A fence that starts the
line after that `=` is text.

Done when: the lineal form opens however the lineal rework settles, `x`/`=` takes a value on
the next line, tests cover both, and the full suite is green.

This enables 

str 
=
=========
interpolated #{text}
=========

and

str
=
    ------
    RAW
    ------

etc.

