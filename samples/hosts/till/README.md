# till

A shop's till that lets a script report on the day's sales. First the script gets a frozen copy and cannot change a sale; then it gets the records themselves, and can.

**Shows:** `BasicScript.data` for values a script is only meant to read, as a global and as an argument of `runtime.call`; what a script can do with an object handed over as it is; arrays and objects of the host read from BASIC.

**Run it** from the folder of the repository:

```
node samples/hosts/till/host.js
```

What it prints is in `expected.txt`.

`host.js` takes the engine from the repository; in a project of your own the line is `require('@mchiver/basic-script')`.

**Read more:** "What a host must know" in the root `README.md`.
