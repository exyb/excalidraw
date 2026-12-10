import fs from "node:fs";
import path from "node:path";

const DATA_DIR = path.resolve(
  process.env.EXCALIDRAW_AI_DATA_DIR || path.join(process.cwd(), "ai-server/.data"),
);
export const CONFIG_PATH = path.join(DATA_DIR, "config.json");

export const PROVIDER_DEFAULTS = {
  mock: {
    label: "Mock (离线演示)",
    baseUrl: "",
    model: "mock-diagram",
    imageModel: "mock-image",
  },
  openai: {
    label: "OpenAI",
    baseUrl: "https://api.openai.com/v1",
    model: "gpt-4o-mini",
    imageModel: "gpt-image-1",
  },
  anthropic: {
    label: "Anthropic",
    baseUrl: "https://api.anthropic.com/v1",
    model: "claude-3-5-sonnet-latest",
    imageModel: "",
  },
  gemini: {
    label: "Google Gemini",
    baseUrl: "https://generativelanguage.googleapis.com",
    model: "gemini-2.0-flash",
    imageModel: "imagen-3.0-generate-002",
  },
  grok: {
    label: "Grok (xAI)",
    baseUrl: "https://api.x.ai/v1",
    model: "grok-2-latest",
    imageModel: "",
  },
  openrouter: {
    label: "OpenRouter",
    baseUrl: "https://openrouter.ai/api/v1",
    model: "openai/gpt-4o-mini",
    imageModel: "",
  },
};

const DEFAULT_CONFIG = {
  provider: "mock",
  model: PROVIDER_DEFAULTS.mock.model,
  imageModel: PROVIDER_DEFAULTS.mock.imageModel,
  baseUrl: PROVIDER_DEFAULTS.mock.baseUrl,
  apiKey: "",
  permissions: {
    aiEnabled: true,
    personalKeysAllowed: true,
    keyMode: "readwrite",
  },
};

function ensureDataDir() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

export function loadConfig() {
  ensureDataDir();
  if (!fs.existsSync(CONFIG_PATH)) {
    return {
      ...DEFAULT_CONFIG,
      permissions: { ...DEFAULT_CONFIG.permissions },
    };
  }
  try {
    const saved = JSON.parse(fs.readFileSync(CONFIG_PATH, "utf8"));
    return {
      ...DEFAULT_CONFIG,
      ...saved,
      permissions: {
        ...DEFAULT_CONFIG.permissions,
        ...(saved.permissions || {}),
      },
    };
  } catch {
    return {
      ...DEFAULT_CONFIG,
      permissions: { ...DEFAULT_CONFIG.permissions },
    };
  }
}

export function saveConfig(next) {
  ensureDataDir();
  const current = loadConfig();
  const provider = PROVIDER_DEFAULTS[next.provider]
    ? next.provider
    : current.provider;
  const defaults = PROVIDER_DEFAULTS[provider];
  const config = {
    provider,
    model:
      next.model ||
      (current.provider === provider ? current.model : defaults.model),
    imageModel:
      next.imageModel !== undefined
        ? next.imageModel
        : current.provider === provider
        ? current.imageModel
        : defaults.imageModel,
    baseUrl:
      next.baseUrl !== undefined
        ? next.baseUrl
        : current.provider === provider
        ? current.baseUrl
        : defaults.baseUrl,
    apiKey:
      next.apiKey === undefined || next.apiKey === ""
        ? current.apiKey
        : next.apiKey,
    permissions: {
      ...current.permissions,
      ...(next.permissions || {}),
    },
  };
  fs.writeFileSync(CONFIG_PATH, JSON.stringify(config, null, 2), {
    mode: 0o600,
  });
  return config;
}

export class AIPermissionError extends Error {
  constructor(message, status = 403) {
    super(message);
    this.name = "AIPermissionError";
    this.status = status;
  }
}

export function requireAiEnabled() {
  const config = loadConfig();
  if (config.permissions?.aiEnabled === false) {
    throw new AIPermissionError("AI 已被管理员禁用");
  }
  return config;
}

export function requireWritable() {
  const config = requireAiEnabled();
  if (config.permissions?.keyMode !== "readwrite") {
    throw new AIPermissionError("当前 Key 为只读，不能修改画布");
  }
  return config;
}

export function assertPersonalKeyAllowed(next) {
  const current = loadConfig();
  if (next.apiKey && current.permissions?.personalKeysAllowed === false) {
    throw new AIPermissionError("管理员已禁用个人 Key");
  }
}

const mask = (value) => {
  if (!value) return "";
  if (value.length <= 8) return "••••";
  return `${value.slice(0, 4)}••••${value.slice(-4)}`;
};

export function publicConfig() {
  const config = loadConfig();
  return {
    provider: config.provider,
    model: config.model,
    imageModel: config.imageModel,
    baseUrl: config.baseUrl,
    hasKey: Boolean(config.apiKey),
    keyMasked: mask(config.apiKey),
    permissions: config.permissions,
    mcpEndpoint: `http://localhost:${process.env.PORT || 3016}/mcp`,
    providers: PROVIDER_DEFAULTS,
  };
}
