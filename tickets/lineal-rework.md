---
created: 2026-12-02
---
# lineal and function/constructor rework

Brief:

Introduced the --> operator, which opens a lineal body, closed only by an explicit end#name statement, or by the end of file

The lambda arrow is now REQUIRED for ALL functions and constructors that take arguments.

Delimited Changes
-----------------

fn = () -> {}
fn = {}
fn = single_arg -> expression
fn = single_arg -> {}
fn = () {} \ NOW A COMPILER ERROR. Must use ->.

ctor = *() -> {}
ctor = *{}
ctor = *() {} \ compiler error

Lineal Forms
------------

(
  param
  param
) -->
lineal body

(params) -->
lineal_body

(
  param
  param
) -> 
single-expression-tail

(
  param
  param
) -> {
 body
}

single_arg -->
lineal_body

*(
  params
) -->
lineal_body

*(
  params
) -> 
single_expression \ not sure how much use this is!

*(
  params
) -> {
  body
}

*() --->
lineal_body

*()
--->
lineal_body

*() -> single_expression

*() -> { body }

*{ body }

No function or constructor header syntax or *{} or {} at the beginning of a file is implicitly an actor body (not a constructor), as at present.

