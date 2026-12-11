export const CHATGPT_HOME_URL = 'https://chatgpt.com/';

export const PDF_VIEWER_PATH = 'pdf-viewer/viewer.html';
export const SIDEPANEL_PATH = 'sidepanel/sidepanel.html';
export const NATIVE_PDF_BYPASS_HASH = '#ask-chatgpt-native';

export const CONTEXT_MENU_ID = 'ask-chatgpt-selection';

export const DEFAULT_SETTINGS = Object.freeze({
  enabled: true,
  autoSend: true,
  interceptPdf: true,
  promptPrefix: '',
});

export const MSG = Object.freeze({
  ASK_CHATGPT: 'ASK_CHATGPT',
  GET_SELECTION_FOR_COMMAND: 'GET_SELECTION_FOR_COMMAND',
  GET_SETTINGS: 'GET_SETTINGS',
  UPDATE_SETTINGS: 'UPDATE_SETTINGS',
  OPEN_PANEL_EMPTY: 'OPEN_PANEL_EMPTY',
  OPEN_NATIVE_PDF: 'OPEN_NATIVE_PDF',
  INIT_SESSION: 'INIT_SESSION',
  INJECT_PROMPT: 'INJECT_PROMPT',
  CHATGPT_URL_CHANGED: 'CHATGPT_URL_CHANGED',
  NEW_CHAT_REQUESTED: 'NEW_CHAT_REQUESTED',
  RETRY_PENDING_PROMPT: 'RETRY_PENDING_PROMPT',
  GET_STATUS: 'GET_STATUS',
});
