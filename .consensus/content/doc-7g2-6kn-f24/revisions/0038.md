# Changes

## 2026-12-30: The README shortened, the cache emptied on publish

- **What:** on the owner's word ("shorten the readme and whatever other little stuff you need to do"). The root `README.md` went from 208 lines to 125: the sections on Node, the browser, the gate, debugging, the editor and the command line became one short example and a table of links to the guide's pages on the site; what a host must know, the tests and the folders stay. `bin/docs.js publish` empties the CloudFront cache after it has sent the site to the site's own bucket. An unused rule left `docs/css/site.css`. The site was published again with it.
- **How checked:** root `npm test` 2180 pass; every guide page the README links to exists; the publish ran with `code1`, the invalidation was made, and the live style sheet is the new one.
- **Model:** Claude Fable 5.2 (`claude-fable-5-2`).

## 2026-12-30: The website is live at https://basic-script.mchiver.com

- **What:** on the owner's word, with the `admin` profile, as `consensus-ai.mchiver.com` is set up: `404.html` as the bucket's error document; a CloudFront distribution `E3GH9ODQ12Z57R` (a copy of the Consensus site's configuration with the names changed); A and AAAA alias records for `basic-script.mchiver.com`. The root `README.md` has a line that points to the site (not committed yet).
- **How checked:** over https the landing page, the Try it page, the engine file, a guide page and a picture answer 200, a missing page shows the site's own 404, http redirects to https. In Edge on the live site: a Run button of the landing page ran its program, a form took typing and a click, no failed requests.
- **Open:** shortening the root `README.md`; an invalidation after a publish.
- **Model:** Claude Fable 5.2 (`claude-fable-5-2`).

## 2026-12-30: The website is published

- **What:** `AWS_PROFILE=code1 node bin/docs.js publish` sent 70 files (2.3 MB) to `s3://basic-script.mchiver.com`, which was empty; on the owner's word, who named the bucket and the profile.
- **How checked:** the bucket lists 70 objects; at its website address the landing page, the Try it page, the engine file and a guide page answer 200.
- **Open:** the name `basic-script.mchiver.com` does not resolve yet; the bucket has no error document; the root `README.md` is not yet shortened and does not point to the site.
- **Model:** Claude Fable 5.2 (`claude-fable-5-2`).

## 2026-12-30: 0.1.4 is on npm

- **What:** the owner published `@mchiver/basic-script` 0.1.4 from the tag `v0.1.4` (`3093b94`). The registry says `latest: 0.1.4`.
- **Open:** the website is not published yet.
- **Model:** Claude Fable 5.2 (`claude-fable-5-2`).

## 2026-12-30: Version 0.1.4 (commit `3093b94`, tag `v0.1.4`, pushed, on the owner's word)

- **What:** `package.json` and the engine say 0.1.4; the copies of the engine in `docs/js/` were built again. `main` and the tag are on GitHub. In it since 0.1.3: `Automatable`, the known mistakes, the samples, the website.
- **Why:** the owner: "bump, commit, push, and tag. then we will publish."
- **How checked:** root `npm test` 2180 pass; `npm pack --dry-run` says 0.1.4, 30 files.
- **Open:** `npm publish`, the owner's; the website is not published yet.
- **Model:** Claude Fable 5.2 (`claude-fable-5-2`).

## 2026-12-30: Documentation, part 5: the landing page in full, Try it, and publishing (accepted, "looks good"; one commit; the plan is Finished)

- **What:** the Try it page (`docs/try/index.html`, `docs/js/try.js`): a box of BASIC, Run and Stop, what the script prints and its forms, nine programs from the samples, no host objects, limits. A Run button under every complete program of the guide and the reference (86), which opens it there. The build also writes `docs/js/engine.js`, `docs/js/forms.js`, `docs/css/forms.css` and `docs/js/try-examples.js`. The landing page in full. `node bin/docs.js publish [s3://bucket]`: builds and sends the site with the AWS CLI, leaving out the markdown, the template and `docs/specs/`.
- **Why:** the plan "Documentation", which this closes.
- **How checked:** root `npm test` 2180 pass; the Try it page, the Run buttons and the landing page tried in Edge. Not run: the Studio suite, the browser suite, other browsers.
- **Open:** the site was never published: `publish` waits for the owner's word and the bucket's name (the script assumes `s3://basic-script.mchiver.com`). After that the root `README.md` is to be shortened and to point to the site.
- **Model:** Claude Fable 5.2 (`claude-fable-5-2`).

## 2026-12-30: Documentation, part 4: the Studio and the pictures (accepted; one commit titled after the plan and the part; the plan stays Working)

- **What:** four guide pages on the Studio (writing code, the form designer, running, debugging) and the Studio half of "Getting started". `node bin/docs.js screenshots [name ...]` makes the pictures of `docs/images/`: it starts the Studio in a real window on a copy of a sample, does the steps of the picture, and photographs the window, light and dark (Electron and playwright-core from `editor/`). Eight pictures, sixteen files: four of the Studio, four of running forms. A test in `tests/site.test.js` says each is there in both themes. The site is 42 pages.
- **Why:** the plan "Documentation".
- **How checked:** root `npm test` 2177 pass; the pictures looked at; the nine pages with pictures opened in Edge, light and dark. Not run: the Studio suite and the browser suite; the picture script on anything but Windows.
- **Noticed:** `tests/limits.test.js` gives a call 40 ms and failed once on a busy machine.
- **Model:** Claude Fable 5.2 (`claude-fable-5-2`).

## 2026-12-30: Documentation, part 3: the guide for script writers (accepted; one commit titled after the plan and the part; the plan stays Working)

- **What:** nine pages in `docs/guide/` for someone who writes scripts: the language in ten minutes, coming from Visual Basic, classes and objects, errors, a first form, laying out a form, inputs and checks, tables and grids, several forms. And a page on the command line. The guide's list is in groups (For script writers, For hosts, Tools): an entry of `pages.json` with only a `Heading`. `tests/guide.test.js` now also runs the BASIC programs of a page with the command-line runner (` ```vb run `, 24 programs) and loads and starts the programs with forms (` ```vb forms `, 14 programs). The site is 38 pages.
- **Why:** the plan "Documentation".
- **How checked:** root `npm test` 2176 pass; each forms example driven once under Node as a person would. Not looked at drawn in a window (part 4). Not run: the browser suite and the Studio suite.
- **Model:** Claude Fable 5.2 (`claude-fable-5-2`).

## 2026-12-30: Documentation, part 2: the guide for hosts (accepted; one commit titled after the plan and the part; the plan stays Working)

- **What:** eleven pages in `docs/guide/` for someone who builds an application that runs scripts: the smallest host, in a browser, handing objects to scripts, events, calling into scripts and automation, limits and scripts that fail, the gate, a debugger of your own, opening the Studio on your scripts, forms in your page, the Studio in your page. `tests/guide.test.js` (with `tests/helpers/guide.js`) runs every program a page marks ` ```js run ` and compares what it prints with the block under it: 18 programs. The site is 28 pages.
- **Why:** the plan "Documentation".
- **How checked:** root `npm test` 2137 pass; the page of "In a browser" opened in Edge; the prose's claims tried against the engine. Not run again from the pages: the fragments of the two Studio pages, which come from the samples. Not run: the browser suite and the Studio suite.
- **Model:** Claude Fable 5.2 (`claude-fable-5-2`).

## 2026-12-29: Documentation, part 1: the frame (accepted; one commit titled after the plan and the part; the plan stays Working)

- **What:** `docs/` is the website. The references moved to `docs/reference/`, the specifications and notes to `docs/specs/`, and every file that named an old path follows (the npm package's list, tests, READMEs, `editor/PROTOCOL.md`, the samples' READMEs, `CLAUDE.md`). `bin/docs.js build` (`npm run docs`) renders 17 pages into `docs/template.html`: the guide's first page, the language reference one page a chapter, the forms reference, the samples page; and checks every link, image and named heading. A landing page with words only, a 404 page, a mark and colours of its own. `marked` 18.0.14 and `bootstrap` 5.3.8 as development dependencies. The package lists `bin/basic.js` in place of `bin`.
- **Why:** the plan "Documentation".
- **How checked:** root `npm test` 2118 pass, with `tests/site.test.js` (10 tests) over a copy of `docs/`; the guide page's two programs run; the site opened in Edge, light and dark, wide and narrow. Not run: the browser suite and the Studio suite.
- **Model:** Claude Fable 5.2 (`claude-fable-5-2`).

## 2026-12-29: Samples, batch 4, the last (accepted; one commit titled after the plan and the batch; the plan is Finished)

- **What:** the eleven samples that were left: `language/queue`, `like-vb`, `calculator` (larger); `forms/sheet`, `tic-tac-toe`, `settings`, `address-book` (larger); `hosts/plugins` (larger), `with-studio`, `page-with-forms`, `page-with-studio`. `samples/` has 38 now, and the table in `samples/README.md` is in order.
- **Why:** the plan "Samples".
- **How checked:** root `npm test` 2108 pass; the four forms samples in the Runner in a real window with mouse and keyboard; the two pages in Edge; the Studio opened on the thermostat's pipe. Not tried: a breakpoint and a save in the two Studio samples, a real folder in `page-with-studio`. See the plan's build log.
- **Model:** Claude Fable 5.2 (`claude-fable-5-2`).

## 2026-12-29: Samples, batch 3 (accepted; one commit titled after the plan and the batch)

- **What:** ten more samples in `samples/`: `language/sorting`, `life`, `report`; `forms/calculator`, `invoice`, `explorer`; `hosts/menu`, `formulas`, `watch`, `drawing-board` (the first host in a browser). Each has a `README.md` and its line in `samples/README.md`.
- **Why:** the plan "Samples".
- **How checked:** root `npm test` 2100 pass; the three forms samples run once in the Runner in a real window; the drawing board opened in Edge from its file. See the plan's build log.
- **Model:** Claude Fable 5.2 (`claude-fable-5-2`).

## 2026-12-29: Samples, batch 2 (accepted; one commit titled after the plan and the batch)

- **What:** ten more samples in `samples/`: `language/calendar`, `hanoi`, `shapes`, `careful`; `forms/to-do`, `address-box`, `inspector`; `hosts/till`, `runaway`, `doorman`. Each has a `README.md` and its line in `samples/README.md`.
- **Why:** the plan "Samples".
- **How checked:** root `npm test` 2091 pass; the three forms samples run once in the Runner in a real window. See the plan's build log.
- **Model:** Claude Fable 5.2 (`claude-fable-5-2`).

## 2026-12-29: Samples, batch 1 (accepted; one commit titled after the plan and the batch)

- **What:** the folder `samples/` with seven samples: `language/hello`, `word-count`, `bank`; `forms/hello-form`, `converter`; `hosts/smallest`, `thermostat`. Each has a `README.md`; `samples/README.md` lists them. `tests/samples.test.js` runs them.
- **Why:** the plan "Samples".
- **How checked:** root `npm test` 2081 pass; the two forms samples run once in the Runner in a real window. See the plan's build log.
- **Model:** Claude Fable 5.2 (`claude-fable-5-2`).

## 2026-12-29: The known mistakes (accepted; one commit titled after the plan)

- **What:** one pause answers a general and a named asking, and a Proxy of the host that throws when listed is shown with nothing inside (`engine/vm.js`). A front end with no protocol number is told so (`link.js`). The Studio keeps at most 64 million characters of an unfinished message and lets the host go, saying why (`editor/main.js`, `preload.js`, `src/runner.js`). The specifications, `editor/README.md` and `editor/PROTOCOL.md` no longer name WebStarter where a host is meant; `README.md` says what a Proxy is asked. `editor/NOTES.md` is deleted and its lasting parts are the document "Studio notes".
- **Why:** the plan "The known mistakes".
- **How checked:** root `npm test` 2073 pass; `npm run test:browser` 26 of 26 (Edge); `editor` `npm test` 134 pass in one run, after a first run that stalled. See the plan's build log.
- **Model:** Claude Fable 5.2 (`claude-fable-5-2`).

## 2026-12-28: Event procedures in the designer, methods in the property grid (accepted; one commit titled after the plan)

- **What:** the designer's list names the procedure beside each event (`editor/src/designer.js`, `workbench.css`). The language has the word `Automatable`, on a `Sub` of a class with no parameters, beside the access word (`engine/lexer.js`, `parser.js`, `classes.js`); a host lists and calls such a `Sub` whatever its access (`engine/vm.js`: `members`, `invoke`, `hasMember`). A control type can mark a method (`forms/model.js`); `PropertyGrid` lists and calls them and raises `MethodCalled` (`forms/palette.js`, `view.js`, `forms.css`). The Studio's outline knows the word (`editor/lang/outline.js`). In the docs, the gallery's form and ten conformance programs.
- **Why:** the plan "Event procedures in the designer, methods in the property grid".
- **How checked:** root `npm test` 2070 pass; `npm run test:browser` 26 of 26 (Edge); `editor` `npm test` 133 pass in one run. See the plan's build log.
- **Model:** Claude Fable 5.2 (`claude-fable-5-2`).

## 2026-12-27: Controls 5: The property grid (accepted, committed as `5179404`)

- **What:** `PropertyGrid` in the default palette, for a control, an object of the script or an object of the host: what it lists in `forms/palette.js`, drawn in `forms/view.js` and `forms.css`; in the docs and the gallery. The engine gains `runtime.members(object)` (`engine/vm.js`). The Studio's list of properties leaves out properties that are objects (`editor/lang/design.js`).
- **Why:** the plan "Controls 5: The property grid", step 5 and the last of "The remaining controls".
- **How checked:** root `npm test` 2056 pass; `npm run test:browser` 25 of 25 (Edge); `editor` `npm test` 132 pass in one run. See the plan's build log.
- **Model:** Claude Fable 5.2 (`claude-fable-5-2`).

## 2026-12-27: Controls 4: The table (accepted, committed as `6ecb3a7`)

- **What:** `Table` and `TableColumn` in the default palette: kinds, checks, formulas, totals, sorting, rows added and removed, in `forms/grid.js`; drawn in `forms/view.js` and `forms.css`; formulas compiled by `forms/forms.js`; the designer lays columns side by side; in the docs and the gallery.
- **Why:** the plan "Controls 4: The table", step 4 of "The remaining controls".
- **How checked:** root `npm test` 2048 pass; `npm run test:browser` 24 of 24 (Edge); `editor` `npm test` 131 pass in one run. See the plan's build log.
- **Model:** Claude Fable 5.2 (`claude-fable-5-2`).

## 2026-12-27: Controls 3: The grid (accepted, committed as `729dd0b`)

- **What:** `Grid` in the default palette: what it holds in the new `forms/grid.js`, drawn in `forms/view.js` and `forms.css`; in the docs and the gallery. `forms.FILES` has five files now.
- **Why:** the plan "Controls 3: The grid", step 3 of "The remaining controls".
- **How checked:** root `npm test` 2037 pass; `npm run test:browser` 23 of 23 (Edge); `editor` `npm test` 130 pass in one run. See the plan's build log.
- **Model:** Claude Fable 5.2 (`claude-fable-5-2`).

## 2026-12-27: Controls 2: The tree (accepted, committed as `8550348`)

- **What:** `Tree` in the default palette (`forms/palette.js`, `view.js`, `forms.css`), in the docs and the gallery.
- **Why:** the plan "Controls 2: The tree", step 2 of "The remaining controls".
- **How checked:** root `npm test` 2029 pass; `npm run test:browser` 20 of 20 (Edge); `editor` `npm test` 128 pass in one run. See the plan's build log.
- **Model:** Claude Fable 5.2 (`claude-fable-5-2`).

## 2026-12-27: Controls 1: Tabs and split panes (accepted, committed as `96ddb8b`)

- **What:** `Tabs`, `Tab` and `SplitPane` in the default palette (`forms/palette.js`, `view.js`, `forms.css`); the designer shows the tab in front and brings a tab forward by its caption (`editor/src/designer.js`).
- **Why:** the plan "Controls 1: Tabs and split panes", step 1 of "The remaining controls".
- **How checked:** root `npm test` 2026 pass; `npm run test:browser` 19 of 19 (Edge); `editor` `npm test` 127 pass in one run. See the plan's build log.
- **Model:** Claude Fable 5.2 (`claude-fable-5-2`).

## 2026-12-27: A form shown from its own `Sub New` is refused (committed as `2602fed`)

- **What:** `Show` inside a form's own `Sub New` is a runtime error that says to show the form from outside, after `New` (`forms/forms.js`, `forms/model.js`); before, the form appeared and `Page_Load` never ran. `docs/forms.md` says so. No engine change.
- **Why:** the owner's word, 2026-12-27 ("ok, lets refuse it"), with no plan of its own: making the form and then showing it is the normal way, as in Visual Basic.
- **How checked:** root `npm test` 2021 pass (one new); `npm run test:browser` 17 of 17 (Edge); the `editor` form tests (run, web, designer) 21 pass. The whole `editor` suite was not run.
- **Model:** Claude Fable 5.2 (`claude-fable-5-2`).

## 2026-12-27: Forms 5: A host gives forms a place (accepted, committed as `2170b64`)

- **What:** forms run in the Studio in a web page (`editor/src/frame-program.js`, `run-forms.js`); a host with forms is known as such (`link.js`, `runtime.forms`, `forms.hold`) and the Studio marks `Page` blocks of a host without; the web sample has a form.
- **Why:** the plan "Forms 5: A host gives forms a place", step 5 of "Forms in the Studio".
- **How checked:** root `npm test` 2020 pass; `npm run test:browser` 17 of 17 (Edge); `editor` `npm test` 124 pass in one run. See the plan's build log.
- **Model:** Claude Fable 5.2 (`claude-fable-5-2`).

## 2026-12-27: Forms 4: Forms run in the Studio and the Runner (accepted, committed as `ca73dce`)

- **What:** a program with forms runs in a hidden window and each form has a window (`editor/src/run-forms.js`, `main.js`); `Show vbModal`, `shown` and `closed` in `forms/`; `vbModal` and `vbModeless` in the engine.
- **Why:** the plan "Forms 4: Forms run in the Studio and the Runner", step 4 of "Forms in the Studio".
- **How checked:** root `npm test` 2019 pass; `npm run test:browser` 17 of 17 (Edge); the new `editor` window tests pass; the whole `editor` suite did not pass in one run (timing, different tests each time). See the plan's build log.
- **Model:** Claude Fable 5.2 (`claude-fable-5-2`).

## 2026-12-27: Forms 3: Forms are designed (accepted, committed as `5150f4f`)

- **What:** the Studio's form designer: `editor/src/designer.js`, `editor/lang/design.js`, the side view "Form", the commands New Form and New Control, and `prefix` for control types in `forms/`.
- **Why:** the plan "Forms 3: Forms are designed", step 3 of "Forms in the Studio".
- **How checked:** `editor` `npm test` 110 pass; root `npm test` 2017 pass; `npm run test:browser` 17 of 17 (Edge). See the plan's build log.
- **Model:** Claude Fable 5.2 (`claude-fable-5-2`).

## 2026-12-27: Forms 2: The controls are drawn (accepted, committed as `6ae1237`)

- **What:** the forms runtime draws forms in a page: `forms/view.js`, `forms/forms.css`, a place for each form through `create({ place })`, a drawing for a designer, and the page of controls `forms/gallery.html`.
- **Why:** the plan "Forms 2: The controls are drawn", step 2 of "Forms in the Studio".
- **How checked:** `npm run test:browser` 17 of 17 (Edge); root `npm test` 2017 pass; `editor` `npm test` 81 pass. See the plan's build log.
- **Model:** Claude Fable 5.2 (`claude-fable-5-2`).

## 2026-12-27: Forms 1: The controls (accepted, committed as `c232642`)

- **What:** the forms runtime's first part: what a control is and the default palette (`forms/`, `forms.js`), known to the Studio (`editor/src/program.js`, `editor/lang/assist.js`, `editor/tools/build.js`), with `docs/forms.md`.
- **Why:** the plan "Forms 1: The controls", step 1 of "Forms in the Studio".
- **How checked:** root `npm test`, 2015 pass; `editor` `npm test`, 81 pass, the window tests not all in one run. See the plan's build log.
- **Model:** Claude Fable 5.2 (`claude-fable-5-2`).