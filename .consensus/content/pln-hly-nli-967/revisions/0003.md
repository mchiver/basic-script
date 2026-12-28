# The remaining controls

## What this is for

The owner's words, 2026-12-27: make a new plan for moving the remaining controls from WebStarter to BasicScript.

As the agent understands them: BasicScript's palette has the form and fourteen controls, brought over from WebStarter by the plan "Forms in the Studio". WebStarter has more. This plan brings over those that any host could use, so that a form written for BasicScript can have a grid, tabs, a tree and the rest, in a program run alone or in a host.

This draft is a frame. It says which controls come, which do not, and in what order. The detail of each step is worked out in a Subplan when its turn comes.

## What WebStarter has that BasicScript has not

Read on 2026-12-27 in `../webstarter.git`.

| Control | What it is | Where it is there |
|---|---|---|
| `Tabs`, `Tab` | Sheets one behind the other, each with a caption to choose it by; a tab can show a mark and a close button. | `plugins/page.panes.js` |
| `SplitPane` | Two controls with a divider between them that the user can move. | the same |
| `Tree` | Items in branches that open and close, given as paths. | the same |
| `WebFrame` | Another web page in a frame, and an exchange of messages with it. | the same |
| `Grid` | Cells by row and column number, as in a spreadsheet: typing, selecting, the clipboard, undo. | `plugins/page.grid.js` |
| `Table`, `TableColumn` | Records in named columns: kinds of value, checks, formulas written in BASIC, totals, sorting. | the same |
| `PropertyGrid` | Names and values in a list, each with the editor that fits it. | `plugins/page.properties.js` |
| `CodeEditor` | An editor for source text, built on CodeMirror. | `plugins/page.code.js` |
| `Html`, `Element` | A fragment written as HTML inside a form, and its named elements as controls. | `plugins/page.html.js` |
| `HtmlPage`, `ErrorPage`, `SettingsPage` | Whole pages of a WebStarter application. | several |

How they are built there:

- Each type is declared as the fourteen were: its properties, methods and events, what it may hold and where it may be put. That half comes over nearly as it is.
- Each is drawn with AngularJS and Bootstrap. That half is written new, with plain HTML and `forms/forms.css`, as it was for the fourteen.
- The grid keeps what it holds apart from how it is drawn, and its first half needs no screen. It is the largest piece by far.

## Which controls come

These come, with their names, properties, methods and events as WebStarter has them: `Tabs`, `Tab`, `SplitPane`, `Tree`, `Grid`, `Table`, `TableColumn`, `PropertyGrid`.

`CodeEditor` does not come. It is the editor of WebStarter's own Studio; a code editor among the controls is outside the scope of a scripting engine, and a multiline `TextBox` holds plain text.

`WebFrame` does not come: all it does is reach outside, and that is the business of `@mchiver/basic-script-access`, not of the palette.

`Html` is not built in this plan. The owner likes free-form HTML in a form, without any access to the outside, but it needs further consideration before it is built.

These do not come: `HtmlPage`, `ErrorPage` and `SettingsPage`. They are pages of a WebStarter application, made from its files, its errors and its settings, and no host but WebStarter has those.

## The steps

Each step leaves BasicScript working, and is built and accepted on its own. Every step brings its controls whole: the type, how it is drawn, its place in the Studio's toolbox and designer, its part of `docs/forms.md` and of `forms/gallery.html`, and its tests.

1. **Tabs and split panes.** `Tabs`, `Tab` and `SplitPane`. They are containers, so the designer learns to show the tab in front and to let another be chosen.
2. **The tree.** `Tree`.
3. **The grid.** `Grid`: what it holds first, then how it is drawn.
4. **The table.** `Table` and `TableColumn`, on the grid: kinds, checks, formulas, totals, sorting.
5. **The property grid.** `PropertyGrid`.

## What stays as it is

- A control is drawn with plain HTML and the forms runtime's own stylesheet, with no library. The engine and the forms runtime get no dependency.
- The forms runtime knows only the place it is given.
- The text is the form: a new control is written in a `Page` block as the fourteen are, and the designer changes only those lines.
- A host does not bring control types of its own. That stays outside this plan too.

## Decided by the agent

- The order of the steps: the small containers first, since the designer learns the most from them; the grid before the table, which stands on it.
- A formula of a `TableColumn` is worked out by the program's own `Runtime`, which the forms runtime already has.
- Where WebStarter's control leans on something only WebStarter has (its settings, its files under `app/`, its `Project`), the form of it that any host could use is found in the step's Subplan, or the member is left out and listed.
- Each step is drafted as a Subplan of this plan when its turn comes, with its own questions.
- No version step is part of this plan. Each step says whether it wants one, and the owner decides.

## Not in this plan

- `Html`, until it has been considered further; `WebFrame` and `CodeEditor`.
- `MsgBox` and `InputBox`, menus, and controls bound to data.
- Control types a host brings of its own.
- The other ways a form could appear in a web page, and the other open matters listed in the Readme.
