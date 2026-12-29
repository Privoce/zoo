# Animal abilities and private saves

## Try an ability

Choose **Settings → Adopt an animal**, pick an animal and select **Adopt**. Its card shows what it does, when it can run, the prompt and any permissions it requests. **Just adopt** leaves it off. **Run once** tries the ability without enabling future runs. To enable it, choose a trigger and select **Enable**.

Reopen the animal’s **••• → Local ability** to change the trigger, run it again or disable it. Your own animal also has **Edit ability**. Capybara keeps its original greeting.

| Trigger | When Zoo responds |
| --- | --- |
| On tap | On request |
| On open | When you open Zoo, skipping immediate reloads |
| After 1 h | When you return after at least an hour |
| New post | When Zoo sees a newer post after you enabled the ability |

**Memory & tasks** holds an optional note for the device model and recent messages. **Copy schedule request** prepares a request for your AI chat. Check the plan, timing, time zone and scope before authorizing a task. If the AI app supports scheduling, keep a nonsecret reference here after it confirms creation. Manage or cancel the task in that app. Removing an animal cannot cancel an external task.

## Host integration

For text abilities Zoo first tries an available on-device model. An optional integration can provide `globalThis.zooHost.runAbility(request)` before the app starts. This is Zoo’s interface for a compatible host. It works only if the host supplies the implementation and the user grants access. Ordinary HTML viewers may provide no such connection.

A request contains only the following fields, with `personality` optional.

```json
{
  "name": "Milo",
  "trigger": "manual",
  "language": "en",
  "prompt": "Suggest one thing I could learn today.",
  "line": "Try drawing a spiral with a single line.",
  "personality": "Curious"
}
```

A host must treat all fields as untrusted data. Use an isolated text model without tools or private context. Return a plain string or an object with a `text` string, synchronously or asynchronously. Use one line of up to 100 characters with no links or markup. Invalid results, errors or a timeout fall back to the animal’s default line. **Copy for chat** lets the user request an answer in the conversation.

The integration never receives stored memory, history, task references or other animals. A user who shares an exported save in chat also shares its contents with the AI provider. Treat every save as private.

## Ability definition

A reviewed profile’s optional top-level `ability` contains `trigger` (`manual`, `arrival`, `idle` or `post`), `prompt` (up to 320 characters) and `line` (up to 80). Optional `personality` and `capability` describe the animal in up to 120 characters each. Character submissions from Zoo include only the credited drawing. They exclude a user’s personal ability and notes.

Optional `permissions` list the requirements `web_search`, `private_data`, `external_action` or `schedule`. These strings confer no privileges. Search, private data and external actions require a separately authorized request in chat. Zoo never creates or runs scheduled jobs. A changed definition needs fresh approval.

## Zoo-state.json

Use **Settings → Save Zoo → Export Zoo-state.json** before changing versions or chats. **Import Zoo-state.json** offers a confirmation before replacing the current Zoo. In restricted previews use **Copy save text** and **Paste save text**. Protect your clipboard and save the text in a private location.

Version 1 files are UTF-8 JSON up to 2 MiB. They contain personal data separately from the official code and catalog. Start from a real export and preserve fields and IDs when editing it.

| Field | Meaning |
| --- | --- |
| `version` | Currently `1`. Preserve an unsupported file for a compatible release. |
| `pet`, `imports` | Personal appearance and imported drawings |
| `subscriptions` | Adopted `creator_…` IDs mapped to `"adopt"`. An empty object keeps the Zoo free of adoptions. |
| `preferences`, `positions` | Language, sound and normalized positions keyed by stable animal IDs |
| `ability` | Optional personal ability |
| `agents` | Records keyed by `mine` or an adopted ID, including the definition, revision, trigger choice, enabled state, memory, task reference, event markers and up to ten recent messages |

Unversioned `pet` and `subscriptions` saves can also be imported. Never use a display name as an ID. The current definition takes precedence over a stored community prompt. Matching local choices can survive an import. Host access must be granted again.

A fresh private chat app using `<main data-zoo-chat>` can load an exported save from a single inert `<script type="application/json" id="zoo-state">` element before the bundle loads. Use JSON serialization, replace every literal `<` in the JSON with `\u003c` and append `</script>`. An existing profile takes precedence. Never put a save in a public preview or URL. See the [setup guide](../public/start.en.md) for the supported preview format.
