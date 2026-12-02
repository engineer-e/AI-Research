import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadCatalog } from "./src/catalog.js";
import { defaultPaperSwitches, methodFor } from "./src/paper-methods.js";
import { makeDocuments } from "./src/retrieval.js";
import { createTinyLanguageModel } from "./src/tiny-lm.js";
import { runComposedWorkflow, validatePaperToggle } from "./src/workflow.js";

const APP_DIR = path.dirname(fileURLToPath(import.meta.url));
const REPOSITORY_ROOT = path.resolve(APP_DIR, "..");
const PUBLIC_DIR = path.join(APP_DIR, "public");
const HOST = process.env.HOST || "127.0.0.1";
const PORT = Number(process.env.PORT || 4173);
const MAX_BODY_BYTES = 64 * 1024;
const catalog = await loadCatalog(REPOSITORY_ROOT);
const documents = makeDocuments(catalog.papers);
const languageModel = createTinyLanguageModel(documents);
const initialPaperSwitches = defaultPaperSwitches(catalog.papers);

function sendJson(response, status, value) {
  response.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
    "x-content-type-options": "nosniff"
  });
  response.end(JSON.stringify(value));
}

async function readJson(request) {
  const chunks = [];
  let bytes = 0;
  for await (const chunk of request) {
    bytes += chunk.length;
    if (bytes > MAX_BODY_BYTES) throw new RangeError("Request body exceeds 64 KiB.");
    chunks.push(chunk);
  }
  const text = Buffer.concat(chunks).toString("utf8");
  if (!text) return {};
  try {
    return JSON.parse(text);
  } catch {
    throw new SyntaxError("Request body must be valid JSON.");
  }
}

function workflowInput(body) {
  if (body === null || typeof body !== "object" || Array.isArray(body)) {
    throw new TypeError("Request JSON must be an object.");
  }
  const modules = body.modules === undefined ? { llm: true, agent: true, rag: true } : body.modules;
  if (modules === null || typeof modules !== "object" || Array.isArray(modules)) {
    throw new TypeError("Module switches must be a JSON object.");
  }
  for (const key of ["llm", "agent", "rag"]) {
    if (modules[key] !== undefined && typeof modules[key] !== "boolean") {
      throw new TypeError(`Module switch "${key}" must be a boolean.`);
    }
  }
  const paperToggles = body.paperToggles === undefined ? initialPaperSwitches : body.paperToggles;
  if (paperToggles === null || typeof paperToggles !== "object" || Array.isArray(paperToggles)) {
    throw new TypeError("Paper switches must be a JSON object.");
  }
  for (const [paperId, enabled] of Object.entries(paperToggles)) {
    if (typeof enabled !== "boolean") throw new TypeError(`Paper switch "${paperId}" must be a boolean.`);
    validatePaperToggle(paperId, catalog.papers, enabled);
  }
  return {
    query: body.query,
    papers: catalog.papers,
    documents,
    languageModel,
    modules,
    paperToggles
  };
}

async function serveStatic(request, response, pathname) {
  const decoded = decodeURIComponent(pathname);
  const requestPath = decoded === "/" ? "/index.html" : decoded;
  const filePath = path.resolve(PUBLIC_DIR, `.${requestPath}`);
  if (!filePath.startsWith(`${PUBLIC_DIR}${path.sep}`)) {
    sendJson(response, 403, { error: "Path is outside the public directory." });
    return;
  }
  try {
    const info = await stat(filePath);
    if (!info.isFile()) throw new Error("Not a file");
    const body = await readFile(filePath);
    const extension = path.extname(filePath).toLowerCase();
    const types = {
      ".html": "text/html; charset=utf-8",
      ".js": "text/javascript; charset=utf-8",
      ".css": "text/css; charset=utf-8",
      ".svg": "image/svg+xml",
      ".png": "image/png"
    };
    response.writeHead(200, {
      "content-type": types[extension] || "application/octet-stream",
      "x-content-type-options": "nosniff",
      "cache-control": "no-cache"
    });
    response.end(body);
  } catch (error) {
    if (error.code === "ENOENT" || error.message === "Not a file") {
      sendJson(response, 404, { error: "Requested app asset was not found." });
      return;
    }
    throw error;
  }
}

