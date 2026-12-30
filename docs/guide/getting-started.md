# Getting started

BasicScript is a scripting language in the style of Visual Basic 5. It runs inside a JavaScript program, in a browser or under Node. The program that runs the scripts is the **host**: it compiles script files, loads them, and calls their procedures. A script sees the language and the objects the host hands it, and nothing else of JavaScript, the browser or Node.

This page takes the package, runs a first script from the command line, runs the same script in the Studio, and then from a small host.

## Taking it

BasicScript needs Node 18 or later.

```
npm install @mchiver/basic-script
```

The package holds the engine, the forms runtime and the command-line runner. It has no dependency. The code is public at [github.com/mchiver/basic-script](https://github.com/mchiver/basic-script), where the Studio and the samples are too.

## A first script

Save this as `hello.bas`:

```vb file=hello.bas
Option Explicit

Function Describe(ByVal degrees As Double) As String
    Select Case degrees
        Case Is < 0:  Describe = "freezing"
        Case 0 To 15: Describe = "cool"
        Case Else:    Describe = "warm"
    End Select
End Function

Sub Main()
    Dim degrees As Variant
    For Each degrees In Array(-4, 12.5, 21)
        Debug.Print degrees & " is " & Describe(degrees)
    Next
End Sub
```

Run it with the command-line runner:

```
npx basic-script --call Main hello.bas
```

```text
-4 is freezing
12.5 is cool
21 is warm
```

The runner compiles the file, runs the code outside procedures, and then calls the procedure named by `--call`. What `Debug.Print` writes goes to the terminal. In a checkout of the repository the same runner is `node bin/basic.js`.

A mistake is reported with its file, line and column. With the quotation marks around `cool` taken away:

```text
hello.bas:6:34: Variable not defined: cool
```

`Option Explicit` is what makes this an error: every variable must be declared. Without it, `cool` would be a new, empty variable.

## The same script in the Studio

The Studio is BasicScript's editor and debugger, a desktop application. It is in the repository and not in the npm package:

```
git clone https://github.com/mchiver/basic-script
cd basic-script/editor
npm install
npm start
```

Open the folder that holds `hello.bas` (File, Open Folder), open the file, and press F5. The Studio runs the file and calls `Main`, and the three lines appear under **Output**. A mistake is underlined while you type it.

![The Studio with a sample open, after F5: the files at the left, the code, and what the program printed under Output](../images/studio.png)

[The Studio: writing code](studio-editing.md) begins the pages about it.

## The same script in a host

A host is a JavaScript program that uses the engine. Save this as `host.js` beside `hello.bas`:

```js run
const fs = require('fs');
const BasicScript = require('@mchiver/basic-script');

async function main() {
  const runtime = new BasicScript.Runtime({
    maxSteps: 1000000,
    host: { print: function (line) { console.log(line); } }
  });
  const source = fs.readFileSync('hello.bas', 'utf8');
  runtime.load(BasicScript.compile(source, { name: 'hello.bas' }));
  await runtime.run();
  await runtime.call('Main', []);
  console.log(await runtime.call('Describe', [30]));
}

main();
```

It prints, when run with `node host.js`:

```text
-4 is freezing
12.5 is cool
21 is warm
warm
```

What the host did:

- **`BasicScript.compile`** turned the text of one file into a compiled file. A mistake in the text is thrown here, as a `BasicScript.CompileError`.
- **`runtime.load`** added the compiled file to the program. Several files form one program.
- **`runtime.run`** ran the code outside procedures.
- **`runtime.call`** called a public procedure by its name, with its arguments, and gave back what it returned.
- **`host.print`** received every line of `Debug.Print`. A script has no terminal of its own.
- **`maxSteps`** stops a script that never ends, after so many statements.

## Where to go from here

- [The language in ten minutes](language-tour.md) begins the pages for those who write scripts, and [A first form](first-form.md) gives a program a window.
- [The smallest host](smallest-host.md) begins the pages for those who build an application that runs scripts.
- [The language reference](../reference/language.md) says what the language has and how it is written. Its [five-minute tour](../reference/language.md#a-five-minute-tour) is a program that shows most of it.
- [The forms reference](../reference/forms.md) says how a program gets windows, and lists every control.
- [The samples](../../samples/README.md) are small projects to open, run and read: programs in the language alone, programs with forms, and applications that run scripts.
