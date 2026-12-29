# formulas

A price list in which each price is a formula a person wrote in BASIC. The formulas are compiled once and called for each order; one that is wrong is reported and does not stop the others.

**Shows:** BasicScript as a language of expressions inside an application: text turned into a function, many small files in one `Runtime`, functions the formulas share, a formula that does not compile (`CompileError`) and one that fails when it runs (`RuntimeError`), and tight limits for short code.

**Run it** from the folder of the repository:

```
node samples/hosts/formulas/host.js
```

What it prints is in `expected.txt`.

`host.js` takes the engine from the repository; in a project of your own the line is `require('@mchiver/basic-script')`.

**Read more:** "Using it under Node" in the root `README.md`.
