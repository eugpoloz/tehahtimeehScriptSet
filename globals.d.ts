/** Ambient forum / platform globals used by mybb/rusff pages. */

interface ForumTopic {
  forum_id: string | number;
  [key: string]: unknown;
}

interface ForumEditor {
  font: {
    fonts: string[];
  };
  [key: string]: unknown;
}

interface Forum {
  topic?: ForumTopic | null;
  editor?: ForumEditor | null;
  get?: (path: string) => unknown;
  set?: (path: string, value: unknown) => unknown;
  [key: string]: unknown;
}

/**
 * HTMLElement on profile pages, function elsewhere.
 */
declare const profile: HTMLElement | ((...args: unknown[]) => unknown);

declare const FORUM: Forum;

declare const UserID: string | number | undefined;

declare const GroupID: string | number | undefined;

interface RusffCoreSettings {
  show_reportBtn: number;
  rusff_smilepack: number;
  use_awards: number;
  files: {
    button: boolean;
  };
  share: boolean;
  tags: boolean;
  graffiti: boolean;
}

interface RusffCore {
  sets: RusffCoreSettings;
}

declare const RusffCore: RusffCore;

/** Editor helpers injected by the forum UI. */
declare function bbcode(open: string, close?: string): void;
declare function insert(text: string): void;

interface Window {
  FORUM?: Forum;
  quote?: (author: string, postId: number | string) => void;
  ForumAPITicket?: string;
  UserID?: string | number;
  UserLogin?: string;
  GroupID?: string | number;
  teh?: TehNamespace;
  characters?: CharactersConfig;
}

type CharactersConfig = Record<string, Record<string, unknown>>;

/** Runtime namespace populated by @teh/core (and extended by other IIFEs). */
interface TehNamespace {
  siteContentPromise?: Promise<
    Record<string, unknown> & { gamePeriod: string[] }
  >;
  acceptNewFullCharacter?: (
    config: import("./scripts/admin-actions/src/features/accept-new-full-character.js").AcceptNewFullCharacterConfig
  ) => Promise<void>;
  initNpcAcceptance?: (config?: { stylesUrl?: string }) => Promise<void>;
  initEventRewards?: () => Promise<void>;
  getCharacterFormMarkup?: () => string;
  initCharacterForm?: (
    form: HTMLFormElement,
    options: import("./scripts/admin-actions/src/features/character-form.js").CharacterFormOptions
  ) => import("./scripts/admin-actions/src/features/character-form.js").CharacterFormController;
  adminActionsScriptUrl?: string;
  loadCharacters?: (url?: string) => Promise<CharactersConfig>;
  resolveProfile?: (value: string) => Promise<string>;
  charactersConfigUrl?: string;
  charactersPromise?: Promise<CharactersConfig>;
  [key: string]: unknown;
}

/** Header-loaded pages have the site-content and game-date APIs installed. */
declare const teh: TehNamespace &
  Required<Pick<TehNamespace, "siteContentPromise">>;

interface JQueryDocumentEvents {
  on(events: string, handler: (event: Event) => void): JQueryDocumentEvents;
  off(events: string): JQueryDocumentEvents;
}

/** jQuery APIs supplied by the forum. */
interface JQueryStatic {
  (target: Document): JQueryDocumentEvents;
  jGrowl(message: string, options?: { sticky?: boolean }): void;
}

declare const $: JQueryStatic;
