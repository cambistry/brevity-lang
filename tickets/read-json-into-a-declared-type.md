---
created: 2026-12-28
---
# Read JSON into a declared type

From `the-brevity-board-polls-the-branch-and-keeps-a-local-copy` (the user, 2026-12-28).

Today: a page reads GitHub's API (`HTTP.get`, a Text of JSON), and Brevity has no way to read it:
the board hands the text to the JS grant, as an escaped JS string literal, to parse.

Expect: Brevity reads JSON into a declared type:

```brevity
term Entry(path: Text, sha: Text, type: Text)
term Tree(sha: Text, tree: List[Entry])
t Tree = Tree.from_json(HTTP.get(url))      \ the spelling is this ticket's to settle
```

Decide (the user's): the spelling (a function of the type, of `Text`, or a `JSON` service); what a
field the JSON lacks or a value of another type does (an `ex`, as a failed call does); whether
fields the type doesn't name are ignored; a JSON key that isn't a Brevity name.

Done when: the board reads the API's head and tree with it, and the JS grant parses nothing.
