# AI Research

## Live deployment

- Base URL: [GitHub Pages homepage](https://engineer-e.github.io/AI-Research/)
- Demo: [Open the interactive app](https://engineer-e.github.io/AI-Research/LLM/LLM-Test-4.html)
- AI agent simulation: [Open the interactive agent demo](AI%20agent/AI-Agent-Research.html)
- AI agent papers: [Open the CSV-backed paper pathway](AI%20agent/AI-Agent-Paper-Pathway.html)
- AI agent reading paths: [View the supplied 5/8/12-paper reading orders](AI%20agent/ai_agents_reading_paths.csv)

## LLM architecture demo

Open [LLM/LLM-Test-4.html](LLM/LLM-Test-4.html) in a modern browser. It is a standalone educational simulation, not a production LLM: the toy model uses a small word-level corpus, trainable Skip-gram embeddings, fixed attention/feed-forward weights, a local lexical-retrieval demo, and simplified CoT, tool-use, LoRA, and quantization toggles. Its 3D view depicts schematic human brain regions and 500 stateful neuron agents, with a delayed regional feedback adapter to the toy LLM; it is not based on human imaging or neural recordings.

## AI agent simulation

Open [AI agent/AI-Agent-Research.html](AI%20agent/AI-Agent-Research.html) for the companion interactive simulation. It keeps the original six-stage local agent loop and adds a separate, runnable experiment for each of the 17 AI-agent papers. Every paper card identifies a problem, shows a bounded method/correction trace, and links to the source; the inspector exposes an annotated method sketch and the local experiment's limits. The three reading-path filters are loaded from [AI agent/ai_agents_reading_paths.csv](AI%20agent/ai_agents_reading_paths.csv), preserving the supplied Beginner (5), Builder (8), and Researcher (12) orders. The simulator is deterministic JavaScript, not an LLM; all actions are local/in-memory and no external tools, shell commands, or live browsing are performed. When opened from a local `file://` URL, load both CSV files using the page controls. Open [AI agent/AI-Agent-Paper-Pathway.html](AI%20agent/AI-Agent-Paper-Pathway.html) for the standalone CSV-backed paper pathway.

### AI-agent paper labs: scope and score

The page provides **17/17 runnable learning labs**: 5 are labeled partial mechanism demos and 12 are labeled educational analogies. The labels describe the limited local experiment, not the research achievement. **Complete paper-method implementations: 0/17; full experimental reproductions: 0/17.** For example, the coding-agent lab repairs only a synthetic in-memory fixture, and the web-agent lab uses a synthetic local state rather than a live site. These results must not be reported as reproducing the papers or their benchmark scores.

The repository's `AI agent` folder contains the CSV research table and reading paths, but no full-text PDFs for these 17 papers. The current lab notes are grounded in the supplied CSV descriptions and linked public paper records; they are not PDF extractions or a claim that every full paper was reviewed. Use each source link for the full methods and experimental details before treating a lab as a faithful implementation.

Latest browser validation of this page: **18/18 checks passed (100%; grade A for the tested software assertions only)** — Unit **9/9**, Widget **5/5**, Integration **4/4**. The checks include registration and execution of all 17 labs, an independently verified Tree-of-Thoughts numeric target, failure/correction outcomes, reading-path parsing and counts, the paper-card/trace interaction, and the original six-stage agent loop. This score measures these software checks only; it is not an agent-capability score, paper-fidelity score, research grade, or code-coverage percentage.

## Run the validation checks

1. Open **Validation & test process** at the bottom of the page.
2. Select **Run validation tests**.
3. Review the per-test results for unit, widget, and integration checks.

The panel reports an overall pass rate and separate Unit, Widget, and Integration pass rates. It also displays the live model configuration: a 32-word context limit and a 53-entry vocabulary (including `<unk>`). Checks cover Skip-gram training, local retrieval and evidence rendering, the 17 table records, titles/authors/years, levels and required-reading labels, section numbering, reading-path order, DOI/source consistency, citation-inspector coverage, rendered table fields, vocabulary invariants, context boundaries, math helpers, causal attention, camera framing, LIF spike/refractory behavior, UI controls, prompt prediction, and paper-toggle reset. Percentages are test pass rates, not code coverage; they do not validate research claims or establish production-model quality.

Latest one-time browser test run: **27/27 passed** — Unit **16/16**, Widget **8/8**, Integration **3/3**. This is the result of the page's current software checks, not a measure of code coverage or biological accuracy.

## Research table mapping

The curriculum displays the supplied overview, five era descriptions, and 17 paper records with their per-era numbers, descriptions, authors, years, levels, required-reading labels, learning notes, and source links. Beginner, Builder, and Researcher paths are checked against the listed paper order. The supplied Builder-path prose says to read the core 12 plus the bonus papers, while its numbered list contains 10 papers; the page preserves the description and numbered list and flags that mismatch. This is a mapping of the table, not a reproduction of the cited papers' experiments or results.

The app data was compared field-by-field with `LLM/llm_history_table.csv` and the three ordered paths in `LLM/llm_reading_paths.csv`: all 17 records and the 5/10/12 Beginner/Builder/Researcher sequences match. Every table paper is linked from a relevant code-inspector stage; the source comments identify its DOI at the related code or mark it as context-only when the method is not implemented. GPT-2 links to its official OpenAI report PDF and is not assigned a DOI.

This 100% mapping check measures completeness against those CSVs only. The RAG toggle now performs lexical matching against sentences in the local demo corpus and displays the retrieved evidence; it does not implement the paper's learned dense retriever or reproduce its experiments. The app does not claim that the 17 papers' models, datasets, or reported results have been reproduced. Other methods remain selected educational components or explicitly labeled references/placeholders.

## Paper-method coverage score

The app's paper implementation audit uses separate categories: a **partial demo** runs a real but incomplete or non-canonical part of the method; a **conceptual analogy** runs related behavior but not the paper's defining method; **reference only** means the paper is cited without a runnable method demo. A complete method demo must implement and test the paper's defining mechanism. On that rubric, **11/17 papers have some related runnable behavior** (6 partial demos and 5 conceptual analogies), **6 are reference-only**, and **0/17 have a complete core-method demo**. The Word2Vec paper now has a tiny Skip-gram trainer with negative sampling, but it does not reproduce phrase detection or the paper's corpus-scale results. Full experimental reproductions are **0/17** because the original training setups, datasets, and evaluations have not been reproduced.

These are different measures: the paper table/path mapping is 17/17, and the in-app tests measure software checks (not research fidelity). Neither result should be presented as a 17/17 research-completion score.

## Human-brain schematic and model limits

The 3D view depicts a **schematic human brain**: paired cerebral hemispheres with frontal, parietal, temporal, and occipital lobes, plus the thalamus, cerebellum, and brainstem. It is a hand-authored educational illustration, not a human MRI, anatomical atlas, or connectome reconstruction.

The view contains 500 stateful neuron agents, branched neurites, and a synthetic signed synapse graph. A reduced LIF simulation runs for 120 steps; normalized toy-LLM hidden values drive each agent, and normalized regional firing summaries feed back into the next LLM hidden pass. The electrical state is a toy membrane model; the magnetic field is an uncalibrated dipole-style proxy derived from voltage changes; heat, tissue strain, and neurotransmitter levels are unitless activity-driven proxies. None are human measurements or validated thermal, mechanical, electromagnetic, or chemical solvers. This prototype does not model every human brain cell and has no separate astrocyte, oligodendrocyte, microglia, vascular, blood-flow, or pressure agents. These structures and parameters are not derived from human tissue or fitted to human physiology. **Human brain/connectome reproduction has not been attempted**; this view is separate from the software-test result and is not a score for research fidelity.

## LLM + Agent + RAG Node compositor

The [Node compositor](compositor/public/index.html) combines the LLM, agent, and RAG paper catalogs in one local, interactive workflow. It loads the three CSV catalogs (51 records and nine reading paths), trains a small next-token model on their descriptions, exposes its weight updates, runs BM25 and toy-vector retrieval, and shows grounded extracts, citations, paper switches, ablations, errors, and abstentions. RAG bibliography corrections are recorded in [RAG/modern_rag_papers.csv](RAG/modern_rag_papers.csv) and [RAG/modern_rag_reading_paths.csv](RAG/modern_rag_reading_paths.csv).

Run it from the repository root with Node.js 20 or newer:

```powershell
npm --prefix compositor test
npm --prefix compositor start
```

Then open `http://127.0.0.1:4173`. The server binds to loopback by default; model weights are in memory and reset on restart. The Node workbench is not hosted by GitHub Pages because it needs a running Node server. The existing [LLM demo](https://engineer-e.github.io/AI-Research/LLM/LLM-Test-4.html) and [AI agent demo](https://engineer-e.github.io/AI-Research/AI%20agent/AI-Agent-Research.html) remain available online.

The compositor is an educational integration, not faithful reproductions of the papers: its language model is word-level, vector retrieval is a tiny model-derived approximation, its agent uses fixed local routing, and answers are extractive. Paper controls expose only the registered local behaviors; reference-only switches explicitly report missing methods. No RAG full-text PDFs were supplied, so the RAG corpus is based on the CSV descriptions and linked sources, not full-paper extraction. Its test suite reports software assertions only, not research fidelity or model quality.
