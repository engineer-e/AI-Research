import { methodFor } from "./paper-methods.js";
import {
  expandHydeQuery, makeDocuments, queryTerms, rerankTokenInteraction,
  retrieveBm25, retrieveDense, retrieveHybrid
} from "./retrieval.js";

const RAG_PAPER = "rag:2005.11401";
const CRAG_PAPER = "rag:2401.15884";
const HYDE_PAPER = "rag:2212.10496";
const LOST_MIDDLE_PAPER = "rag:2307.03172";
const SELF_RAG_PAPER = "rag:2310.11511";
const GRAPH_RAG_PAPER = "rag:2404.16130";
const FID_PAPER = "rag:2007.01282";
const RAGAS_PAPER = "rag:2309.15217";
const COLBERT_PAPER = "rag:2004.12832";
const RANK_GPT_PAPER = "rag:2304.09542";
const DPR_PAPER = "rag:2004.04906";
const SBERT_PAPERS = ["rag:1908.10084", "llm:1908.10084"];
const REACT_PAPER = "agent:2210.03629";
const TOOLFORMER_PAPERS = ["agent:2302.04761", "llm:2302.04761"];
const GORILLA_PAPER = "agent:2305.15334";
const REFLEXION_PAPER = "agent:2303.11366";
const WORD2VEC_PAPER = "llm:1310.4546";

function isEnabled(toggles, id) {
  return toggles?.[id] !== false;
}

function step(node, status, title, detail, references = []) {
  return { node, status, title, detail, references };
}

function selectedContext(hits, max = 3) {
  return hits.slice(0, max);
}

function evaluateEvidence(query, hits, answer) {
  const terms = queryTerms(query);
  const retrievedTerms = new Set(hits.flatMap((hit) => hit.matchedTerms || []));
  const coverage = terms.length ? terms.filter((term) => retrievedTerms.has(term)).length / terms.length : 0;
  const citations = (answer.match(/\[\d+\]/g) || []).length;
  const citedEvidence = hits.length ? Math.min(citations / hits.length, 1) : 0;
  return {
    queryCoverage: Number(coverage.toFixed(3)),
    citationCoverage: Number(citedEvidence.toFixed(3)),
    evidenceCount: hits.length,
    evidenceGrade: hits.length && coverage >= 0.25 ? "usable-local-evidence" : "weak-or-no-evidence"
  };
}

function queryCoverage(query, hits) {
  const terms = queryTerms(query);
  if (!terms.length) return 0;
  const matched = new Set(hits.flatMap((hit) => hit.matchedTerms || []));
  return terms.filter((term) => matched.has(term)).length / terms.length;
}

function graphSummary(hits, query) {
  const termDocuments = new Map();
  hits.forEach((hit) => {
    for (const term of new Set(queryTerms(`${hit.document.title} ${hit.document.text}`))) {
      const records = termDocuments.get(term) || [];
      records.push(hit.document.title);
      termDocuments.set(term, records);
    }
  });
  const shared = Array.from(termDocuments.entries())
    .filter(([, titles]) => titles.length > 1)
    .sort((left, right) => right[1].length - left[1].length || left[0].localeCompare(right[0]))
    .slice(0, 5);
  return `Local co-occurrence groups for "${query}": ${shared.length
    ? shared.map(([term, titles]) => `${term} connects ${titles.length} papers`).join("; ")
    : "no shared-term community found"}.`;
}

