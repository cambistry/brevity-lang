---
created: 2026-12-01
---
# Review entire test suite for unneeded wrapper functions around test subjects 

Preference is to exercise the feature directly from Opre, rather than through a public interface function.

Obviously, this only applies to testing public functions and members.

But: when the purpose of the public hook function is to simply query something, the `test` key should be preferred.
