export type Collection = "llm" | "agent" | "rag";
export type ImplementationMode = "implemented" | "partial" | "analogy" | "reference-only";
export type TraceStatus = "success" | "warning" | "error" | "info";

export interface PaperRecord {
  id: string;
  collection: Collection;
  arxivId: string;
  title: string;
  description: string;
  author: string;
  year: number;
  sourceUrl: string;
  history: string;
}

export interface PaperMethod {
  key: string;
  mode: ImplementationMode;
  behavior: string;
}

export interface WorkflowNode {
  node: string;
  status: TraceStatus;
  title: string;
  detail: string;
  references: string[];
}

export interface WorkflowResult {
  query: string;
  answer: string;
  trace: WorkflowNode[];
  warnings: string[];
  evidence: Array<{
    id: string;
    title: string;
    sourceUrl: string;
    score: number;
    excerpt: string;
  }>;
  metrics: {
    queryCoverage: number;
    citationCoverage: number;
    evidenceCount: number;
    evidenceGrade: string;
  };
  status: "complete" | "abstained";
}
