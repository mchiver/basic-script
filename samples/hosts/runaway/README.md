# runaway

An application that runs scripts it did not write and survives each: one that does not compile, one that fails, one that never ends, one that waits for ever, and one the application stops itself.

**Shows:** `CompileError` with its lines, `RuntimeError` with `number`, `message` and `basicStack`, the limits `maxSteps` (error 1001) and `maxMs` (error 1002) for a Runtime and for one call, and stopping one call with the `signal` of an `AbortController` (`AbortError`).

**Run it** from the folder of the repository:

```
node samples/hosts/runaway/host.js
```

What it prints is in `expected.txt`.

`host.js` takes the engine from the repository; in a project of your own the line is `require('@mchiver/basic-script')`.

**Read more:** "Using it under Node" and "What a host must know" in the root `README.md`.
