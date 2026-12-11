import { WORKER_NAME, getField, getForm, getSubmitter } from "./iframe";

/** @typedef {{kind: 'icon' | 'plashka' | 'coupon' | 'coins', value: string, quantity: number}} EventReward */

/** @param {string} html */
const label = (html) =>
  new DOMParser()
    .parseFromString(html, "text/html")
    .body.textContent.trim()
    .replace(/\s+/g, " ");

/** Apply selected rewards to the source of one existing personal page. @param {string} content @param {EventReward[]} rewards */
export const addEventRewards = (content, rewards) => {
  for (const reward of rewards) {
    if (reward.kind === "coins") {
      const blocks = [
        ...content.matchAll(
          /<span\b[^>]*\bid=["']coins["'][^>]*>[\s\S]*?<\/span>/gi
        )
      ];
      if (blocks.length !== 1) {
        throw new Error("Не нашли монеты в коллекции.");
      }
      const block = blocks[0][0];
      const amount = block.match(/^(\s*)([+-]?\d+)(\s*)$/m);
      if (!amount) {
        throw new Error("Не получилось прочитать количество монет.");
      }
      const updated = block.replace(
        amount[0],
        `${amount[1]}${Number(amount[2]) + Number(reward.value)}${amount[3]}`
      );
      content = content.replace(block, updated);
      continue;
    }

    const blocks = [
      ...content.matchAll(
        /<div\b[^>]*\bdata-collection=["'][^"']+["'][^>]*>[\s\S]*?<\/div>/gi
      )
    ];
    const matches = blocks.filter(
      ([html]) =>
        new DOMParser()
          .parseFromString(html, "text/html")
          .body.firstElementChild?.getAttribute("data-collection") ===
        reward.kind
    );
    if (matches.length !== 1) {
      throw new Error("Не нашли нужный раздел в коллекции.");
    }
    const block = matches[0][0];
    if (reward.kind === "coupon") {
      const parts = (/** @type {string} */ line) =>
        line.match(
          /^([ \t]*)(.*?)(?:[ \t]*\|[ \t]*([1-9]\d*))?(?:[ \t]*\|[ \t]*(reusable|festive))?([ \t]*)$/i
        );
      const wanted = parts(reward.value);
      if (!wanted) {
        throw new Error("Не получилось прочитать купон.");
      }
      let found = 0;
      const updated = block.replace(/^[^\r\n]+/gm, (line) => {
        const entry = /** @type {RegExpMatchArray} */ (parts(line));
        if (
          label(entry[2]) !== label(wanted[2]) ||
          (entry[4] || "").toLowerCase() !== (wanted[4] || "").toLowerCase()
        ) {
          return line;
        }
        found++;
        return `${entry[1]}${entry[2]}|${Number(entry[3] || 1) + reward.quantity}${entry[4] ? `|${entry[4]}` : ""}${entry[5]}`;
      });
      if (found > 1) {
        throw new Error(
          "В коллекции несколько одинаковых купонов. Проверьте их вручную."
        );
      }
      if (found) {
        content = content.replace(block, updated);
        continue;
      }
    }
    const value =
      reward.kind === "coupon" && reward.quantity > 1
        ? reward.value.replace(
            /(?:\|\s*(reusable|festive))?$/i,
            (_match, variant) =>
              `|${reward.quantity}${variant ? `|${variant}` : ""}`
          )
        : reward.value;
    let updated = block.replace(
      /<!--\s*\/?\s*СТОП[^]*?-->/i,
      (comment) => `${value}\n\n${comment}`
    );
    if (updated === block) {
      updated = block.replace(/<\/div>\s*$/i, `${value}\n</div>`);
    }
    content = content.replace(block, updated);
  }
  return content;
};

/** Read the values from a selectable item after the forum's custom elements render. @param {HTMLElement} element */
export const readEventRewardMarkup = (element) => {
  /** @type {EventReward[]} */
  const rewards = [];
  const coins = element.getAttribute("data-coins");
  if (coins !== null) {
    if (!/^[1-9]\d*$/.test(coins) || !Number.isSafeInteger(Number(coins))) {
      throw new Error("Проверьте количество монет в награде.");
    }
    rewards.push({ kind: "coins", value: coins, quantity: 1 });
  }
  for (const item of element.querySelectorAll(
    "profile-icon, profile-plashka"
  )) {
    const value = item.getAttribute("src")?.trim() || "";
    const url = new URL(value, location.href);
    if (!value || !["http:", "https:"].includes(url.protocol)) {
      throw new Error("Проверьте ссылку на награду.");
    }
    rewards.push({
      kind: item.localName === "profile-icon" ? "icon" : "plashka",
      value,
      quantity: 1
    });
  }
  let couponMax = 1;
  const coupons = [...element.querySelectorAll("coupon-card")];
  if (coupons.length > 1) {
    throw new Error("В одной награде может быть только один купон.");
  }
  for (const coupon of coupons) {
    const content = coupon.querySelector(":scope > .coupon__content");
    if (!content) {
      throw new Error("Купон ещё не загрузился.");
    }
    couponMax = Number.parseInt(
      coupon.querySelector(":scope > .coupon__quantity")?.textContent || "1",
      10
    );
    const variant = coupon.classList.contains("coupon--reusable")
      ? "|reusable"
      : "";
    rewards.push({
      kind: "coupon",
      value: content.innerHTML + variant,
      quantity: 1
    });
  }
  if (!rewards.length) {
    throw new Error("Не получилось прочитать награду. Проверьте её разметку.");
  }
  return { rewards, couponMax };
};

/** Navigate the forum forms without waiting for unrelated images to finish. */
export const createEventRewardWorker = () => {
  document.body.insertAdjacentHTML(
    "beforeend",
    `<iframe name="${WORKER_NAME}" hidden></iframe>`
  );
  const frame = /** @type {HTMLIFrameElement} */ (
    document.body.lastElementChild
  );
  let nextRequest = 0;

  /** @param {() => void} action @returns {Promise<Document>} */
  const wait = async (action) => {
    const delay = Math.max(0, nextRequest - Date.now());
    if (delay) {
      await new Promise((resolve) => setTimeout(resolve, delay));
    }
    nextRequest = Date.now() + 250;
    return new Promise((resolve, reject) => {
      const previous = frame.contentDocument;
      const timer = setTimeout(
        () =>
          finish(
            new Error(
              "Форум не ответил. Проверьте, сохранились ли изменения, и попробуйте ещё раз."
            )
          ),
        45000
      );
      const poll = setInterval(ready, 50);
      /** @param {Error} [error] */
      function finish(error) {
        clearTimeout(timer);
        clearInterval(poll);
        frame.removeEventListener("load", ready);
        if (error) {
          reject(error);
        } else {
          resolve(/** @type {Document} */ (frame.contentDocument));
        }
      }
      function ready() {
        try {
          const doc = frame.contentDocument;
          if (!doc || doc === previous || doc.URL === "about:blank") {
            return;
          }
          const navigation =
            /** @type {PerformanceNavigationTiming | undefined} */ (
              frame.contentWindow?.performance.getEntriesByType("navigation")[0]
            );
          if (
            doc.readyState !== "complete" &&
            !navigation?.domContentLoadedEventEnd
          ) {
            return;
          }
          if (
            navigation?.responseStatus === 429 ||
            (navigation?.responseStatus || 0) >= 500
          ) {
            finish(
              new Error(
                "Форум не ответил. Проверьте, сохранились ли изменения, и попробуйте ещё раз."
              )
            );
            return;
          }
          finish();
        } catch {
          finish(new Error("Не получилось открыть страницу форума."));
        }
      }
      frame.addEventListener("load", ready);
      try {
        action();
      } catch (error) {
        finish(
          error instanceof Error
            ? error
            : new Error("Не получилось открыть страницу форума.")
        );
      }
    });
  };
  /** @param {string} path */
  const load = (path) => {
    return wait(() => {
      frame.src = path;
    });
  };
  /** @param {HTMLFormElement} form @param {HTMLInputElement | HTMLButtonElement} button @param {Record<string, string>} values */
  const submit = async (form, button, values) => {
    form.target = WORKER_NAME;
    /** @param {FormDataEvent} event */
    const setValues = (event) => {
      for (const [name, value] of Object.entries(values)) {
        event.formData.set(name, value);
      }
    };
    form.addEventListener("formdata", setValues);
    try {
      return await wait(() => form.requestSubmit(button));
    } finally {
      form.removeEventListener("formdata", setValues);
    }
  };
  return { load, submit, close: () => frame.remove() };
};

/** @typedef {{index:number, quantity:number}} EventSelection */
/** @typedef {{address:string, before:string, after:string, rewards:EventReward[], selection:EventSelection[], verified?:boolean}} IssueRecord */

/** @param {HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement} input */
const normalized = (input) => input.value.replace(/\r\n?/g, "\n");
/** @param {string} message */
const isIssued = (message) =>
  /^\s*\[spoiler\s*=\s*["']?выдано["']?\][\s\S]*\[\/spoiler\]\s*$/i.test(
    message
  );
/** @param {Document} doc @param {string} selector @param {string} field @param {string} submit */
const editingForm = (doc, selector, field, submit) => {
  try {
    const form = getForm(doc, selector);
    return {
      form,
      field: getField(form, field),
      submit: getSubmitter(form, submit)
    };
  } catch {
    throw new Error("Не получилось открыть страницу для редактирования.");
  }
};
/** @param {number} id */
export const eventRewardKey = (id) => `event-reward:${id}`;
/** @param {number} id @returns {IssueRecord | null} */
export const readEventReward = (id) =>
  JSON.parse(localStorage.getItem(eventRewardKey(id)) || "null");

/** Issue the selected rewards and mark the post. A local record makes same-browser retries safe.
 * @param {number} postId @param {string} address @param {EventReward[]} rewards @param {EventSelection[]} selection
 */
export const issueEventRewards = async (
  postId,
  address,
  rewards,
  selection
) => {
  const key = eventRewardKey(postId);
  let record = readEventReward(postId);
  if (
    record &&
    (record.address !== address ||
      JSON.stringify(record.rewards) !== JSON.stringify(rewards))
  ) {
    throw new Error("Награды изменились. Проверьте коллекцию вручную.");
  }
  const worker = createEventRewardWorker();
  const url = `/admin_pages.php?edit_page=${encodeURIComponent(address)}`;
  try {
    const collection = async () => {
      const page = editingForm(
        await worker.load(url),
        "form#editpage",
        "content",
        "save"
      );
      return page;
    };
    if (!record?.verified) {
      let page = await collection();
      if (!record) {
        const before = page.field.value;
        const after = addEventRewards(before, rewards);
        record = { address, before, after, rewards, selection };
        localStorage.setItem(key, JSON.stringify(record));
      }
      if (page.field.value === record.before) {
        page.field.value = record.after;
        await worker.submit(page.form, page.submit, {
          content: record.after
        });
        page = await collection();
      }
      if (page.field.value !== record.after) {
        throw new Error(
          "Не получилось проверить, сохранилась ли коллекция. Проверьте её вручную."
        );
      }
      record.verified = true;
      localStorage.setItem(key, JSON.stringify(record));
    }

    try {
      const edit = async () =>
        editingForm(
          await worker.load(`/edit.php?id=${postId}`),
          "form#post",
          "req_message",
          "submit"
        );
      let post = await edit();
      const original = normalized(post.field);
      if (!isIssued(original)) {
        const updated = `[spoiler="Выдано"]\n${original}\n[/spoiler]`;
        post.field.value = updated;
        await worker.submit(post.form, post.submit, {
          req_message: updated
        });
        post = await edit();
        if (!isIssued(normalized(post.field))) {
          throw new Error();
        }
      }
      localStorage.removeItem(key);
    } catch {
      throw new Error(
        "Награды уже в коллекции, но отметить сообщение не получилось. Попробуйте ещё раз в этом браузере."
      );
    }
  } finally {
    worker.close();
  }
};
