# like-vb

One small task, a stock list, with next to each part of it the way Visual Basic 5 would write it. For someone who brings a program over.

**Shows**, each with the Visual Basic form in a comment above it: a class in place of `Type`; `Sub New` with arguments and `Inherits`; statements outside procedures; `Dictionary` without `CreateObject`; no file statements; `Debug.Print` and how it writes numbers; `Select Case` and a `Sub` in place of `On ... GoTo` and `GoSub`; `Mid` as a function only; numbers that are doubles until they are stored; `Err.Line` in place of `Erl`.

**Run it** from the folder of the repository:

```
node bin/basic.js --call Main samples/language/like-vb/LikeVB.bas
```

What it prints is in `expected.txt`.

**Read more:** "Differences from Visual Basic" in `docs/reference/language.md`, which has the whole list.
