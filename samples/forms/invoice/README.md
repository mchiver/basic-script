# invoice

The lines of an invoice in a table. The amount of a line is worked out by a formula, with a discount from 100 pieces, and the table adds the amounts up.

**Shows:** `Table` and `TableColumn`: kinds of column (`Number`, `Money`, `Choice`), checks (`Required`, `Min`), a `Formula` that calls a function of the program, `Total`, `AddRow`, `SortBy`, `TotalOf`, the event `CellChanged`, and rows a person adds and removes.

**Run it:** open this folder in the Studio and press F5, or from `editor`:

```
npm run runner -- --folder ../samples/forms/invoice
```

Change a quantity to 100 or more, and type a new line into the empty row.

**Read more:** "The palette" in `docs/reference/forms.md`, on tables.
