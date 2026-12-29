# Start Zoo for the first time

Download the latest official `https://zoo.voce.chat/Zoo.html` with a file tool. **Show a playable Zoo directly in your first reply** using this chat’s interactive JavaScript preview. The user starts with no files. Do not ask for an upload or recreate the animals. Don’t launch an external browser, send a website link or ask the user to fetch or paste Markdown. Never install or upgrade anything, check runtimes or start a server.

## Play in chat

1. **Use the app’s interactive preview.** In ChatGPT on iPhone, Android or desktop, prefer an interactive app or artifact that runs JavaScript. Load the actual downloaded HTML as the preview document. In a coding app, the built-in browser can open the local file directly. Reuse that tab for edits. An attachment alone does not show a running Zoo.
2. **If the attachment viewer blocks scripts**, adapt a copy of the official code to the app’s interactive format in this reply. Keep the original animals, graphics, animations and controls. Preserve the mobile viewport and touch handling. Use session memory when persistent storage is unavailable.
3. **Check playback** when possible. Milo the blue cat and Capybara should move. Tap an animal to open its details and drag it to change its position. If the app requires a tap to start the interactive app, point to its **Preview** control.

## Keep the original for edits

Check that the download contains the `zoo-data` JSON and closing `</html>`. Keep the original bytes unchanged. Never save or attach a summary, error page or incomplete download.

With device access, create `~/Zoo` if needed and save as `~/Zoo/Zoo.html` or use the user’s chosen folder. Never search Downloads, scan other folders or overwrite files. If the destination already contains a Zoo, preserve it and open that copy. With chat file tools only, attach the original here alongside the preview. A remote sandbox cannot save to the user’s device.

## Adapting the preview

If the host strips JavaScript modules or limits the size of a reply, use a fresh interactive HTML app with the official `https://zoo.voce.chat/chat.js` bundle. It includes the same p5.js, animals, controls and catalog. Live updates and publishing are disabled in this mode. Never frame the download URL.

For offline play, embed the bundle’s contents as one classic script in place of the script tag below. Preserve the file’s inert `zoo-data` block before `<main>` for edits. If the bundle is too large to embed and the host allows external scripts, this compact app loads it once to run in chat.

`<meta name="viewport" content="width=device-width,initial-scale=1"><style>html,body,main{height:100%;margin:0;overflow:hidden}canvas{display:block;touch-action:none}</style><main data-zoo-chat></main><script src="https://zoo.voce.chat/chat.js" crossorigin="anonymous" referrerpolicy="no-referrer"></script>`

Prefer the included p5.js. Only if the host requires a CDN, use the exact version in the file’s p5.js header from a supported CDN, loaded once. Disable network-dependent features in restricted previews. Keep personal files private.

If the download fails or no in-app preview can run JavaScript, keep any complete file and briefly explain the limitation. Never substitute a drawing, screenshot or sample page. Only claim a preview, save or edit that you verified.

## Older folders

Keep an existing `Zoo.html` intact during setup. If its animal is missing, use **My character → Edit → Paste reply** with the animal JSON after `window.zooPet =` in `mine.js`. Preview it and let the user choose **Save**.

For a new download beside `mine.js` and `subscriptions.js`, make a separate working copy for migration. Read the JSON after `window.zooPet =` and `window.zooSubscriptions =`. Never execute either file. In the working copy, put those two values in `pet` and `subscriptions` in the JSON block described below. Keep it private. Layouts and drafts stay in the original profile.

## Edits

On a requested appearance edit, use the latest animal in the user’s prompt or file. Near the top of the file, edit only `pet` in the plain JSON inside `<script type="application/json" id="zoo-data">`. Escape every `<` in the JSON as `\u003c`. Preserve `subscriptions`, all other data and the code. Never publish the animal. Reload that file in the same preview or return the revised attachment. For a preview-only request or no file access, use **Paste reply** with the JSON changes. Refreshing the same tab restores the draft when storage is available. Browser **Save** keeps a separate copy in that app’s profile. Reloading picks up changes to the file.
