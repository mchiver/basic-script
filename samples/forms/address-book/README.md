# address-book

One of the three larger samples. People in a table that can be searched and sorted, and a second form to add or change one.

Three files make the program: `People.bas` keeps the people and knows nothing of forms, `PersonDialog.bas` changes one person, `AddressBook.bas` shows them.

**Shows:** a `Table` used to show records and not to type into (`Locked`), with a date column, a tick column and `SortBy`; a search box that filters with every letter; a second form shown `vbModal` from a function of its own, which gives back whether OK was pressed; `Validate()`, the `Enter` event, `DblClick`; buttons switched off when they have nothing to act on.

**Run it:** open this folder in the Studio and press F5, or from `editor`:

```
npm run runner -- --folder ../samples/forms/address-book
```

Search for "ely", double-click a row, change the town. Click a heading to sort.

**Read more:** "Forms on screen" and "The palette" in `docs/reference/forms.md`.
