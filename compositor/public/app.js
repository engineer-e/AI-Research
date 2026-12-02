const state = {
  papers: [],
  paths: [],
  switches: {},
  model: null,
  activeCollection: "rag",
  activePath: "all",
  selectedPaperId: "",
  latestRun: null,
  losses: [],
  busy: false
};

const $ = (id) => document.getElementById(id);
const nodeDescriptions = {
  input: "Task node: validates that the user provided a bounded question. Empty input is surfaced as a client-visible error.",
  agent: "Agent node: classifies the request, chooses an allowlisted local retrieval action, observes evidence, and stops or records a correction. No LLM agent is called.",
  retriever: "Retriever node: BM25 lexical search can be augmented with the locally trained word-level embeddings. CRAG can grade and retry using only the same local corpus.",
  generator: "Generator node: composes extractive statements directly from retrieved paper descriptions and attaches citations. It abstains when no support is found.",
  evaluator: "Evaluator node: reports transparent query-term coverage and citation coverage proxies. These are not published benchmark scores."
};

async function requestJson(path, body) {
  const options = body === undefined ? {} : {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body)
  };
  const response = await fetch(path, options);
  let payload;
  try {
    payload = await response.json();
  } catch {
    throw new Error(`Node returned non-JSON data (${response.status}).`);
  }
  if (!response.ok) throw new Error(payload.error || `Node request failed (${response.status}).`);
  return payload;
}

function setStatus(message, kind = "normal") {
  const status = $("run-status");
  status.textContent = message;
  status.className = kind === "error" ? "error-text" : kind === "success" ? "success-text" : "";
}

function paperLink(paperId) {
  const paper = state.papers.find((item) => item.id === paperId);
  if (!paper) return null;
  const link = document.createElement("a");
  link.href = paper.sourceUrl;
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  link.textContent = paper.title;
  return link;
}

function currentModules() {
  return {
    agent: $("module-agent").checked,
    rag: $("module-rag").checked,
    llm: $("module-llm").checked
  };
}

function setBusy(busy) {
  state.busy = busy;
  $("run-button").disabled = busy;
  $("compare-button").disabled = busy || !state.selectedPaperId;
  $("train-button").disabled = busy;
}

function renderPaperPaths() {
  const select = $("path-select");
  const paths = state.paths.filter((path) =>
    path.paperIds.some((paperId) => state.papers.find((paper) => paper.id === paperId)?.collection === state.activeCollection));
  select.replaceChildren();
  const all = document.createElement("option");
  all.value = "all";
  all.textContent = "All papers in collection";
  select.append(all);
  paths.forEach((path) => {
    const option = document.createElement("option");
    option.value = path.id;
    option.textContent = `${path.name} · ${path.paperIds.length}`;
    select.append(option);
  });
  if (!paths.some((path) => path.id === state.activePath)) state.activePath = "all";
  select.value = state.activePath;
}

