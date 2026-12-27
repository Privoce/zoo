# Draw a character for Zoo

[Visit the gallery](https://zoo.voce.chat/viewer.html?gallery) · [Milo the British Shorthair](https://zoo.voce.chat/capi/milo.js) · [Vela](../examples/characters/vela.js) · [Yuzu the ginger tabby](../examples/characters/yuzu.js)

Every animal shares one p5.js canvas. Zoo places each character, animates the scene and draws the labels. Zoo generates Milo from its blue British Shorthair template (`ZOO/1`). Vela and Yuzu use custom drawings (`ZOO/2`). Follow their example to define your animal’s silhouette and movement.

Open [My character](https://zoo.voce.chat/viewer.html?mine) and select **Choose a starter**. Pick an animal and choose **Copy to edit this look**. Paste the prompt into your current AI chat. Paste each reply back into the open preview to see your changes. In the desktop Zoo folder, Codex or Claude Code can send each revision straight to the preview. Choose **Save** to keep the result or **Use as is** to keep an unchanged starter. Adoptions stay in place.

Open the animal’s **•••** menu to export the drawing as a p5.js sketch.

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

- **Try a visitor.** Drag the file onto the Zoo canvas to add a read-only visitor. Open the [gallery](https://zoo.voce.chat/viewer.html?gallery) to preview the three bundled sketches. Leaving the gallery keeps the ones you adopted.
- **Change your animal in chat.** Choose **My character → Edit → Copy prompt**. Only your own animal shows **Edit**. Paste the prompt into your AI chat and describe the change. Open the preview link in the same browser. In Zoo.html, paste the reply back into Zoo. Refine the preview and press **Save** when you’re ready.
- **Work in the p5 editor.** Choose **••• → Export .js** on the animal to get a complete p5.js 1.x sketch. Paste the whole file into the editor. For a `ZOO/2` sketch, edit the function above `// ZOO:PLAYER`. Zoo ignores the player when importing. The exported player uses the name and color from the last export. Re-export after editing the header to update the player.

## Edit in a local folder

On your computer, open the extracted Zoo folder in Codex or Claude Code. Choose **My character → Edit → Copy desktop prompt**. Its `AGENTS.md` and `CLAUDE.md` guide the assistant. Ask for a change in plain language. With Node.js 24, Zoo can preview and save offline without installing packages. Your AI client may still use a cloud model.

On your phone, open [Zoo](https://zoo.voce.chat/start) in a browser. Copy the prompt from **My character → Edit** and paste it into chat. Open the preview link in that browser to preview and save. The phone browser and your computer’s folder have separate saves.

1. Run `node edit.mjs show` to read and validate `mine.js` as data. Never execute it to inspect the drawing.
2. Run `node run.mjs --offline` and keep it running. Use the address it prints, or reuse the viewer already running from this folder.
3. Pass a JSON object with all unsaved changes on standard input to `node edit.mjs preview http://127.0.0.1:PORT/`. Replace `PORT` with the actual port. For example, after a rename and a recolor, send `{"name":"Iris","color":"#9025ce"}`. Leave out unchanged fields so a custom sketch survives.
4. Open the returned local URL, including `?offline=1`. Only the owner presses **Save**. Run `node edit.mjs show` again to verify the saved animal.

## Submit your drawing

Choose **My character → Ready to publish?**, enter your public display name and choose **Review**. Check the name, species, color and optional sketch. Read the comments for private details. Choose **Submit for review** only when you agree to make this work public. A public GitHub pull request can expose your credit, source and comments even if the maintainer declines it. See the [submission guide](../animals/README.md).

**Have something to share?** formats private [link notes](preview.md). They stay out of your submission and the public feed.

## Adopt an animal

Every time you open [Settings → Adopt an animal](https://zoo.voce.chat/viewer.html?library), Zoo checks the latest approved public catalog over HTTPS. This works in downloaded copies too. The request is the same for everyone and carries no credentials or personal data. Offline, Zoo uses the local catalog. **Adopt** and **Remove from my Zoo** affect only your own canvas. Capybara is the only default adoption.

If you still have the default Milo, the Library marks him **Yours** and shows just one Milo on the canvas. Once you customize your animal, you can adopt [Han Su’s original Milo](https://zoo.voce.chat/@zoo-milo) alongside it.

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

Zoo adds gentle breathing to drawings that omit `z.t`, a slight lean to drawings that omit both gaze inputs, and a small lift to drawings that omit `z.joy`. You can animate each of these yourself. Draw blinks and eye movements in the sketch so they fit your animal’s face.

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

## What Zoo shares

The `animal.sketch` field of your public profile contains only the drawing function as a JSON string. The header and standalone player stay out of the profile. Zoo includes the drawing in the shared public catalog after approval and deployment. It is independent of any optional local AI ability.

To adapt an existing p5 sketch, move its drawing into `drawAnimal`, replace `millis()/1000` with `z.t`, and scale its coordinates around the origin. Leave out setup, canvas creation, background clearing and event handlers. A regular unrestricted p5.js program cannot be dropped directly into Zoo.

## What appears in Library

Every reviewed profile in `animals/` enters Library when the change reaches production. The same directory also lists the project's p5 sketches from `examples/characters/`. Each sketch uses a stable `zoo-` handle followed by the filename stem. For instance, [Yuzu](https://zoo.voce.chat/@zoo-yuzu) keeps the handle `zoo-yuzu` and credits Han Su. [Sketch credits](../src/catalog.js) connect the drawing to its creator’s reviewed name, bio and links. A standalone sketch without a known artist is marked “Uncredited.”

Use lowercase letters, digits and single hyphens in these filenames, up to 35 characters before `.js`. Stems of exactly 16 hexadecimal digits are reserved for guest submissions. Include the `// ZOO/2` header and a valid `drawAnimal` function. Only the drawing before `// ZOO:PLAYER` is read.

When you [submit your drawing in Zoo](#submit-your-drawing), Zoo includes it in your profile with your chosen credit. You don’t need to add a separate gallery file.
