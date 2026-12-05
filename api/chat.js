const PROVIDERS = {
  "gemini-enterprise": {
    url: "https://api.maxplus-ai.cc/gemini-enterprise/v1/responses",
    keyEnv: "GEMINI_ENTERPRISE_API_KEY",
    kind: "responses",
  },
  "claude-lite": {
    url: "https://api.maxplus-ai.cc/claude-lite/v1/chat/completions",
    keyEnv: "CLAUDE_LITE_API_KEY",
    kind: "chat-completions",
  },
};

function sameOrigin(req) {
  const origin = req.headers.origin;
  if (!origin) return true;
  try { return new URL(origin).host === req.headers.host; } catch { return false; }
}

function rateLimit(req) {
  const now = Date.now();
  const ip = String(req.headers["x-forwarded-for"] || req.socket?.remoteAddress || "unknown").split(",")[0].trim();
  globalThis.__chessChatLimits ||= new Map();
  const bucket = globalThis.__chessChatLimits.get(ip) || { count: 0, resetAt: now + 60_000 };
  if (now >= bucket.resetAt) {
    bucket.count = 0;
    bucket.resetAt = now + 60_000;
  }
  bucket.count += 1;
  globalThis.__chessChatLimits.set(ip, bucket);
  if (globalThis.__chessChatLimits.size > 2_000) {
    for (const [key, entry] of globalThis.__chessChatLimits) if (entry.resetAt <= now) globalThis.__chessChatLimits.delete(key);
  }
  return bucket.count <= 20;
}

function getText(providerId, json) {
  if (providerId === "claude-lite") {
    const content = json && json.choices && json.choices[0] && json.choices[0].message && json.choices[0].message.content;
    if (typeof content === "string") return content;
    if (Array.isArray(content)) return content.map(part => part && (part.text || part.content) || "").join("");
    return "";
  }
  if (json && typeof json.output_text === "string") return json.output_text;
  const output = json && Array.isArray(json.output) ? json.output : [];
  return output.flatMap(item => Array.isArray(item.content) ? item.content : []).map(part => part && (part.text || part.output_text) || "").join("");
}

module.exports = async function chat(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") return res.status(405).json({ error: "method_not_allowed" });
  if (!sameOrigin(req)) return res.status(403).json({ error: "forbidden_origin" });
  if (!rateLimit(req)) return res.status(429).json({ error: "rate_limited" });

  let body = req.body;
  if (typeof body === "string") {
    try { body = JSON.parse(body); } catch { body = null; }
  }
  if (!body || typeof body !== "object") return res.status(400).json({ error: "invalid_json" });
  const modelRef = String(body.model || "");
  const splitAt = modelRef.indexOf("::");
  if (splitAt < 1) return res.status(400).json({ error: "invalid_model", message: "เลือกโมเดลจากรายการที่ดึงมา" });
  const providerId = modelRef.slice(0, splitAt);
  const model = modelRef.slice(splitAt + 2).trim();
  const provider = PROVIDERS[providerId];
  if (!provider || !model || model.length > 200) return res.status(400).json({ error: "invalid_model" });
  const key = process.env[provider.keyEnv];
  if (!key) return res.status(503).json({ error: "provider_not_configured", provider: providerId });
  const system = typeof body.sys === "string" ? body.sys.slice(0, 8_000) : "";
  const user = typeof body.user === "string" ? body.user.slice(0, 24_000) : "";
  if (!user) return res.status(400).json({ error: "missing_prompt" });

  const upstreamBody = provider.kind === "responses"
    ? {
        model,
        input: [
          { role: "system", content: [{ type: "input_text", text: system }] },
          { role: "user", content: [{ type: "input_text", text: user }] },
        ],
        temperature: 0.2,
        max_output_tokens: 160,
      }
    : {
        model,
        temperature: 0.2,
        max_tokens: 160,
        messages: [
          { role: "system", content: system },
          { role: "user", content: user },
        ],
      };

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 22_000);
  try {
    const upstream = await fetch(provider.url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify(upstreamBody),
      signal: controller.signal,
    });
    if (!upstream.ok) {
      return res.status(upstream.status === 429 ? 429 : 502).json({
        error: "provider_request_failed",
        provider: providerId,
        upstreamStatus: upstream.status,
      });
    }
    const json = await upstream.json();
    const text = getText(providerId, json);
    if (!text) return res.status(502).json({ error: "empty_provider_response", provider: providerId });
    return res.status(200).json({ text, provider: providerId, model });
  } catch (error) {
    return res.status(502).json({
      error: error.name === "AbortError" ? "provider_timeout" : "provider_unreachable",
      provider: providerId,
    });
  } finally {
    clearTimeout(timer);
  }
};

module.exports.getText = getText;
