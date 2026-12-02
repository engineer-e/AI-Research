import { readFile } from "node:fs/promises";
import path from "node:path";

const PAPER_HEADERS = [
  "history", "History - Sub topics - Description", "core papers", "Papers Title",
  "Paper Description", "Author", "Year", "Level", "Required", "Why it matters",
  "What changed after this", "Who should read", "Url"
];
const KNOWN_SOURCE_FIXUPS = new Map([
  ["Language Models are Unsupervised Multitask Learners",
    "https://cdn.openai.com/better-language-models/language_models_are_unsupervised_multitask_learners.pdf"]
]);

export function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = "";
  let quoted = false;
  for (let index = 0; index < text.length; index += 1) {
    const character = text[index];
    if (quoted) {
      if (character === '"' && text[index + 1] === '"') {
        field += '"';
        index += 1;
      } else if (character === '"') {
        quoted = false;
      } else {
        field += character;
      }
    } else if (character === '"' && field.length === 0) {
      quoted = true;
    } else if (character === ",") {
      row.push(field);
      field = "";
    } else if (character === "\n" || character === "\r") {
      if (character === "\r" && text[index + 1] === "\n") index += 1;
      row.push(field);
      if (row.some((cell) => cell.trim())) rows.push(row);
      row = [];
      field = "";
    } else {
      field += character;
    }
  }
  if (quoted) throw new Error("CSV contains an unclosed quoted field.");
  if (field.length || row.length) {
    row.push(field);
    if (row.some((cell) => cell.trim())) rows.push(row);
  }
  return rows;
}

function normalizeHeader(value) {
  return value.replace(/^\uFEFF/, "").trim().replace(/\s+/g, " ").toLowerCase();
}

function sourceDetails(value) {
  const text = value.trim();
  const bracketId = text.match(/^\[(\d{4}\.\d{4,5})\]/);
  if (bracketId) {
    return {
      arxivId: bracketId[1],
      sourceUrl: `https://arxiv.org/abs/${bracketId[1]}`
    };
  }
  const direct = text.match(/^https:\/\/[^\s]+$/i);
  return {
    arxivId: "",
    sourceUrl: direct?.[0] || ""
  };
}

export function parsePaperCsv(text, collection) {
  const rows = parseCsv(text);
  if (rows.length < 3) throw new Error(`${collection} CSV is missing its overview and paper rows.`);
  const headers = rows[0].map(normalizeHeader);
  const expected = PAPER_HEADERS.map(normalizeHeader);
  if (headers.length !== expected.length || expected.some((header, index) => headers[index] !== header)) {
    throw new Error(`${collection} CSV columns do not match the paper schema.`);
  }
  return rows.slice(2).map((cells, index) => {
    if (cells.length !== PAPER_HEADERS.length) {
      throw new Error(`${collection} CSV row ${index + 3} has ${cells.length} columns; expected ${PAPER_HEADERS.length}.`);
    }
    const values = Object.fromEntries(PAPER_HEADERS.map((header, column) => [header, cells[column].trim()]));
    const { arxivId, sourceUrl: parsedSourceUrl } = sourceDetails(values.Url);
    const sourceUrl = parsedSourceUrl ||
      Array.from(KNOWN_SOURCE_FIXUPS.entries()).find(([title]) => values["Papers Title"].startsWith(title))?.[1] ||
      "";
    if (!values["Papers Title"] || !sourceUrl) {
      throw new Error(`${collection} CSV row ${index + 3} is missing a title or a valid HTTPS source.`);
    }
    return {
      id: `${collection}:${arxivId || index + 1}`,
      collection,
      arxivId,
      title: values["Papers Title"],
      description: values["Paper Description"],
      author: values.Author,
      year: Number(values.Year),
      level: values.Level,
      required: values.Required,
      whyItMatters: values["Why it matters"],
      whatChanged: values["What changed after this"],
      whoShouldRead: values["Who should read"],
      history: values.history,
      sectionDescription: values["History - Sub topics - Description"],
      sourceUrl,
      rawUrl: values.Url
    };
  });
}

export function parseReadingPathsCsv(text, papers) {
  const rows = parseCsv(text);
  if (rows.length < 3 || rows[0].length < 3) {
    throw new Error("Reading-path CSV needs a header, descriptions, and at least three paths.");
  }
  const headers = rows[0].map((cell) => cell.replace(/^\uFEFF/, "").trim());
  const pathColumns = headers.map((header, index) => ({ header, index }))
    .filter(({ header }) => /^(absolute beginner|beginner|builder path|builder|researcher path|researcher)$/i.test(header));
  if (pathColumns.length < 3) throw new Error("Reading-path CSV must define three named reading paths.");
  const paths = pathColumns.map(({ header: name, index: column }) => {
    const titles = rows.slice(2).map((cells) => (cells[column] || "").trim()).filter(Boolean);
    const selected = titles.map((title) => {
      const paper = papers.find((item) => item.title === title);
      if (!paper) throw new Error(`Reading path "${name}" refers to unknown title "${title}".`);
      return paper.id;
    });
    if (new Set(selected).size !== selected.length) {
      throw new Error(`Reading path "${name}" contains a duplicate paper.`);
    }
    return {
      id: name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, ""),
      name,
      description: (rows[1][column] || "").trim(),
      paperIds: selected
    };
  });
  return paths;
}

export async function loadCatalog(repositoryRoot) {
  const ragDir = path.join(repositoryRoot, "RAG");
  const agentDir = path.join(repositoryRoot, "AI agent");
  const llmDir = path.join(repositoryRoot, "LLM");
  const [ragText, agentText, llmText, ragPathsText, agentPathsText, llmPathsText] = await Promise.all([
    readFile(path.join(ragDir, "modern_rag_papers.csv"), "utf8"),
    readFile(path.join(agentDir, "ai_agents_papers.csv"), "utf8"),
    readFile(path.join(llmDir, "llm_history_table.csv"), "utf8"),
    readFile(path.join(ragDir, "modern_rag_reading_paths.csv"), "utf8"),
    readFile(path.join(agentDir, "ai_agents_reading_paths.csv"), "utf8"),
    readFile(path.join(llmDir, "llm_reading_paths.csv"), "utf8")
  ]);
  const papers = [
    ...parsePaperCsv(llmText, "llm"),
    ...parsePaperCsv(agentText, "agent"),
    ...parsePaperCsv(ragText, "rag")
  ];
  const paths = [
    ...parseReadingPathsCsv(llmPathsText, papers.filter((paper) => paper.collection === "llm")),
    ...parseReadingPathsCsv(agentPathsText, papers.filter((paper) => paper.collection === "agent")),
    ...parseReadingPathsCsv(ragPathsText, papers.filter((paper) => paper.collection === "rag"))
  ];
  const duplicateIds = papers.filter((paper, index) =>
    papers.findIndex((candidate) => candidate.id === paper.id) !== index);
  if (duplicateIds.length) throw new Error(`Duplicate paper IDs: ${duplicateIds.map((paper) => paper.id).join(", ")}.`);
  return { papers, paths };
}
