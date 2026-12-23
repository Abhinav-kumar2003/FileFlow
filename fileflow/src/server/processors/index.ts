import { TOOLS } from "@/lib/tools";
import type { Processor } from "../queue";
import { pdfProcessors } from "./pdf";
import { docProcessors } from "./doc";
import { imgProcessors } from "./img";
import { avProcessors } from "./av";
import { aiProcessors } from "./ai";

/**
 * Processor implementations, keyed by processor function…
 */
const IMPLEMENTATIONS: Record<string, Processor> = {
  ...pdfProcessors,
  ...docProcessors,
  ...imgProcessors,
  ...avProcessors,
  ...aiProcessors,
} as Record<string, Processor>;

/**
 * …then exposed per tool slug via the registry (the single source of truth).
 * ai.ask is intentionally absent: it runs as a synchronous /api/ai/ask
 * request (chat UX), not a background job.
 */
export const PROCESSORS: Record<string, Processor> = Object.fromEntries(
  TOOLS.filter((t) => IMPLEMENTATIONS[t.processor]).map((t) => [t.slug, IMPLEMENTATIONS[t.processor]])
);
