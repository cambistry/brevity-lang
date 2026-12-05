---
created: 2026-12-04
---
# Design: Pre-optimized compiler testing

We have added a compiler optimization step. We need a workflow convention/process that makes sure that the non-optimized test suite continues to compile and execute. I hesitate to say this should happen for every ticket. This likely breaks Rust caching - unless we simply don't cache the non-optimized runs.
