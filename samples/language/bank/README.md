# bank

An account that is paid into and out of, warns when it runs low, and refuses to pay out more than it has.

**Shows:** a class with a private field, `Sub New`, a read-only property, events (`Event`, `RaiseEvent`) heard through `WithEvents`, an error of one's own raised with `Err.Raise` and caught with `On Error GoTo`, and two files that form one program.

**Run it** from the folder of the repository, the two files in this order:

```
node bin/basic.js --call Main samples/language/bank/Account.bas samples/language/bank/Main.bas
```

What it prints is in `expected.txt`.

**Read more:** "Classes and objects", "Events" and "Error handling" in `docs/reference/language.md`.
