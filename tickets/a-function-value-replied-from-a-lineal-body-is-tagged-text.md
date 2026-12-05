---
created: 2026-12-04
---
# A function value replied from a lineal body is tagged Text

```brevity
@noop = () -->
  { }
end@noop
```

On js, `noop` replies its block's address, tagged as Text:
`{ re: ['#<:noop:@0>'], ty: ['Text'] }`. A function value's tag is its signature, as `test.get`
of a function gives (src/codegen/fn_signature.js). Its doc says `re: ['Anything']`, since
inferType has no type for a `Function` expression. Found on
`a-function-whose-reply-type-isn-t-inferred-is-seen-as-silent-from-another-file`; other
targets not checked.
