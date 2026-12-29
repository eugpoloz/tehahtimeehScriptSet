import { sleep } from "@teh/utils";
import { createIframe, getField, getForm, getSubmitter } from "./iframe";

/** @typedef {{kind: 'icon' | 'plashka' | 'coupon' | 'coins', value: string, quantity: number}} EventReward */

/** @param {string} html */
const parse = (html) => new DOMParser().parseFromString(html, "text/html").body;
/** @param {string} html */
const label = (html) => parse(html).textContent.trim().replace(/\s+/g, " ");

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
      content = content.replace(block, () => updated);
      continue;
    }

    const blocks = [
      ...content.matchAll(
        /<div\b[^>]*\bdata-collection=["'][^"']+["'][^>]*>[\s\S]*?<\/div>/gi
      )
    ];
    const matches = blocks.filter(
      ([html]) =>
        parse(html).firstElementChild?.getAttribute("data-collection") ===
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
        content = content.replace(block, () => updated);
        continue;
      }
    }
    if (
      reward.kind !== "coupon" &&
      parse(block)
        .textContent.split(/\r?\n/)
        .some((line) => line.trim() === reward.value)
    ) {
      throw new Error("Такая награда уже есть. Проверьте коллекцию вручную.");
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
      updated = block.replace(/<\/div>\s*$/i, () => `${value}\n</div>`);
    }
    content = content.replace(block, () => updated);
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
    let variant = "";
    if (coupon.classList.contains("coupon--reusable")) {
      variant = "|reusable";
    } else if (coupon.classList.contains("coupon--festive")) {
      variant = "|festive";
    }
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

/** @typedef {{index:number, quantity:number}} EventSelection */
/** @typedef {{address:string, original?:string, before:string, after:string, rewards:EventReward[], selection:EventSelection[], verified?:boolean}} IssueRecord */

/** @param {HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement} input */
const normalized = (input) => input.value.replace(/\r\n?/g, "\n");
/** @param {string} message */
const isIssued = (message) =>
  /^\s*\[spoiler\s*=\s*["']?выдано["']?\][\s\S]*\[\/spoiler\]\s*$/i.test(
    message
  );
/** @param {string} message */
const markIssued = (message) => `[spoiler="Выдано"]\n${message}\n[/spoiler]`;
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

const collectionChanged =
  "Коллекция изменилась. Проверьте, есть ли в ней награда.";
let nextWrite = 0;

const waitForWrite = async () => {
  const delay = nextWrite - Date.now();
  if (delay > 0) {
    await sleep(delay);
  }
};

/** @param {string} text */
const checkLength = (text) => {
  if (text.replace(/\r?\n/g, "\r\n").length >= 64000) {
    throw new Error(
      "После изменения текст слишком длинный. Проверьте его вручную."
    );
  }
};

/** Only a clean submission with no forum error is eligible for a single retry.
 * @param {Document} response @param {FormData | undefined} data @param {IssueRecord} record
 */
const canRetry = (response, data, record) => {
  const navigation = /** @type {PerformanceNavigationTiming | undefined} */ (
    response.defaultView?.performance.getEntriesByType("navigation")[0]
  );
  return (
    response.location.pathname === "/admin_pages.php" &&
    (navigation?.responseStatus || 0) < 400 &&
    !response.querySelector(
      "#pun-admain .error, .error .container, #pun-error, .alert-danger, [role=alert], #pun-info, #pun-message .container"
    ) &&
    data?.get("name") === record.address &&
    data.has("save") &&
    String(data.get("content")).replace(/\r\n?/g, "\n") === record.after
  );
};

/** Issue one post's rewards, resuming from the last confirmed forum state.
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

  const worker = createIframe({ waitForImages: false, requestInterval: 250 });
  const editPost = async () => {
    const doc = await worker.load(`/edit.php?id=${postId}&_=${Date.now()}`);
    if (
      doc.location.pathname !== "/edit.php" ||
      new URL(doc.URL).searchParams.get("id") !== String(postId)
    ) {
      throw new Error("Открылась другая заявка. Проверьте сообщение.");
    }

    return editingForm(doc, "form#post", "req_message", "submit");
  };
  const collection = async () => {
    const doc = await worker.load(
      `/admin_pages.php?edit_page=${encodeURIComponent(address)}&_=${Date.now()}`
    );
    const page = editingForm(doc, "form#editpage", "content", "save");
    if (getField(page.form, "name").value !== address) {
      throw new Error("Адрес личной страницы не совпал.");
    }

    return page;
  };

  /** @param {ReturnType<typeof editingForm>} editor @param {string} text */
  const save = async ({ form, field, submit }, text) => {
    field.value = text;
    try {
      return await worker.submit(form, submit, { [field.name]: text });
    } finally {
      nextWrite = Date.now() + 3000;
    }
  };

  try {
    await waitForWrite();
    // A stale tab may still show the button after another admin issued the post.
    const original = normalized((await editPost()).field);
    if (isIssued(original)) {
      if (
        record?.verified &&
        record.original !== undefined &&
        original === markIssued(record.original)
      ) {
        localStorage.removeItem(key);
        return;
      }

      throw new Error("Уже выдано. Обновите страницу.");
    }
    if (record?.original !== undefined && record.original !== original) {
      throw new Error("Заявка изменилась. Проверьте её вручную.");
    }
    const marked = markIssued(original);
    checkLength(marked);
    let page = await collection();
    if (!record) {
      const before = normalized(page.field);
      record = {
        address,
        original,
        before,
        after: addEventRewards(before, rewards),
        rewards,
        selection
      };
      checkLength(record.after);
      localStorage.setItem(key, JSON.stringify(record));
    }

    for (
      let attempt = 0;
      attempt < 2 && normalized(page.field) !== record.after;
      attempt++
    ) {
      if (record.verified || normalized(page.field) !== record.before) {
        throw new Error(collectionChanged);
      }
      /** @type {FormData | undefined} */
      let submitted;
      page.form.addEventListener(
        "formdata",
        ({ formData }) => {
          submitted = formData;
        },
        { once: true }
      );
      const response = await save(page, record.after);
      const retry = attempt === 0 && canRetry(response, submitted, record);
      page = await collection();
      if (normalized(page.field) !== record.before) {
        break;
      }
      if (!retry) {
        throw new Error("Награда не сохранилась. Проверьте коллекцию вручную.");
      }

      // A delayed save can become visible during the pause.
      await sleep(4000);
      if (normalized((await editPost()).field) !== original) {
        throw new Error("Заявка изменилась. Проверьте её вручную.");
      }
      page = await collection();
    }
    if (normalized(page.field) !== record.after) {
      throw new Error(collectionChanged);
    }
    record.verified = true;
    record.original = original;
    localStorage.setItem(key, JSON.stringify(record));

    let current;
    try {
      await waitForWrite();
      const post = await editPost();
      current = normalized(post.field);
      if (current === original) {
        await save(post, marked);
        current = normalized((await editPost()).field);
      }
      if (current === original) {
        throw new Error();
      }
    } catch {
      throw new Error(
        "Награды уже в коллекции, но отметить сообщение не получилось. Попробуйте ещё раз в этом браузере."
      );
    }
    if (current !== marked) {
      throw new Error(
        "Награды уже в коллекции, но заявка изменилась. Проверьте её вручную."
      );
    }
    localStorage.removeItem(key);
  } finally {
    worker.close();
  }
};
