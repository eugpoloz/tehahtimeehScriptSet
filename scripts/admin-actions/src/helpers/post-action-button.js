import { escapeHtml } from "@teh/utils";

/** Add a post action beside the forum's moderation links. @param {Element} links @param {string} action @param {string} label @returns {HTMLButtonElement} */
export const addPostActionButton = (links, action, label) => {
  const markup = `<li class="pl-admin-action"><button type="button" class="button" style="margin-right: var(--size-sm)" data-admin-action="${escapeHtml(action)}">${escapeHtml(label)}</button></li>`;

  const deleteLink = links.querySelector(".pl-delete");
  if (deleteLink) {
    deleteLink.insertAdjacentHTML("beforebegin", markup);
  } else {
    links.insertAdjacentHTML("beforeend", markup);
  }

  const item = deleteLink
    ? deleteLink.previousElementSibling
    : links.lastElementChild;
  return /** @type {HTMLButtonElement} */ (item?.querySelector("button"));
};
