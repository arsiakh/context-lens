export interface User {
  id: string;
  email: string | null;
}

export type SortMode = "latest" | "oldest" | "alphabetical" | "custom";
export interface LibraryItem {
  id: string;
  title: string | null;
  createdAt: string;
  isPinned: boolean;
  sortPosition: number | null;
}

export interface Book extends LibraryItem {
  author: string | null;
  passageCount: number;
  latestPassageAt: string | null;
  notesSortMode: SortMode;
  userId: string;
  title: string;
}

export interface VocabItem {
  start: number;
  end: number;
  term: string;
  pos: string;
  definition: string;
  example: string;
}

export interface InBookRef {
  start: number;
  end: number;
  label: string;
  explanation: string;
  confidence: number;
}

export interface RealWorldRef {
  start: number;
  end: number;
  label: string;
  explanation: string;
  confidence: number;
}

export type ModelName = "gpt-4o-mini" | "gpt-4o";

export interface AnalyzeResponse {
  passageTitle?: string;
  normalizedText: string;
  bookInference: {
    title: string | null;
    confidence: number;
  };
  vocab: VocabItem[];
  inBookRefs: InBookRef[];
  realWorldRefs: RealWorldRef[];
  meta: {
    model: ModelName;
    latencyMs: number;
    fallbackUsed: boolean;
  };
}

export interface Note extends LibraryItem {
  passageNumber: number;
  userId: string;
  bookId: string;
  passageText: string;
  annotations: AnalyzeResponse;
  schemaVersion: number;
}
