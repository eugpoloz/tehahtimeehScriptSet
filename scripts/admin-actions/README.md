# Admin actions

Administrator controls for accepting characters and adding NPCs.

Load core and configure [character loading](../../README.md#forum-setup), then
load `dist/teh.admin-actions.iife.js`. Initialize after the topic DOM is ready:

```js
await teh.acceptNewFullCharacter({
  forumId: 10,
  excludedTopicId: 15
});
```

`forumId` is required. Defaults: `characterGroupId: 5`,
`acceptedForumId: 11`. Use `stylesUrl` for an extra stylesheet.
Set `excludedTopicId` to hide «Принять» on a specific topic in the application forum.

## Acceptance

Group-1 administrators with verified admin access get «Принять» in the application
forum's moderation menu container. NPC topics initialized as described below show
«Добавить NPC» on posts except the opening post. Review the prefilled form, then press «Принять» to open the progress
overlay. Parsing errors appear in red; drafts survive closing the dialog.

Regular acceptance saves the config, prepares the collection, assigns the group,
updates the profile, posts the acceptance message, and moves the topic without a
redirect. NPCs save only the config. Each step is verified before continuing.

Regular characters require a profile ID, DOB, and the source topic ID; in-game age
uses the configured game period. NPCs need no profile ID or DOB. Their application link is
optional, but must match the selected post when supplied.

The collection address appears below the profile and application links and is
hidden only when NPC is checked. Review it for main profiles: 1–48 letters,
digits, hyphens, or underscores. Occupied pages are never overwritten with starter
content. Twins use the main profile's collection and receive one icon and one
plaque coupon.

## Recovery

Reload in the same browser and choose «Продолжить принятие» to resume an interrupted
acceptance. Saved steps are verified before retrying; conflicting changes require
manual review. NPCs use «Проверить сохранение» for config recovery. Recovery
controls disappear once all steps are confirmed; reopening a confirmed NPC save
shows its completed status without another verification button.

If the character's config entry differs from the acceptance data, the progress
dialog shows both side by side. You can return to the form or choose either the
form values or the current config values for the remaining steps, without changing
the config. The script rechecks the displayed entry before continuing.

Without a saved operation, an exact matching config entry can be recovered. An
existing main collection can also be recovered when its title, tag, and collection
markers match; its current content is preserved. An existing twin gift section
marks that twin's collection update as complete. Otherwise, the script increases
existing starter coupon quantities or adds the coupons, and adds the gift section
in the same page edit.

In «Принятые анкеты», the topic heading shows a disabled «Персонаж принят»
button when a regular character's config entry links to that topic. Topics
without a matching entry show «Проверить принятие», which opens the acceptance
workflow even without a saved operation. Before posting a message without one,
the script checks the editable source of every post in the topic and recovers
a single exact match. If a post cannot be inspected or multiple matches exist,
it stops instead of posting.

If the message is unconfirmed, open the linked topic and check it. Only when it is
absent, select «Проверил тему: сообщение не опубликовано…» and continue to permit
resending. Edited/deleted messages or multiple matches require manual review.

## NPC topics

Add the following to the opening post of each NPC topic. It initializes NPC
controls on that topic without configuring a topic ID. If the topic is in the
application forum, set `excludedTopicId` in the regular acceptance configuration
to avoid also showing «Принять».

```html
<span hidden data-admin-actions="npc"></span>
```

The forum footer must load admin-actions. Markers in the opening post work
regardless of whether the post or the bundle loads first, including when a marker
is added later. Controls appear only on pages where the opening post is present.
`teh.initNpcAcceptance({ stylesUrl })` remains available for an extra stylesheet.

## Event rewards

In the opening post, wrap each choice in `data-reward`. Put an icon and plashka
in one wrapper for a set; use `data-coins="7"` for coins. A coupon's `|2` sets
its maximum quantity. Add this marker to the opening post:

```html
<span hidden data-admin-actions="event-rewards"></span>
```

The admin selects rewards on a participant's post. The script checks the post,
updates the main collection and verifies the saved collection before marking
the post «Выдано». An existing icon or plashka stops the whole selection.
If marking fails, retry in the same browser to restore the selection. If the
post or collection has changed unexpectedly, review both manually.

## Shared character form

The bundle also exposes the form used by acceptance and the character editor:

```js
form.insertAdjacentHTML("afterbegin", teh.getCharacterFormMarkup());
const characterForm = teh.initCharacterForm(form, {
  gameDate: (await teh.siteContentPromise).gamePeriod.at(-1),
  onSubmit: async ({ name, character }) => {
    await saveCharacter(name, character);
  },
  onChange: updateSaveButton
});
characterForm.fill(name, existingCharacter);
```

Unchecking «Основной профиль» reveals the same profile popover used by the store.
Its choices exclude the edited character and include only regular main profiles.

Supply a `<form autocomplete="off" novalidate>` and action buttons. An optional
`#char-form-reset` button resets values; `[role="status"]` displays errors.
Action buttons can sit outside the form using a matching `form` attribute;
acceptance and the character editor place their sticky footer beside the form.
Use one character form per page because field IDs are fixed.

| Method                               | Purpose                                                                                                                 |
| ------------------------------------ | ----------------------------------------------------------------------------------------------------------------------- |
| `fill(name?, character?)`            | Set values and reset baseline; no arguments starts a blank regular character, a character without `id` selects NPC mode |
| `reset()`                            | Restore baseline values                                                                                                 |
| `isDirty()`                          | Detect unsaved edits                                                                                                    |
| `read()`                             | Return validated `{ name, character }`; throw on invalid input                                                          |
| `refreshMainProfiles()`              | Refresh suggestions from `window.characters`                                                                            |
| `focus()`                            | Focus the English name                                                                                                  |
| `getDraft()` / `restoreDraft(draft)` | Preserve raw edits and the reset baseline                                                                               |

`onSubmit` runs after validation and may be async; the caller handles saving and
busy state. `onChange` runs after edits, fill, or reset. Unknown character
properties are preserved. The shared form allows missing DOB; acceptance requires
it for regular characters. Both birth dates use native date inputs and are saved
in `DD.MM.YYYY` format. The optional `dobAlt` does not affect age calculations
and is omitted when empty.

## Deployment

Upload the bundle and set `teh.adminActionsScriptUrl` to its versioned forumstatic
URL in the header after core. The character editor uses this URL to load the form
API. The forum footer loads it for administrators on topic pages and initializes
regular character acceptance. Bump `?v=` for subsequent builds.
