# Controls 1: Tabs and split panes

Step 1 of "The remaining controls". When it is done, the palette has three more controls, `Tabs`, `Tab` and `SplitPane`, with the names, properties and events WebStarter has for them. They are drawn by BasicScript, run wherever forms run, and are laid out in the Studio's designer.

## What you will see

```basic
Page Home
    Tabs tabsMain
        Tab tabNotes
            Caption = "Notes"
            TextBox txtNote
            End TextBox
        End Tab
        Tab tabLog
            Caption = "Log"
            CanClose = True
        End Tab
    End Tabs

    Sub tabsMain_TabChanged()
        Debug.Print tabsMain.Current
    End Sub
End Page
```

**Tabs and Tab**

- A row of captions, and under it the sheet of the tab in front. A click on a caption brings its tab to the front and raises `TabChanged`.
- `Tabs.Current` is the name of the tab in front; a script sets it to choose one. A tab that is not `Visible` has no caption; one that is not `Enabled` cannot be chosen.
- `Tab.Caption`; `Tab.Marked` shows a dot after the caption, for unsaved changes and the like; `Tab.CanClose` shows a close button, which raises `TabClose(tab)`. The tab stays until a script removes it.
- A tab behind the others keeps what the user did in it.
- Keys, with the focus on a caption: the left and right arrows, Home and End choose a tab; Delete asks to close one that can close.
- `Tabs` holds only tabs, and a `Tab` sits only in `Tabs`. The other way is refused, in a script and in the designer, with a message that says where the control belongs.

**SplitPane**

- Two controls with a divider between them, side by side (`Direction = "Horizontal"`) or one above the other (`"Vertical"`).
- `Position` is the size of one pane, in pixels or as a percentage such as `"30%"`; `Sized` says which of the two it is; the other takes the rest. `MinSize` is how small the user can make a pane.
- The user drags the divider, or moves it with the arrow keys. That raises `Resized`, and `Position` has the new size, in the unit it was written in.
- It holds two controls and no more. To put several in a pane, a container goes there.

**In the Studio**

- All three are in the toolbox under Containers. A `Tab` can be dropped only on `Tabs`; a third control on a `SplitPane` is refused.
- On the drawn form, a click on a caption shows that tab, so that its sheet can be laid out. That changes what the designer shows, not the text.
- The properties are set in the property list, `Position` included.
- Completion, tips and the marking of mistakes know the three, as they know the fourteen.

## How it is built

- **The types** come from WebStarter's `plugins/page.panes.js` nearly as they are, into `forms/palette.js`.
- **How they are drawn** is written new in `forms/view.js` and `forms/forms.css`, with plain HTML, as for the fourteen.
- **The designer** learns one new thing: a control that shows only one of its children at a time.
- **`docs/forms.md`** gains the three in its table of the palette, and **`forms/gallery.html`** shows them.

## Not in this step

- The tree, the grid, the table and the property grid: the next steps.
- Dragging a caption to another place, and dragging the divider in the designer. In the designer, the order of the tabs is changed as that of any controls, and `Position` in the property list.

## Decided by the agent

- **Size.** In a cell of a `Layout`, `Tabs` and `SplitPane` fill the cell, as in WebStarter. Where controls follow each other, `Tabs` is as high as its highest sheet needs, and a `SplitPane` is as high as its `Height` says, or 240 pixels when it says nothing.
- A new `Tabs` from the toolbox is empty; tabs are dropped on it.
- New controls are named `tabs1`, `tab1`, `spl1`, in the manner of the fourteen.
- No new dependency. Nothing is published in this step; whether the version steps is asked when it is accepted.

## How it is checked

- Root `npm test`: what each type holds and refuses, `Current`, `Position` and its refusals, the events, under Node with no screen.
- `npm run test:browser`: the three drawn; a caption clicked and chosen with the keys; the close button; a tab behind keeping its content; the divider dragged and moved with the keys; light and dark.
- `editor` `npm test`: the three from the toolbox; what is refused; a caption clicked in the designer; a program with tabs and a split pane run with F5.
- By hand: `forms/gallery.html`, and a form with both in the Studio.
- The whole suites once at the end.
