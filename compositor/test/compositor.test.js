import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadCatalog, parseCsv, parseReadingPathsCsv } from "../src/catalog.js";
import { defaultPaperSwitches, methodFor } from "../src/paper-methods.js";
import { makeDocuments, retrieveBm25, retrieveDense, retrieveHybrid } from "../src/retrieval.js";
import { createTinyLanguageModel } from "../src/tiny-lm.js";
import { runComposedWorkflow, validatePaperToggle } from "../src/workflow.js";

const REPOSITORY_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const catalog = await loadCatalog(REPOSITORY_ROOT);
const documents = makeDocuments(catalog.papers);
const model = createTinyLanguageModel(documents);
const paperToggles = defaultPaperSwitches(catalog.papers);

test("catalog parses all source datasets and validates every paper path", () => {
  assert.equal(catalog.papers.length, 51);
  assert.deepEqual(
    ["llm", "agent", "rag"].map((collection) => catalog.papers.filter((paper) => paper.collection === collection).length),
    [17, 17, 17]
  );
  assert.deepEqual(catalog.paths.map((pathItem) => pathItem.paperIds.length),
    [5, 10, 12, 5, 8, 12, 5, 8, 12]);
  assert.ok(catalog.papers.every((paper) => paper.title && paper.sourceUrl.startsWith("https://")));
});

test("CSV parser preserves escaped quotes and rejects an unclosed field", () => {
  assert.deepEqual(parseCsv('title,description\nA,"one, ""quoted"" field"\n'), [
    ["title", "description"],
    ["A", 'one, "quoted" field']
  ]);
  assert.throws(() => parseCsv('title,description\nA,"broken'), /unclosed quoted field/i);
});

test("corrected RAG source records identify the actual cited works", () => {
  const expected = new Map([
    ["2401.15884", "Corrective Retrieval Augmented Generation"],
    ["2404.16130", "From Local to Global: A Graph RAG Approach to Query-Focused Summarization"],
    ["2309.15217", "Ragas: Automated Evaluation of Retrieval Augmented Generation"],
    ["2304.09542", "Is ChatGPT Good at Search? Investigating Large Language Models as Re-Ranking Agents"],
    ["1908.10084", "Sentence-BERT: Sentence Embeddings using Siamese BERT-Networks"]
  ]);
  for (const [arxivId, title] of expected) {
    const paper = catalog.papers.find((item) => item.collection === "rag" && item.arxivId === arxivId);
    assert.ok(paper, `missing arXiv ${arxivId}`);
    assert.equal(paper.title, title);
    assert.equal(paper.sourceUrl, `https://arxiv.org/abs/${arxivId}`);
  }
});

test("paper mapping explicitly distinguishes implemented, partial, analogy, and reference-only", () => {
  const rag = catalog.papers.find((paper) => paper.id === "rag:2005.11401");
  const crag = catalog.papers.find((paper) => paper.id === "rag:2401.15884");
  const realm = catalog.papers.find((paper) => paper.id === "rag:2002.08909");
  assert.equal(methodFor(rag).mode, "partial");
  assert.equal(methodFor(crag).mode, "partial");
  assert.equal(methodFor(realm).mode, "reference-only");
  assert.match(methodFor(realm).behavior, /pretraining/i);
});

test("tiny language model updates finite weights and loss during real SGD", () => {
  const snapshotBefore = model.snapshot();
  const reports = [model.trainEpoch(), model.trainEpoch(), model.trainEpoch()];
  const result = reports[reports.length - 1];
  const snapshotAfter = model.snapshot();
  assert.equal(result.epoch, 3);
  assert.ok(result.pairs > 0);
  assert.ok(reports.every((report) => Number.isFinite(report.loss) && report.loss > 0));
  assert.ok(reports[1].loss < reports[0].loss && reports[2].loss < reports[1].loss);
  assert.notDeepEqual(snapshotAfter.rows, snapshotBefore.rows);
  assert.equal(snapshotAfter.updates, result.pairs * 3);
  assert.throws(() => model.trainEpoch(0), /learning rate/i);
});

