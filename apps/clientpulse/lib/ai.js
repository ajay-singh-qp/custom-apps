const GEMINI_API_URL = 'https://generativelanguage.googleapis.com/v1beta/models';
const VERTEX_GLOBAL_BASE = 'https://aiplatform.googleapis.com/v1/publishers/google/models';
const DEFAULT_GEMINI_MODEL = 'gemini-2.5-flash-lite';

let lastProviderStatus = {
  provider: process.env.AI_PROVIDER || 'vertex',
  model: process.env.VERTEX_MODEL || process.env.GEMINI_MODEL || DEFAULT_GEMINI_MODEL,
  lastOk: null,
  lastStatusCode: null,
  lastReason: null,
  lastError: null,
  checkedAt: null,
};

function resolveProviderConfig() {
  const provider = (process.env.AI_PROVIDER || 'vertex').trim().toLowerCase();
  const model = (
    (provider === 'vertex' ? process.env.VERTEX_MODEL : null) ||
    process.env.GEMINI_MODEL ||
    DEFAULT_GEMINI_MODEL
  ).trim();
  const vertexKey = (process.env.VERTEX_API_KEY || process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || '').trim();
  const geminiKey = (process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || '').trim();
  const vertexProject = (process.env.VERTEX_PROJECT_ID || process.env.GOOGLE_CLOUD_PROJECT || '').trim();
  const vertexLocation = (process.env.VERTEX_LOCATION || 'global').trim();
  const vertexAccessToken = (process.env.VERTEX_ACCESS_TOKEN || '').trim();
  return { provider, model, vertexKey, geminiKey, vertexProject, vertexLocation, vertexAccessToken };
}

export function getAiStatus() {
  const cfg = resolveProviderConfig();
  return {
    ...lastProviderStatus,
    provider: cfg.provider,
    model: cfg.model,
    hasVertexKey: Boolean(cfg.vertexKey || cfg.vertexAccessToken),
    hasGeminiKey: Boolean(cfg.geminiKey),
  };
}

export function getAiFallbackNotice() {
  if (lastProviderStatus.lastOk) return null;
  const cfg = resolveProviderConfig();
  const label = cfg.provider === 'vertex' ? `Vertex AI (${cfg.model})` : `Gemini (${cfg.model})`;

  if (lastProviderStatus.lastStatusCode === 402) {
    return `${label} returned HTTP 402 (prepayment credits depleted). Showing local fallback.`;
  }
  if (lastProviderStatus.lastReason === 'API_KEY_SERVICE_BLOCKED') {
    return `${label} returned HTTP 403 (API_KEY_SERVICE_BLOCKED — enable Vertex AI API on this key in Google Cloud Console). Showing local fallback.`;
  }
  if (lastProviderStatus.lastStatusCode === 403) {
    return `${label} returned HTTP 403 (permission denied). Showing local fallback.`;
  }
  if (lastProviderStatus.lastError) {
    return `${label} unavailable (${lastProviderStatus.lastError}). Showing local fallback.`;
  }
  if (!cfg.vertexKey && !cfg.geminiKey && !cfg.vertexAccessToken) {
    return `${label} credentials are not configured. Showing local fallback.`;
  }
  return null;
}

function extractCandidateText(data) {
  const candidates = data?.candidates;
  if (!Array.isArray(candidates) || candidates.length === 0) return null;
  const parts = candidates[0]?.content?.parts;
  if (!Array.isArray(parts)) return null;
  const text = parts
    .map((p) => (typeof p?.text === 'string' ? p.text : ''))
    .join('')
    .trim();
  return text || null;
}

async function callGoogleGenerateEndpoint({ provider, model, endpoint, headers, body, timeoutMs }) {
  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

    const res = await fetch(endpoint, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
      signal: controller.signal,
    });

    clearTimeout(timeoutId);

    if (!res.ok) {
      let errMsg = `HTTP ${res.status}`;
      let errReason = null;
      try {
        const errJson = await res.json();
        if (errJson?.error?.message) errMsg = errJson.error.message;
        const info = (errJson?.error?.details || []).find((d) => d?.reason);
        if (info?.reason) errReason = info.reason;
      } catch {}

      lastProviderStatus = {
        provider,
        model,
        lastOk: false,
        lastStatusCode: res.status,
        lastReason: errReason,
        lastError: errMsg,
        checkedAt: new Date().toISOString(),
      };
      console.warn(`[${provider === 'vertex' ? 'VertexAI' : 'Gemini'}:${model}] Request failed (${res.status}${errReason ? ` ${errReason}` : ''}): ${errMsg}`);
      return null;
    }

    const data = await res.json();
    const text = extractCandidateText(data);
    lastProviderStatus = {
      provider,
      model,
      lastOk: Boolean(text),
      lastStatusCode: res.status,
      lastReason: null,
      lastError: text ? null : `Empty ${provider} response`,
      checkedAt: new Date().toISOString(),
    };
    return text;
  } catch (err) {
    const errMsg = err.name === 'AbortError' ? `Timed out after ${timeoutMs}ms` : err.message;
    lastProviderStatus = {
      provider,
      model,
      lastOk: false,
      lastStatusCode: null,
      lastReason: null,
      lastError: errMsg,
      checkedAt: new Date().toISOString(),
    };
    console.warn(`[${provider === 'vertex' ? 'VertexAI' : 'Gemini'}:${model}] Error: ${errMsg}`);
    return null;
  }
}

