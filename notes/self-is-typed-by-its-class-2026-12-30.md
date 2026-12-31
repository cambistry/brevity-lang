# `self` is typed by its class (2026-12-30)

Decided with the user (review of `fix-a-self-slot-in-a-reply-is-typed-actor-not-its-class`). Builds on
notes/a-send-needs-a-shape-2026-12-29.md: a call on a name typed `Actor` is refused until it is coerced.

- **In a class's function, and in a lambda there, `self` is an instance of the class.** A `self` slot in a
  reply, `return (self, 5)`, binds a name the caller can call (`a.get()`), as a whole `self` reply already
  was. Its wire tag is the instance's, `:~Box`.
- **A singleton's `self` stays `Actor`,** as do the file actor's and a block's. A call on it, replied as a
  slot, takes a coercion: `(a as { get () -> (Integer) }).get()`.

Open: `self` in a function a class inherits. Typed by the declaring class today, so a subclass's op on it is
refused; whether it is typed by the receiver's class is `fix-self-in-an-inherited-function-is-typed-by-the-base-class`.
