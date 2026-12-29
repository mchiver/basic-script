# plugins

One of the three larger samples. A chat room whose helpers are plugins: every folder under `plugins/` is one plugin, all its files one program, in a `Runtime` of its own. The room tells each plugin who joined and what was said.

| Plugin | What it does |
| --- | --- |
| `greeter` | Welcomes whoever joins. Two files that see each other. |
| `tally` | Counts everybody's words in a module-level `Dictionary`. |
| `halver` | Answers "half of 84?", and fails on "half of the cake?". |
| `unfinished` | Does not compile. |

**Shows:** one `Runtime` for each plugin, so that no plugin sees another's names or can spoil its state; several files loaded and linked as one program; an object for each plugin that leads to the same application (`Room`, with a property that has code behind it); procedures called only where a plugin has them (`runtime.has`); a plugin that does not compile left out, with file, line and message; a plugin that fails while it runs reported, and the others going on; a plugin loaded again, after which its variables start afresh.

**Run it** from the folder of the repository:

```
node samples/hosts/plugins/host.js
```

What it prints is in `expected.txt`.

With `--live` it reads what you type as the conversation and watches the folders: change a file of a plugin and it is loaded again.

`host.js` takes the engine from the repository; in a project of your own the line is `require('@mchiver/basic-script')`.

**Read more:** "Using it under Node" and "What a host must know" in the root `README.md`.
