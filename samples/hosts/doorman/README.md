# doorman

An application that keeps notes and wants a say each time a script reads one or throws one away. A refusal reaches the script as an error it can catch.

**Shows:** the gate: an object that acts outside the script asks with `runtime.ask(kind, target)`, the application answers in `host.allow(act)`, and a refusal is error 70 in the script. The doorman here answers by a rule; a real application would ask a person.

**Run it** from the folder of the repository:

```
node samples/hosts/doorman/host.js
```

What it prints is in `expected.txt`.

`host.js` takes the engine from the repository; in a project of your own the line is `require('@mchiver/basic-script')`.

**Read more:** "Letting scripts reach outside" in the root `README.md`. What a real host hands its scripts for files, programs and the web is the package `@mchiver/basic-script-access`.
