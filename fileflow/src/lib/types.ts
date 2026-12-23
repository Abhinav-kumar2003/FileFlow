/** Shared types — used by both the client UI and server processors. */

export type ToolCategory = "pdf" | "convert" | "image" | "media" | "ai";

export type OptionType = "select" | "number" | "range" | "boolean" | "text" | "password";

export interface ToolOption {
  key: string;
  label: string;
  type: OptionType;
  choices?: { value: string; label: string }[];
  min?: number;
  max?: number;
  step?: number;
  default?: string | number | boolean;
  help?: string;
  placeholder?: string;
  /** only show this option when another option has a given value */
  showWhen?: { key: string; equals: string | number | boolean };
}

export interface ToolDef {
  slug: string;
  title: string;
  blurb: string;
  category: ToolCategory;
  /** file extensions accepted, e.g. ["pdf"] */
  accept: string[];
  multiple: boolean;
  /** extensions produced on success */
  outputs: string[];
  options: ToolOption[];
  /** registered processor key on the server */
  processor: string;
  popular?: boolean;
  /** format may degrade — surface a notice in the UI */
  formatNotice?: string;
  /** require explicit user consent before upload (privacy-sensitive AI tools) */
  consent?: string;
}

export interface FileMeta {
  id: string;
  name: string;
  size: number;
  ext: string;
  mime: string;
  createdAt: string;
  info?: Record<string, unknown>;
}

export type JobState = "queued" | "processing" | "done" | "error" | "cancelled";

export interface JobResult {
  fileId: string;
  name: string;
  size: number;
  ext: string;
  downloadUrl: string;
  previewUrl?: string;
}

export interface Job {
  id: string;
  tool: string;
  state: JobState;
  progress: number;
  stage: string;
  createdAt: string;
  updatedAt: string;
  inputs: FileMeta[];
  outputs: JobResult[];
  error?: string;
  options?: Record<string, unknown>;
  /** extra info shown to the user (e.g. compression stats) */
  message?: string;
}

export interface UploadResponse {
  file: FileMeta;
}
