export const PAPER_METHODS = {
  llm: {
    "1310.4546": { key: "word2vec", mode: "implemented", behavior: "Trains a tiny Skip-gram word-level model with negative sampling; weights and loss update live." },
    "1706.03762": { key: "transformer", mode: "analogy", behavior: "Shows a tiny causal next-token objective; not the paper's encoder-decoder Transformer." },
    "1908.10084": { key: "sbert", mode: "analogy", behavior: "Uses this workbench's shared token vectors for cosine retrieval; no pretrained Siamese BERT." },
    "2005.11401": { key: "rag", mode: "partial", behavior: "Connects local retrieval evidence to a citation-bearing extractive answer." },
    "2302.04761": { key: "toolformer", mode: "analogy", behavior: "Routes a retrieval request with a deterministic allowlisted tool rule; no self-supervised training." },
    "2201.11903": { key: "cot", mode: "reference-only", behavior: "No chain-of-thought prompting evaluation is implemented." },
    "2106.09685": { key: "lora", mode: "reference-only", behavior: "No low-rank adapter training is implemented." },
    "2305.14314": { key: "qlora", mode: "reference-only", behavior: "No NF4 quantization or quantized adapter training is implemented." }
  },
  agent: {
    "2210.03629": { key: "react", mode: "partial", behavior: "The agent emits plan, action, observation, and evaluation stages in the composed workflow." },
    "2302.04761": { key: "toolformer", mode: "analogy", behavior: "A local deterministic policy chooses whether to call retrieval." },
    "2305.15334": { key: "gorilla", mode: "analogy", behavior: "The registry validates a small local retrieval tool schema; no massive API catalog." },
    "2303.11366": { key: "reflexion", mode: "analogy", behavior: "A failed retrieval can produce a query-revision lesson and one bounded retry." },
    "2305.10601": { key: "tree", mode: "reference-only", behavior: "No language-model thought search is implemented in this workbench." },
    "2304.03442": { key: "generative", mode: "reference-only", behavior: "No generative-agent world or persistent memory architecture is implemented." },
    "2305.16291": { key: "voyager", mode: "reference-only", behavior: "No game environment or learned executable skill library is implemented." },
    "2303.17760": { key: "camel", mode: "reference-only", behavior: "No autonomous role-play agents are implemented." },
    "2308.08155": { key: "autogen", mode: "reference-only", behavior: "No general conversable-agent framework is implemented." },
    "2307.13854": { key: "webarena", mode: "reference-only", behavior: "No stateful browser benchmark or live web interaction is implemented." },
    "2405.15793": { key: "swe-agent", mode: "reference-only", behavior: "No repository-editing coding agent is implemented." },
    "2211.10435": { key: "pal", mode: "reference-only", behavior: "No model-generated program-aided reasoning is implemented." },
    "2303.17580": { key: "hugginggpt", mode: "reference-only", behavior: "No specialist model hub or multi-model orchestration is implemented." },
    "2204.01691": { key: "saycan", mode: "reference-only", behavior: "No robot affordance or physical action model is implemented." },
    "2308.03688": { key: "agentbench", mode: "reference-only", behavior: "No AgentBench tasks or benchmark score is implemented." },
    "2308.00352": { key: "metagpt", mode: "reference-only", behavior: "No MetaGPT role SOP or software production workflow is implemented." },
    "2112.09332": { key: "webgpt", mode: "reference-only", behavior: "No browser agent, human preference collection, or behavior cloning is implemented." }
  },
  rag: {
    "2004.04906": { key: "dpr", mode: "analogy", behavior: "A small trained word-vector cosine retriever demonstrates dense ranking; not DPR's dual-encoder training." },
    "2002.08909": { key: "realm", mode: "reference-only", behavior: "No retrieval-aware language-model pretraining or latent-document training." },
    "2005.11401": { key: "rag", mode: "partial", behavior: "Runs local retrieve-then-generate with source citations; not the paper's trained sequence generator." },
    "2007.01282": { key: "fid", mode: "analogy", behavior: "Combines multiple retrieved evidence snippets; no separate encoded passage representations or FiD model." },
    "2112.04426": { key: "retro", mode: "reference-only", behavior: "No chunked cross-attention language model or trillions-token retrieval index." },
    "2208.03299": { key: "atlas", mode: "reference-only", behavior: "No pretrained retrieval-augmented few-shot model or benchmark reproduction." },
    "2212.10496": { key: "hyde", mode: "analogy", behavior: "Expands the query with a deterministic hypothetical-topic sketch; no LLM-generated hypothetical document." },
    "2301.12652": { key: "replug", mode: "reference-only", behavior: "No black-box model probability ensembling or REPLUG training." },
    "2307.03172": { key: "lost-middle", mode: "analogy", behavior: "Reorders evidence at context edges and reports a positional visibility proxy; not a long-context model test." },
    "2310.11511": { key: "self-rag", mode: "analogy", behavior: "A rule-based retrieve/critique/revise loop illustrates the control flow; no learned reflection tokens." },
    "2401.15884": { key: "crag", mode: "partial", behavior: "Grades original-query coverage, retries against the local corpus, and abstains when evidence remains weak." },
    "2404.16130": { key: "graphrag", mode: "analogy", behavior: "Builds a small co-occurrence/entity index and aggregates group summaries; no LLM-built graph or community map." },
    "1908.10084": { key: "sbert", mode: "analogy", behavior: "Uses shared, trainable word-level vectors; no pretrained Siamese BERT sentence encoder." },
    "2004.12832": { key: "colbert", mode: "analogy", behavior: "Scores token-level query/document matches; no contextualized late-interaction encoder." },
    "2401.18059": { key: "raptor", mode: "analogy", behavior: "Groups local passages by shared terms for a hierarchical retrieval view; no recursive LLM summaries." },
    "2309.15217": { key: "ragas", mode: "analogy", behavior: "Computes transparent local relevance/grounding proxies, not the Ragas judge metrics." },
    "2304.09542": { key: "rankgpt", mode: "analogy", behavior: "Applies a deterministic relevance reranker; no prompted LLM judgment or distillation." }
  }
};

export function methodFor(paper) {
  return PAPER_METHODS[paper.collection]?.[paper.arxivId] || {
    key: `${paper.collection}-${paper.arxivId || paper.id}`,
    mode: "reference-only",
    behavior: "This paper is catalogued for reading; no corresponding method is implemented in the compositor."
  };
}

export function defaultPaperSwitches(papers) {
  return Object.fromEntries(papers.map((paper) => {
    const method = methodFor(paper);
    return [paper.id, method.mode !== "reference-only"];
  }));
}
