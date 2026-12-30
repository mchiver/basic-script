# BasicScript

BasicScript is a Visual Basic 5 style scripting language that runs inside a JavaScript program, in a browser or under Node. The program that runs the scripts is the **host**: it compiles script files, loads them into a runtime and calls their procedures. A script sees the language and whatever objects the host hands it, and nothing else of JavaScript, the browser or Node.

The repository is `mchiver/basic-script` on GitHub. The engine is published on npm as `@mchiver/basic-script`, now at 0.1.4 (tag `v0.1.4`, commit `3093b94`), published by the owner on 2026-12-30.

## The rule above the others

**BasicScript is usable by any kind of host application.** It is not built for Consensus, and not for WebStarter. Both are hosts among others.

- Nothing of a particular host goes into the engine, the link, the adapter or the Studio: no host's type names, events, moments or rules.
- What a host has, it declares: through the options of a `Runtime` (`globals`, `types`, `hostClasses`, `host`, the `resolve...` functions) and through the definitions it sends the Studio (the `world`).
- When one host needs something new, the form of it that any host could use is found, and that is built.
- A script reaches files, programs and the internet only through objects a host hands it. The engine has none; they are the separate package `@mchiver/basic-script-access`.

## The parts

- **The engine** (`engine/`, `index.js`, `bin/basic.js`): compiles and runs scripts. This is what the npm package holds, with the forms runtime, the link, the adapter and the documents of the language and of forms.
- **The forms runtime** (`forms/`, `forms.js`): what a control is, a default palette of fourteen controls and the form, and what draws a form with plain HTML in a place of a page (`forms/forms.css` is its look, light or dark). A program that wants forms loads it beside the engine; the engine's files know nothing of it. With no place given, as under Node, a form exists and its code runs, and nothing is drawn. A form can be shown modal (`Show vbModal`), and `forms.hold(true)` has every form take no clicks, for while a debugger holds the program. `forms/gallery.html`, opened from the folder, shows every control.
- **The link** (`link.js`, `adapter.js`): the host's half of the connection to the editor, for debugging. `adapter.js` carries it over a pipe under Node; `link.js` is shared with a host in the same web page.
- **The Studio** (`editor/`): the editor, the form designer and the debugger. A file with a `Page` or `Control` block shows its form beside the code, to be laid out with the mouse; the text is the form. F5 runs a program with forms: on the desktop and in the Runner each form has a window of its own, in a web page a small window inside the page, in front of the Studio. A desktop application (Electron, CodeMirror 6), the same thing as a Runner (a console with no editor), and a library for a web page. It is in the repository only, not in the npm package.

## Where things live

