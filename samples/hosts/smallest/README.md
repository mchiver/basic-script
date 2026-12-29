# smallest

The smallest application that runs a script: it compiles one file, runs it, calls two of its procedures and prints what comes back.

**Shows:** `BasicScript.compile` and its `CompileError`, a `Runtime` with limits and `host.print`, `runtime.load`, `runtime.run`, `runtime.call` with an argument and a result, and `runtime.has`.

**Run it** from the folder of the repository:

```
node samples/hosts/smallest/host.js
```

What it prints is in `expected.txt`. `host.js` takes the engine from the repository; in a project of your own the line is `require('@mchiver/basic-script')`.

**Read more:** "Using it under Node" in the root `README.md`.
