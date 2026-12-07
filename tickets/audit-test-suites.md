---
created: 2026-12-07
---
# Audit test suites for speed

Things have gotten really slow, and I don't think this is just because of the growth of the test suite.

First things to check is if new test files (in the last few weeks) follow the fixture pattern
of just one or a couple actual actor builds per test file.

Then, review optimizations that were made a few weeks ago, to see if they have gotten undermined.

We were running the full suite when warmed up in 2-3 minutes, and now it is at 15+.
