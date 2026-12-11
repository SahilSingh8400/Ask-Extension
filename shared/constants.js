export const DEFAULT_PROVIDER_ID = 'chatgpt';

export const PDF_VIEWER_PATH = 'pdf-viewer/viewer.html';
export const SIDEPANEL_PATH = 'sidepanel/sidepanel.html';
export const NATIVE_PDF_BYPASS_HASH = '#ask-ai-native';
export const CONTEXT_MENU_ID = 'ask-ai-selection';

export const DEFAULT_SETTINGS = Object.freeze({
  provider: DEFAULT_PROVIDER_ID,
  enabled: true,
  autoSend: true,
  interceptPdf: true,
  promptPrefix: '',
});

export const MSG = Object.freeze({
  ASK_AI: 'ASK_AI',
  GET_SELECTION_FOR_COMMAND: 'GET_SELECTION_FOR_COMMAND',
  GET_SETTINGS: 'GET_SETTINGS',
  UPDATE_SETTINGS: 'UPDATE_SETTINGS',
  OPEN_PANEL_EMPTY: 'OPEN_PANEL_EMPTY',
  OPEN_NATIVE_PDF: 'OPEN_NATIVE_PDF',
  INIT_SESSION: 'INIT_SESSION',
  INJECT_PROMPT: 'INJECT_PROMPT',
  AI_URL_CHANGED: 'AI_URL_CHANGED',
  NEW_CHAT_REQUESTED: 'NEW_CHAT_REQUESTED',
  GET_STATUS: 'GET_STATUS',
});
