import { loadCharacters, suggestCollectionAddress } from "@teh/utils";
import { addPostActionButton } from "../helpers/post-action-button";
import { isUserAdminByGroup } from "../helpers/is-admin";
import { isAcceptanceWorker } from "../helpers/iframe";
import {
  findOpeningPost,
  getPostId
} from "../helpers/parse-character-application";
import {
  readEventRewardMarkup,
  issueEventRewards,
  readEventReward
} from "../helpers/event-rewards";

/** @typedef {import('../helpers/event-rewards').EventReward} EventReward */

/** Create one modal shared by the event's participant posts. @param {HTMLElement[]} items */
export const createEventRewardDialog = (items) => {
  document.body.insertAdjacentHTML(
    "beforeend",
    `
    <dialog class="cart" aria-label="Выдать награду" closedby="any">
      <div class="cart__panel flex flex-col flex-nowrap w-full">
        <div class="cart__header flex flex-col flex-nowrap gap-sm">
          <div class="cart__bar flex items-center justify-between">
            <h4 class="cart__title">Выдать награду</h4>
            <button class="button-icon" type="button" data-close><i class="mgc mgc-close-core-regular icon-20" aria-hidden="true"></i><span class="sr-only">Закрыть</span></button>
          </div>
          <span data-recipient></span>
          <button class="button" type="button" data-select-all>Выбрать все</button>
        </div>
        <div class="cart__scroll scrollable flex flex-col flex-1 w-full"><div class="cart__list" data-rewards></div></div>
        <div class="cart__footer sticky--bottom items-center gap-sm shrink-0">
          <p class="cart__status" role="status"></p>
          <div class="cart__actions cart__actions--footer"><button class="button button--primary" type="button" data-issue disabled>Выдать</button></div>
        </div>
      </div>
    </dialog>`
  );
  const dialog = /** @type {HTMLDialogElement} */ (
    document.body.lastElementChild
  );
  const list = /** @type {HTMLElement} */ (
    dialog.querySelector("[data-rewards]")
  );
  const recipient = /** @type {HTMLElement} */ (
    dialog.querySelector("[data-recipient]")
  );
  const status = /** @type {HTMLElement} */ (
    dialog.querySelector("[role=status]")
  );
  const issue = /** @type {HTMLButtonElement} */ (
    dialog.querySelector("[data-issue]")
  );
  const all = /** @type {HTMLButtonElement} */ (
    dialog.querySelector("[data-select-all]")
  );
  const close = /** @type {HTMLButtonElement} */ (
    dialog.querySelector("[data-close]")
  );
  let busy = false;
  /** @type {{button:HTMLButtonElement, id:number, address:string} | null} */
  let active = null;
  /** @type {ReturnType<typeof readEventRewardMarkup>[]} */
  let parsed = [];

  const update = () => {
    issue.disabled =
      busy || !list.querySelector('input[type="checkbox"]:checked');
  };
  list.addEventListener("change", update);
  all.addEventListener("click", () => {
    for (const box of list.querySelectorAll('input[type="checkbox"]')) {
      /** @type {HTMLInputElement} */ (box).checked = true;
    }
    update();
  });
  close.addEventListener("click", () => dialog.close());
  dialog.addEventListener("cancel", (event) => {
    if (busy) {
      event.preventDefault();
    }
  });
  issue.addEventListener("click", async () => {
    const current = /** @type {NonNullable<typeof active>} */ (active);
    /** @type {EventReward[]} */
    const selected = [];
    /** @type {{index:number, quantity:number}[]} */
    const selection = [];
    for (const box of list.querySelectorAll('input[type="checkbox"]:checked')) {
      const index = Number(/** @type {HTMLInputElement} */ (box).value);
      const item = parsed[index];
      const amount = /** @type {HTMLInputElement | null} */ (
        list.querySelector(`[data-quantity="${index}"]`)
      );
      const quantity = amount ? Number(amount.value) : 1;
      if (
        !Number.isSafeInteger(quantity) ||
        quantity < 1 ||
        quantity > item.couponMax
      ) {
        status.textContent = "Проверьте количество купонов.";
        return;
      }
      selected.push(
        ...item.rewards.map((reward) =>
          reward.kind === "coupon" ? { ...reward, quantity } : reward
        )
      );
      selection.push({ index, quantity });
    }
    busy = true;
    close.disabled = true;
    all.disabled = true;
    update();
    status.textContent = "Выдаём награду…";
    try {
      await issueEventRewards(current.id, current.address, selected, selection);
      current.button.remove();
      dialog.close();
      location.reload();
    } catch (error) {
      status.textContent =
        error instanceof Error
          ? error.message
          : "Не получилось выдать награду.";
    } finally {
      busy = false;
      close.disabled = false;
      all.disabled = false;
      update();
    }
  });

  /** @param {HTMLButtonElement} button @param {number} id @param {string} name @param {string} main */
  return (button, id, name, main) => {
    const address = suggestCollectionAddress(main);
    const saved = readEventReward(id);
    active = { button, id, address };
    recipient.textContent = name;
    status.textContent = "";
    parsed = items.map(readEventRewardMarkup);
    list.innerHTML = items
      .map((item, index) => {
        const preview = new DOMParser().parseFromString(
          item.outerHTML,
          "text/html"
        );
        const coupon = preview.querySelector("coupon-card");
        if (coupon) {
          coupon.outerHTML = coupon.outerHTML
            .replace(/^<coupon-card\b/i, "<span")
            .replace(/<\/coupon-card>$/i, "</span>");
        }
        if (parsed[index].couponMax > 1) {
          const quantity = preview.querySelector(".coupon__quantity");
          if (!quantity) {
            throw new Error("Не получилось отобразить количество купонов.");
          }

          quantity.innerHTML = `<input class="cart__input" type="number" min="1" max="${parsed[index].couponMax}" value="1" aria-label="Количество купонов" data-quantity="${index}" style="width: 3.5em">`;
          return `<div class="cart__row"><div id="event-reward-label-${index}">${preview.body.innerHTML}</div><input type="checkbox" id="event-reward-${index}" value="${index}" aria-labelledby="event-reward-label-${index}"></div>`;
        }

        return `<div class="cart__row"><label for="event-reward-${index}">${preview.body.innerHTML}</label><input type="checkbox" id="event-reward-${index}" value="${index}"></div>`;
      })
      .join("");
    for (const { index, quantity } of saved?.selection || []) {
      const checkbox = /** @type {HTMLInputElement | null} */ (
        list.querySelector(`input[type="checkbox"][value="${index}"]`)
      );
      const amount = /** @type {HTMLInputElement | null} */ (
        list.querySelector(`[data-quantity="${index}"]`)
      );
      if (checkbox) checkbox.checked = true;
      if (amount) amount.value = String(quantity);
    }
    update();
    dialog.showModal();
  };
};