function renderPaperList() {
  const list = $("paper-list");
  const search = $("paper-search").value.trim().toLowerCase();
  const path = state.paths.find((candidate) => candidate.id === state.activePath);
  const pathSet = path ? new Set(path.paperIds) : null;
  const papers = state.papers.filter((paper) => {
    if (paper.collection !== state.activeCollection) return false;
    if (pathSet && !pathSet.has(paper.id)) return false;
    if (!search) return true;
    const terms = `${paper.title} ${paper.author} ${paper.description} ${paper.method.behavior}`.toLowerCase();
    return terms.includes(search);
  });
  $("paper-count").textContent = `${papers.length}/${state.papers.filter((paper) => paper.collection === state.activeCollection).length} shown`;
  list.replaceChildren();
  if (!papers.length) {
    const empty = document.createElement("p");
    empty.className = "empty-state";
    empty.textContent = "No papers match these filters.";
    list.append(empty);
    return;
  }
  for (const paper of papers) {
    const article = document.createElement("article");
    article.className = `paper-card${state.selectedPaperId === paper.id ? " selected" : ""}`;
    const head = document.createElement("div");
    head.className = "paper-card-head";
    const toggle = document.createElement("input");
    toggle.type = "checkbox";
    toggle.checked = state.switches[paper.id] === true;
    toggle.setAttribute("aria-label", `${toggle.checked ? "Remove" : "Add"} ${paper.title}`);
    toggle.addEventListener("change", () => {
      state.switches[paper.id] = toggle.checked;
      state.selectedPaperId = paper.id;
      renderPaperList();
      updateSelectedPaper();
    });
    const title = document.createElement("h3");
    title.textContent = paper.title;
    title.title = paper.title;
    const source = document.createElement("a");
    source.href = paper.sourceUrl;
    source.target = "_blank";
    source.rel = "noopener noreferrer";
    source.textContent = "Source ↗";
    head.append(toggle, title, source);
    const meta = document.createElement("p");
    meta.className = "paper-meta";
    meta.textContent = `${paper.year} · ${paper.author} · ${paper.level}`;
    const mode = document.createElement("span");
    mode.className = "paper-mode";
    mode.dataset.mode = paper.method.mode;
    mode.textContent = paper.method.mode;
    meta.prepend(mode);
    const behavior = document.createElement("p");
    behavior.className = "paper-behavior";
    behavior.textContent = paper.method.behavior;
    article.append(head, meta, behavior);
    article.addEventListener("click", (event) => {
      if (event.target.closest("input, a")) return;
      state.selectedPaperId = paper.id;
      renderPaperList();
      updateSelectedPaper();
    });
    list.append(article);
  }
}

function updateSelectedPaper() {
  const paper = state.papers.find((candidate) => candidate.id === state.selectedPaperId);
  $("selected-paper-readout").textContent = paper
    ? `Selected paper: ${paper.title} · ${state.switches[paper.id] ? "ON" : "OFF"}`
    : "Selected paper: none";
  $("compare-button").disabled = state.busy || !paper;
}

function renderMetrics(metrics) {
  const rows = [
    ["Evidence count", metrics.evidenceCount],
    ["Query coverage", `${(metrics.queryCoverage * 100).toFixed(1)}%`],
    ["Citation coverage", `${(metrics.citationCoverage * 100).toFixed(1)}%`],
    ["Evidence grade", metrics.evidenceGrade]
  ];
  const grid = $("metrics-grid");
  grid.replaceChildren();
  for (const [label, value] of rows) {
    const card = document.createElement("div");
    card.className = "metric";
    const caption = document.createElement("small");
    caption.textContent = label;
    const strong = document.createElement("strong");
    strong.textContent = String(value);
    card.append(caption, strong);
    grid.append(card);
  }
}

function renderEvidence(evidence) {
  const list = $("evidence-list");
  list.replaceChildren();
  $("evidence-count").textContent = `${evidence.length} passage${evidence.length === 1 ? "" : "s"}`;
  if (!evidence.length) {
    const empty = document.createElement("p");
    empty.className = "empty-state";
    empty.textContent = "No local evidence. The system should abstain rather than invent a citation.";
    list.append(empty);
    return;
  }
  for (const [index, item] of evidence.entries()) {
    const card = document.createElement("article");
    card.className = "evidence-card";
    const heading = document.createElement("h4");
    heading.textContent = `[${index + 1}] ${item.title}`;
    const excerpt = document.createElement("p");
    excerpt.textContent = item.excerpt;
    const meta = document.createElement("div");
    meta.className = "evidence-meta";
    meta.textContent = `${item.collection.toUpperCase()} · retrieval score ${Number(item.score).toFixed(4)}`;
    const link = document.createElement("a");
    link.href = item.sourceUrl;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.textContent = "Paper source ↗";
    meta.append(link);
    card.append(heading, excerpt, meta);
    list.append(card);
  }
}

