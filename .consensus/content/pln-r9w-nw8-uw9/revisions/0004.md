# Samples

## What this is for

The owner's words, 2026-12-29, from the chat: "i have added a folder `samples` so that we can make a bunch of smaple projects. these should cover pure basicscript programs, programs with forms, and examples of host integration. they should demonstrate various aspects of basicscript. make a plan and start coming up with ideas for samples."

As the agent understands them: the folder `samples` is to hold many small projects that a person can open, run and read to learn what BasicScript does. They are of three kinds: programs in the language alone, programs with forms, and applications that run scripts (hosts). Between them they should show the language, the forms and what a host gets, each sample showing something the others do not. This plan says how a sample is made, and lists ideas. The list is a first one, to be cut, added to and put in order.

## What a sample is

- **A folder of its own** under one of three folders: `samples/language/`, `samples/forms/`, `samples/hosts/`. Its name says what it is: `samples/language/word-count/`.
- **Something a person can run in one step**, and the sample says the step:
  - A program in the language alone runs from the command line (`node bin/basic.js`), and in the Studio or the Runner with its folder opened.
  - A program with forms runs in the Studio or the Runner with its folder opened (F5).
  - A host is a small JavaScript program beside its scripts: for Node, one file started with `node`; for a browser, one page opened from the folder.
