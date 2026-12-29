# drawing-board

A web page with a box of BASIC and a canvas. The page hands the script a pen, and the script draws. A button tries a loop that never ends, which the page survives.

**Shows:** the engine in a browser, loaded by nine script tags with no build step; an object of the page handed to a script, with methods and properties, and members a script cannot see (`_x`); a new `Runtime` for each run; `maxSteps` and `maxMs`, so that a script cannot freeze the page; compile and run-time errors shown to the person.

**Run it:** open `index.html` in a browser, straight from the folder. It takes the engine from `../../../engine`; in a project of your own the files are in `node_modules/@mchiver/basic-script/engine`.

It has no `expected.txt`: it is looked at, not compared.

**Read more:** "Using it in a browser" in the root `README.md`.
