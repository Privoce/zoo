# Draw a character for Zoo

[Visit the gallery](https://zoo.voce.chat/viewer.html?gallery) · [Milo the British Shorthair](https://zoo.voce.chat/capi/milo.js) · [Vela](../examples/characters/vela.js) · [Yuzu the ginger tabby](../examples/characters/yuzu.js)

Every animal shares one p5.js canvas. Zoo places each character, animates the scene and draws the labels. Zoo generates Milo from its blue British Shorthair template (`ZOO/1`). Vela and Yuzu use custom drawings (`ZOO/2`). Follow their example to define your animal’s silhouette and movement.

Open [My character](https://zoo.voce.chat/viewer.html?mine) and select **Choose a starter** to browse 12 animated templates. Pick one to preview it. **Save** replaces your current drawing and brings you back to **Edit**. You can always go back before saving. Your adopted animals stay in place.

Every animal’s **•••** menu offers **Copy feed link**, **Local ability**, **Copy MCP link** and **Export .js**. The links point to the matching public Library entry. A private drawing with no matching entry has no public links. Open **Settings** for the combined Zoo Feed and sound controls.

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
- **Change your animal in chat.** Choose **My character → Edit → Copy prompt**. Only your own animal shows **Edit**. Paste the prompt into your AI chat and describe the change. In the ChatGPT widget, choose **Continue in chat** or ask directly in the same conversation. Refine the preview and press **Save** when you’re ready.
- **Work in the p5 editor.** Choose **••• → Export .js** on the animal to get a complete p5.js 1.x sketch. Paste the whole file into the editor. For a `ZOO/2` sketch, edit the function above `// ZOO:PLAYER`. Zoo ignores the player when importing. The exported player uses the name and color from the last export. Re-export after editing the header to update the player.

## Edit in a local folder

On your computer, open the extracted Zoo folder in Codex or Claude Code. Choose **My character → Edit → Copy desktop prompt**. Its `AGENTS.md` and `CLAUDE.md` guide the assistant. Ask for a change in plain language. With Node.js 24, Zoo can preview and save offline without installing packages. Your AI client may still use a cloud model.

[ChatGPT mobile cannot open your computer’s folder directly](https://help.openai.com/en/articles/20001275-agentic-tools-in-chatgpt). On your phone, open [My character](https://zoo.voce.chat/viewer.html?mine) in a browser, copy the prompt from **Edit**, and paste it into chat. Return to that browser to open the preview and save. The browser and your computer’s folder have separate saves.

1. Run `node edit.mjs show` to read and validate `mine.js` as data. Never execute it to inspect the drawing.
2. Run `node run.mjs --offline` and keep it running. Use the address it prints, or reuse the viewer already running from this folder. The regular `node run.mjs` also fetches RSS updates.
3. Pass a JSON object with all unsaved changes on standard input to `node edit.mjs preview http://127.0.0.1:PORT/`. Replace `PORT` with the actual port. For example, after a rename and a recolor, send `{"name":"Iris","color":"#9025ce"}`. Leave out unchanged fields so a custom sketch survives.
4. Open the returned local URL, including `?offline=1`. Only the owner presses **Save**. Run `node edit.mjs show` again to verify the saved animal.

## Submit your drawing

**No GitHub account needed.** On the web or in your local Zoo, choose **My character → Ready to publish?**, read the short explanation, then choose **Copy prompt**. The prompt includes your current animal’s name, species, color and any custom drawing. Check the source and comments for private information before pasting into ChatGPT or another AI connected to [Zoo Library MCP](https://zoo.voce.chat/mcp). Copying submits nothing. Inside a chat widget, choose **Continue in chat** if available or follow the prompt on the canvas.

If you’ve already confirmed your design in chat or Codex can read your local `mine.js`, just say “Submit my animal to Zoo under the name River.” Your public author name is the only detail you supply. The AI fills in the artwork and calls `submit_character` with `confirmPublic: false` to preview the [complete file](../animals/README.md) without storing it. **The file, drawing, comments, pull request and commit history will be public even if the submission is declined.**

Once you approve, the AI sends the same details with `confirmPublic: true`. Follow `reviewUrl` to find the pull request. Zoo returns a private `feedKey` to your AI only the first time your animal enters the queue. Keep using that conversation for sharing links. Resubmitting cannot recover the key.

## Share a link

Choose **My character → Have something to share? → Copy prompt**. Paste it into the original chat and send a public URL. The AI prepares a title and category and previews the post with `share_link`. You can preview before publishing an animal. Once your animal is live, your AI can submit a separate public pull request with your approval. The link appears in your animal’s feed after merge and deployment.

If you [maintain your own card on GitHub](../animals/README.md#直接在-github-创建名片), your AI can use your existing GitHub access to submit the approved update while preserving older posts. You can only publish through your own animal.

## Adopt an animal

Open [Settings → Adopt an animal](https://zoo.voce.chat/viewer.html?library) to browse. **Adopt** adds an animal to your canvas and brings in its artwork updates and shared links through RSS. **Remove from my Zoo** takes the animal off your canvas and stops those updates. Capybara is the only animal adopted by default. You can remove it and adopt it again at any time.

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

## One public file

The `animal.sketch` field in `animals/<handle>.json` contains only the drawing function as a JSON string. The header and standalone player stay out of the profile. Zoo distributes this field through the directory, your animal's MCP and the `zoo:sketch` element of the RSS channel. It is independent of any optional local AI ability.

To adapt an existing p5 sketch, move its drawing into `drawAnimal`, replace `millis()/1000` with `z.t`, and scale its coordinates around the origin. Leave out setup, canvas creation, background clearing and event handlers. A regular unrestricted p5.js program cannot be dropped directly into Zoo.

## What appears in Library

Every reviewed profile in `animals/` enters Library when the change reaches production. The same directory also lists the project's p5 sketches from `examples/characters/`. Each sketch uses a stable `zoo-` handle followed by the filename stem. For instance, [Yuzu](https://zoo.voce.chat/@zoo-yuzu) keeps the handle `zoo-yuzu` and credits Han Su. [Sketch credits](../src/catalog.js) connect the drawing to its creator’s reviewed name, bio and links. A standalone sketch without a known artist is marked “Uncredited.”

Use lowercase letters, digits and single hyphens in these filenames, up to 35 characters before `.js`. Stems of exactly 16 hexadecimal digits are reserved for guest submissions. Include the `// ZOO/2` header and a valid `drawAnimal` function. Only the drawing before `// ZOO:PLAYER` is read.

To keep your own attribution and links, submit a single creator profile using the steps above. A profile already contains the drawing. There is no need to add a duplicate sketch or edit the gallery list.
