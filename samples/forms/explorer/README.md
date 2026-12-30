# explorer

A small library: a tree of kinds, authors and books on the left, and what is known of the chosen book on two tabs on the right.

**Shows:** `SplitPane` with a divider a person can move, `Tree` (`Items` as paths, `Expand`, `IsBranch`, the events `ItemSelected` and `ItemOpened`), `Tabs` and `Tab` (`Current`, `Marked`), a `TextBox` of several lines, and a `Dictionary` behind the form.

**Run it:** open this folder in the Studio and press F5, or from `editor`:

```
npm run runner -- --folder ../samples/forms/explorer
```

Click a book, type a note on the second tab, and choose another book: the note is kept, and the tab is marked.

**Read more:** "The palette" in `docs/reference/forms.md`, on trees, tabs and split panes.
