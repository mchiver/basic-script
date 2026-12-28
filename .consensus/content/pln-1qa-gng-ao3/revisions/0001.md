# Controls 2: The tree

Step 2 of "The remaining controls". When it is done, the palette has one more control, `Tree`, with the name, properties, methods and events WebStarter has for it. It is drawn by BasicScript, runs wherever forms run, and is laid out in the Studio's designer.

## What you will see

```basic
Page Home
    Tree treFiles
        Items = Array("pages/about.html", "pages/index.html", "images/", "readme.txt")
    End Tree

    Sub treFiles_ItemSelected(path As String)
        Debug.Print path
    End Sub

    Sub treFiles_ItemOpened(path As String)
        Debug.Print "open " & path
    End Sub
End Page
```

**Tree**

- `Items` is a list of paths. The parts of a path are the branches: `"pages/about.html"` makes a branch `pages` with `about.html` in it. A path that ends in `/` is a branch even with nothing in it. The items are shown in the order they are given.
- A branch opens and closes by its arrow, and by a double click. A new tree shows its branches closed.
- `Selected` is the path of the selected item, or `""`. A script sets it to select one, which opens the branches that lead to it. A path the tree does not have is refused with a message that names it.
- `Expand(path)` opens a branch and those that lead to it; `Collapse(path)` closes one; `IsBranch(path)` says whether an item can hold others.
- A click selects an item and raises `ItemSelected(path)`. A double click on an item that is not a branch, or Enter on it, raises `ItemOpened(path)`. What a script does raises nothing.
- Keys, with the focus in the tree: up, down, Home and End go to another item; right opens a branch, or goes into an open one; left closes a branch, or goes to the one around it; Enter opens.
- A tree that is not `Enabled` shows its items and takes neither clicks nor keys.

**In the Studio**

- `Tree` is in the toolbox, with the other controls. A new one is named `tre1`.
- `Items` is set in the property list as `List` of a `ListBox` is, and the drawn form shows them.
- Completion, tips and the marking of mistakes know it, as they know the others.

## How it is built

- **The type** comes from WebStarter's `plugins/page.panes.js` nearly as it is, into `forms/palette.js`.
- **How it is drawn** is written new in `forms/view.js` and `forms/forms.css`, with plain HTML.
- **`docs/forms.md`** gains it in its table of the palette, and **`forms/gallery.html`** shows it.
- The designer needs nothing new for it.

## Not in this step

- Pictures beside the items, items that can be renamed or dragged, several items selected at once, and items loaded only when a branch opens. WebStarter's tree has none of them.
- The grid, the table and the property grid: the next steps.

## Decided by the agent

- **Size.** In a cell of a `Layout` the tree fills the cell. Where controls follow each other it is as high as its `Height` says, or 200 pixels when it says nothing. Items that do not fit are scrolled to.
- When `Items` is set anew, a branch that was open and is still there stays open, and what was selected stays selected if it is still there.
- A new `Tree` from the toolbox has no items.
- No new dependency. Nothing is published in this step; whether the version steps is asked when it is accepted.

## How it is checked

- Root `npm test`: items made into branches, `Selected` and what it refuses, `Expand`, `Collapse`, `IsBranch`, under Node with no screen.
- `npm run test:browser`: the tree drawn; a branch opened and closed; an item selected by click and by the keys; a double click and Enter; not enabled; light and dark.
- `editor` `npm test`: a tree from the toolbox, `Items` set in the property list, and a program with a tree run with F5.
- By hand: `forms/gallery.html`, and a form with a tree in the Studio.
- The whole suites once at the end.
