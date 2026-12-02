import { cosineSimilarity, tokenize } from "./tiny-lm.js";

const STOP_WORDS = new Set([
  "a", "an", "and", "are", "as", "at", "be", "by", "did", "do", "does", "for", "from",
  "how", "in", "into", "is", "it", "of", "on", "or", "that", "the", "their", "this",
  "to", "was", "what", "when", "where", "which", "who", "with"
]);

export function queryTerms(text) {
  return Array.from(new Set(tokenize(text)
    .map((token) => token.replace(/ies$/, "y").replace(/s$/, ""))
    .filter((token) => !STOP_WORDS.has(token))));
}

function documentTerms(document) {
  return tokenize(`${document.title} ${document.text}`)
    .map((token) => token.replace(/ies$/, "y").replace(/s$/, ""));
}

export function retrieveBm25(query, documents, limit = 5) {
  if (!Number.isInteger(limit) || limit < 1 || limit > 20) {
    throw new RangeError("Retrieval limit must be an integer between 1 and 20.");
  }
  const terms = queryTerms(query);
  if (!terms.length) return [];
  const indexed = documents.map((document) => ({ document, terms: documentTerms(document) }));
  const averageLength = indexed.reduce((sum, item) => sum + item.terms.length, 0) / Math.max(indexed.length, 1);
  const k1 = 1.2;
  const b = 0.75;
  return indexed.map(({ document, terms: words }) => {
    const length = words.length;
    let score = 0;
    const matched = [];
    for (const term of terms) {
      const frequency = words.filter((word) => word === term).length;
      if (!frequency) continue;
      matched.push(term);
      const containing = indexed.filter((item) => item.terms.includes(term)).length;
      const inverse = Math.log(1 + (indexed.length - containing + 0.5) / (containing + 0.5));
      score += inverse * (frequency * (k1 + 1)) /
        (frequency + k1 * (1 - b + b * length / Math.max(averageLength, 1)));
    }
    return { document, score, matchedTerms: matched };
  }).filter((hit) => hit.score > 0)
    .sort((left, right) => right.score - left.score || left.document.id.localeCompare(right.document.id))
    .slice(0, limit)
    .map((hit) => ({ ...hit, score: Number(hit.score.toFixed(6)) }));
}

export function retrieveDense(query, documents, languageModel, limit = 5) {
  const vector = languageModel.vectorFor(query);
  if (!vector.some((value) => value !== 0)) return [];
  return documents.map((document) => {
    const docVector = languageModel.vectorFor(`${document.title} ${document.text}`);
    return {
      document,
      score: cosineSimilarity(vector, docVector),
      matchedTerms: queryTerms(query).filter((term) => documentTerms(document).includes(term))
    };
  }).filter((hit) => hit.score > 0)
    .sort((left, right) => right.score - left.score || left.document.id.localeCompare(right.document.id))
    .slice(0, limit)
    .map((hit) => ({ ...hit, score: Number(hit.score.toFixed(6)) }));
}

export function retrieveHybrid(query, documents, languageModel, options = {}) {
  const limit = options.limit ?? 5;
  const lexical = retrieveBm25(query, documents, Math.min(20, limit * 2));
  const dense = retrieveDense(query, documents, languageModel, Math.min(20, limit * 2));
  const combined = new Map();
  lexical.forEach((hit, rank) => {
    combined.set(hit.document.id, {
      document: hit.document,
      score: 1 / (60 + rank + 1),
      matchedTerms: hit.matchedTerms,
      lexicalScore: hit.score,
      denseScore: 0
    });
  });
  dense.forEach((hit, rank) => {
    const current = combined.get(hit.document.id) || {
      document: hit.document,
      score: 0,
      matchedTerms: [],
      lexicalScore: 0,
      denseScore: 0
    };
    current.score += 1 / (60 + rank + 1);
    current.denseScore = hit.score;
    current.matchedTerms = Array.from(new Set([...current.matchedTerms, ...hit.matchedTerms]));
    combined.set(hit.document.id, current);
  });
  return Array.from(combined.values()).sort((left, right) =>
    right.score - left.score || left.document.id.localeCompare(right.document.id))
    .slice(0, limit)
    .map((hit) => ({ ...hit, score: Number(hit.score.toFixed(6)) }));
}

export function rerankTokenInteraction(query, hits) {
  const terms = queryTerms(query);
  return hits.map((hit) => {
    const words = documentTerms(hit.document);
    const score = terms.reduce((sum, term) => sum + (words.includes(term) ? 1 : 0), 0) /
      Math.max(terms.length, 1);
    return { ...hit, baseScore: hit.score, score: Number(score.toFixed(6)) };
  }).sort((left, right) => right.score - left.score || left.document.id.localeCompare(right.document.id));
}

export function expandHydeQuery(query) {
  const terms = queryTerms(query);
  const domainTerms = ["retrieval", "evidence", "knowledge", "passage", "generation", "document"];
  return Array.from(new Set([...terms, ...domainTerms.slice(0, 2)]));
}

export function makeDocuments(papers) {
  return papers.map((paper) => ({
    id: paper.id,
    title: paper.title,
    text: [paper.description, paper.whyItMatters, paper.whatChanged].filter(Boolean).join(" "),
    collection: paper.collection,
    sourceUrl: paper.sourceUrl,
    arxivId: paper.arxivId
  }));
}
