import { bbParameter, convertPost } from "./convert";

let initialized = false;
/** @type {Range | null} */
let savedSelection = null;
let quotingSelection = false;
/** @type {ReturnType<typeof setTimeout> | undefined} */
let gestureTimer;

/** Capture the selection before the quote link moves focus. */
function rememberSelection() {
  const selection = window.getSelection();
  if (selection && selection.rangeCount && !selection.isCollapsed) {
    savedSelection = selection.getRangeAt(0).cloneRange();
  } else if (!quotingSelection) {
    savedSelection = null;
  }
}

/** Release a quote gesture and discard any selection that has since collapsed. */
function finishQuoteGesture() {
  clearTimeout(gestureTimer);
  gestureTimer = undefined;
  quotingSelection = false;
  rememberSelection();
}

/**
 * Enable forum-compatible quoting once on topic pages with a reply editor.
 * @param {{ rules?: import("./rules").BbQuoteRule[] }} [options]
 */
export default function enableBbQuoting(options = {}) {
  if (
    initialized ||
    !document.querySelector("#main-reply") ||
    typeof insert !== "function"
  ) {
    return;
  }

  initialized = true;
  document.addEventListener("selectionchange", rememberSelection);
  document.addEventListener("pointerdown", (event) => {
    finishQuoteGesture();
    quotingSelection =
      event.target instanceof Element && !!event.target.closest(".pl-quote");
    rememberSelection();
  });
  document.addEventListener("pointerup", (event) => {
    if (quotingSelection) {
      if (!(
        event.target instanceof Element && event.target.closest(".pl-quote")
      )) {
        finishQuoteGesture();
        return;
      }

      // A javascript: link may invoke quote after the click event has finished.
      gestureTimer = setTimeout(finishQuoteGesture, 1000);
    }
  });
  document.addEventListener("pointercancel", finishQuoteGesture);
  document.addEventListener("keydown", () => {
    if (quotingSelection) {
      finishQuoteGesture();
    }
  });

  /** @param {string} author @param {number | string} postId */
  window.quote = (author, postId) => {
    const post = document.getElementById(`p${postId}-content`);
    if (!(post instanceof HTMLElement)) {
      return;
    }

    const current = window.getSelection();
    const range =
      current && current.rangeCount && !current.isCollapsed
        ? current.getRangeAt(0)
        : savedSelection;
    const selection = range && range.intersectsNode(post) ? range : null;
    const content = convertPost(post, selection, options.rules);
    clearTimeout(gestureTimer);
    gestureTimer = undefined;
    savedSelection = null;
    quotingSelection = false;
    if (!content) {
      $.jGrowl("Не выделен текст для цитирования");
      return;
    }

    const id = String(postId);
    const quoteAuthor =
      /^\d+$/.test(id) && !/^#p\d+,/.test(author)
        ? `#p${id},${author}`
        : author;
    const safeAuthor = bbParameter(quoteAuthor);
    insert(`[quote${safeAuthor}]${content}[/quote]\n`);
  };
}
