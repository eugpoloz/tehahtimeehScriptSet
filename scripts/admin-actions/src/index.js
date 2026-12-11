"use strict";

import acceptNewFullCharacter from "./features/accept-new-full-character";
import initNpcAcceptance from "./features/accept-new-npc-character";
import initEventRewards from "./features/event-rewards";
import { initTopicActions } from "./features/topic-actions";

initTopicActions();

export { acceptNewFullCharacter, initNpcAcceptance, initEventRewards };

export { getCharacterFormMarkup } from "./helpers/markup";
export { initCharacterForm } from "./features/character-form";
