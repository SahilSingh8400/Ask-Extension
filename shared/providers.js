import { DEFAULT_PROVIDER_ID } from './constants.js';

export function getProviderIconPaths(providerId) {
  const id =
    providerId && Object.prototype.hasOwnProperty.call(AI_PROVIDERS, providerId)
      ? providerId
      : DEFAULT_PROVIDER_ID;
  return {
    16: `icons/${id}/icon16.png`,
    32: `icons/${id}/icon32.png`,
    48: `icons/${id}/icon48.png`,
    128: `icons/${id}/icon128.png`,
  };
}

export const AI_PROVIDERS = Object.freeze({
  chatgpt: Object.freeze({
    id: 'chatgpt',
    name: 'ChatGPT',
    tagline: 'OpenAI',
    homeUrl: 'https://chatgpt.com/',
    origins: ['https://chatgpt.com', 'https://chat.openai.com'],
    accent: '#10a37f',
    conversationPattern: /^\/(?:g\/[^/]+\/)?c\/[a-zA-Z0-9-]+/,
    authPathPattern: /^\/auth\//,
    composers: [
      '#prompt-textarea',
      'div.ProseMirror[contenteditable="true"]',
      'form div[contenteditable="true"]',
      'form textarea',
      '[contenteditable="true"][role="textbox"]',
    ],
    sendButtons: [
      'button[data-testid="send-button"]',
      'button[aria-label="Send prompt"]',
      'button[aria-label*="Send message" i]',
      'form button[type="submit"]',
    ],
    stopButtons: [
      'button[data-testid="stop-button"]',
      'button[aria-label*="Stop streaming" i]',
      'button[aria-label*="Stop generating" i]',
    ],
    loginButtons: [
      'button[data-testid="login-button"]',
      'a[href*="/auth/login"]',
    ],
    iconSvg: Object.freeze({
      viewBox: '0 0 24 24',
      paths: [
        {
          d: 'M9.205 8.658v-2.26c0-.19.072-.333.238-.428l4.543-2.616c.619-.357 1.356-.523 2.117-.523 2.854 0 4.662 2.212 4.662 4.566 0 .167 0 .357-.024.547l-4.71-2.759a.797.797 0 00-.856 0l-5.97 3.473zm10.609 8.8V12.06c0-.333-.143-.57-.429-.737l-5.97-3.473 1.95-1.118a.433.433 0 01.476 0l4.543 2.617c1.309.76 2.189 2.378 2.189 3.948 0 1.808-1.07 3.473-2.76 4.163zM7.802 12.703l-1.95-1.142c-.167-.095-.239-.238-.239-.428V5.899c0-2.545 1.95-4.472 4.591-4.472 1 0 1.927.333 2.712.928L8.23 5.067c-.285.166-.428.404-.428.737v6.898zM12 15.128l-2.795-1.57v-3.33L12 8.658l2.795 1.57v3.33L12 15.128zm1.796 7.23c-1 0-1.927-.332-2.712-.927l4.686-2.712c.285-.166.428-.404.428-.737v-6.898l1.974 1.142c.167.095.238.238.238.428v5.233c0 2.545-1.974 4.472-4.614 4.472zm-5.637-5.303l-4.544-2.617c-1.308-.761-2.188-2.378-2.188-3.948A4.482 4.482 0 014.21 6.327v5.423c0 .333.143.571.428.738l5.947 3.449-1.95 1.118a.432.432 0 01-.476 0zm-.262 3.9c-2.688 0-4.662-2.021-4.662-4.519 0-.19.024-.38.047-.57l4.686 2.71c.286.167.571.167.856 0l5.97-3.448v2.26c0 .19-.07.333-.237.428l-4.543 2.616c-.619.357-1.356.523-2.117.523zm5.899 2.83a5.947 5.947 0 005.827-4.756C22.287 18.339 24 15.84 24 13.296c0-1.665-.713-3.282-1.998-4.448.119-.5.19-.999.19-1.498 0-3.401-2.759-5.947-5.946-5.947-.642 0-1.26.095-1.88.31A5.962 5.962 0 0010.205 0a5.947 5.947 0 00-5.827 4.757C1.713 5.447 0 7.945 0 10.49c0 1.666.713 3.283 1.998 4.448-.119.5-.19 1-.19 1.499 0 3.401 2.759 5.946 5.946 5.946.642 0 1.26-.095 1.88-.309a5.96 5.96 0 004.162 1.713z',
          fill: '#10a37f',
          fillRule: 'evenodd',
        },
      ],
    }),
  }),

  gemini: Object.freeze({
    id: 'gemini',
    name: 'Gemini',
    tagline: 'Google AI',
    homeUrl: 'https://gemini.google.com/app',
    origins: ['https://gemini.google.com'],
    accent: '#4f8ff7',
    conversationPattern: /^\/(?:u\/\d+\/)?app\/[a-zA-Z0-9_-]+/,
    authPathPattern: /^\/signin/,
    composers: [
      'rich-textarea div.ql-editor[contenteditable="true"]',
      'rich-textarea [contenteditable="true"]',
      'div.ql-editor[contenteditable="true"]',
      'div[contenteditable="true"][role="textbox"]',
    ],
    sendButtons: [
      'button.send-button',
      'div[class*="send-button-container"] button',
      'button[aria-label*="Send message" i]',
      'button[aria-label*="Send" i]',
    ],
    stopButtons: [
      'button.stop-button',
      'button[aria-label*="Stop response" i]',
      'button[aria-label*="Stop" i]',
    ],
    loginButtons: ['a[href*="accounts.google.com"]'],
    iconSvg: Object.freeze({
      viewBox: '0 0 24 24',
      gradients: [
        {
          id: 'ask-gem-g0',
          x1: '7',
          x2: '11',
          y1: '15.5',
          y2: '12',
          stops: [
            { color: '#08B962' },
            { offset: '1', color: '#08B962', opacity: '0' },
          ],
        },
        {
          id: 'ask-gem-g1',
          x1: '8',
          x2: '11.5',
          y1: '5.5',
          y2: '11',
          stops: [
            { color: '#F94543' },
            { offset: '1', color: '#F94543', opacity: '0' },
          ],
        },
        {
          id: 'ask-gem-g2',
          x1: '3.5',
          x2: '17.5',
          y1: '13.5',
          y2: '12',
          stops: [
            { color: '#FABC12' },
            { offset: '.46', color: '#FABC12', opacity: '0' },
          ],
        },
      ],
      paths: [
        {
          d: 'M20.616 10.835a14.147 14.147 0 01-4.45-3.001 14.111 14.111 0 01-3.678-6.452.503.503 0 00-.975 0 14.134 14.134 0 01-3.679 6.452 14.155 14.155 0 01-4.45 3.001c-.65.28-1.318.505-2.002.678a.502.502 0 000 .975c.684.172 1.35.397 2.002.677a14.147 14.147 0 014.45 3.001 14.112 14.112 0 013.679 6.453.502.502 0 00.975 0c.172-.685.397-1.351.677-2.003a14.145 14.145 0 013.001-4.45 14.113 14.113 0 016.453-3.678.503.503 0 000-.975 13.245 13.245 0 01-2.003-.678z',
          fill: '#3186FF',
        },
        {
          d: 'M20.616 10.835a14.147 14.147 0 01-4.45-3.001 14.111 14.111 0 01-3.678-6.452.503.503 0 00-.975 0 14.134 14.134 0 01-3.679 6.452 14.155 14.155 0 01-4.45 3.001c-.65.28-1.318.505-2.002.678a.502.502 0 000 .975c.684.172 1.35.397 2.002.677a14.147 14.147 0 014.45 3.001 14.112 14.112 0 013.679 6.453.502.502 0 00.975 0c.172-.685.397-1.351.677-2.003a14.145 14.145 0 013.001-4.45 14.113 14.113 0 016.453-3.678.503.503 0 000-.975 13.245 13.245 0 01-2.003-.678z',
          fill: 'url(#ask-gem-g0)',
        },
        {
          d: 'M20.616 10.835a14.147 14.147 0 01-4.45-3.001 14.111 14.111 0 01-3.678-6.452.503.503 0 00-.975 0 14.134 14.134 0 01-3.679 6.452 14.155 14.155 0 01-4.45 3.001c-.65.28-1.318.505-2.002.678a.502.502 0 000 .975c.684.172 1.35.397 2.002.677a14.147 14.147 0 014.45 3.001 14.112 14.112 0 013.679 6.453.502.502 0 00.975 0c.172-.685.397-1.351.677-2.003a14.145 14.145 0 013.001-4.45 14.113 14.113 0 016.453-3.678.503.503 0 000-.975 13.245 13.245 0 01-2.003-.678z',
          fill: 'url(#ask-gem-g1)',
        },
        {
          d: 'M20.616 10.835a14.147 14.147 0 01-4.45-3.001 14.111 14.111 0 01-3.678-6.452.503.503 0 00-.975 0 14.134 14.134 0 01-3.679 6.452 14.155 14.155 0 01-4.45 3.001c-.65.28-1.318.505-2.002.678a.502.502 0 000 .975c.684.172 1.35.397 2.002.677a14.147 14.147 0 014.45 3.001 14.112 14.112 0 013.679 6.453.502.502 0 00.975 0c.172-.685.397-1.351.677-2.003a14.145 14.145 0 013.001-4.45 14.113 14.113 0 016.453-3.678.503.503 0 000-.975 13.245 13.245 0 01-2.003-.678z',
          fill: 'url(#ask-gem-g2)',
        },
      ],
    }),
  }),

  claude: Object.freeze({
    id: 'claude',
    name: 'Claude',
    tagline: 'Anthropic',
    homeUrl: 'https://claude.ai/new',
    origins: ['https://claude.ai'],
    accent: '#d97757',
    conversationPattern: /^\/chat\/[a-zA-Z0-9-]+/,
    authPathPattern: /^\/login/,
    composers: [
      'div.ProseMirror[contenteditable="true"]',
      'div[contenteditable="true"][translate="no"].ProseMirror',
      'fieldset div[contenteditable="true"]',
      '[contenteditable="true"][role="textbox"]',
    ],
    sendButtons: [
      'button[aria-label="Send Message" i]',
      'button[aria-label="Send message" i]',
      'button[aria-label*="Send" i]',
      'fieldset button[type="button"]',
    ],
    stopButtons: [
      'button[aria-label*="Stop response" i]',
      'button[aria-label*="Stop" i]',
    ],
    loginButtons: ['button[data-testid="login-button"]', 'a[href*="/login"]'],
    iconSvg: Object.freeze({
      viewBox: '0 0 24 24',
      paths: [
        {
          d: 'M4.709 15.955l4.72-2.647.08-.23-.08-.128H9.2l-.79-.048-2.698-.073-2.339-.097-2.266-.122-.571-.121L0 11.784l.055-.352.48-.321.686.06 1.52.103 2.278.158 1.652.097 2.449.255h.389l.055-.157-.134-.098-.103-.097-2.358-1.596-2.552-1.688-1.336-.972-.724-.491-.364-.462-.158-1.008.656-.722.881.06.225.061.893.686 1.908 1.476 2.491 1.833.365.304.145-.103.019-.073-.164-.274-1.355-2.446-1.446-2.49-.644-1.032-.17-.619a2.97 2.97 0 01-.104-.729L6.283.134 6.696 0l.996.134.42.364.62 1.414 1.002 2.229 1.555 3.03.456.898.243.832.091.255h.158V9.01l.128-1.706.237-2.095.23-2.695.08-.76.376-.91.747-.492.584.28.48.685-.067.444-.286 1.851-.559 2.903-.364 1.942h.212l.243-.242.985-1.306 1.652-2.064.73-.82.85-.904.547-.431h1.033l.76 1.129-.34 1.166-1.064 1.347-.881 1.142-1.264 1.7-.79 1.36.073.11.188-.02 2.856-.606 1.543-.28 1.841-.315.833.388.091.395-.328.807-1.969.486-2.309.462-3.439.813-.042.03.049.061 1.549.146.662.036h1.622l3.02.225.79.522.474.638-.079.485-1.215.62-1.64-.389-3.829-.91-1.312-.329h-.182v.11l1.093 1.068 2.006 1.81 2.509 2.33.127.578-.322.455-.34-.049-2.205-1.657-.851-.747-1.926-1.62h-.128v.17l.444.649 2.345 3.521.122 1.08-.17.353-.608.213-.668-.122-1.374-1.925-1.415-2.167-1.143-1.943-.14.08-.674 7.254-.316.37-.729.28-.607-.461-.322-.747.322-1.476.389-1.924.315-1.53.286-1.9.17-.632-.012-.042-.14.018-1.434 1.967-2.18 2.945-1.726 1.845-.414.164-.717-.37.067-.662.401-.589 2.388-3.036 1.44-1.882.93-1.086-.006-.158h-.055L4.132 18.56l-1.13.146-.487-.456.061-.746.231-.243 1.908-1.312-.006.006z',
          fill: '#D97757',
        },
      ],
    }),
  }),

  kimi: Object.freeze({
    id: 'kimi',
    name: 'Kimi',
    tagline: 'kimi.ai',
    homeUrl: 'https://www.kimi.ai/',
    origins: [
      'https://www.kimi.ai',
      'https://kimi.ai',
      'https://www.kimi.com',
      'https://kimi.com',
      'https://kimi.moonshot.cn',
    ],
    accent: '#1783FF',
    conversationPattern: /^\/chat\/[a-zA-Z0-9_-]+/,
    authPathPattern: /^\/login/,
    composers: [
      '.chat-input-editor-container div[contenteditable="true"]',
      'div[contenteditable="true"][role="textbox"]',
      '.chat-input-container textarea',
      'textarea',
    ],
    sendButtons: [
      '.send-button',
      '.send-button-container button',
      '.send-button-container',
      'button[aria-label*="Send" i]',
      'button[type="submit"]',
    ],
    stopButtons: ['.stop-button', 'button[aria-label*="Stop" i]'],
    loginButtons: ['.login-btn', 'button[class*="login" i]'],
    iconSvg: Object.freeze({
      viewBox: '0 0 24 24',
      paths: [
        {
          d: 'M21.846 0a1.923 1.923 0 110 3.846H20.15a.226.226 0 01-.227-.226V1.923C19.923.861 20.784 0 21.846 0z',
          fill: '#1783FF',
        },
        {
          d: 'M11.065 11.199l7.257-7.2c.137-.136.06-.41-.116-.41H14.3a.164.164 0 00-.117.051l-7.82 7.756c-.122.12-.302.013-.302-.179V3.82c0-.127-.083-.23-.185-.23H3.186c-.103 0-.186.103-.186.23V19.77c0 .128.083.23.186.23h2.69c.103 0 .186-.102.186-.23v-3.25c0-.069.025-.135.069-.178l2.424-2.406a.158.158 0 01.205-.023l6.484 4.772a7.677 7.677 0 003.453 1.283c.108.012.2-.095.2-.23v-3.06c0-.117-.07-.212-.164-.227a5.028 5.028 0 01-2.027-.807l-5.613-4.064c-.117-.078-.132-.279-.028-.381z',
          fill: '#f4f4f5',
        },
      ],
    }),
  }),

  perplexity: Object.freeze({
    id: 'perplexity',
    name: 'Perplexity',
    tagline: 'Answer Engine',
    homeUrl: 'https://www.perplexity.ai/',
    origins: ['https://www.perplexity.ai', 'https://perplexity.ai'],
    accent: '#22B8CD',
    conversationPattern: /^\/search\/.+/,
    authPathPattern: /^\/auth/,
    composers: [
      '[data-lexical-editor="true"]',
      '[data-ask-input-container] div[contenteditable="true"]',
      'textarea[placeholder*="Ask" i]',
      'textarea',
    ],
    sendButtons: [
      'button[aria-label="Submit"]',
      '[data-ask-input-container] button[aria-label*="Submit" i]',
      '[data-ask-input-container] button[aria-label*="Send" i]',
      'button[aria-label*="Send" i]',
    ],
    stopButtons: ['button[aria-label*="Stop" i]'],
    loginButtons: [],
    iconSvg: Object.freeze({
      viewBox: '0 0 24 24',
      paths: [
        {
          d: 'M19.785 0v7.272H22.5V17.62h-2.935V24l-7.037-6.194v6.145h-1.091v-6.152L4.392 24v-6.465H1.5V7.188h2.884V0l7.053 6.494V.19h1.09v6.49L19.786 0zm-7.257 9.044v7.319l5.946 5.234V14.44l-5.946-5.397zm-1.099-.08l-5.946 5.398v7.235l5.946-5.234V8.965zm8.136 7.58h1.844V8.349H13.46l6.105 5.54v2.655zm-8.982-8.28H2.59v8.195h1.8v-2.576l6.192-5.62zM5.475 2.476v4.71h5.115l-5.115-4.71zm13.219 0l-5.115 4.71h5.115v-4.71z',
          fill: '#22B8CD',
        },
      ],
    }),
  }),

  grok: Object.freeze({
    id: 'grok',
    name: 'Grok',
    tagline: 'xAI',
    homeUrl: 'https://grok.com/',
    origins: ['https://grok.com'],
    accent: '#e4e4e7',
    conversationPattern: /^\/(?:c|chat)\/[a-zA-Z0-9_-]+/,
    authPathPattern: /^\/auth/,
    composers: [
      'textarea',
      'div.ProseMirror[contenteditable="true"]',
      'div[contenteditable="true"][role="textbox"]',
    ],
    sendButtons: [
      'button[type="submit"]',
      'button[aria-label*="Submit" i]',
      'button[aria-label*="Send" i]',
    ],
    stopButtons: ['button[aria-label*="Stop" i]'],
    loginButtons: ['a[href*="/sign-in"]', 'a[href*="accounts.x.ai"]'],
    iconSvg: Object.freeze({
      viewBox: '0 0 24 24',
      paths: [
        {
          d: 'M9.27 15.29l7.978-5.897c.391-.29.95-.177 1.137.272.98 2.369.542 5.215-1.41 7.169-1.951 1.954-4.667 2.382-7.149 1.406l-2.711 1.257c3.889 2.661 8.611 2.003 11.562-.953 2.341-2.344 3.066-5.539 2.388-8.42l.006.007c-.983-4.232.242-5.924 2.75-9.383.06-.082.12-.164.179-.248l-3.301 3.305v-.01L9.267 15.292M7.623 16.723c-2.792-2.67-2.31-6.801.071-9.184 1.761-1.763 4.647-2.483 7.166-1.425l2.705-1.25a7.808 7.808 0 00-1.829-1A8.975 8.975 0 005.984 5.83c-2.533 2.536-3.33 6.436-1.962 9.764 1.022 2.487-.653 4.246-2.34 6.022-.599.63-1.199 1.259-1.682 1.925l7.62-6.815',
          fill: '#f4f4f5',
          fillRule: 'evenodd',
        },
      ],
    }),
  }),
});