/**
 * Generate text using Google Vertex AI (`aiplatform.googleapis.com`) or Gemini Developer API (`gemini-2.5-flash-lite`).
 */
export async function generateWithAi(prompt, options = {}) {
  const {
    maxTokens = 600,
    temperature = 0.3,
    timeoutMs = 10000,
    systemInstruction = null,
    responseMimeType = null,
  } = options;

  const cfg = resolveProviderConfig();

  const body = {
    contents: [
      {
        role: 'user',
        parts: [{ text: String(prompt || '') }],
      },
    ],
    generationConfig: {
      temperature,
      maxOutputTokens: maxTokens,
      ...(responseMimeType ? { responseMimeType } : {}),
    },
    ...(systemInstruction
      ? { systemInstruction: { parts: [{ text: String(systemInstruction) }] } }
      : {}),
  };

  if (cfg.provider === 'vertex') {
    if (!cfg.vertexKey && !cfg.vertexAccessToken) {
      return null;
    }

    let endpoint = `${VERTEX_GLOBAL_BASE}/${encodeURIComponent(cfg.model)}:generateContent`;
    const headers = { 'Content-Type': 'application/json' };

    if (cfg.vertexAccessToken && cfg.vertexProject) {
      const hostPrefix = cfg.vertexLocation && cfg.vertexLocation !== 'global'
        ? `${cfg.vertexLocation}-aiplatform.googleapis.com`
        : 'aiplatform.googleapis.com';
      endpoint = `https://${hostPrefix}/v1/projects/${encodeURIComponent(cfg.vertexProject)}/locations/${encodeURIComponent(cfg.vertexLocation || 'us-central1')}/publishers/google/models/${encodeURIComponent(cfg.model)}:generateContent`;
      headers['Authorization'] = `Bearer ${cfg.vertexAccessToken}`;
    } else {
      headers['x-goog-api-key'] = cfg.vertexKey;
    }

    return callGoogleGenerateEndpoint({
      provider: 'vertex',
      model: cfg.model,
      endpoint,
      headers,
      body,
      timeoutMs,
    });
  }

  if (!cfg.geminiKey) {
    return null;
  }

  return callGoogleGenerateEndpoint({
    provider: 'gemini',
    model: cfg.model,
    endpoint: `${GEMINI_API_URL}/${encodeURIComponent(cfg.model)}:generateContent`,
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': cfg.geminiKey,
    },
    body,
    timeoutMs,
  });
}

export async function generateJsonWithAi(prompt, options = {}) {
  const raw = await generateWithAi(prompt, {
    ...options,
    responseMimeType: 'application/json',
  });
  if (!raw) return null;

  const cleaned = raw
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    const match = cleaned.match(/\{[\s\S]*\}/);
    if (!match) return null;
    try {
      return JSON.parse(match[0]);
    } catch {
      return null;
    }
  }
}

/**
 * Normalize plain or markdown AI text into clean safe <p>/<strong> HTML paragraphs.
 */
export function formatAiHtmlParagraphs(rawText) {
  if (!rawText || typeof rawText !== 'string') return '';
  const cleaned = rawText
    .replace(/^```(?:html)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  if (!cleaned) return '';

  // If already structured with <p> tags, strip dangerous tags/attributes and keep clean formatting
  if (/<p[\s>]/i.test(cleaned)) {
    return cleaned
      .replace(/<script[\s\S]*?<\/script>/gi, '')
      .replace(/\son\w+\s*=\s*["'][^"']*["']/gi, '')
      .trim();
  }

  const escaped = cleaned
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
  const withBold = escaped.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');

  return withBold
    .split(/\n{2,}/)
    .map((para) => para.replace(/\n+/g, ' ').trim())
    .filter(Boolean)
    .map((para) => `<p>${para}</p>`)
    .join('');
}
