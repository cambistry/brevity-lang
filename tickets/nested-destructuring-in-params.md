---
created: 2026-11-29
---
# Nested destructuring in params

fn = ((x, y) = point Point) {}
fn = ((x, y) Point = point) {} \ not sure about this one
fn = ((x, y) Point) {} 
fn = ((x, y)) {} \ kinda fights against parenthesis transparency, but maybe
etc