export const PROVIDER_LIST = Object.freeze(Object.values(AI_PROVIDERS));

export function getProvider(providerId) {
  if (providerId && Object.prototype.hasOwnProperty.call(AI_PROVIDERS, providerId)) {
    return AI_PROVIDERS[providerId];
  }
  return AI_PROVIDERS[DEFAULT_PROVIDER_ID];
}

export function getProviderByUrl(url) {
  if (!url || typeof url !== 'string') return null;
  try {
    const origin = new URL(url).origin;
    for (const provider of PROVIDER_LIST) {
      if (provider.origins.includes(origin)) {
        return provider;
      }
    }
  } catch {}
  return null;
}

export function getAllAllowedOrigins() {
  const origins = new Set();
  for (const provider of PROVIDER_LIST) {
    for (const o of provider.origins) origins.add(o);
  }
  return origins;
}

export function normalizeProviderSessionUrl(providerId, url) {
  const provider = getProvider(providerId);
  if (!url || typeof url !== 'string') return provider.homeUrl;
  try {
    const parsed = new URL(url);
    if (!provider.origins.includes(parsed.origin)) {
      return provider.homeUrl;
    }
    if (provider.conversationPattern.test(parsed.pathname)) {
      return `${parsed.origin}${parsed.pathname}${parsed.search}`;
    }
    return provider.homeUrl;
  } catch {
    return provider.homeUrl;
  }
}

export function serializeProviderForInjector(provider) {
  const p = getProvider(provider?.id || provider);
  return {
    id: p.id,
    name: p.name,
    homeUrl: p.homeUrl,
    authPathPatternSource: p.authPathPattern.source,
    composers: p.composers,
    sendButtons: p.sendButtons,
    stopButtons: p.stopButtons,
    loginButtons: p.loginButtons,
  };
}
