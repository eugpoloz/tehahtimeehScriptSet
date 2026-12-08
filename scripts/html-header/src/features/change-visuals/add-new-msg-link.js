import { handleError } from "@teh/utils";

const PREFERENCE_KEY = "tehShowNewMsgGuest";
const FORUM_KEY = "tehNewMsg";
const CONTROL_ID = "show-new-msg-link";
const DATA_KEY = "teh-new-msg";
const ULINKS = "#pun-ulinks ul";

const NEW_MSG_MODULE_NAME = "html-header/addNewMsgLink";

/** @type {MutationObserver | undefined} */
let linkObserver;

/** @param {number[]} newMsgDisabledProfileIds @returns {string} */
export const newMsgLinkControlMarkup = (newMsgDisabledProfileIds) => {
  if (isGuest() || isNewMsgDisabledProfile(newMsgDisabledProfileIds)) {
    return "";
  }

  return `
  <section class="theme flex flex-col flex-nowrap gap-xs">
    <label class="theme__label flex items-center gap-xs" for="${CONTROL_ID}">
      <input type="checkbox" id="${CONTROL_ID}" disabled>
      <span>«Новые сообщения»</span>
    </label>
  </section>`;
};

/** @param {boolean} enabled */
const updateNewMsgLink = (enabled) => {
  linkObserver?.disconnect();
  const ulinks = document.querySelector(ULINKS);
  if (!ulinks) {
    if (enabled) {
      linkObserver = new MutationObserver(() => {
        if (document.querySelector(ULINKS)) {
          updateNewMsgLink(true);
        }
      });
      linkObserver.observe(document.documentElement, {
        childList: true,
        subtree: true
      });
    }

    return;
  }

  const link = ulinks.querySelector(`[data-${DATA_KEY}]`);
  if (!enabled) {
    link?.remove();
    return;
  }

  if (!link) {
    ulinks.insertAdjacentHTML(
      "afterbegin",
      `<li class="item1" data-${DATA_KEY}><a href="/search.php?action=show_new">Новые сообщения</a></li>`
    );
  }
};

/** @param {string} key @param {boolean} [enabled] @returns {boolean} */
const localPreference = (key, enabled) => {
  try {
    if (enabled !== undefined) {
      localStorage.setItem(key, String(enabled));
      return enabled;
    }

    return localStorage.getItem(key) === "true";
  } catch (error) {
    handleError("newMsg/storage", error);
    return false;
  }
};

/** @returns {string} */
const getLocalKey = () => {
  if (isGuest()) {
    return PREFERENCE_KEY;
  }

  return `tehShowNewMsgCache_${window.UserID}`;
};

/** @returns {boolean} */
const isGuest = () => Number(window.GroupID) === 3;

/** @param {number[]} newMsgDisabledProfileIds @returns {boolean} */
const isNewMsgDisabledProfile = (newMsgDisabledProfileIds) =>
  newMsgDisabledProfileIds.includes(Number(window.UserID));

/**
 * @param {"get" | "set" | "delete"} action
 * @returns {Promise<boolean>}
 */
const requestPreference = async (action) => {
  const token = window.ForumAPITicket;
  if (!token) {
    throw new Error("Forum API ticket is unavailable.");
  }

  const body = new URLSearchParams({
    method: `storage.${action}`,
    token,
    key: FORUM_KEY,
    format: "json",
    charset: "utf-8"
  });
  if (action === "set") {
    body.set("value", "true");
  }

  const response = await fetch("/api.php", { method: "POST", body });
  if (!response.ok) {
    throw new Error(`Forum storage request failed: ${response.status}`);
  }

  /** @type {{error?: {code?: string | number, message?: string}, response?: string | {storage?: {data?: Record<string, unknown>}}}} */
  const result = await response.json();
  if (result.error) {
    if (
      (action === "get" || action === "delete") &&
      String(result.error.code) === "404"
    ) {
      return false;
    }

    throw new Error(`Forum storage error: ${result.error.code}`);
  }

  if (action !== "get") {
    if (result.response !== "1") {
      throw new Error("Forum storage did not confirm the update.");
    }

    return false;
  }

  if (
    !result.response ||
    typeof result.response !== "object" ||
    !result.response.storage?.data
  ) {
    throw new Error("Invalid forum storage response.");
  }

  const stored = result.response.storage.data[FORUM_KEY];
  if (typeof stored !== "string") {
    throw new Error("Invalid new message preferences.");
  }

  return stored === "true";
};

/** Connects the new message preference control.
 * @param {number[]} newMsgDisabledProfileIds
 * @returns {Promise<void>}
 */
export const initializeAddNewMsgLinkControl = async (
  newMsgDisabledProfileIds
) => {
  const control = document.getElementById(CONTROL_ID);
  if (
    !(control instanceof HTMLInputElement) ||
    control.onchange ||
    isGuest() ||
    isNewMsgDisabledProfile(newMsgDisabledProfileIds)
  ) {
    return;
  }

  const cacheKey = getLocalKey();
  let current = localPreference(cacheKey);
  control.checked = current;

  /** @param {boolean} enabled */
  const apply = (enabled) => {
    current = enabled;
    control.checked = enabled;
    localPreference(cacheKey, enabled);
    updateNewMsgLink(enabled);
  };

  control.onchange = async () => {
    const enabled = control.checked;
    control.disabled = true;
    try {
      if (enabled) {
        await requestPreference("set");
      } else {
        await requestPreference("delete");
      }

      apply(enabled);
    } catch (error) {
      control.checked = current;
      handleError(NEW_MSG_MODULE_NAME, error);
    } finally {
      control.disabled = false;
    }
  };

  try {
    apply(await requestPreference("get"));
  } catch (error) {
    handleError(NEW_MSG_MODULE_NAME, error);
  } finally {
    control.disabled = false;
  }
};

/** Restores the cached link while the forum preference loads.
 * @param {number[]} newMsgDisabledProfileIds
 */
export const restoreNewMsgLink = (newMsgDisabledProfileIds) => {
  if (
    !isNewMsgDisabledProfile(newMsgDisabledProfileIds) &&
    localPreference(getLocalKey())
  ) {
    updateNewMsgLink(true);
  }
};
