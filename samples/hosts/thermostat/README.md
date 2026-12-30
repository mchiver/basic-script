# thermostat

A thermostat whose rules are a script. The application measures and switches the heating; `scripts/Rules.bas` decides when. Change the margin or the target in the script and run it again.

**Shows:** an object handed to a script by name (`globals`), with properties the script reads and sets, methods it calls, and an event it hears through `WithEvents` (`BasicScript.hostListen`); a procedure the application calls only if the script has it; and a script that fails without stopping the application.

**Run it** from the folder of the repository:

```
node samples/hosts/thermostat/host.js
```

What it prints is in `expected.txt`. `host.js` takes the engine from the repository; in a project of your own the line is `require('@mchiver/basic-script')`.

**Read more:** "Using it under Node" and "What a host must know" in the root `README.md`; "Events" in `docs/reference/language.md`.
