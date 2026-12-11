import { handleError } from "@teh/utils";
import { addPostActionButton } from "../helpers/post-action-button";
import { findCharacterByApplication } from "../helpers/character-data";
import { readJournal } from "../helpers/acceptance-journal";
import { getPostId } from "../helpers/parse-character-application";
import { saveCharacterConfig } from "./save-character-config";
import { getTopicId } from "./accept-new-full-character";
import { getCharacterAcceptance } from "./character-acceptance";
import { isAcceptanceWorker } from "../helpers/iframe";
import { isUserAdmin, isUserAdminByGroup } from "../helpers/is-admin";
/** @typedef {import('./character-acceptance').CharacterAcceptance} CharacterAcceptance */
/** @typedef {import('../helpers/character-data').AcceptanceSource} AcceptanceSource */

/** Per-post NPC path; access/topic gating is handled by the public initializer. @param {CharacterAcceptance} acceptance @param {number} topicId */
export const acceptNewNpcCharacter = async (acceptance, topicId) => {
  const opening = await acceptance.openingPost(topicId);
  const openingId = getPostId(opening);
  if (openingId === null) {
    throw new Error("Не удалось определить ID первого поста темы NPC.");
  }

  /** @type {{button: HTMLButtonElement, source: AcceptanceSource}[]} */
  const buttons = [];
  const updateButtons = () => {
    const characters = window.characters || {};
    for (const { button, source } of buttons) {
      const existing = findCharacterByApplication(characters, source);
      const journal = readJournal(source);
      // Without anketa, the journal retains the link from this post to the saved NPC.
      const savedWithoutApplication =
        journal?.configState === "complete" &&
        journal.input.character.anketa == null &&
        Object.prototype.hasOwnProperty.call(characters, journal.input.name) &&
        characters[journal.input.name].id == null &&
        characters[journal.input.name].anketa == null;
      const added = Boolean(existing || savedWithoutApplication);
      button.disabled = added;
      button.textContent = added ? "В конфиге" : "Добавить NPC";
    }
  };
  for (const post of document.querySelectorAll(".post")) {
    const postId = getPostId(post);
    if (
      postId === null ||
      postId === openingId ||
      post.querySelector('[data-admin-action="npc"]')
    ) {
      continue;
    }

    const links = post.querySelector(".post-links ul");
    if (!links) {
      continue;
    }

    const button = addPostActionButton(links, "npc", "Добавить NPC");
    const source = /** @type {AcceptanceSource} */ ({
      mode: "npc",
      topicId,
      postId
    });
    buttons.push({ button, source });
    button.addEventListener("click", () => {
      try {
        acceptance.open(
          post,
          source,
          [
            {
              id: "config",
              title: "Добавление персонажа в конфиг",
              run: saveCharacterConfig
            }
          ],
          updateButtons
        );
      } catch (error) {
        handleError("admin-actions/acceptNpc", error);
        alert(
          error instanceof Error
            ? error.message
            : "Не удалось открыть форму NPC."
        );
      }
    });
  }
  updateButtons();
};

/** Initialize NPC controls from the topic's opening post. @param {{stylesUrl?: string}} [config] */
const initNpcAcceptance = async (config = {}) => {
  if (
    isAcceptanceWorker() ||
    !isUserAdminByGroup() ||
    typeof FORUM === "undefined" ||
    !FORUM.topic ||
    (config.stylesUrl !== undefined &&
      (typeof config.stylesUrl !== "string" || !config.stylesUrl.trim()))
  ) {
    return;
  }

  const topicId = getTopicId();
  if (topicId === null || !(await isUserAdmin())) {
    return;
  }

  const acceptance = await getCharacterAcceptance(config);
  await acceptNewNpcCharacter(acceptance, topicId);
};

export default initNpcAcceptance;
