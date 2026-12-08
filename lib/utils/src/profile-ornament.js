import { escapeHtml } from "./escape-html";
import { getImageUrl } from "./image-url";

/** Builds the decorative span used by profile fields and vault previews.
 * @param {string} value
 */
export const profileOrnamentMarkup = (value) => {
  const url = getImageUrl(value);
  if (!url) {
    return "";
  }

  return `<span data-custom-fld="ornament" data-src="${escapeHtml(url)}" style="background-image:url(${escapeHtml(CSS.escape(url))})" aria-hidden="true"></span>`;
};
