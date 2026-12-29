# with-studio

The thermostat of `hosts/thermostat`, running for as long as you like, with the Studio opened on its scripts. The application measures every three seconds; the Studio edits the rules, holds a measurement at a breakpoint, and a saved file is in use at the next measurement.

**Shows:** `adapter.listen` with a pipe of its own name, and the Studio started with `--pipe`; the `world`, which describes the object `Thermostat` so that the Studio completes and checks its members; `reload`, which loads the folder into a new `Runtime` when a file is saved; `createRuntime`, for text the Studio runs without saving.

**Run it** from the folder of the repository, with the Studio set up (`npm install` and `npm run build` in `editor`):

```
node samples/hosts/with-studio/host.js
```

In the Studio, open `Rules.bas`, click beside the line `If Not Thermostat.Heating ...` and wait for the next measurement. Change `Margin`, save, and watch the terminal. Closing the Studio ends the application.

It has no `expected.txt`: it runs until it is closed.

**Read more:** the head of `adapter.js`; "The host" in `editor/README.md`; `editor/PROTOCOL.md`.