/** Called explicitly from an event's opening post. */
const initEventRewards = async () => {
  if (
    isAcceptanceWorker() ||
    !isUserAdminByGroup() ||
    typeof FORUM === "undefined" ||
    !FORUM.topic
  ) {
    return;
  }
  const opening = findOpeningPost(document);
  const content = opening?.querySelector(".post-content");
  if (!content) {
    return;
  }

  const items = /** @type {HTMLElement[]} */ ([
    ...content.querySelectorAll("[data-reward]")
  ]);
  if (!items.length) {
    return;
  }
  const characters = await (window.teh?.charactersPromise || loadCharacters());
  const open = createEventRewardDialog(items);
  for (const post of document.querySelectorAll(".post")) {
    const id = getPostId(post);
    if (
      post === opening ||
      id === null ||
      post.querySelector('[data-admin-action="event-rewards"]')
    ) {
      continue;
    }
    const spoiler = post.querySelector(".post-content .spoiler-box");
    if (
      spoiler
        ?.querySelector(":scope > div")
        ?.textContent.trim()
        .toLowerCase() === "выдано"
    ) {
      continue;
    }
    const links = post.querySelector(".post-links ul");
    const profile = post
      .querySelector(".post-links .profile a")
      ?.getAttribute("href");
    const userId = Number(
      post.getAttribute("data-user-id") ||
        (profile && new URL(profile, location.href).searchParams.get("id"))
    );
    const recipient = Object.entries(characters).find(
      ([, character]) => Number(character.id) === userId
    );
    if (!links || !recipient) {
      continue;
    }
    const [name, character] = recipient;
    const main = typeof character.main === "string" ? character.main : name;
    const button = addPostActionButton(
      links,
      "event-rewards",
      "Выдать награду"
    );
    button.addEventListener("click", () => {
      try {
        open(button, id, name, main);
      } catch (error) {
        alert(
          error instanceof Error
            ? error.message
            : "Не получилось открыть список наград."
        );
      }
    });
  }
};

export default initEventRewards;