- **A `README.md` of a few lines**: what the sample shows, how to run it, and where in `docs/language.md`, `docs/forms.md` or the root `README.md` the thing it shows is described.
- **Small, with three exceptions.** A sample shows one aspect and is read in a few minutes. One sample of each kind is larger, a program that looks like real work, to show that the pieces hold together: `calculator` among the programs in the language alone, `address-book` among the forms, `plugins` among the hosts. Each is built after the small ones of its kind. In every sample the comments say why a line is there, for a reader who knows another BASIC or none.
- **Its own subject.** No sample is about Consensus or WebStarter. Each host sample invents a small application of its own (a thermostat, a shop's till, a drawing board).
- `samples/README.md` lists every sample in one table: its name, its kind, what it shows.
- **A script reaches outside only through objects the sample writes itself.** No sample uses `@mchiver/basic-script-access`; samples of it belong in that package's repository. `samples/README.md` points to it, in one line, as what a real host gives its scripts for files, programs and the web.

## Ideas: programs in the language alone

Each prints what it does with `Debug.Print`.

| Sample | What it does | What it shows |
| --- | --- | --- |
| `hello` | Greets, counts, and prints a small table. | Variables, `If`, `For`, `Do`, `Debug.Print`: the five-minute tour as a program. |
| `word-count` | Counts the words of a text and prints the most frequent. | Text functions, `Split`, `Dictionary`, sorting an array. |
| `calendar` | Prints the calendar of a month. | Dates and times, `Format`, `Select Case`. |
| `report` | Prints an invoice in aligned columns. | `Format` with its patterns, `Currency`, `Const`, `Enum`, a class with public fields where VB would use a `Type`. |
| `sorting` | Sorts the same numbers three ways and counts the steps. | Arrays, `ReDim Preserve`, `ByRef`, recursion. |
| `life` | Runs a few generations of the game of Life. | Arrays of two dimensions, nested loops, `Mod`. |
| `hanoi` | Solves the Towers of Hanoi. | `Sub` and `Function`, recursion, `Optional`, `ParamArray`, named arguments. |
| `bank` | Accounts that pay in, pay out and refuse. | A class, `Property Get` and `Let`, events and `WithEvents`, `Err.Raise`. |
| `shapes` | Circles, squares and triangles that say their area. | Inheritance, `Overrides`, an `Interface`, `TypeOf`, a `Collection` of objects. |
| `careful` | Reads values that are partly wrong and reports each mistake. | `On Error GoTo`, `Resume Next`, the `Err` object, errors of one's own. |
| `calculator` | Works out `2 * (3 + 4) ^ 2` from its text. | A larger program in several files: a module for the words, a class for the reading, `Private` and `Public` between modules. |
| `queue` | A shop's queue served by two tills, minute by minute. | A simulation: classes working together, `Static`, `Rnd` with a seed, `With`. |
| `like-vb` | The same small task written the way VB 5 would and the way BasicScript wants it. | The differences from Visual Basic, side by side. |

## Ideas: programs with forms

| Sample | What it does | What it shows |
| --- | --- | --- |
| `hello-form` | A name, a button, a greeting. | A `Page` block, `Label`, `TextBox`, `Button`, an event procedure. |
| `converter` | Converts temperatures as they are typed. | `Change` and `Validating`, `Required`, `Error`, `Enabled`. |
| `calculator` | A pocket calculator. | A `Layout` of cells, many buttons handled by one procedure, `KeyDown`. |
| `to-do` | A list of things to do: add, tick, remove. | `ListBox`, `CheckBox`, `Add` and `Remove` of controls while the program runs. |
| `address-book` | Records in a table, with a form to change one. | `Table` and its columns, sorting, a second form shown modal (`Show vbModal`) that gives a value back. |
| `invoice` | Lines with a quantity and a price, and a total. | A `Table` with a formula and totals. |
| `sheet` | A small spreadsheet. | `Grid`: cells, ranges, the clipboard, undo. |
| `explorer` | A tree on the left, what is chosen on the right. | `Tree`, `SplitPane`, `Tabs`. |
| `inspector` | An object of the script, its properties changed and its methods called by hand. | `PropertyGrid`, `Automatable`. |
| `address-box` | An address written once and used on two forms. | A `Control` block: a control of one's own, with its own properties and events. |
| `tic-tac-toe` | The game, against the program. | Controls made in a loop, a class for the rules apart from the form. |
| `settings` | A dialog of options in tabs, with OK and Cancel. | `Tabs`, `Panel`, `Row` and `Column`, `Validate()` of a whole form, light and dark. |

## Ideas: hosts

Each is an application, however small, with its scripts beside it.

| Sample | What it does | What it shows |
| --- | --- | --- |
| `smallest` (Node) | Compiles one script, runs it, calls one procedure, prints. | `compile`, `load`, `run`, `call`, `host.print`: all a host must do. |
| `thermostat` (Node) | A thermostat whose rules are a script: the application reports temperatures, the script switches the heating. | Objects handed to a script (`globals`), their events (`hostListen`), a procedure called if it is there (`runtime.has`). |
| `till` (Node) | A shop's till that gives each script the day's sales to read. | `BasicScript.data`: a frozen copy against an object handed over as it is; `types`. |
| `runaway` (Node) | Runs scripts that never end, take too long, or fail, and survives each. | `maxSteps`, `maxMs`, `abort`, a `signal`, the errors a host catches, the stack of a script. |
| `doorman` (Node) | A script asks to read a file; the application asks the person, and allows or refuses. | The gate: `runtime.ask`, `host.allow`, error 70 in the script. |
| `plugins` (Node) | An application that loads every script of a folder as a plugin of its own, and loads them again when one changes. | One `Runtime` for each plugin, several files as one program, one plugin failing while the others go on. |
| `menu` (Node) | An application that makes its menu from what a script's object offers. | Automation: `runtime.members`, `runtime.invoke`, `Automatable`. |
| `formulas` (Node) | A price list whose prices are formulas written in BASIC. | BasicScript as a language of expressions inside an application: many small scripts compiled once and called often. |
| `watch` (Node) | Runs a script under a debugger of its own and prints each line with its variables. | `runtime.debug`: breakpoints, steps, reading values. |
| `with-studio` (Node) | The thermostat again, opening the Studio on its own scripts. | `adapter.listen`, the `world` that describes the host's objects, debugging a live application, reload on save. |
| `drawing-board` (browser) | A page with a text box of BASIC and a canvas: the script draws with a pen the page hands it. | The engine in a page by script tags; a host object with methods; limits, so that a loop cannot freeze the page. |
| `page-with-forms` (browser) | A page that gives a script's forms a place in itself. | The forms runtime in a page: `forms.create({ place })`, `forms.runtime`. |
| `page-with-studio` (browser) | A page with an application and the Studio's workbench in it. | The Studio as a library: `workbench.attach`. |

## How it is built

- **In batches, straight from this plan.** The owner, 2026-12-29: "we dont need to detail this too much. just start building it." So a batch has no Subplan: it is built, and one short build log on this plan says what it holds. A batch is committed when its log is resolved, and the plan stays Working until the list is done or the owner says it is enough. The first batch is a few samples of each kind, to settle the form of a sample on real ones.
- **Each sample is run before it is called done**, and what it prints is kept beside it.
- **The samples are in the repository only.** They are not in the npm package: its list of files does not name them.
- A sample that finds a mistake in the engine, the forms or the Studio stops there: the mistake is reported, and fixed by a plan of its own or on the owner's word.

## Not in this plan

- A sample for every control and every built-in function. `forms/gallery.html` and `docs/language.md` do that.
- Tutorials in prose. A sample is a program with a short note, not a chapter.
- Changing `editor/demo/` and `editor/web/`, which the Studio's own scripts and tests use.

## Decided by the agent

- **Three folders by kind**, and inside them a folder for each sample, named in lower case with dashes.
- **The pure samples are run by the root tests**: a test runs each one from the command line and compares what it prints with the file `expected.txt` beside it. A sample that no longer runs is then found on the day it breaks. A sample with forms is loaded by the same test with nothing drawn, and its `Main` must show a form; how it looks is seen by hand. Hosts for a browser are run by hand.
- **Node hosts are run by the same test** where they need no person: they print, and what they print is compared.
- **A sample takes the engine from the repository** (`require('../../../index.js')`), with a line in its `README.md` saying what to write in a project of one's own (`require('@mchiver/basic-script')`).
- **English, and the style of `CLAUDE.md`** for the JavaScript of a host. The BASIC is written as `docs/language.md` writes it, with `Option Explicit`.
- **No sample needs a build step or a dependency.**
