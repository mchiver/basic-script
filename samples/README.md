# Samples

Small projects to open, run and read. Each is a folder of its own with a short `README.md` that says what it shows and how to run it. There are three kinds:

- **`language/`**: programs in BasicScript alone. They print what they do.
- **`forms/`**: programs with forms.
- **`hosts/`**: applications that run scripts. Each is a small JavaScript program with its scripts beside it.

## Running one

From the folder of the repository:

- **A program in the language alone**: `node bin/basic.js --call Main` followed by its files, as its `README.md` says. Or open its folder in the Studio and press F5.
- **A program with forms**: open its folder in the Studio and press F5 (in `editor`: `npm start`, then File, Open Folder). The Runner does the same without an editor: `npm run runner -- --folder ../samples/forms/hello-form`.
- **A host**: `node` and its `host.js`.

## The samples

| Sample | Kind | What it shows |
| --- | --- | --- |
| [`language/hello`](language/hello) | language | Variables, `If`, `For`, `Do`, `Sub` and `Function`, `Debug.Print`. |
| [`language/word-count`](language/word-count) | language | Text functions, `Like`, `Split`, a `Dictionary`, sorting an array. |
| [`language/bank`](language/bank) | language | A class with a property and events, `WithEvents`, an error of one's own, two files as one program. |
| [`forms/hello-form`](forms/hello-form) | forms | A `Page` block, `TextBox`, `Button`, `Label`, event procedures. |
| [`forms/converter`](forms/converter) | forms | `Row` and `Column`, `NumberBox`, `Change` and `Validating`, `Error`, `Enabled`, `Alert`. |
| [`hosts/smallest`](hosts/smallest) | host, Node | `compile`, `load`, `run`, `call`, `has`, `host.print`: all a host must do. |
| [`hosts/thermostat`](hosts/thermostat) | host, Node | An object handed to a script, its properties, methods and an event; a script that fails without stopping the application. |

## Reaching outside

A script reaches files, programs and the web only through objects its host hands it, and the hosts here hand over small objects of their own. What a real host gives its scripts for that is the package [@mchiver/basic-script-access](https://github.com/mchiver/basic-script-access).

## Kept working

`npm test` in the repository runs every program in `language/` and every host that has an `expected.txt`, and compares what they print with that file. The programs in `forms/` are loaded and started there with nothing drawn.
