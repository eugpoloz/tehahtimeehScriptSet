import debounce from "lodash-es/debounce";

export default function countCharacters(counterText = "Знаков в сообщении") {
  const counterId = "teh-charcounter";

  const html = `<div id=${counterId} class="reply__counter">${counterText}: <strong class="reply__emphasis" data-reply-count>0</strong></div>`;

  if (typeof FORUM.editor === "object") {
    const textarea = document.getElementById("main-reply");
    if (!(textarea instanceof HTMLTextAreaElement)) {
      return;
    }

    const editorField = textarea.closest(".areafield");
    if (!editorField) {
      return;
    }

    editorField.insertAdjacentHTML("afterend", html);

    const counter = document.querySelector(`#${counterId} [data-reply-count]`);
    if (!counter) {
      return;
    }

    /** @param {string} value */
    const updateCharCounter = (value) => {
      const count = value.length.toString();
      if (counter.textContent !== count) {
        counter.textContent = count;
      }
    };

    const debouncedUpdate = debounce(
      () => updateCharCounter(textarea.value),
      75,
      { maxWait: 150 }
    );

    if (typeof FORUM.topic === "object") {
      const id = window.location.search.substr(4);
      const savedPost = localStorage.getItem(`topic${id}`);
      if (savedPost !== null && savedPost !== undefined) {
        updateCharCounter(savedPost);
      }
    }

    [
      "focus",
      "blur",
      "keyup",
      "change",
      "cut",
      "paste",
      "input",
      "selectionchange"
    ].forEach((event) => {
      textarea.addEventListener(event, debouncedUpdate);
    });
  }
}
