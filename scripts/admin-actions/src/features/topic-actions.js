import { handleError } from "@teh/utils";
import { isUserAdminByGroup } from "../helpers/is-admin";
import { isAcceptanceWorker } from "../helpers/iframe";
import { findOpeningPost } from "../helpers/parse-character-application";
import initNpcAcceptance from "./accept-new-npc-character";
import initEventRewards from "./event-rewards";

/** Initialize actions requested by markers in the opening post. */
export const initTopicActions = () => {
  if (
    isAcceptanceWorker() ||
    !isUserAdminByGroup() ||
    typeof FORUM === "undefined" ||
    !FORUM.topic
  ) {
    return;
  }

  const actions = {
    npc: initNpcAcceptance,
    "event-rewards": initEventRewards
  };
  const started = new Set();
  const scan = () => {
    const opening = findOpeningPost(document);
    const content = opening?.querySelector(".post-content");
    if (!content) {
      return;
    }

    for (const [name, init] of Object.entries(actions)) {
      if (
        started.has(name) ||
        !content.querySelector(`[data-admin-actions="${name}"]`)
      ) {
        continue;
      }

      if (name === "event-rewards" && !content.querySelector("[data-reward]")) {
        continue;
      }

      started.add(name);
      init().catch((error) => {
        started.delete(name);
        handleError(`admin-actions/topicActions/${name}`, error);
      });
    }
  };
  const start = () => {
    const observer = new MutationObserver(scan);
    observer.observe(document.body, { childList: true, subtree: true });
    scan();
  };
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", start, { once: true });
  } else {
    start();
  }
};