const server = createServer(async (request, response) => {
  try {
    const url = new URL(request.url, `http://${request.headers.host || HOST}`);
    if (request.method === "GET" && url.pathname === "/api/health") {
      sendJson(response, 200, { ok: true, catalogSize: catalog.papers.length });
      return;
    }
    if (request.method === "GET" && url.pathname === "/api/catalog") {
      sendJson(response, 200, {
        papers: catalog.papers.map((paper) => ({ ...paper, method: methodFor(paper) })),
        paths: catalog.paths,
        corpusDocuments: documents.length,
        collections: ["llm", "agent", "rag"]
      });
      return;
    }
    if (request.method === "GET" && url.pathname === "/api/model") {
      sendJson(response, 200, languageModel.snapshot());
      return;
    }
    if (request.method === "POST" && url.pathname === "/api/model/predict") {
      const body = await readJson(request);
      if (typeof body.text !== "string" || body.text.length > 500) {
        throw new TypeError("Prediction text must be a string of at most 500 characters.");
      }
      sendJson(response, 200, languageModel.predictNext(body.text));
      return;
    }
    if (request.method === "POST" && url.pathname === "/api/model/train") {
      const body = await readJson(request);
      const epochs = body.epochs ?? 1;
      if (!Number.isInteger(epochs) || epochs < 1 || epochs > 5) {
        throw new RangeError("Training epochs must be an integer from 1 through 5.");
      }
      const reports = [];
      for (let epoch = 0; epoch < epochs; epoch += 1) reports.push(languageModel.trainEpoch());
      sendJson(response, 200, { reports, model: languageModel.snapshot() });
      return;
    }
    if (request.method === "POST" && url.pathname === "/api/run") {
      const body = await readJson(request);
      sendJson(response, 200, runComposedWorkflow(workflowInput(body)));
      return;
    }
    if (request.method === "POST" && url.pathname === "/api/compare") {
      const body = await readJson(request);
      const input = workflowInput(body);
      const paperId = body.paperId;
      validatePaperToggle(paperId, catalog.papers, true);
      const on = { ...input.paperToggles, [paperId]: true };
      const off = { ...input.paperToggles, [paperId]: false };
      const before = runComposedWorkflow({ ...input, paperToggles: on });
      const after = runComposedWorkflow({ ...input, paperToggles: off });
      const method = methodFor(catalog.papers.find((paper) => paper.id === paperId));
      sendJson(response, 200, {
        paperId,
        mode: method.mode,
        behavior: method.behavior,
        withPaper: before,
        withoutPaper: after,
        delta: {
          queryCoverage: Number((before.metrics.queryCoverage - after.metrics.queryCoverage).toFixed(3)),
          citationCoverage: Number((before.metrics.citationCoverage - after.metrics.citationCoverage).toFixed(3)),
          evidenceCount: before.metrics.evidenceCount - after.metrics.evidenceCount,
          answerChanged: before.answer !== after.answer,
          pipelineStatusChanged: before.status !== after.status
        }
      });
      return;
    }
    if (request.method !== "GET") {
      sendJson(response, 405, { error: "Only GET and the documented local POST routes are supported." });
      return;
    }
    await serveStatic(request, response, url.pathname);
  } catch (error) {
    const status = error instanceof RangeError || error instanceof TypeError || error instanceof SyntaxError ? 400 : 500;
    sendJson(response, status, { error: error.message || "Unexpected local server error." });
  }
});

server.listen(PORT, HOST, () => {
  console.log(`AI Research Node Compositor listening at http://${HOST}:${PORT}`);
  console.log(`Loaded ${catalog.papers.length} paper records and ${catalog.paths.length} reading paths.`);
});

for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => server.close(() => process.exit(0)));
}
