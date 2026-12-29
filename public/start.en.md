# Start Zoo for the first time

Download the official `https://zoo.voce.chat/Zoo.html` with a file tool and show Milo the blue cat and Capybara in this app’s HTML preview in the first response. The user starts with no files. Do not ask for an upload or recreate the animals. Don’t launch an external browser, send a website link or ask the user to fetch or paste Markdown. Never install or upgrade anything, check runtimes or start a server.

## Deliver one editable file

1. **Device access.** Create `~/Zoo` if needed and save the download as `~/Zoo/Zoo.html` or use the user’s chosen folder. Never search Downloads, scan other folders or overwrite files. If the destination already contains a Zoo, preserve it and open that copy instead. For older folders, see the migration note below.
2. **File tools without device access.** In ChatGPT on iPhone, Android or desktop, or another chat without local access, attach the complete `Zoo.html` here for later edits. A cloud shell or remote sandbox cannot install it on the user’s device.

Use the actual file bytes. Before saving or attaching a new download, check for the `zoo-data` JSON and closing `</html>`. If the download is incomplete or contains a summary or error page, do not save or attach it. Keep personal files private.

## Show the full Zoo

Open only the actual `Zoo.html` file or attachment in this app’s HTML preview. Use a built-in browser only if it supports local files directly. Reuse that tab for edits. Verify that the interactive animals appeared when possible. If the app requires a tap, point to **Preview** on the attachment.

If the download fails or this app cannot run JavaScript, keep any complete file available and explain the limitation briefly. Never substitute a drawing, screenshot or sample page. Only claim a preview, save or edit that you verified.

## Older folders

Keep an existing `Zoo.html` intact during setup. If its animal is missing, use **My character → Edit → Paste reply** with the animal JSON after `window.zooPet =` in `mine.js`. Preview it and let the user choose **Save**.

Only for a new download beside `mine.js` and `subscriptions.js`, read the JSON after `window.zooPet =` and `window.zooSubscriptions =`. Never execute either file. Before first opening, put those two values in `pet` and `subscriptions` in the JSON block described below. Keep it private. Layouts and drafts stay in the original profile.

## Edits

On a requested appearance edit, use the latest animal in the user’s prompt or file. Near the top of the file, edit only `pet` in the plain JSON inside `<script type="application/json" id="zoo-data">`. Escape every `<` in the JSON as `\u003c`. Preserve `subscriptions`, all other data and the code. Never publish the animal. Reload that file in the same preview or return the revised attachment. For a preview-only request or no file access, use **Paste reply** with the JSON changes. Refreshing the same tab restores the draft when storage is available. Browser **Save** keeps a separate copy in that app’s profile. Reloading picks up changes to the file.
