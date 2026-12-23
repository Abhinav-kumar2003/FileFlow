import { spawn } from "child_process";
import { EXTERNAL_BINARIES, PYTHON_BIN } from "./config";

/**
 * Hardened child-process helpers.
 * - never a shell: every argument is passed as an array element (no injection)
 * - hard timeouts kill runaway processes
 * - output size capped
 */

export interface RunResult {
  code: number;
  stdout: string;
  stderr: string;
}

export function run(
  cmd: string,
  args: string[],
  opts: { timeoutMs?: number; cwd?: string; maxStdout?: number } = {}
): Promise<RunResult> {
  const { timeoutMs = 300_000, cwd, maxStdout = 2_000_000 } = opts;
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { cwd, stdio: ["ignore", "pipe", "pipe"] });
    let stdout = "";
    let stderr = "";
    let done = false;
    const timer = setTimeout(() => {
      if (!done) {
        child.kill("SIGKILL");
        done = true;
        reject(new Error(`${cmd} timed out after ${Math.round(timeoutMs / 1000)}s`));
      }
    }, timeoutMs);

    child.stdout.on("data", (d: Buffer) => {
      if (stdout.length < maxStdout) stdout += d.toString();
    });
    child.stderr.on("data", (d: Buffer) => {
      if (stderr.length < 200_000) stderr += d.toString();
    });
    child.on("error", (e) => {
      if (!done) {
        done = true;
        clearTimeout(timer);
        reject(new Error(`Failed to start ${cmd}: ${e.message}`));
      }
    });
    child.on("close", (code) => {
      if (!done) {
        done = true;
        clearTimeout(timer);
        resolve({ code: code ?? -1, stdout, stderr });
      }
    });
  });
}

export function python(args: string[], opts: { timeoutMs?: number; cwd?: string } = {}) {
  return run(PYTHON_BIN, args, opts);
}

/** Spawn with live line-by-line stdout access (for ffmpeg -progress parsing). */
export function runLive(
  cmd: string,
  args: string[],
  onLine: (line: string) => void,
  opts: { timeoutMs?: number } = {}
): Promise<{ code: number; stderr: string }> {
  const { timeoutMs = 600_000 } = opts;
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { stdio: ["ignore", "pipe", "pipe"] });
    let stderr = "";
    let done = false;
    let buf = "";
    const timer = setTimeout(() => {
      if (!done) {
        child.kill("SIGKILL");
        done = true;
        reject(new Error(`${cmd} timed out after ${Math.round(timeoutMs / 1000)}s`));
      }
    }, timeoutMs);
    child.stdout.on("data", (d: Buffer) => {
      buf += d.toString();
      const parts = buf.split(/[\r\n]+/);
      buf = parts.pop() ?? "";
      for (const line of parts) onLine(line);
    });
    child.stderr.on("data", (d: Buffer) => {
      if (stderr.length < 100_000) stderr += d.toString();
    });
    child.on("error", (e) => {
      if (!done) {
        done = true;
        clearTimeout(timer);
        reject(new Error(`Failed to start ${cmd}: ${e.message}`));
      }
    });
    child.on("close", (code) => {
      if (!done) {
        done = true;
        clearTimeout(timer);
        resolve({ code: code ?? -1, stderr });
      }
    });
  });
}

/** LibreOffice headless conversion with an isolated user profile per call. */
export async function sofficeConvert(
  inputPath: string,
  targetSpec: string,
  outDir: string,
  timeoutMs = 240_000
): Promise<string> {
  const profile = `/tmp/lo-profile-${Math.random().toString(36).slice(2, 8)}`;
  const res = await run(
    EXTERNAL_BINARIES.soffice,
    [
      "--headless",
      "--norestore",
      "--nolockcheck",
      "--nodefault",
      `-env:UserInstallation=file://${profile}`,
      "--convert-to",
      targetSpec,
      "--outdir",
      outDir,
      inputPath,
    ],
    { timeoutMs }
  );
  if (res.code !== 0) {
    throw new Error(`Document conversion failed: ${res.stderr.slice(0, 400) || "unknown error"}`);
  }
  return profile;
}

/** Normalize "90", "1:23", "67.5" into seconds for ffmpeg -ss/-t. */
export function parseTime(s: string | undefined, fallback: number | null): number | null {
  if (s === undefined || s === null || String(s).trim() === "") return fallback;
  const str = String(s).trim();
  if (/^\d+(\.\d+)?$/.test(str)) return Number(str);
  const m = str.match(/^(?:(\d+):)?(\d{1,2}):(\d{1,2}(?:\.\d+)?)$/);
  if (m) return Number(m[1] || 0) * 3600 + Number(m[2]) * 60 + Number(m[3]);
  throw new Error(`Invalid time value: “${s}”`);
}
