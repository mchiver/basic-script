# calculator

A pocket calculator. The keys sit in a grid; the arithmetic is in a class that knows nothing of the form.

**Shows:** a `Layout` with columns, cells filled in order and a control that spans a row (`Cell = "A1:D1"`), button styles, many event procedures that share one `Sub`, and the rules kept apart from the form in a class of their own (`Calc.bas`).

**Run it:** open this folder in the Studio and press F5, or from `editor`:

```
npm run runner -- --folder ../samples/forms/calculator
```

Try 7 * 6 =, and then / 0 =.

**Read more:** "The palette" in `docs/reference/forms.md`, on where a control sits.
