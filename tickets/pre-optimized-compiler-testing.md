---
created: 2026-12-04
---
# Design: Pre-optimized compiler testing

Today: we have added a compiler optimization step.

Expect: a workflow convention/process that makes sure that the non-optimized test suite continues to compile and execute.

Decide: how often it runs. I hesitate to say this should happen for every ticket. This likely breaks Rust caching - unless we simply don't cache the non-optimized runs.
