# calculator

One of the three larger samples. Works out sums such as `2 * (3 + 4) ^ 2` from their text, by the rules of BASIC, and says what is wrong with one that cannot be worked out.

Three files make the program: `Words.bas` cuts a text into words, `Reader.bas` reads the words and works the sum out, `Main.bas` asks.

**Shows:** a program in several files; what is public and what is `Private` between files; a class with one public method and the rest private; functions that call each other in a circle (a recursive descent); a `Dictionary` of names; errors of one's own raised in one file and handled in another, beside an error of the engine (division by zero); `Like`, `InStr`, `Mid`.

**Run it** from the folder of the repository:

```
node bin/basic.js --call Main samples/language/calculator/Main.bas samples/language/calculator/Reader.bas samples/language/calculator/Words.bas
```

What it prints is in `expected.txt`.

**Read more:** "Program structure" and "Classes and objects" in `docs/reference/language.md`.