function renderTrace(trace) {
  const list = $("trace-list");
  list.replaceChildren();
  $("trace-count").textContent = `${trace.length} steps`;
  trace.forEach((item, index) => {
    const row = document.createElement("li");
    const details = document.createElement("details");
    details.className = "trace-card";
    details.dataset.status = item.status;
    details.open = item.status === "error" || item.status === "warning";
    const summary = document.createElement("summary");
    const number = document.createElement("span");
    number.textContent = `${String(index + 1).padStart(2, "0")} · ${item.node}`;
    const title = document.createElement("strong");
    title.textContent = item.title;
    summary.append(number, title);
    const detail = document.createElement("p");
    detail.textContent = item.detail;
    details.append(summary, detail);
    if (item.references?.length) {
      const refs = document.createElement("div");
      refs.className = "references";
      item.references.forEach((paperId) => {
        const link = paperLink(paperId);
        if (link) refs.append(link);
      });
      if (refs.childElementCount) details.append(refs);
    }
    row.append(details);
    list.append(row);
  });
}

function renderRun(result) {
  state.latestRun = result;
  $("answer-output").textContent = result.answer;
  $("result-badge").textContent = result.status === "complete" ? "Grounded output" : "Abstained";
  $("result-badge").className = `status-chip${result.status === "complete" ? "" : " error"}`;
  renderMetrics(result.metrics);
  renderEvidence(result.evidence);
  renderTrace(result.trace);
  const errorSteps = result.trace.filter((item) => item.status === "error").length;
  const warningSteps = result.trace.filter((item) => item.status === "warning").length;
  setStatus(`Run ${result.status}; ${result.trace.length} trace steps, ${errorSteps} error(s), ${warningSteps} warning(s).`,
    result.status === "complete" ? "success" : "error");
}

function renderModel(snapshot) {
  state.model = snapshot;
  $("training-progress").textContent = `Epochs: ${snapshot.epochs}`;
  $("training-loss").textContent = `Loss: ${snapshot.loss === null ? "--" : snapshot.loss.toFixed(4)}`;
  $("training-vocab").textContent = `Vocabulary: ${snapshot.vocabularySize} · ${snapshot.dimensions} dimensions`;
  $("training-updates").textContent = `Updates: ${snapshot.updates}`;
  const weights = $("weight-grid");
  weights.replaceChildren();
  snapshot.rows.forEach((row) => {
    const line = document.createElement("div");
    line.className = "weight-row";
    const token = document.createElement("span");
    token.textContent = row.token;
    line.append(token);
    row.weights.forEach((weight, dimension) => {
      const cell = document.createElement("span");
      cell.className = "weight-cell";
      const magnitude = Math.min(Math.abs(weight) * 5, 0.9);
      cell.style.backgroundColor = weight >= 0
        ? `rgba(44, 142, 223, ${0.14 + magnitude})`
        : `rgba(226, 81, 113, ${0.14 + magnitude})`;
      cell.textContent = weight.toFixed(2);
      cell.title = `${row.token} · dimension ${dimension} · ${weight}`;
      line.append(cell);
    });
    weights.append(line);
  });
  if (state.latestRun) updatePrediction();
}

async function updatePrediction() {
  if (!state.model?.epochs) return;
  try {
    const prediction = await requestJson("/api/model/predict", { text: $("query-input").value });
    $("next-token-readout").textContent = `${prediction.contextToken} → ${prediction.candidates.map((item) => item.token).join(" · ")}`;
  } catch (error) {
    $("next-token-readout").textContent = `Prediction error: ${error.message}`;
  }
}

async function runWorkflow() {
  if (state.busy) return;
  setBusy(true);
  setStatus("Running the composed workflow...");
  try {
    const result = await requestJson("/api/run", {
      query: $("query-input").value,
      modules: currentModules(),
      paperToggles: state.switches
    });
    renderRun(result);
    await updatePrediction();
  } catch (error) {
    setStatus(error.message, "error");
  } finally {
    setBusy(false);
  }
}