test("local retrievers rank related records and reject invalid limits", () => {
  const query = "corrective retrieval weak evidence";
  assert.ok(retrieveBm25(query, documents)[0].document.title.includes("Corrective Retrieval"));
  assert.ok(retrieveDense(query, documents, model).length > 0);
  assert.ok(retrieveHybrid(query, documents, model).length > 0);
  assert.deepEqual(retrieveBm25("the and of", documents), []);
  assert.throws(() => retrieveBm25(query, documents, 0), /retrieval limit/i);
});

test("composed pipeline cites source passages and emits ordered node traces", () => {
  const result = runComposedWorkflow({
    query: "How does corrective RAG recover from weak retrieval?",
    papers: catalog.papers,
    documents,
    languageModel: model,
    modules: { llm: true, agent: true, rag: true },
    paperToggles
  });
  assert.equal(result.status, "complete");
  assert.match(result.answer, /\[\d+\]/);
  assert.ok(result.evidence.some((hit) => hit.title.includes("Corrective Retrieval")));
  assert.deepEqual(result.trace.slice(0, 3).map((item) => item.node), ["input", "agent", "rag"]);
  assert.ok(result.trace.some((item) => item.node === "grader"));
  assert.ok(result.trace.some((item) => item.node === "evaluator"));
  assert.ok(result.metrics.citationCoverage > 0);
});

test("dense retrieval trace distinguishes initialized weights from trained weights", () => {
  const testModel = createTinyLanguageModel(documents);
  const input = {
    query: "How does corrective RAG recover from weak retrieval?",
    papers: catalog.papers,
    documents,
    languageModel: testModel,
    modules: { llm: true, agent: true, rag: true },
    paperToggles
  };
  const initial = runComposedWorkflow(input);
  assert.match(initial.trace.find((item) => item.node === "retriever").title, /initialized toy-vector/i);
  testModel.trainEpoch();
  const trained = runComposedWorkflow(input);
  assert.match(trained.trace.find((item) => item.node === "retriever").title, /trained toy-vector/i);
});

test("disabling canonical RAG paper causes an explicit abstention", () => {
  const result = runComposedWorkflow({
    query: "What is retrieval augmented generation?",
    papers: catalog.papers,
    documents,
    languageModel: model,
    modules: { llm: true, agent: true, rag: true },
    paperToggles: { ...paperToggles, "rag:2005.11401": false }
  });
  assert.equal(result.status, "abstained");
  assert.match(result.answer, /cannot provide a source-grounded answer/i);
  assert.ok(result.trace.some((item) => item.status === "error" && /RAG architecture paper disabled/.test(item.title)));
});

test("CRAG rejects unrelated dense hits while its ablation shows the failure", () => {
  const query = "retrieval flarpy zorbax zxqv blergh";
  const switches = { ...paperToggles, "rag:2212.10496": false };
  const input = {
    query,
    papers: catalog.papers,
    documents,
    languageModel: model,
    modules: { llm: true, agent: true, rag: true },
    paperToggles: switches
  };
  const repaired = runComposedWorkflow(input);
  const ablated = runComposedWorkflow({
    ...input,
    paperToggles: { ...switches, "rag:2401.15884": false }
  });
  assert.equal(repaired.status, "abstained");
  assert.ok(repaired.trace.some((item) => item.node === "corrector" && item.status === "warning"));
  assert.equal(ablated.status, "complete");
});

test("turning on a reference-only paper reports its missing method without silent behavior", () => {
  const paper = catalog.papers.find((item) => item.id === "rag:2002.08909");
  const result = validatePaperToggle(paper.id, catalog.papers, true);
  assert.equal(result.changedCapability, false);
  assert.equal(result.mode, "reference-only");
  assert.match(result.behavior, /pretraining/i);
});

test("empty prompts and invalid paper identifiers fail explicitly", () => {
  assert.throws(() => runComposedWorkflow({
    query: "  ", papers: catalog.papers, documents, languageModel: model
  }), /enter a question/i);
  assert.throws(() => validatePaperToggle("rag:not-a-paper", catalog.papers, false), /unknown paper/i);
});

test("reading-path CSV parser refuses unknown paper titles", () => {
  assert.throws(() => parseReadingPathsCsv(
    "Step,Absolute beginner,Builder path,Researcher path\n,Intro,Intro,Intro\n1,Unknown paper,,\n",
    catalog.papers.filter((paper) => paper.collection === "rag")
  ), /unknown title/i);
});