| Path | Content |
|---|---|
| `engine/` | The nine files of the engine: `basic`, `lexer`, `parser`, `builtins`, `classes`, `compiler`, `host`, `objects`, `vm`. A browser loads them with script tags in that order; `engine/basic.js` says what each holds. |
| `index.js` | The way in under Node. |
| `forms/` | The four files of the forms runtime: `model` (what a control is), `palette` (the form and the fourteen controls), `view` (what draws them), `forms` (the forms runtime itself). A browser loads them after the engine's, in that order, and links `forms.css`. `gallery.html` and `gallery.js` are the page of controls. |
| `forms.js` | The forms runtime's way in under Node: `require('@mchiver/basic-script/forms')`. |
| `bin/basic.js` | The command-line runner (`basic-script`). |
| `bin/docs.js` | The website in `docs/`: `build` (`npm run docs`) renders the markdown into `docs/template.html`, writes the copy of the engine and the forms runtime the Try it page runs, and checks every link and image; `screenshots` makes the pictures in the Studio in a real window (needs `npm install` in `editor`); `publish [s3://bucket]` sends the site with the AWS CLI. Not in the npm package. `tests/site.test.js` runs the build over a copy, `tests/guide.test.js` runs the guide's programs. |
| `docs/` | The website, by the plan "Documentation" (Finished 2026-12-30). It is live at `https://basic-script.mchiver.com` since 2026-12-30, set up as `consensus-ai.mchiver.com` is: the bucket `s3://basic-script.mchiver.com` (website, error document `404.html`), the CloudFront distribution `E3GH9ODQ12Z57R` (`d3te6z40khkc5r.cloudfront.net`, the wildcard certificate of `mchiver.com`, http redirected to https), and A and AAAA alias records in the zone `mchiver.com`. Publishing: `AWS_PROFILE=code1 node bin/docs.js publish` (the machine has no default profile; `code1` may write the bucket, `admin` is needed for Route 53 and CloudFront). After a publish to that bucket the script empties the CloudFront cache (`code1` may do that too). The root `README.md` is short since 2026-12-30: what it is, a first program, the way to take and use it, a table that leads to the guide's pages on the site, what a host must know, tests and folders; npm shows it from the next version on: the landing page `index.html`, the Try it page `try/index.html`, the guide in `docs/guide/` (order and groups in `pages.json`), the reference in `docs/reference/`, the samples page, the pictures in `images/`, each page rendered beside its markdown and committed. `marked` and `bootstrap` are development dependencies for it. |
| `link.js`, `adapter.js` | The host's half of the connection to the Studio. |
| `docs/reference/language.md` | The language reference. Its examples are run by the tests. On the website it is one page a chapter. |
| `docs/reference/forms.md` | How a program turns forms on, puts them on screen, and the palette. |
| `docs/specs/basic-spec.md`, `basic-spec-objects.md`, `basic-spec-designer.md` | The specifications the engine was built from. The designer's one describes `Page` and `Control` blocks. |
| `docs/specs/basic-notes.md` | Notes from building the engine. |
| `tests/` | The engine's tests. `tests/conformance/` holds the conformance programs and what each must print; `tests/browser/` runs them in a browser, and the forms drawn in one (`forms.scenarios.js`); `tests/walls.test.js` tries the ways out of the language; `tests/forms*.test.js` are the forms runtime's. |
| `samples/` | Small projects to open, run and read, in three folders: `language` (programs in the language alone), `forms`, `hosts` (applications that run scripts). `samples/README.md` lists them. `tests/samples.test.js` runs them. Not in the npm package. |
| `editor/main.js`, `preload.js` | The Studio's main process: window, menu, files, settings, the pipe. |
| `editor/src/` | The Studio's front end: the workbench (`workbench.js`), the CodeMirror view (`editor.js`), the program and its linking (`program.js`), the form designer (`designer.js`), the connected host (`host-link.js`, `host-api.js`, `page-link.js`), the web library (`web.js`, `browser-host.js`), the Runner (`runner.js`), the worker where programs run (`worker.js`), and where a program with forms runs: a hidden window on the desktop, a hidden frame in a web page (`run-forms.js`, `window-program.js`, `frame-program.js`). |
| `editor/lang/` | What an editor knows of the language: `outline`, `assist` (completion, tips, definitions, mistakes), `writing` (layout), `help` (the built-ins), `refactor` (references and rename), `design` (a `Page` or `Control` block as a designer needs it, and the lines that change for what its user does). They need only the engine. |
| `editor/PROTOCOL.md` | The protocol between a host and the Studio. |
| `editor/tools/`, `editor/web/`, `editor/demo/` | The build, a sample web page, and a sample program. |
| `editor/test/` | The Studio's unit tests, and the Studio in a real window. |

`README.md` and `editor/README.md` say how each part is used. The document "Studio notes", beside this one, holds the decisions the Studio rests on, how its parts fit together and what is easy to get wrong.

## What a host gets

- `BasicScript.compile(source, { name })`, then `runtime.load`, `runtime.run()` and `runtime.call(name, args)`. Several files form one program.
- Limits: `maxSteps` (error 1001) and `maxMs` (error 1002), for the runtime or for one call; `runtime.abort()`, and a `signal` for one call. A script cannot catch them.
- `BasicScript.data(value)` hands over a frozen copy a script can read and can neither change nor call. An object handed over as it is, is wholly within the script's reach.
- The gate: an object that acts outside calls `runtime.ask(kind, target)`, and the host answers through `host.allow(act)`. A refusal is error 70 in the script. A host that gives no `allow` has no gate.
- Forms: `require('@mchiver/basic-script/forms').create()` gives a forms runtime (`create({ place })` in a page, where `place` gives the element a form is drawn in), and `forms.runtime(options)` makes the `Runtime` of a program with `Page` and `Control` blocks. With no forms runtime, and no host class for them, such a program is refused when it is linked. A `Runtime` made this way says so (`runtime.forms`); the link reads that, tells the Studio that the host has forms, and holds them while the Studio holds a run. The host draws its forms itself, in the places it gives.
- Automation: `runtime.members(object)` lists the public members of an object of a script, and `runtime.invoke` calls a method. A `Sub` of a class declared `Automatable` (no parameters) is one its author means to be called from outside: it is listed and called whatever its access, which is the one way a host reaches a member that is not public. A control type says the same of a method in its description (`automatable: true`). A `PropertyGrid` lists such methods under its properties, each with a button that calls it.
- The debugger: `runtime.debug(...)` with breakpoints, steps, pause, the `Stop` statement, and reading variables without running any code. One exception: a JavaScript `Proxy` handed to a script is asked for its keys when a person looks at it. Several calls can be held at once.

## Conventions