function renderComparison(comparison) {
  const box = $("comparison-result");
  box.replaceChildren();
  const paper = state.papers.find((item) => item.id === comparison.paperId);
  const heading = document.createElement("strong");
  heading.textContent = `${paper?.title || comparison.paperId} · ${comparison.mode}`;
  const description = document.createElement("p");
  description.textContent = comparison.behavior;
  const delta = comparison.delta;
  const summary = document.createElement("p");
  summary.textContent = `ON vs OFF · evidence Δ ${delta.evidenceCount}; query coverage Δ ${(delta.queryCoverage * 100).toFixed(1)} points; citation coverage Δ ${(delta.citationCoverage * 100).toFixed(1)} points; answer changed: ${delta.answerChanged ? "yes" : "no"}.`;
  const withLabel = document.createElement("h4");
  withLabel.textContent = "Paper ON";
  const withResult = document.createElement("p");
  withResult.textContent = comparison.withPaper.answer;
  const withoutLabel = document.createElement("h4");
  withoutLabel.textContent = "Paper OFF";
  const withoutResult = document.createElement("p");
  withoutResult.textContent = comparison.withoutPaper.answer;
  const toggleMessage = document.createElement("p");
  toggleMessage.className = "comparison-hint";
  toggleMessage.textContent = comparison.delta.answerChanged
    ? "This switch changed the output in this toy workflow. That is not evidence of a published benchmark improvement."
    : "No observable output change: the paper's main method may be reference-only here or irrelevant to this specific query.";
  box.append(heading, description, summary, withLabel, withResult, withoutLabel, withoutResult, toggleMessage);
}

async function comparePaper() {
  if (!state.selectedPaperId || state.busy) return;
  setBusy(true);
  setStatus("Running paired ON/OFF ablations...");
  try {
    const comparison = await requestJson("/api/compare", {
      query: $("query-input").value,
      modules: currentModules(),
      paperToggles: state.switches,
      paperId: state.selectedPaperId
    });
    renderComparison(comparison);
    renderRun(comparison.withPaper);
  } catch (error) {
    setStatus(error.message, "error");
  } finally {
    setBusy(false);
  }
}

function renderLossChart() {
  const chart = $("loss-chart");
  chart.replaceChildren();
  if (!state.losses.length) {
    const empty = document.createElement("span");
    empty.textContent = "No training loss recorded.";
    chart.append(empty);
    return;
  }
  const maximum = Math.max(...state.losses.map((item) => item.loss));
  const minimum = Math.min(...state.losses.map((item) => item.loss));
  state.losses.forEach((item) => {
    const bar = document.createElement("div");
    bar.className = "loss-bar";
    const range = Math.max(maximum - minimum, 0.01);
    const height = 28 + ((item.loss - minimum) / range) * 68;
    bar.style.height = `${height}px`;
    const value = document.createElement("small");
    value.textContent = item.loss.toFixed(2);
    const label = document.createElement("label");
    label.textContent = `E${item.epoch}`;
    bar.append(value, label);
    chart.append(bar);
  });
}

async function trainModel() {
  if (state.busy) return;
  setBusy(true);
  $("training-progress").textContent = "Training started...";
  try {
    for (let index = 0; index < 3; index += 1) {
      $("training-progress").textContent = `Training epoch ${index + 1}/3...`;
      const result = await requestJson("/api/model/train", { epochs: 1 });
      state.losses.push(...result.reports);
      renderModel(result.model);
      renderLossChart();
      await new Promise((resolve) => window.setTimeout(resolve, 100));
    }
    setStatus(`Training completed: ${state.model.updates} next-token updates; weights and loss refreshed.`, "success");
  } catch (error) {
    setStatus(`Training failed explicitly: ${error.message}`, "error");
  } finally {
    setBusy(false);
  }
}

