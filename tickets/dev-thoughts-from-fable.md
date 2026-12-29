---
created: 2026-12-01
---
# Dev thoughts from Fable

1. One current spec.
   Expect: a single document written for someone implementing an actor in another language: message fields, address grammar and translation, ty, the service document, $new, $sub, $get/$set, ex.
   Today: that knowledge is spread across dated notes and the codegen.
2. A small mandatory core.
   Today: the op-chains note says every Opre actor must implement chains, with rollback. That is a heavy obligation for a 20-line greeter.
   Expect: adoption needs a minimal level (answer ops, reply, ex on a miss) with everything else declared as a capability in the document.
3. Language-neutral conformance vectors.
   Today: your tests already assert exact messages in and out.
   Expect: exported as JSON pairs, they become a suite a second implementation can run, which is what most protocols lack.
4. A real transport through the opre host.
   Today: Rust and Erlang already speak newline-delimited JSON on stdio; the host loads only .mjs.
   Expect: a stdio loader makes "any language" true, and forces the one encoding question the in-process path hides: today an Integer is a BigInt in the host and has no settled JSON form there.
5. A foreign actor as proof.
   Expect: a Python or Go actor, written by hand from the spec alone, beside a .bv root. Whatever was hard to write is the spec's bug list.
6. A thin helper per language.
   Today: relay.mjs destructures msg.op by hand and tracks reply ids in its own map.
   Expect: fifty lines of library, checked against the actor's own document, removes that.
