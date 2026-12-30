# careful

Prices a list of orders that is partly wrong, and deals with the mistakes in each of the three ways the language has.

**Shows:** `On Error GoTo` with a handler that looks at `Err.Number`, `On Error Resume Next` with a check after the statement, `Resume` to try a statement again, `On Error GoTo 0`, errors of one's own with `Err.Raise`, and passing on an error a handler does not know.

**Run it** from the folder of the repository:

```
node bin/basic.js --call Main samples/language/careful/Careful.bas
```

What it prints is in `expected.txt`.

**Read more:** "Error handling" in `docs/reference/language.md`.
