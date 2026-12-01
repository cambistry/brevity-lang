---
created: 2026-11-30
---
# A lambda is callable at its qualified address

A lambda passed as a value, or a `{{ }}` slot, is callable today at a flat `:@N`, numbered across
the actor. Its `from` is the qualified address under its enclosing scope (`:g:@0`; see
`a-function-s-calls-come-from-the-function`). Make the callable address match, so a lambda has
one address everywhere. Check what the host and the dom/browser hole readers address.
