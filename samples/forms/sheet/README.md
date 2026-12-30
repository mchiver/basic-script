# sheet

A small spreadsheet for a household's costs. The grid does the typing, selecting, copy and paste and undo; the script checks what is typed and adds the months up.

**Shows:** `Grid`: `Headings`, `RowCount`, `ColumnCount`, `FrozenColumns`, `Cells(row, column)`, the events `CellValidating` (with `CellErrors`), `CellChanged` and `CurrentCellChanged`, `Undo` and `Redo`, `Validate`, and `Value`, the whole content as text.

**Run it:** open this folder in the Studio and press F5, or from `editor`:

```
npm run runner -- --folder ../samples/forms/sheet
```

Type a word or a number below zero into a month and press Check. Select a few cells, copy them and paste them elsewhere; then Undo.

**Read more:** "The palette" in `docs/reference/forms.md`, on grids.