function setCollection(collection) {
  state.activeCollection = collection;
  state.activePath = "all";
  document.querySelectorAll("[data-collection]").forEach((button) => {
    const selected = button.dataset.collection === collection;
    button.setAttribute("aria-selected", String(selected));
  });
  renderPaperPaths();
  renderPaperList();
}

async function initialize() {
  try {
    const [catalog, model, health] = await Promise.all([
      requestJson("/api/catalog"),
      requestJson("/api/model"),
      requestJson("/api/health")
    ]);
    state.papers = catalog.papers;
    state.paths = catalog.paths;
    state.switches = Object.fromEntries(catalog.papers.map((paper) => [
      paper.id,
      paper.method.mode !== "reference-only"
    ]));
    $("health-status").textContent = `Node ready · ${health.catalogSize} papers`;
    $("paper-count").textContent = `${state.papers.length} papers`;
    $("dataset-note").textContent = `Loaded ${catalog.papers.length} records: ${catalog.papers.filter((paper) => paper.collection === "llm").length} LLM · ${catalog.papers.filter((paper) => paper.collection === "agent").length} Agent · ${catalog.papers.filter((paper) => paper.collection === "rag").length} RAG. Reading paths loaded: ${catalog.paths.map((path) => `${path.name} ${path.paperIds.length}`).join(" · ")}. Source text comes from repository CSV metadata.`;
    renderModel(model);
    renderPaperPaths();
    renderPaperList();
    updateSelectedPaper();
    setStatus("Ready. Run a query, train the tiny model, or inspect a paper ablation.");
  } catch (error) {
    $("health-status").textContent = `Node error: ${error.message}`;
    $("health-status").className = "status-chip error";
    setStatus(`Catalog initialization failed: ${error.message}`, "error");
    $("dataset-note").textContent = "The local Node service did not load the CSV inputs. Check the server output for the explicit error.";
  }
}

$("run-button").addEventListener("click", runWorkflow);
$("compare-button").addEventListener("click", comparePaper);
$("train-button").addEventListener("click", trainModel);
$("paper-search").addEventListener("input", renderPaperList);
$("path-select").addEventListener("change", (event) => {
  state.activePath = event.target.value;
  renderPaperList();
});
$("query-input").addEventListener("keydown", (event) => {
  if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) runWorkflow();
});
$("query-input").addEventListener("input", () => {
  if (state.model?.epochs) updatePrediction();
});
document.querySelectorAll("[data-collection]").forEach((button) => {
  button.addEventListener("click", () => setCollection(button.dataset.collection));
});
document.querySelectorAll("[data-node]").forEach((button) => {
  button.addEventListener("click", () => {
    document.querySelectorAll("[data-node]").forEach((node) => node.classList.toggle("selected", node === button));
    $("node-inspector").textContent = nodeDescriptions[button.dataset.node];
    const traceStep = state.latestRun?.trace.find((item) => item.node === button.dataset.node);
    if (traceStep) {
      const details = Array.from(document.querySelectorAll(".trace-card"));
      const traceIndex = state.latestRun.trace.indexOf(traceStep);
      details[traceIndex]?.scrollIntoView({ behavior: "smooth", block: "nearest" });
      if (details[traceIndex]) details[traceIndex].open = true;
    }
  });
});
$("select-supported").addEventListener("click", () => {
  state.papers.filter((paper) => paper.collection === state.activeCollection).forEach((paper) => {
    state.switches[paper.id] = paper.method.mode !== "reference-only";
  });
  renderPaperList();
  updateSelectedPaper();
});
$("clear-collection").addEventListener("click", () => {
  state.papers.filter((paper) => paper.collection === state.activeCollection).forEach((paper) => {
    state.switches[paper.id] = false;
  });
  renderPaperList();
  updateSelectedPaper();
});

initialize();
