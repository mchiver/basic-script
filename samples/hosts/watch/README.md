# watch

A debugger of the application's own: it holds a script at a breakpoint, goes through twelve lines of it one by one, and prints each with the variables that changed.

**Shows:** `runtime.debug` with `pause`, `debug.breakpoints` and the line a breakpoint moves to, `stepInto` and `resume`, and what a pause holds: the reason, the line, the stack, and `variables(frame)`.

**Run it** from the folder of the repository:

```
node samples/hosts/watch/host.js
```

What it prints is in `expected.txt`.

`host.js` takes the engine from the repository; in a project of your own the line is `require('@mchiver/basic-script')`.

**Read more:** "Debugging" in the root `README.md`. The Studio uses the same doors.
