---
created: 2026-12-21
---
# Explore: class as a tuple

Expect: not decided. The idea: a class can be thought of as a positional tuple composed of actors
and constructors.

It handles incoming messages from the tail, rather than the head.

A constructor is any function that returns a NEW actor.

(
  (
    *{ \\ superclass \\ } 
    (a Integer) -> *{ @a = { a } }
  )
  *{ @singleton_method = ... }
  (a Integer) -> *{ @a = { super + 1 } }
  (a Integer) -> *{ @a = { super + 1 } }
)

Could it be this simple? 

It means a function has an awareness of it's overload, and super climbs the chain.

Does this possibly work for non-constructor overloads as well?

(
  (x Integer) -> x
  (t Text) -> super(Integer(t))
)

This might fix some of the overload trickiness of Elixir when it comes to optional arguments. But that's just an intuition.
