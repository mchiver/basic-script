# page-with-studio

A web page with an application and the Studio in it. The application is a traffic light at a crossing; when it changes colour is decided by scripts in a folder you choose, and the Studio's workbench below edits and debugs them while the light runs.

**Shows:** the Studio as a library: `BasicScriptEditor.create(element)`, `editor.chooseFolder()`, `editor.files`, and `editor.attach({ runtime, folder, world, createRuntime, reload })`; a host object with a property that has code behind it and two events; the `world` that describes it; scripts loaded again when a file is saved.

**Run it** from the folder of the repository, with the Studio built (`npm install` and `npm run build` in `editor`):

```
node samples/hosts/page-with-studio/serve.js
```

Open the address it prints in Chrome or Edge: a browser gives a page real folders only from localhost or over https, and Firefox and Safari not at all. Choose an empty folder; `Lights.bas` is written there. Click beside a line of `lamp_Tick` to hold the crossing, or change the numbers and save.

It has no `expected.txt`: it is looked at, not compared.

**Read more:** "In a web page" in `editor/README.md`.
