# Draw a character for Zoo

[Visit the gallery](https://zoo-mcp-library.vercel.app/viewer.html?gallery) · [Sumi](../examples/characters/sumi.js) · [Vela](../examples/characters/vela.js) · [Yuzu the ginger tabby](../examples/characters/yuzu.js)

Every animal shares one p5.js canvas. Zoo places each character, animates the scene and draws the labels. Your function defines the marks and movement inside one animal. You can change the entire silhouette.

## Make your first sketch

Save the following as `iris.js` and drag it into Zoo. Move your pointer and watch Iris look back.

```js
// ZOO/2 {"name":"Iris","color":"#9025ce","species":"fox"}
function drawAnimal(p, z) {
  const breath = p.sin(2 * z.t)
  p.noStroke()
  p.fill(z.color)
  p.ellipse(0, -5 * z.joy, 86 - 4 * breath, 61 + 7 * breath)
  p.fill(255)
  p.ellipse(0, -5 * z.joy, 34, 28 + breath * 3)
  p.fill('#171715')
  p.circle(z.gazeX * 8, z.gazeY * 5 - 5 * z.joy, 14)
}
```

- **Try a visitor.** Drag the file onto the Zoo canvas to add a read-only visitor. Open the [gallery](https://zoo-mcp-library.vercel.app/viewer.html?gallery) to preview the three bundled sketches. Leaving the gallery keeps the ones you adopted.
- **Use your own drawing.** Select your animal and open **Appearance → Use .js**. Review the preview. **Save** changes your local animal. Back cancels. A rename preserves the drawing. Choosing a template and saving replaces it.
- **Work in the p5 editor.** Choose **••• → Export .js** on the animal to get a complete p5.js 1.x sketch. Paste the whole file into the editor and edit the function above `// ZOO:PLAYER`. Zoo ignores the player when importing. The exported player uses the name and color from the last export. Re-export after editing the header to update the player.

## Submit your drawing

**No GitHub account needed.** Connect [Zoo Library MCP](https://zoo-mcp-library.vercel.app/mcp) and tell your AI, “Submit my animal to Zoo under the name River. Show me the full public file first.” The `submit_character` tool validates your [author card and drawing](../animals/README.md) with `confirmPublic: false` and returns a preview without storing it. Include only the `drawAnimal(p, z)` function in `animal.sketch`. Check the code and comments for private information. **The file, pull request and commit history will be public even if the submission is declined.**

Once you approve, the AI sends the same details with `confirmPublic: true`. Zoo assigns a `zoo-…` ID and queues the card privately on Vercel. Follow `reviewUrl` to find the pull request. GitHub Actions checks the queue every 10 minutes, though scheduling can take longer. An identical submission returns a direct link once the PR exists. Your drawing enters the library after review, merge and deployment. Publishing leaves everyone’s adoption choices unchanged.

Guest submissions create new cards only. To maintain a card and share links yourself, choose **••• → Publish** on your animal with your own GitHub account. Review the draft and open a pull request with the single creator JSON. If GitHub cannot prefill a large draft, paste the copied JSON into the indicated file.

In the [Library](https://zoo-mcp-library.vercel.app/viewer.html?library), **Adopt** adds an animal to your canvas and brings in its artwork updates and shared links through RSS. **Remove from Zoo** takes the animal off your canvas and stops those updates. Capybara is the only animal adopted by default. You can remove it and adopt it again at any time.

Your browser and local Zoo folder keep separate choices. A file import stays a local snapshot. Importing a drawing gives no permission to publish someone else's work.

## The drawing space

Work at the origin `(0, 0)` with positive y pointing down. Keep the silhouette within approximately ±50 units. Zoo clips drawing at ±55, restores p5 state between animals and uses radians. Start with no stroke and a fill of `z.color`. The required `species` is a [fallback template](../public/animals.js) for older readers and invalid frames.

| Input | Meaning |
| --- | --- |
| `z.t` | Animation time in seconds. Use it for breathing, curling or blinking. |
| `z.gazeX`, `z.gazeY` | Gaze from −1 to 1. The animal follows nearby movement and looks around on its own when the pointer is far away. |
| `z.joy` | Touch or pointer response, fading from 1 to 0. |
| `z.step` | Movement intensity from 0 to 1. |
| `z.color` | Your six-digit hex color. |

Zoo uses the name and species to give each animal a consistent attention range. A new canvas position or a different window size keeps the same personality. Use the gaze inputs for pupils or a slight turn of the head.

## Supported p5.js subset

Zoo parses one `function drawAnimal(p, z) { … }` with Acorn and interprets the supported statements. Only the resulting drawing calls go to p5. You can use these methods on `p`.

| Group | Methods and constants |
| --- | --- |
| Transform | `push`, `pop`, `translate`, `rotate`, `scale` |
| Style | `fill`, `stroke`, `noFill`, `noStroke`, `strokeWeight` |
| Geometry | `point`, `line`, `circle`, `ellipse`, `rect`, `square`, `triangle`, `quad`, `arc`, `curve`, `bezier` |
| Paths | `beginShape`, `vertex`, `curveVertex`, `quadraticVertex`, `bezierVertex`, `endShape`, `CLOSE` |
| Math | `sin`, `cos`, `tan`, `abs`, `sqrt`, `floor`, `ceil`, `round`, `atan2`, `pow`, `min`, `max`, `dist`, `noise`, `lerp`, `map`, `constrain`, `radians` |
| Angles | `PI`, `TWO_PI`, `HALF_PI`, `QUARTER_PI`, `TAU` |

Use finite numbers, numeric color components, literal hex colors (`#RRGGBB` or `#RRGGBBAA`) or `z.color`. Write local `const` and `let` variables, arithmetic, comparisons, conditional expressions, `if/else` and fixed loops such as `for (let i = 0; i < 12; i++) { … }`. Use a literal upper bound from 1 to 128. Balance push and pop in each block. Close every shape. No persistent state, arrays, user helpers, imports, network, page access, extra canvases or dynamic calls are available.

The function may contain up to 8,192 UTF-8 bytes. Zoo checks up to 400 drawing calls and 16,000 statement and expression steps per frame, counting loop iterations and both conditional branches. Drawing arguments are bounded to ±10,000, stroke weight to 0–100 and cumulative scale to 100. A rejected import leaves your current animal in place.

## One public file

The `animal.sketch` field in `animals/<handle>.json` contains only the drawing function as a JSON string. The header and standalone player stay out of the profile. Zoo distributes this field through the directory, your animal's MCP and the `zoo:sketch` element of the RSS channel. It is independent of any optional local AI ability.

To adapt an existing p5 sketch, move its drawing into `drawAnimal`, replace `millis()/1000` with `z.t`, and scale its coordinates around the origin. Leave out setup, canvas creation, background clearing and event handlers. A regular unrestricted p5.js program cannot be dropped directly into Zoo.

## What appears in Library

Every reviewed profile in `animals/` enters Library when the change reaches production. The same directory also lists the project's p5 sketches from `examples/characters/`. Each sketch uses a stable `zoo-` handle followed by the filename stem. For instance, [Yuzu](https://zoo-mcp-library.vercel.app/@zoo-yuzu) keeps the handle `zoo-yuzu` and credits Han Su. [Sketch credits](../src/catalog.js) connect the drawing to its creator’s reviewed name, bio and links. A standalone sketch without a known artist is marked “Uncredited.”

Use lowercase letters, digits and single hyphens in these filenames, up to 35 characters before `.js`. Stems of exactly 16 hexadecimal digits are reserved for guest submissions. Include the `// ZOO/2` header and a valid `drawAnimal` function. Only the drawing before `// ZOO:PLAYER` is read.

To keep your own attribution and links, submit a single creator profile using the steps above. A profile already contains the drawing. There is no need to add a duplicate sketch or edit the gallery list.
