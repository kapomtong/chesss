const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const modelsHandler = require("../api/models.js");
const chatHandler = require("../api/chat.js");
const appHtml = fs.readFileSync(require("node:path").join(__dirname, "..", "index.html"), "utf8");

function responseStub() {
  return {
    code: 200,
    headers: {},
    setHeader(name, value) { this.headers[name] = value; return this; },
    status(code) { this.code = code; return this; },
    json(value) { this.body = value; return this; },
  };
}

const envKeys = ["GEMINI_ENTERPRISE_API_KEY", "CLAUDE_LITE_API_KEY"];
function saveEnv() { return Object.fromEntries(envKeys.map(key => [key, process.env[key]])); }
function restoreEnv(saved) {
  for (const key of envKeys) {
    if (saved[key] === undefined) delete process.env[key];
    else process.env[key] = saved[key];
  }
}

const models = [
  { id: "alpha" },
  { id: "models/beta" },
];

test("model list parser accepts common provider shapes", () => {
  assert.deepEqual(modelsHandler.extractModels({ data: models }).map(model => model.id), ["alpha", "beta"]);
  assert.deepEqual(modelsHandler.extractModels({ models: ["gamma"] }).map(model => model.id), ["gamma"]);
});

test("model catalog aggregates Gemini and Claude and tags model ids", async () => {
  const saved = saveEnv();
  const oldFetch = global.fetch;
  process.env.GEMINI_ENTERPRISE_API_KEY = "test-gemini-secret";
  process.env.CLAUDE_LITE_API_KEY = "test-claude-secret";
  global.fetch = async url => ({ ok: true, json: async () => ({ data: [{ id: url.includes("gemini") ? "gem-model" : "claude-model" }] }) });
  try {
    const res = responseStub();
    await modelsHandler({ method: "GET", headers: { host: "chess.test" } }, res);
    assert.equal(res.code, 200);
    assert.deepEqual(res.body.data.map(item => item.id).sort(), ["claude-lite::claude-model", "gemini-enterprise::gem-model"]);
    assert.equal(JSON.stringify(res.body).includes("test-claude-secret"), false);
  } finally {
    global.fetch = oldFetch;
    restoreEnv(saved);
  }
});

test("chat proxy uses correct provider endpoint and returns parsed text", async () => {
  const saved = saveEnv();
  const oldFetch = global.fetch;
  process.env.CLAUDE_LITE_API_KEY = "test-claude-secret";
  let requestedUrl = "";
  let requestedBody;
  let requestedHeaders;
  global.fetch = async (url, options) => {
    requestedUrl = url;
    requestedBody = JSON.parse(options.body);
    requestedHeaders = options.headers;
    return { ok: true, json: async () => ({ choices: [{ message: { content: "e4" } }] }) };
  };
  try {
    const res = responseStub();
    await chatHandler({
      method: "POST",
      headers: { host: "chess.test" },
      body: { model: "claude-lite::claude-test", sys: "system", user: "prompt" },
    }, res);
    assert.equal(res.code, 200);
    assert.equal(res.body.text, "e4");
    assert.equal(requestedUrl, "https://api.maxplus-ai.cc/claude-lite/v1/chat/completions");
    assert.equal(requestedBody.model, "claude-test");
    assert.equal(requestedHeaders.Authorization, "Bearer test-claude-secret");
    assert.equal(JSON.stringify(res.body).includes("test-claude-secret"), false);
  } finally {
    global.fetch = oldFetch;
    restoreEnv(saved);
  }
});

test("Gemini Responses proxy sends the Responses API payload", async () => {
  const saved = saveEnv();
  const oldFetch = global.fetch;
  process.env.GEMINI_ENTERPRISE_API_KEY = "test-gemini-secret";
  let requestedUrl = "";
  let requestedBody;
  global.fetch = async (url, options) => {
    requestedUrl = url;
    requestedBody = JSON.parse(options.body);
    return { ok: true, json: async () => ({ output_text: "Nf3" }) };
  };
  try {
    const res = responseStub();
    await chatHandler({
      method: "POST",
      headers: { host: "chess.test" },
      body: { model: "gemini-enterprise::gem-test", sys: "system", user: "prompt" },
    }, res);
    assert.equal(res.code, 200);
    assert.equal(res.body.text, "Nf3");
    assert.equal(requestedUrl, "https://api.maxplus-ai.cc/gemini-enterprise/v1/responses");
    assert.equal(requestedBody.model, "gem-test");
    assert.equal(requestedBody.input[1].content[0].text, "prompt");
  } finally {
    global.fetch = oldFetch;
    restoreEnv(saved);
  }
});

test("same-origin guard rejects calls from unrelated sites", async () => {
  const saved = saveEnv();
  process.env.CLAUDE_LITE_API_KEY = "test-claude-secret";
  try {
    const res = responseStub();
    await modelsHandler({ method: "GET", headers: { host: "chess.test", origin: "https://unrelated.test" } }, res);
    assert.equal(res.code, 403);
    assert.equal(res.body.error, "forbidden_origin");
  } finally {
    restoreEnv(saved);
  }
});

test("chess.js bundle exposes game constructor and legal moves", () => {
  const oldWindow = global.window;
  global.window = global;
  try {
    require("../vendor/chess.js");
    const game = new global.Chess();
    assert.equal(game.moves().length, 20);
    assert.equal(typeof game.in_checkmate, "function");
  } finally {
    if (oldWindow === undefined) delete global.window;
    else global.window = oldWindow;
  }
});

test("automatic Lichess engine play accepts BOT accounts and rejects ordinary player accounts", () => {
  const definition = appHtml.match(/function isBotAccount\(account\)\{[\s\S]*?\n\}/);
  assert.ok(definition, "isBotAccount guard exists in the app");
  const isBotAccount = vm.runInNewContext(`${definition[0]}\nisBotAccount;`);
  assert.equal(isBotAccount({ id: "engine-bot", title: "BOT" }), true);
  assert.equal(isBotAccount({ id: "regular-player", title: "GM" }), false);
  assert.equal(isBotAccount({ id: "regular-player" }), false);
  assert.match(appHtml, /requireBotAccount\(account, "บัญชีที่ใช้เดินอัตโนมัติ"\)/);
  assert.match(appHtml, /requireBotAccount\(white, "บัญชีฝ่ายขาว"\)/);
  assert.match(appHtml, /requireBotAccount\(black, "บัญชีฝ่ายดำ"\)/);
});

test("automatic Lichess play streams and submits moves through the Bot API", () => {
  assert.match(appHtml, /\/api\/bot\/game\/stream\/\$\{S\.gameId\}/);
  assert.match(appHtml, /\/api\/bot\/game\/\$\{S\.gameId\}\/move\/\$\{uci\}/);
  assert.match(appHtml, /\/api\/bot\/game\/\$\{S\.gameId\}\/\$\{kind\}/);
  assert.match(appHtml, /bot:play/);
  assert.doesNotMatch(appHtml, /\/api\/board\/game\//);
});
