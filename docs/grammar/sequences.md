# Sequences

A `seq` is an ordered list of pattern references and optional item transforms. It is the reusable arrangement unit consumed by channels and by `section` roles.

```bax
pat verse_a = C4 E4 G4 .
pat verse_b = D4 F4 A4 .

seq verse = verse_a verse_b
channel 1 => inst lead seq verse
```

Item modifiers remain attached to the item they modify:

```bax
seq verse = verse_a:oct(-1) verse_b:inst(soft)
```

## Nested sequences

A sequence item may name another sequence. The referenced sequence expands recursively at compile time, in place, before playback or export. This is existing language behaviour; it does not add a runtime construct.

```bax
pat a = C4 D4
pat b = E4 F4
pat c = G4 A4

seq middle = a b
seq outer = middle c
channel 1 => inst lead seq outer
```

`outer` expands as `a b c`. Repetition and transforms on a nested item apply to the referenced sequence's expanded tokens:

```bax
seq varied = middle:oct(-1) c*2
```

Patterns and sequences may appear at any nesting depth supported by the fixed input and stack limits. Sequence names in `section` role item lists and Beginner `section … use …` forms follow the same expansion rules.

## Cycles

A sequence may not usefully contain itself, directly or through a cycle. When expansion reaches a sequence already being expanded, it skips that recursive reference and emits a warning in the `sequences` component:

```text
Circular sequence reference detected: '<name>' — skipping to avoid infinite loop.
```

The warning prevents unbounded recursion; it is not permission to rely on cycles as an arranging technique. Visual editors that create or rearrange nested sequences must reject an edit that would introduce a cycle before changing the source.

Expansion is deterministic for the same source and options. No pattern, AST, scheduler, or export semantics change when a sequence is nested.

## Read-only visual cases

`cat(...)` and `alias` have different editing rules from ordinary nested `seq` item lists. A visual arranger may refuse those expressions even though it supports nested sequences. Generated `<section>_<role>` sequences are also read-only in the Sequence Bank; edit the owning section role instead.
