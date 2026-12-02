# AI Research

## LLM architecture demo

Open [LLM/LLM-Test-4.html](LLM/LLM-Test-4.html) in a modern browser. It is a standalone educational simulation, not a production LLM: the toy model uses a small word-level corpus, trainable Skip-gram embeddings, fixed attention/feed-forward weights, a local lexical-retrieval demo, and simplified CoT, tool-use, LoRA, and quantization toggles. Its 3D view combines hand-authored schematic brain regions with a generated neuron graph and a toy leaky-integrate-and-fire (LIF) simulation driven by normalized toy-model hidden values.

## Run the validation checks

1. Open **Validation & test process** at the bottom of the page.
2. Select **Run validation tests**.
3. Review the per-test results for unit, widget, and integration checks.

The panel reports an overall pass rate and separate Unit, Widget, and Integration pass rates. It also displays the live model configuration: a 32-word context limit and a 53-entry vocabulary (including `<unk>`). Checks cover Skip-gram training, local retrieval and evidence rendering, the 17 table records, titles/authors/years, levels and required-reading labels, section numbering, reading-path order, DOI/source consistency, citation-inspector coverage, rendered table fields, vocabulary invariants, context boundaries, math helpers, causal attention, camera framing, LIF spike/refractory behavior, UI controls, prompt prediction, and paper-toggle reset. Percentages are test pass rates, not code coverage; they do not validate research claims or establish production-model quality.

## Research table mapping

The curriculum displays the supplied overview, five era descriptions, and 17 paper records with their per-era numbers, descriptions, authors, years, levels, required-reading labels, learning notes, and source links. Beginner, Builder, and Researcher paths are checked against the listed paper order. The supplied Builder-path prose says to read the core 12 plus the bonus papers, while its numbered list contains 10 papers; the page preserves the description and numbered list and flags that mismatch. This is a mapping of the table, not a reproduction of the cited papers' experiments or results.

The app data was compared field-by-field with `LLM/llm_history_table.csv` and the three ordered paths in `LLM/llm_reading_paths.csv`: all 17 records and the 5/10/12 Beginner/Builder/Researcher sequences match. Every table paper is linked from a relevant code-inspector stage; the source comments identify its DOI at the related code or mark it as context-only when the method is not implemented. GPT-2 links to its official OpenAI report PDF and is not assigned a DOI.

This 100% mapping check measures completeness against those CSVs only. The RAG toggle now performs lexical matching against sentences in the local demo corpus and displays the retrieved evidence; it does not implement the paper's learned dense retriever or reproduce its experiments. The app does not claim that the 17 papers' models, datasets, or reported results have been reproduced. Other methods remain selected educational components or explicitly labeled references/placeholders.

## Paper-method coverage score

The app's paper implementation audit uses separate categories: a **partial demo** runs a real but incomplete or non-canonical part of the method; a **conceptual analogy** runs related behavior but not the paper's defining method; **reference only** means the paper is cited without a runnable method demo. A complete method demo must implement and test the paper's defining mechanism. On that rubric, **11/17 papers have some related runnable behavior** (6 partial demos and 5 conceptual analogies), **6 are reference-only**, and **0/17 have a complete core-method demo**. The Word2Vec paper now has a tiny Skip-gram trainer with negative sampling, but it does not reproduce phrase detection or the paper's corpus-scale results. Full experimental reproductions are **0/17** because the original training setups, datasets, and evaluations have not been reproduced.

These are different measures: the paper table/path mapping is 17/17, and the in-app tests measure software checks (not research fidelity). Neither result should be presented as a 17/17 research-completion score.

## FlyWire reference and reproduction score

Dorkenwald et al., ["Neuronal wiring diagram of an adult brain"](https://doi.org/10.1101/2023.06.27.546656), is an additional reference, not one of the 17 curriculum papers. It reconstructs a static, electron-microscopy-derived chemical connectome of an adult female fruit-fly brain and analyzes information flow through its wiring. It does not report real-time electrical or magnetic activity, LLM processing, or temperature-dependent behavior.

The 3D view is an explicitly procedural schematic, not a FlyWire reconstruction: it has six hand-authored regions, 72 generated neurons, branched neurites, and a synthetic signed synapse graph. A reduced LIF simulation runs for 120 steps; normalized hidden values from the toy LLM drive selected model neurons. The graph, anatomy, and neuron parameters are generated for education and are not fitted to FlyWire data or fly physiology. The page imports no FlyWire coordinates or synapse data and does not implement the paper's information-flow analysis. **FlyWire paper reproduction: 0/100** (actual dataset/provenance: 0/25; paper-derived neuron and synapse reconstruction: 0/25; paper's information-flow analysis: 0/25; quantitative validation against the paper: 0/25). This is separate from the 27/27 software-test result (16 Unit, 8 Widget, 3 Integration checks) and is not a score for the overall curriculum.
