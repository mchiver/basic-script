# Samples

Small projects to open, run and read. Each is a folder of its own with a short `README.md` that says what it shows and how to run it. There are three kinds:

- **`language/`**: programs in BasicScript alone. They print what they do.
- **`forms/`**: programs with forms.
- **`hosts/`**: applications that run scripts. Each is a small JavaScript program with its scripts beside it.

## Running one

From the folder of the repository:

- **A program in the language alone**: `node bin/basic.js --call Main` followed by its files, as its `README.md` says. Or open its folder in the Studio and press F5.
- **A program with forms**: open its folder in the Studio and press F5 (in `editor`: `npm start`, then File, Open Folder). The Runner does the same without an editor: `npm run runner -- --folder ../samples/forms/hello-form`.
- **A host**: `node` and its `host.js`. A host for a browser is a page, `index.html`, opened straight from its folder. The two that use the Studio say in their own `README.md` how they are started.

## The samples

| Sample | Kind | What it shows |
| --- | --- | --- |
| [`language/hello`](language/hello) | language | Variables, `If`, `For`, `Do`, `Sub` and `Function`, `Debug.Print`. |
| [`language/word-count`](language/word-count) | language | Text functions, `Like`, `Split`, a `Dictionary`, sorting an array. |
| [`language/bank`](language/bank) | language | A class with a property and events, `WithEvents`, an error of one's own, two files as one program. |
| [`language/calendar`](language/calendar) | language | Dates: `DateSerial`, `Weekday`, `DateAdd`, `DateDiff`, `Format` with date patterns, `Select Case`. |
| [`language/hanoi`](language/hanoi) | language | Recursion, `Optional` parameters, arguments by name, `ByRef` and `ByVal`, `ParamArray`. |
| [`language/shapes`](language/shapes) | language | Inheritance, `Overrides`, `MyBase`, an `Interface`, `TypeOf`, a `Collection` of objects. |
| [`language/careful`](language/careful) | language | `On Error GoTo`, `On Error Resume Next`, `Resume`, the `Err` object, errors of one's own. |
| [`language/sorting`](language/sorting) | language | Dynamic arrays, `ReDim Preserve`, arrays passed by reference and copied by assignment, three sorts compared. |
| [`language/life`](language/life) | language | An array of two dimensions, nested loops, `Mod`: the game of Life. |
| [`language/report`](language/report) | language | `Format` for numbers, dates and columns of text; `Enum`, `Currency`, a class in place of a `Type`. |
| [`language/queue`](language/queue) | language | A simulation: classes working together, a `Collection` as a queue, `Static`, `Rnd` with a seed, `With`. |
| [`language/like-vb`](language/like-vb) | language | One task with the Visual Basic 5 way beside each part: what is different here. |
| [`language/calculator`](language/calculator) | language, larger | Sums worked out from their text. Three files, `Private` and public between them, errors raised in one and handled in another. |
| [`forms/hello-form`](forms/hello-form) | forms | A `Page` block, `TextBox`, `Button`, `Label`, event procedures. |
| [`forms/converter`](forms/converter) | forms | `Row` and `Column`, `NumberBox`, `Change` and `Validating`, `Error`, `Enabled`, `Alert`. |
| [`forms/to-do`](forms/to-do) | forms | Controls made and removed while the program runs, `CheckBox`, `ListBox`, `Panel`. |
| [`forms/address-box`](forms/address-box) | forms | A `Control` block: a control of one's own, with its own properties and event, used twice on a form. |
| [`forms/inspector`](forms/inspector) | forms | `PropertyGrid` over an object of the script, `Automatable` methods, `ComboBox`. |
| [`forms/calculator`](forms/calculator) | forms | A `Layout` of cells, button styles, the rules in a class apart from the form. |
| [`forms/invoice`](forms/invoice) | forms | A `Table` with kinds of column, a formula, totals, sorting, rows added and removed. |
| [`forms/explorer`](forms/explorer) | forms | `Tree`, `SplitPane`, `Tabs`. |
| [`forms/sheet`](forms/sheet) | forms | `Grid`: cells, checks of a cell, undo, the whole content as text. |
| [`forms/tic-tac-toe`](forms/tic-tac-toe) | forms | Controls made in a loop and heard through `WithEvents`; the rules in a class apart from the form. |
| [`forms/settings`](forms/settings) | forms | A dialog shown `vbModal` with OK and Cancel; `Tabs`, `Panel`, `Validate()` of a whole form. |
| [`forms/address-book`](forms/address-book) | forms, larger | A `Table` of records that is searched and sorted, and a second form that changes one and says whether OK was pressed. |
| [`hosts/smallest`](hosts/smallest) | host, Node | `compile`, `load`, `run`, `call`, `has`, `host.print`: all a host must do. |
| [`hosts/thermostat`](hosts/thermostat) | host, Node | An object handed to a script, its properties, methods and an event; a script that fails without stopping the application. |
| [`hosts/till`](hosts/till) | host, Node | `BasicScript.data`: a frozen copy for a script to read, against an object handed over as it is. |
| [`hosts/runaway`](hosts/runaway) | host, Node | Scripts that do not compile, fail, never end or wait for ever: `CompileError`, `RuntimeError`, `maxSteps`, `maxMs`, a `signal`. |
| [`hosts/doorman`](hosts/doorman) | host, Node | The gate: `runtime.ask`, `host.allow`, and error 70 in the script. |
| [`hosts/menu`](hosts/menu) | host, Node | Automation: `runtime.create`, `members`, `invoke`, `get`, `set`, and `Automatable`. |
| [`hosts/formulas`](hosts/formulas) | host, Node | BasicScript as a language of formulas: compiled once, called often, a wrong one reported alone. |
| [`hosts/watch`](hosts/watch) | host, Node | A debugger of the application's own: `runtime.debug`, a breakpoint, steps, variables. |
| [`hosts/plugins`](hosts/plugins) | host, Node, larger | A folder of plugins, each a program in a `Runtime` of its own; one left out, one failing, one loaded again. |
| [`hosts/with-studio`](hosts/with-studio) | host, Node | An application that opens the Studio on its scripts: `adapter.listen`, the `world`, `reload`. |
| [`hosts/drawing-board`](hosts/drawing-board) | host, browser | The engine in a web page by script tags; a pen the page hands the script; limits. |
| [`hosts/page-with-forms`](hosts/page-with-forms) | host, browser | The forms runtime in a web page: `forms.create({ place })`, `forms.runtime`. |
| [`hosts/page-with-studio`](hosts/page-with-studio) | host, browser | An application and the Studio in one page: `BasicScriptEditor.create`, `editor.attach`. |

## Reaching outside

A script reaches files, programs and the web only through objects its host hands it, and the hosts here hand over small objects of their own. What a real host gives its scripts for that is the package [@mchiver/basic-script-access](https://github.com/mchiver/basic-script-access).

## Kept working

`npm test` in the repository runs every program in `language/` and every host that has an `expected.txt`, and compares what they print with that file. The programs in `forms/` are loaded and started there with nothing drawn.
