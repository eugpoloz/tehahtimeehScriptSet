# @teh/utils

Shared browser utilities for the forum script workspace.

## Timing

`await sleep(ms)` pauses the current async function for the given duration in
milliseconds. Use `await sleep(randomDelay(minMs, maxMs))` to vary the delay
within a range.

## Login

`handleLogin({ login, password }, { reload?, debug? })` returns `Promise<boolean>`:
`true` means this attempt was confirmed for the submitted username; rejected,
uncertain, and failed attempts return `false`. Successful calls reload the page
by default. Pass `{ reload: false }` to await other work before reloading.
Console logging is off by default. Pass `{ debug: true }` to enable it.

## Profile pickers

`getProfilePickerMarkup({ id, label, key?, value?, status?, disabled?, hideLabel? })`
renders the shared `.picker` fieldset, trigger, and popover. Use a unique `id`
prefix and wrap adjacent pickers in `.pickers` for the responsive grid.

`getProfilePickerOptionsMarkup(profiles, name, selected?)` renders radio choices
with a unique group `name`. Consumers populate `[data-profile-picker-options]`,
handle `[data-profile-picker-option]` changes, update `[data-profile-picker-value]`,
and close the popover. `[data-profile-picker]` exposes the consumer `key`.
The store and shared character form use these helpers; styles live in
`hehedges-backups/styles/style_cs.css`.

## Character config

`loadCharacters(url?)` returns `window.characters`, shares concurrent loads and
allows retry after failure. Core exposes it as `teh.loadCharacters()`; see
[forum setup](../../README.md#forum-setup) for the URL and encoding requirements.

## Image URLs

| Helper                                             | Result                                                     |
| -------------------------------------------------- | ---------------------------------------------------------- |
| `getImageUrl(value)`                               | Trimmed absolute or protocol-relative HTTP(S) URL, or `""` |
| `getProxiedImageUrl(value, proxy = IMAGE_PROXY)`   | Validated proxy URL; skips already proxied URLs            |
| `getUnproxiedImageUrl(value, proxy = IMAGE_PROXY)` | Original URL from encoded or legacy proxy URLs             |

`IMAGE_PROXY` is the DuckDuckGo image proxy prefix. Escape URLs before inserting
them into HTML.

`suggestCollectionAddress(name)` derives the default forum vault page handle
used by character acceptance and store gift delivery.

## Shared forum storage

`FORUM_SHARED_APP_ID` identifies the shared forum storage namespace. Use unique
ASCII keys of up to 24 characters. Guest writes are permitted by the API.
