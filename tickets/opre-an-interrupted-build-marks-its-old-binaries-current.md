---
title: "Opre: an interrupted build marks its old binaries current"
created: 2026-12-14
---

## Bug

`build` (`opre/host.mjs`) writes each file's record (`build.<target>.json`: source, compiler, key)
as it generates the file, then compiles every binary at the end (`compileBeams`,
`compileBinaries`). A build stopped between the two (a cargo or erlc error, Ctrl-C in rust's
8-minute board build) leaves records naming the new source and compiler beside the old binaries.
The next run finds `sameSource`, the key matching and the binary present, and runs the old binary.

Seen on rust (2026-12-14): after a rebase, the board's actors ran a build from before it, sending
`op: ['…', '$new'], ty: ['Text']` and panicking on `re: '--print'` (`bv_as: as List[Text]: got
Text`). Nothing said the build was stale.

## Want

A record is written only once its binary is built from the code it names (or a binary carries its
key, and a mismatch rebuilds). A test: a build whose binary step fails, then a build that must
rebuild.
