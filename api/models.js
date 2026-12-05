const PROVIDERS = [
  {
    id: "gemini-enterprise",
    label: "Gemini Enterprise",
    url: "https://api.maxplus-ai.cc/gemini-enterprise/v1/models",
    keyEnv: "GEMINI_ENTERPRISE_API_KEY",
  },
  {
    id: "claude-lite",
    label: "Claude Lite",
    url: "https://api.maxplus-ai.cc/claude-lite/v1/models",
    keyEnv: "CLAUDE_LITE_API_KEY",
  },
];

function sameOrigin(req) {
  const origin = req.headers.origin;
  if (!origin) return true;
  try { return new URL(origin).host === req.headers.host; } catch { return false; }
}

function rateLimit(req) {
  const now = Date.now();
  const ip = String(req.headers["x-forwarded-for"] || req.socket?.remoteAddress || "unknown").split(",")[0].trim();
  globalThis.__chessRateLimits ||= new Map();
  const bucket = globalThis.__chessRateLimits.get(ip) || { count: 0, resetAt: now + 60_000 };
  if (now >= bucket.resetAt) {
    bucket.count = 0;
    bucket.resetAt = now + 60_000;
  }
  bucket.count += 1;
  globalThis.__chessRateLimits.set(ip, bucket);
  if (globalThis.__chessRateLimits.size > 2_000) {
    for (const [key, entry] of globalThis.__chessRateLimits) if (entry.resetAt <= now) globalThis.__chessRateLimits.delete(key);
  }
  return bucket.count <= 30;
}

function extractModels(json) {
  const list = Array.isArray(json) ? json : (json.data || json.models || json.model_list || json.items || []);
  if (!Array.isArray(list)) return [];
  return list.map(item => {
    const id = typeof item === "string" ? item : item && (item.id || item.name || item.model);
    if (typeof id !== "string" || !id.trim()) return null;
    const normalized = id.trim().replace(/^models\//, "");
    return { id: normalized, displayName: (item && typeof item === "object" && (item.displayName || item.label)) || normalized };
  }).filter(Boolean);
}

module.exports = async function models(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "GET") return res.status(405).json({ error: "method_not_allowed" });
  if (!sameOrigin(req)) return res.status(403).json({ error: "forbidden_origin" });
  if (!rateLimit(req)) return res.status(429).json({ error: "rate_limited" });

  const results = await Promise.all(PROVIDERS.map(async provider => {
    const key = process.env[provider.keyEnv];
    if (!key) return { provider: provider.id, label: provider.label, status: "not_configured", models: [] };
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12_000);
    try {
      const response = await fetch(provider.url, {
        headers: { Authorization: `Bearer ${key}`, Accept: "application/json" },
        signal: controller.signal,
      });
      if (!response.ok) return { provider: provider.id, label: provider.label, status: "error", httpStatus: response.status, models: [] };
      const json = await response.json();
      const models = extractModels(json).map(model => ({
        id: `${provider.id}::${model.id}`,
        name: `${provider.label} · ${model.displayName}`,
        provider: provider.id,
      }));
      return { provider: provider.id, label: provider.label, status: models.length ? "ok" : "empty", models };
    } catch (error) {
      return { provider: provider.id, label: provider.label, status: error.name === "AbortError" ? "timeout" : "unreachable", models: [] };
    } finally {
      clearTimeout(timer);
    }
  }));

  const data = results.flatMap(result => result.models);
  if (!data.length && results.some(result => result.status === "error" || result.status === "timeout" || result.status === "unreachable")) {
    return res.status(502).json({ error: "providers_unavailable", providers: results.map(({ provider, status, httpStatus }) => ({ provider, status, httpStatus })) });
  }
  return res.status(200).json({ data, providers: results.map(({ provider, label, status, models }) => ({ provider, label, status, count: models.length })) });
};

module.exports.extractModels = extractModels;
