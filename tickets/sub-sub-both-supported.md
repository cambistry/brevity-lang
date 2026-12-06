---
created: 2026-12-06
commit: https://github.com/cambistry/brevity-lang/commit/4550165e042897be2235d9eb69483bee9b16bc76
---
# sub()... / sub... both supported

sub... is spelled differently depending on use of parentheses:

sub... c.val, (v) -> { @last <- v }

BUT

sub(c.val, (v) -> { @last <- v })...
