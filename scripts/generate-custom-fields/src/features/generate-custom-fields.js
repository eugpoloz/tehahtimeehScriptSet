import { escapeHtml, getImageUrl, handleLogs } from "@teh/utils";
import { hasProfile, isProperWindow, isAMS } from "@teh/utils";
import { CUSTOMFLDS_MODULE_NAME } from "../constants";
import {
  getMaxLength,
  getCollectionPageHref,
  parseDataFromHTML,
  loadCollectionPage,
  mergeOptionsWithCollection,
  getCollectionName,
  setClassTokens,
  readInputContents,
  maskInputValue,
  getOptionLabel,
  updatePreview,
  componentMarkup
} from "../helpers";

/**
 * @typedef {import("../types.js").CustomFieldOption} CustomFieldOption
 * @typedef {import("../types.js").CustomFieldInput} CustomFieldInput
 * @typedef {import("../types.js").CustomFieldSection} CustomFieldSection
 * @typedef {import("../types.js").GenerateCustomFieldsOptions} GenerateCustomFieldsOptions
 */

/**
 * Renders the profile custom-fields editor and syncs choices into `form[fld…]`.
 * @param {GenerateCustomFieldsOptions} options
 * @returns {Promise<void>}
 */
const generateCustomFields = async ({
  fldId,
  collectionFldId,
  config,
  proxy,
  userAccessGroups,
  outputMode = "multi",
  valueAttribute = "data-href",
  debug = false
}) => {
  const profileForm = document.getElementById("profile8");

  if (!isProperWindow || !hasProfile || !profileForm) {
    return;
  }

  const currentGroupId = Number(GroupID);
  const access = {
    hasUserAccess: [1, 2, ...userAccessGroups].some(
      (groupId) => groupId === currentGroupId
    ),
    hasFullAccess: [1, 2].some((groupId) => groupId === currentGroupId)
  };

  if (!access.hasUserAccess) {
    return;
  }

  const fldSelector = `[name="form[fld${fldId}]"]`;
  const formFld = /** @type {HTMLInputElement | HTMLTextAreaElement | null} */ (
    profileForm.querySelector(fldSelector)
  );
  const fieldset = profileForm.querySelector(`fieldset:has(${fldSelector})`);
  const fsBox = fieldset?.querySelector(".fs-box");

  if (!formFld || !fieldset || !fsBox) {
    return;
  }

  formFld.setAttribute("readonly", "");
  if (!isAMS()) {
    fieldset.querySelector(".areafield")?.setAttribute("hidden", "");
  }

  /** @param {CustomFieldSection} section */
  const canEditSection = (section) =>
    section.userAccess || access.hasFullAccess;

  /** @type {Map<string, string[]>} */
  const collectionOptionsByName = new Map();

  const collectionInputs = config.flatMap((section) =>
    section.inputs
      .map((input) => ({
        input,
        collectionName: getCollectionName(input.collection, input.name)
      }))
      .filter(({ collectionName }) => !!collectionName)
  );

  if (collectionInputs.length) {
    const collectionFld = /** @type {HTMLInputElement | null} */ (
      profileForm.querySelector(`[name="form[fld${collectionFldId}]"]`)
    );
    const pageHref = getCollectionPageHref(collectionFld?.value ?? "");

    handleLogs(
      {
        debug,
        module: CUSTOMFLDS_MODULE_NAME,
        message: "collection source"
      },
      { collectionFldId, pageHref }
    );

    if (pageHref) {
      const pageUrl = new URL(pageHref, window.location.origin).href;
      const collectionDoc = await loadCollectionPage(pageUrl);

      if (collectionDoc) {
        collectionInputs.forEach(({ collectionName }) => {
          if (collectionOptionsByName.has(collectionName)) {
            return;
          }

          const urls = parseDataFromHTML(
            collectionDoc,
            `[data-collection="${collectionName}"]`
          );
          collectionOptionsByName.set(collectionName, urls);

          handleLogs(
            {
              debug,
              module: CUSTOMFLDS_MODULE_NAME,
              message: "collection loaded"
            },
            { collectionName, count: urls.length }
          );
        });
      }
    }
  }

  const initialContainer = document.createElement("div");
  initialContainer.innerHTML = formFld.value;

  const containerId = `custom-flds-${fldId}`;
  document.getElementById(containerId)?.remove();

  fsBox.insertAdjacentHTML(
    "afterbegin",
    `<article class="teh-flds flex flex-col w-full" id="${containerId}" hidden></article>`
  );

  const customFldsContainer = document.getElementById(containerId);
  if (!customFldsContainer) {
    return;
  }

  /** @param {string} sectionName */
  const getSectionId = (sectionName) => `custom-fld-${fldId}-${sectionName}`;
  /** @param {string} inputName */
  const getInputId = (inputName) => `input_${fldId}_${inputName}`;
  /** @param {string} inputName */
  const getRadioName = (inputName) => `fld${fldId}_${inputName}`;

  /** @type {Map<CustomFieldSection, string>} */
  const preservedSections = new Map();

  const refreshCustomizationFld = () => {
    let updatedContents = "";

    config.forEach((section) => {
      if (!canEditSection(section)) {
        updatedContents += preservedSections.get(section) ?? "";
        return;
      }

      let fldContents = "";
      let fldClassNames = "";

      const sectionFields = customFldsContainer.querySelector(
        `#${getSectionId(section.name)}_flds`
      );
      if (!sectionFields) {
        return;
      }

      const sectionInputsArr = /** @type {HTMLInputElement[]} */ (
        Array.from(
          sectionFields.querySelectorAll(
            `:scope > [data-flds-role="field"] > [data-flds-role="input"]`
          )
        )
      );
      const componentValues = new Map();

      section.inputs.forEach((input, i) => {
        const currentValue = sectionInputsArr[i]?.value ?? "";
        componentValues.set(input.name, currentValue);

        if (input.type === "className") {
          fldClassNames += fldClassNames.length
            ? " " + currentValue
            : currentValue;
          return;
        }

        if (!currentValue) {
          return;
        }

        fldContents += maskInputValue(input, currentValue);
      });

      const fldClassNamesStr = fldClassNames.length
        ? ` class="${fldClassNames.trim()}"`
        : "";

      if (section.component) {
        const markup = componentMarkup(
          section.component,
          section.inputs,
          componentValues
        );
        updatedContents += markup ? `${markup}\n` : "";
        return;
      }

      if (outputMode === "single") {
        updatedContents += fldContents;
        return;
      }

      updatedContents += !!fldContents
        ? `<div data-custom-fld="${section.name}"${fldClassNamesStr}>${fldContents}</div>\n`
        : "";
    });

    formFld.value = updatedContents.trimEnd();
  };

  config.forEach((section) => {
    /** @type {Element | null} */
    let initialFldContainer = initialContainer;
    if (section.component) {
      const legacySelector = `[data-custom-fld="${section.name}"]`;
      initialFldContainer =
        initialContainer.querySelector(section.component) ??
        initialContainer.querySelector(legacySelector);
    } else if (outputMode !== "single") {
      initialFldContainer = initialContainer.querySelector(
        `[data-custom-fld="${section.name}"]`
      );
    }

    if (!canEditSection(section)) {
      if (initialFldContainer === initialContainer) {
        preservedSections.set(section, formFld.value);
      } else if (initialFldContainer) {
        preservedSections.set(section, `${initialFldContainer.outerHTML}\n`);
      }

      return;
    }

    const sectionId = getSectionId(section.name);
    const sectionFldsId = sectionId + "_flds";
    const sectionPreviewId = sectionId + "_preview";

    let dividerMarkup = "";
    if (customFldsContainer.childElementCount) {
      dividerMarkup = `<hr class="hr--dashed w-full">`;
    }

    customFldsContainer.insertAdjacentHTML(
      "beforeend",
      `${dividerMarkup}<section class="teh-flds__section" id="${sectionId}">
        <div id="${sectionFldsId}" class="flex flex-col gap-sm"></div>
        <div class="teh-flds__preview flex items-center justify-center">
          <div id="${sectionPreviewId}" data-custom-fld="${section.name}"></div>
        </div>
      </section>`
    );

    const fieldContainer = customFldsContainer.querySelector(
      `#${sectionFldsId}`
    );
    const previewContainer = customFldsContainer.querySelector(
      `#${sectionPreviewId}`
    );

    if (!fieldContainer || !previewContainer) {
      return;
    }

    const componentValues = new Map();
    const renderComponentPreview = () => {
      if (!section.component) {
        return null;
      }

      const markup = componentMarkup(
        section.component,
        section.inputs,
        componentValues
      );
      if (section.component === "profile-ornament") {
        const imageInput = section.inputs.find((input) => input.type === "img");
        const url = getImageUrl(
          componentValues.get(imageInput?.name ?? "") ?? ""
        );
        previewContainer.innerHTML = url
          ? `<img class="ornament-preview" src="${escapeHtml(url)}" alt="Выбранный декор профиля">`
          : "";
      } else {
        previewContainer.innerHTML = markup;
      }
      return previewContainer.firstElementChild;
    };

    section.inputs.forEach((input) => {
      const contents = readInputContents(
        input,
        initialFldContainer,
        proxy,
        outputMode === "single" ? valueAttribute : "",
        section.component
      );

      handleLogs(
        {
          debug,
          module: CUSTOMFLDS_MODULE_NAME,
          message: "input contents"
        },
        { name: input.name, contents }
      );

      const collectionName = getCollectionName(input.collection, input.name);
      const resolvedOptions = mergeOptionsWithCollection(
        input.options,
        collectionName
          ? (collectionOptionsByName.get(collectionName) ?? [])
          : []
      );

      const radioName = getRadioName(input.name);

      let optionsHTML = "";
      if (resolvedOptions.length) {
        resolvedOptions.forEach((option) => {
          const optionValue = option.value ?? "";
          const optionLabel = getOptionLabel(input, optionValue, option.label);

          const dataAttr =
            input.name === section.name
              ? ` data-custom-fld="${section.name}"`
              : "";

          const optionValues = new Map([[input.name, optionValue]]);
          let optionLabelHTML = optionLabel;
          if (section.component === "profile-ornament" && !optionValue) {
            optionLabelHTML = `<span class="ornament-tile flex items-center justify-center">${optionLabel}</span>`;
          }
          if (section.component && input.type === "img" && optionValue) {
            if (section.component === "profile-ornament") {
              const url = getImageUrl(optionValue);
              optionLabelHTML = url
                ? `<span class="ornament-tile"><img src="${escapeHtml(url)}" alt=""></span>`
                : "";
            } else {
              optionLabelHTML = componentMarkup(
                section.component,
                section.inputs,
                optionValues
              );
            }
          } else if (optionValue && input.mask && !input.valueAttribute) {
            optionLabelHTML = input.mask(optionLabel);
          }

          optionsHTML += `<label class="teh-flds__choice flex gap-xs">
            <span class="teh-flds__content"${dataAttr}>${optionLabelHTML}</span>
            <input type="radio" class="teh-flds__radio" data-flds-role="option" name="${radioName}" value="${escapeHtml(optionValue)}"/>
          </label>`;
        });
      }

      const inputId = getInputId(input.name);
      const isHiddenInput =
        resolvedOptions.length && (!isAMS() || input.strict) ? "hidden" : "";

      let optionsMarkup = "";
      if (optionsHTML.length) {
        let optionsClass = "teh-flds__options scrollable";
        if (["icon", "plashka", "justify"].includes(input.name)) {
          optionsClass += ` teh-flds__options--${input.name}`;
        }
        if (section.component === "profile-ornament") {
          optionsClass += " teh-flds__options--ornament";
        }
        if (input.optionsClass) {
          optionsClass += ` ${input.optionsClass}`;
        }

        optionsMarkup = `<div class="relative"><div class="${optionsClass}">${optionsHTML}</div></div>`;
      }

      fieldContainer.insertAdjacentHTML(
        "beforeend",
        `<div id="${inputId}_fldContainer" data-flds-role="field" class="flex flex-col gap-sm">
          <strong>${input.label}</strong>
          ${optionsMarkup}
          <input type="text" id="${inputId}" data-flds-role="input" class="w-full" ${getMaxLength(input.maxlength)} ${isHiddenInput}/>
        </div>`
      );

      /** @type {Element | null} */
      let previewNode = null;

      if (!section.component) {
        switch (input.type) {
          case "className":
            if (contents.length) {
              setClassTokens(previewContainer.classList, contents);
            }
            break;
          case "text":
            previewContainer.insertAdjacentHTML(
              "beforeend",
              maskInputValue(input, contents)
            );
            previewNode = previewContainer.lastElementChild;
            break;
          case "img":
            previewContainer.insertAdjacentHTML(
              "beforeend",
              contents.length
                ? maskInputValue(input, contents)
                : (input.mask?.("") ?? "")
            );
            previewNode = previewContainer.lastElementChild;
        }
      }

      const inputNode = /** @type {HTMLInputElement | null} */ (
        fieldContainer.querySelector(`#${inputId}`)
      );
      const inputContainer = inputNode?.closest(`[data-flds-role="field"]`);

      if (!inputContainer || !inputNode) {
        return;
      }

      const optionNodesArr = /** @type {HTMLInputElement[]} */ (
        Array.from(inputContainer.querySelectorAll(`[data-flds-role="option"]`))
      );

      /** @param {string} value */
      const selectExistingOption = (value) => {
        if (!resolvedOptions.length) {
          return;
        }

        const selectedOption = optionNodesArr.find(
          (optionInputNode) => optionInputNode.value === value
        );

        if (selectedOption) {
          selectedOption.checked = true;
        } else {
          optionNodesArr.forEach((optionInputNode) => {
            optionInputNode.checked = false;
          });
        }
      };

      /** @param {string} value */
      const syncFromValue = (value) => {
        componentValues.set(input.name, value);
        if (section.component) {
          previewNode = renderComponentPreview();
        } else {
          previewNode = updatePreview({
            input,
            value,
            previewNode,
            previewContainer
          });
        }
        refreshCustomizationFld();
        selectExistingOption(value);
      };

      inputNode.value = contents;
      componentValues.set(input.name, contents);
      selectExistingOption(contents);

      if (!section.component && input.type === "img") {
        updatePreview({
          input,
          value: contents,
          previewNode,
          previewContainer
        });
      }

      inputNode.addEventListener(
        "change",
        (e) => {
          if (e.currentTarget instanceof HTMLInputElement) {
            syncFromValue(e.currentTarget.value);
          }
        },
        true
      );

      if (resolvedOptions.length) {
        optionNodesArr.forEach((optionInputNode) => {
          optionInputNode.addEventListener(
            "change",
            (e) => {
              if (e.currentTarget instanceof HTMLInputElement) {
                inputNode.value = e.currentTarget.value;
                syncFromValue(e.currentTarget.value);
              }
            },
            true
          );
        });
      }
    });

    if (section.component) {
      renderComponentPreview();
    }
  });

  customFldsContainer.removeAttribute("hidden");
};

export default generateCustomFields;
