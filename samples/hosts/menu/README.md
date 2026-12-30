# menu

An application that drives an object of a script from outside. It makes a robot, asks what the robot offers, shows that as a menu, and calls what is chosen.

**Shows:** automation: `runtime.create`, `runtime.members` with `isAutomatable` and `access`, `runtime.invoke`, `runtime.get` and `runtime.set`; the word `Automatable` on a `Sub`, also on a private one; and a private `Sub` without it, which stays out of reach.

**Run it** from the folder of the repository:

```
node samples/hosts/menu/host.js
```

What it prints is in `expected.txt`.

`host.js` takes the engine from the repository; in a project of your own the line is `require('@mchiver/basic-script')`.

**Read more:** `docs/specs/basic-spec-objects.md`, on what a host does with objects; `Automatable` in `docs/reference/language.md`.