- Two spaces, single quotes, semicolons, braces on the same line. camelCase for functions and variables, PascalCase for classes, UPPER_CASE for constants. No TypeScript, ever.
- `engine/` and `editor/lang/` are plain script files with no dependency and no build step: `var`, plainly declared functions, no modules, no arrow functions. Each file is one function that adds to `BasicScript`.
- `link.js`, `adapter.js`, `editor/src/` and `editor/tools/` use `const`, classes and arrow functions. `editor/src/` is ES modules, bundled by `editor/tools/build.js`.
- The engine has no dependency and gets none. The Studio's are in `editor/package.json`, nearly all at an exact version; one is added only for a good reason, which is said.
- Comments say what a thing is for, in plain words. Several operations are written as steps in order, not as one clever line.
- A change to the language comes with conformance programs in `tests/conformance/` and with its place in `docs/reference/language.md`.

## Tests

- At the root: `npm test` runs the engine under Node; `npm run test:browser` runs the conformance programs in a browser, and the forms drawn in one (Playwright; `BROWSER_CHANNEL=msedge` uses an installed Edge).
- In `editor`: `npm install`, `npm run build`, then `npm test`. Where npm does not run install scripts, also `node install.js` in `editor/node_modules/electron`.

## Versions and publishing

- The smallest version step that fits. The version is said in `package.json` and by the engine itself; both change together.
- `npm publish` and tags are the owner's, on the owner's word each time. A tag names the commit that was published.
- Commit and push only on the owner's word. Commits carry no attribution trailers.

## Where a host still shows

Known places, to be made generic and not to be added to:

- `Page` and `Control` blocks are part of the language. What a Page is comes from the forms runtime, or from a host as a host class.
- The Studio's language service has rules for screens written on fixed names (`editor/lang/assist.js`: `isPage`, `container`, `contains`, `placedIn`). The Studio knows the default palette alone, and beside what a host with forms hands over; with a host that has no forms, a `Page` block is the mistake that host would find in it.
- A host cannot yet tell the Studio which procedures it calls and with what arguments.
- `README.md` says that the engine was built inside WebStarter, and `docs/reference/forms.md` that the controls have the names of WebStarter's. Both are history and stay.

## Where things stand

Forms, by the plan "Forms in the Studio", in five steps. All five steps, "Forms 1: The controls" to "Forms 5: A host gives forms a place", are built, committed and pushed (2026-12-27), in version 0.1.2 (tag `v0.1.2`), which the owner published on npm the same day. A form can be designed in the Studio and run: on the desktop and in the Runner each form has a window of its own, in a web page a small window in front of the Studio; an application with forms draws them itself and the Studio designs and debugs them. The plan "Forms in the Studio" is closed (Finished, 2026-12-27). The controls WebStarter has and the palette lacks come by the plan "The remaining controls", in five steps: tabs and split panes, tree, grid, table, property grid. All five steps, "Controls 1: Tabs and split panes" (`96ddb8b`), "Controls 2: The tree" (`8550348`), "Controls 3: The grid" (`729dd0b`), "Controls 4: The table" (`6ecb3a7`) and "Controls 5: The property grid" (`5179404`), are built, committed and pushed (2026-12-27), in version 0.1.3 (tag `v0.1.3`), which the owner published on npm the same day. The engine gained `runtime.members`, which is why the version stepped. The plan is closed (Finished, 2026-12-27). Decided 2026-12-27: `Show` in a form's own `Sub New` is refused with a runtime error; a form is made and then shown from outside (committed as `2602fed`, in 0.1.3). The plan "Event procedures in the designer, methods in the property grid" is built and committed (2026-12-28), in version 0.1.4: the designer names the procedure beside each event of a control; the language has the word `Automatable`, written beside the access word on a `Sub` of a class with no parameters; a host lists and calls such a `Sub` whatever its access; `PropertyGrid` shows them under the heading Methods and raises `MethodCalled`. The plan is closed (Finished, 2026-12-28). The plan "The known mistakes" is built and committed (2026-12-29), in version 0.1.4: four mistakes corrected in the debugger, the link and the Studio's pipe, and the documents brought up to date. It is closed (Finished, 2026-12-29). The plan "Samples" is built and closed (Finished, 2026-12-29): 38 samples in four commits. Left out of the Automatable plan, and noted for later: methods of an object a host hands over as it is, a `Sub` of a `Page` or `Control` block in the list, methods that take parameters, and marking a property. Open: the other ways a form could appear in a web page (a panel, a browser window), as an option; the web sample writes `Hello.bas` only into a folder without `App.bas`, and has no page with the Studio alone; the editor's window tests have failed by timing in whole runs (not in the last one).
