# queue

A shop with two tills, minute by minute for half an hour. People arrive by chance, wait in one queue and go to the till that is free.

**Shows:** classes that work together; a `Collection` used as a queue; `Static` in a constructor, shared by all objects of the class; `Rnd` with `Randomize` and a seed, so that chance is the same at every run; `With`; `Is Nothing`; a `Property Get`.

**Run it** from the folder of the repository:

```
node bin/basic.js --call Main samples/language/queue/Queue.bas
```

What it prints is in `expected.txt`.

**Read more:** "Static", "With" and "Collection" in `docs/reference/language.md`.
