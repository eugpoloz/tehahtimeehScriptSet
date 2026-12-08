import { handleError } from "@teh/utils";

import { insertVisualControls } from "./controls";
import { initializeFontSizeControls, restoreFontSize } from "./font-size";
import {
  restoreNewMsgLink,
  initializeAddNewMsgLinkControl
} from "./add-new-msg-link";
import { initializeThemeControls, restoreTheme } from "./theme";

/** Inserts and connects controls after the page DOM is available.
 * @param {number[]} newMsgDisabledProfileIds
 */
const initializeVisualControls = (newMsgDisabledProfileIds) => {
  try {
    const controlsAvailable = insertVisualControls(newMsgDisabledProfileIds);
    if (!controlsAvailable) {
      return;
    }

    initializeFontSizeControls();
    initializeThemeControls();
    initializeAddNewMsgLinkControl(newMsgDisabledProfileIds);
  } catch (e) {
    handleError("html-header/changeVisuals", e);
  }
};

/**
 * Adds visual controls, restores saved settings, and connects their event
 * handlers.
 *
 * @param {{ newMsgDisabledProfileIds?: number[] }} [options]
 * @returns {void}
 */
const changeVisuals = (options = {}) => {
  const newMsgDisabledProfileIds = options.newMsgDisabledProfileIds ?? [];
  try {
    restoreFontSize();
    restoreTheme();
    restoreNewMsgLink(newMsgDisabledProfileIds);

    if (document.readyState === "loading") {
      document.addEventListener(
        "DOMContentLoaded",
        () => initializeVisualControls(newMsgDisabledProfileIds),
        { once: true }
      );

      return;
    }

    initializeVisualControls(newMsgDisabledProfileIds);
  } catch (e) {
    handleError("html-header/changeVisuals", e);
  }
};

export default changeVisuals;