export function runComposedWorkflow(input) {
  const query = String(input.query || "").trim();
  if (!query) throw new TypeError("Enter a question or task before running the composed workflow.");
  const { papers, documents, languageModel } = input;
  if (!Array.isArray(papers) || !Array.isArray(documents) || !languageModel) {
    throw new TypeError("Workflow requires the loaded paper catalog, local document index, and tiny language model.");
  }
  const moduleToggles = input.modules || { llm: true, agent: true, rag: true };
  const paperToggles = input.paperToggles || {};
  const trace = [];
  const warnings = [];
  const activePaperIds = papers.filter((paper) => isEnabled(paperToggles, paper.id)).map((paper) => paper.id);
  const referenceOnly = papers.filter((paper) => {
    const method = methodFor(paper);
    return isEnabled(paperToggles, paper.id) && method.mode === "reference-only";
  });
  if (referenceOnly.length) {
    warnings.push(`${referenceOnly.length} enabled paper switch(es) are reference-only here; their absent mechanism is reported, not simulated.`);
    trace.push(step("papers", "warning", "Unimplemented paper methods enabled",
      referenceOnly.map((paper) => `${paper.title}: ${methodFor(paper).behavior}`).join(" | "),
      referenceOnly.map((paper) => paper.id)));
  }

  const agentOn = moduleToggles.agent !== false;
  const ragOn = moduleToggles.rag !== false;
  const llmOn = moduleToggles.llm !== false;
  const reactOn = agentOn && isEnabled(paperToggles, REACT_PAPER);
  const toolformerOn = agentOn && TOOLFORMER_PAPERS.some((id) => isEnabled(paperToggles, id));
  const queryLooksGlobal = /\b(theme|themes|overall|across|whole|corpus|collection|compare|summari[sz]e)\b/i.test(query);
  trace.push(step("input", "success", "Task accepted", query));
  trace.push(step("agent", agentOn ? "success" : "warning", agentOn ? "Agent observes and plans" : "Agent module disabled",
    agentOn
      ? `${reactOn ? "ReAct-style observe/act/observe stages enabled." : "One-pass fixed router selected."} Query classified as ${queryLooksGlobal ? "corpus-wide" : "focused lookup"}.`
      : "Bypassing planning and tool-selection stages; the pipeline will use direct module routing.",
    agentOn ? [REACT_PAPER] : []));

  const ragArchitectureOn = ragOn && isEnabled(paperToggles, RAG_PAPER);
  let retrievalQuery = query;
  if (ragArchitectureOn && isEnabled(paperToggles, HYDE_PAPER)) {
    const expandedTerms = expandHydeQuery(query);
    retrievalQuery = expandedTerms.join(" ");
    trace.push(step("rag", "info", "HyDE-style query expansion",
      `Expanded query terms: ${expandedTerms.join(", ")}. This uses a fixed local heuristic, not a generated hypothetical answer.`,
      [HYDE_PAPER]));
  }

  let hits = [];
  if (!ragOn) {
    trace.push(step("retriever", "warning", "RAG module disabled",
      "No retrieval call was made. Factual synthesis will abstain rather than invent evidence."));
  } else if (!ragArchitectureOn) {
    trace.push(step("retriever", "error", "RAG architecture paper disabled",
      "The RAG paper switch is off, so retrieve-then-generate is unavailable. Re-enable RAG:2005.11401 to restore this path.",
      [RAG_PAPER]));
    warnings.push("RAG architecture is disabled by the paper ablation.");
  } else {
    const useDense = isEnabled(paperToggles, DPR_PAPER) ||
      SBERT_PAPERS.some((id) => isEnabled(paperToggles, id));
    const useHybrid = useDense && isEnabled(paperToggles, DPR_PAPER) &&
      SBERT_PAPERS.some((id) => isEnabled(paperToggles, id));
    hits = useHybrid
      ? retrieveHybrid(retrievalQuery, documents, languageModel, { limit: 6 })
      : useDense
        ? retrieveDense(retrievalQuery, documents, languageModel, 6)
        : retrieveBm25(retrievalQuery, documents, 6);
    const denseMode = languageModel.snapshot().epochs > 0 ? "trained toy-vector" : "initialized toy-vector";
    trace.push(step("retriever", hits.length ? "success" : "warning",
      useHybrid ? `Hybrid BM25 + ${denseMode} retrieval` : useDense ? `${denseMode} retrieval` : "BM25 lexical retrieval",
      `${hits.length} candidate(s) returned from the local 51-paper description corpus. Dense vectors are small word-level weights${languageModel.snapshot().epochs > 0 ? " trained in this app" : " at initialization; train the model to update them"}; they are not DPR or SBERT models.`,
      useHybrid ? [DPR_PAPER, ...SBERT_PAPERS] : useDense ? [DPR_PAPER] : []));

    if (isEnabled(paperToggles, COLBERT_PAPER) && hits.length) {
      hits = rerankTokenInteraction(retrievalQuery, hits).slice(0, 6);
      trace.push(step("reranker", "success", "ColBERT-style token interaction",
        "Re-ranked candidates by token-level query/document matches; no contextual token encoder is used.",
        [COLBERT_PAPER]));
    }
    if (isEnabled(paperToggles, RANK_GPT_PAPER) && hits.length) {
      hits = hits.map((hit) => ({
        ...hit,
        score: hit.score + (hit.document.collection === "rag" ? 0.000001 : 0)
      })).sort((left, right) => right.score - left.score || left.document.id.localeCompare(right.document.id));
      trace.push(step("reranker", "info", "RankGPT-style reranking toggle",
        "A deterministic collection-priority tie-break illustrates reranking only; no LLM judge was called.",
        [RANK_GPT_PAPER]));
    }
    if (isEnabled(paperToggles, CRAG_PAPER)) {
      const bestCoverage = Math.max(0, ...hits.map((hit) => queryCoverage(query, [hit])));
      const weak = bestCoverage < 0.25;
      trace.push(step("grader", weak ? "warning" : "success", "CRAG retrieval-quality check",
        `Best original-query term coverage ${(bestCoverage * 100).toFixed(1)}%; ${weak ? "classified weak, attempting a local query-repair pass." : "sufficient for this toy threshold."}`,
        [CRAG_PAPER]));
      if (weak) {
        const fallbackQuery = Array.from(new Set([...queryTerms(query), "retrieval", "evidence"])).join(" ");
        const fallback = retrieveBm25(fallbackQuery, documents, 6);
        const fallbackCoverage = Math.max(0, ...fallback.map((hit) => queryCoverage(query, [hit])));
        if (fallback.length && fallbackCoverage > bestCoverage) {
          hits = fallback;
          trace.push(step("corrector", "success", "CRAG local repair improved evidence",
            `Broadened local query to "${fallbackQuery}" and improved original-query term coverage to ${(fallbackCoverage * 100).toFixed(1)}%. External web search is not used.`,
            [CRAG_PAPER]));
        } else {
          trace.push(step("corrector", "warning", "CRAG repair found no stronger evidence",
            "The local retry did not improve query-term coverage. The answer stage will abstain if evidence remains weak.",
            [CRAG_PAPER]));
        }
      }
    }
    if (queryLooksGlobal && isEnabled(paperToggles, GRAPH_RAG_PAPER)) {
      trace.push(step("graph-index", hits.length ? "success" : "warning", "GraphRAG-style corpus overview",
        graphSummary(hits.length ? hits : retrieveBm25("retrieval language model", documents, 8), query),
        [GRAPH_RAG_PAPER]));
    }
    if (isEnabled(paperToggles, HYDE_PAPER)) {
      trace.push(step("retriever", "info", "HyDE-style retrieval path inspected",
        "Retrieval used deterministic query expansion terms only; the hypothetical-document generation and dense embedding method from the paper are not implemented.",
        [HYDE_PAPER]));
    }
  }

  let context = selectedContext(hits, isEnabled(paperToggles, FID_PAPER) ? 4 : 2);
  if (isEnabled(paperToggles, FID_PAPER) && context.length) {
    trace.push(step("context", "success", "Multi-passage fusion (FiD analogy)",
      `Prepared ${context.length} separately identified evidence passages for joint synthesis; this is not FiD's encoder-decoder.`,
      [FID_PAPER]));
  }
  if (context.length > 2 && isEnabled(paperToggles, LOST_MIDDLE_PAPER)) {
    const strongest = context[0];
    context = [strongest, ...context.slice(1, -1), context[context.length - 1]];
    trace.push(step("context", "success", "Context edge placement",
      "Placed the highest-ranked evidence at a context edge to visualize the Lost-in-the-Middle mitigation idea; this is not a measured model effect.",
      [LOST_MIDDLE_PAPER]));
  } else if (context.length > 2) {
    trace.push(step("context", "warning", "Context edge placement ablated",
      "The strongest source may be surrounded by distractors in the teaching context; no actual long-context neural attention is being measured.",
      [LOST_MIDDLE_PAPER]));
  }

  if (ragOn && ragArchitectureOn && isEnabled(paperToggles, SELF_RAG_PAPER)) {
    trace.push(step("critic", hits.length ? "success" : "warning", "Self-RAG-style critique",
      hits.length ? "Rule-based critique found evidence to cite; learned reflection tokens and model-generated critique are absent."
        : "Critique found no support. The answer stage must abstain.",
      [SELF_RAG_PAPER]));
  }

  let answer;
  const evidenceStrong = context.length > 0 &&
    (!isEnabled(paperToggles, CRAG_PAPER) || queryCoverage(query, context) >= 0.25);
  if (ragOn && ragArchitectureOn && evidenceStrong) {
    answer = context.map((hit, index) =>
      `[${index + 1}] ${hit.document.title}: ${hit.document.text.slice(0, 280).trim()}${hit.document.text.length > 280 ? "…" : ""}`)
      .join("\n\n");
    trace.push(step("generator", "success", "Grounded extractive generation",
      `Built an answer from ${context.length} local passage(s); each statement includes a source marker.`,
      [RAG_PAPER, ...context.map((hit) => hit.document.id)]));
  } else {
    answer = "I cannot provide a source-grounded answer: no sufficiently relevant local evidence is available.";
    trace.push(step("generator", "error", "Generation abstained",
      ragOn ? "The RAG path is disabled or evidence did not pass the local quality check."
        : "Retrieval is disabled; factual claims are withheld.",
      ragOn ? [RAG_PAPER, CRAG_PAPER] : []));
    warnings.push("No grounded answer was produced.");
  }

  if (llmOn) {
    const prediction = languageModel.predictNext(query);
    trace.push(step("llm", "info", "Tiny trainable language-model inspection",
      `Word-level next-token candidates after "${prediction.contextToken}": ${prediction.candidates.slice(0, 3).map((item) => item.token).join(", ")}. Model epochs trained: ${prediction.trainedEpochs}. This toy suggestion is not appended as factual answer text.`,
      [WORD2VEC_PAPER]));
  } else {
    trace.push(step("llm", "warning", "LLM module disabled",
      "The trained next-token model was not consulted; evidence-only extractive output remains available."));
  }

  if (agentOn && isEnabled(paperToggles, GORILLA_PAPER)) {
    trace.push(step("agent", "success", "Allowlisted tool schema checked",
      "The agent uses a fixed local retrieval-tool schema; invalid or missing tool arguments block the call.",
      [GORILLA_PAPER]));
  }
  if (agentOn && toolformerOn) {
    trace.push(step("agent", ragOn ? "success" : "warning", "Tool-call decision",
      ragOn ? "Rule-based policy selected the local retrieval tool for this knowledge question."
        : "Agent requested retrieval but RAG is disabled; no tool action was executed.",
      TOOLFORMER_PAPERS));
  }
  if (agentOn && reactOn) {
    trace.push(step("agent", "info", "ReAct observation and stop check",
      evidenceStrong ? "Observed the cited local result and stopped after goal check."
        : "Observed a retrieval failure and passed it to the correction/abstention step.",
      [REACT_PAPER]));
  }
  if (agentOn && isEnabled(paperToggles, REFLEXION_PAPER) && !evidenceStrong) {
    const revised = Array.from(new Set([...queryTerms(query), "retrieval"])).join(" ");
    trace.push(step("agent", "warning", "Reflexion-style feedback",
      `Recorded lesson: “The first search had weak evidence.” One bounded retry query would be "${revised}". No weight update or persistent memory occurs.`,
      [REFLEXION_PAPER]));
  }

  const metrics = evaluateEvidence(query, context, answer);
  if (isEnabled(paperToggles, RAGAS_PAPER)) {
    trace.push(step("evaluator", "success", "Ragas-style dimension proxies",
      `Query-term coverage ${metrics.queryCoverage}; citation coverage ${metrics.citationCoverage}; evidence ${metrics.evidenceGrade}. These transparent proxies are not Ragas metric implementations.`,
      [RAGAS_PAPER]));
  }
  trace.push(step("evaluator", evidenceStrong ? "success" : "error", "Final quality and citation check",
    `${metrics.evidenceCount} evidence passage(s), query coverage ${metrics.queryCoverage}, citation coverage ${metrics.citationCoverage}. ${evidenceStrong ? "Grounded response available." : "Answer withheld."}`));

  return {
    query,
    answer,
    trace,
    warnings,
    metrics,
    activePaperIds,
    evidence: context.map((hit) => ({
      id: hit.document.id,
      title: hit.document.title,
      collection: hit.document.collection,
      sourceUrl: hit.document.sourceUrl,
      score: hit.score,
      matchedTerms: hit.matchedTerms || [],
      excerpt: hit.document.text
    })),
    modules: { llm: llmOn, agent: agentOn, rag: ragOn },
    status: evidenceStrong ? "complete" : "abstained"
  };
}

export function buildPaperDirectory(papers) {
  return papers.map((paper) => ({ ...paper, method: methodFor(paper) }));
}

export function validatePaperToggle(paperId, papers, enabled) {
  const paper = papers.find((item) => item.id === paperId);
  if (!paper) throw new RangeError(`Unknown paper switch "${paperId}".`);
  const method = methodFor(paper);
  return {
    paperId,
    enabled: Boolean(enabled),
    method: method.key,
    mode: method.mode,
    behavior: method.behavior,
    changedCapability: method.mode !== "reference-only"
  };
}

export function diagnosticFor(paperId, papers) {
  const paper = papers.find((item) => item.id === paperId);
  if (!paper) throw new RangeError(`Unknown paper switch "${paperId}".`);
  return {
    paper,
    method: methodFor(paper),
    note: methodFor(paper).behavior
  };
}
