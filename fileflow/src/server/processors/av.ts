import { EXTERNAL_BINARIES } from "../config";
import type { Processor, ProcessorCtx } from "../queue";
import { run, runLive, parseTime } from "../proc";
import { uploadPath } from "../storage";
import {
  baseName,
  makeZip,
  outName,
  registerFile,
  workdir,
} from "./util";

/** Audio & video processors — real FFmpeg work with progress reporting. */

const AUDIO_CODECS: Record<string, string[]> = {
  mp3: ["-c:a", "libmp3lame"],
  wav: ["-c:a", "pcm_s16le"],
  aac: ["-c:a", "aac"],
  m4a: ["-c:a", "aac"],
  flac: ["-c:a", "flac"],
  ogg: ["-c:a", "libvorbis"],
  opus: ["-c:a", "libopus"],
  wma: ["-c:a", "wmav2"],
};

async function probeDuration(path: string): Promise<number | null> {
  const res = await run(EXTERNAL_BINARIES.ffprobe, [
    "-v", "error",
    "-show_entries", "format=duration",
    "-of", "default=noprint_wrappers=1:nokey=1",
    path,
  ], { timeoutMs: 60_000 });
  const d = Number(res.stdout.trim());
  return Number.isFinite(d) && d > 0 ? d : null;
}

/** wire ffmpeg -progress into job progress */
function ffProgress(ctx: ProcessorCtx, label: string, duration: number | null) {
  return (line: string) => {
    const m = line.match(/^out_time_us=(\d+)/) || line.match(/^out_time_ms=(\d+)/);
    if (m && duration) {
      const secs = Number(m[1]) / 1_000_000;
      const pct = 8 + Math.min(88, (secs / duration) * 80);
      ctx.setProgress(pct, `${label} ${Math.round((secs / duration) * 100)}%`);
    } else if (line.startsWith("progress=continue") && !duration) {
      ctx.setProgress(50, `${label}…`);
    }
  };
}

function buildAudioArgs(input: string, output: string, opts: { format: string; bitrate: string; sampleRate: string }): string[] {
  const args = ["-y", "-i", input, "-vn"];
  const codec = AUDIO_CODECS[opts.format];
  if (!codec) throw new Error(`Unsupported audio format: ${opts.format}`);
  args.push(...codec);
  if (opts.bitrate !== "auto" && !["wav", "flac"].includes(opts.format)) {
    args.push("-b:a", opts.bitrate);
  }
  if (opts.sampleRate !== "auto") {
    args.push("-ar", opts.sampleRate);
  }
  args.push(output);
  return args;
}

export const avProcessors: Record<string, Processor> = {
  "av.audioConvert": async (ctx) => {
    const format = String(ctx.options.format ?? "mp3");
    const bitrate = String(ctx.options.bitrate ?? "auto");
    const sampleRate = String(ctx.options.sampleRate ?? "auto");
    const outputs = [];
    let idx = 0;
    for (const input of ctx.inputs) {
      idx++;
      const dir = workdir(ctx);
      const output = `${dir}/${idx}.${format}`;
      ctx.setProgress(8, `Converting ${input.name}…`);
      const duration = await probeDuration(uploadPath(input.id));
      const args = buildAudioArgs(uploadPath(input.id), output, { format, bitrate, sampleRate });
      await runLive(EXTERNAL_BINARIES.ffmpeg, args, ffProgress(ctx, "Converting", duration), {
        timeoutMs: ctx.signalTimeoutMs,
      });
      outputs.push(await registerFile(ctx, output, outName(input, "", format), `audio/${format === "mp3" ? "mpeg" : format}`));
    }
    return { outputs };
  },

  "av.trim": async (ctx) => {
    const input = ctx.inputs[0];
    const isVideo = /\.(mp4|mov|avi|mkv|webm|wmv|m4v|mpg|mpeg|3gp|ts|flv)$/i.test(input.name) || input.ext.match(/^(mp4|mov|avi|mkv|webm|wmv|m4v|mpg|mpeg|3gp|ts|flv)$/);
    const start = parseTime(String(ctx.options.start ?? "0"), 0) ?? 0;
    const end = parseTime(ctx.options.end as string | undefined, null);
    if (end !== null && end <= start) throw new Error("“End” must come after “Start”.");
    const dir = workdir(ctx);
    let format = String(ctx.options.format ?? "keep");
    if (format === "keep") {
      format = input.ext.match(/^(mp4|mov|avi|mkv|webm|m4v|mpg|mpeg|3gp|ts|flv|wmv)$/) ? (["mpg", "mpeg", "3gp", "ts", "wmv"].includes(input.ext) ? "mp4" : input.ext) : input.ext.match(/^(mp3|wav|aac|flac|ogg|oga|m4a|opus)$/) ? input.ext.replace("oga", "ogg") : "mp4";
    }
    const output = `${dir}/trim.${format}`;
    const duration = await probeDuration(uploadPath(input.id));
    ctx.setProgress(8, "Trimming…");
    const args = ["-y", "-ss", String(start)];
    if (end !== null) args.push("-to", String(end));
    args.push("-i", uploadPath(input.id));
    if (isVideo) {
      // re-encode for frame accuracy but keep it fast
      const vcodec = format === "webm" ? ["-c:v", "libvpx-vp9", "-deadline", "realtime", "-cpu-used", "5"] : ["-c:v", "libx264", "-preset", "faster", "-crf", "23"];
      const acodec = ["-c:a", format === "webm" ? "libopus" : "aac"];
      args.push(...vcodec, ...acodec, "-movflags", "+faststart");
    } else {
      const codec = AUDIO_CODECS[format];
      if (codec) args.push(...codec);
    }
    args.push(output);
    await runLive(EXTERNAL_BINARIES.ffmpeg, args, ffProgress(ctx, "Trimming", duration ? Math.min(end ?? duration, duration) - start : null), {
      timeoutMs: ctx.signalTimeoutMs,
    });
    const meta = await registerFile(ctx, output, outName(input, "trim", format), `video/${format}`);
    return { outputs: [meta], message: `Trimmed to ${start}s → ${end !== null ? end + "s" : "end"}.` };
  },

  "av.videoConvert": async (ctx) => {
    const format = String(ctx.options.format ?? "mp4");
    const resolution = String(ctx.options.resolution ?? "keep");
    const fps = String(ctx.options.fps ?? "keep");
    const quality = String(ctx.options.quality ?? "balanced");
    const outputs = [];
    let idx = 0;
    for (const input of ctx.inputs) {
      idx++;
      const dir = workdir(ctx);
      const output = `${dir}/${idx}.${format}`;
      const duration = await probeDuration(uploadPath(input.id));
      ctx.setProgress(8, `Converting ${input.name}…`);
      const finalArgs = ["-y", "-i", uploadPath(input.id)];
      if (fps !== "keep") finalArgs.push("-r", fps);
      if (resolution !== "keep") {
        finalArgs.push("-vf", `scale=-2:${resolution}`);
      }
      if (format === "mp4") {
        const crf = quality === "high" ? 18 : quality === "small" ? 30 : 23;
        finalArgs.push("-c:v", "libx264", "-preset", quality === "high" ? "slow" : quality === "small" ? "faster" : "medium", "-crf", String(crf), "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "160k", "-movflags", "+faststart");
      } else if (format === "webm") {
        const crf = quality === "high" ? 30 : quality === "small" ? 42 : 35;
        finalArgs.push("-c:v", "libvpx-vp9", "-deadline", "realtime", "-cpu-used", "5", "-crf", String(crf), "-b:v", "0", "-c:a", "libopus", "-b:a", "128k");
      } else if (format === "mov") {
        finalArgs.push("-c:v", "libx264", "-preset", "medium", "-crf", "20", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "160k");
      } else if (format === "mkv") {
        finalArgs.push("-c:v", "libx264", "-preset", "medium", "-crf", "22", "-c:a", "aac", "-b:a", "160k");
      } else if (format === "avi") {
        finalArgs.push("-c:v", "mpeg4", "-vtag", "xvid", "-qscale:v", quality === "high" ? "3" : "5", "-c:a", "libmp3lame", "-b:a", "160k");
      } else {
        throw new Error(`Unsupported video format: ${format}`);
      }
      finalArgs.push(output);
      await runLive(EXTERNAL_BINARIES.ffmpeg, finalArgs, ffProgress(ctx, "Converting", duration), {
        timeoutMs: ctx.signalTimeoutMs,
      });
      outputs.push(await registerFile(ctx, output, outName(input, "", format), `video/${format}`));
    }
    return { outputs };
  },

  "av.videoToGif": async (ctx) => {
    const input = ctx.inputs[0];
    const start = Math.max(0, Number(ctx.options.start ?? 0));
    const duration = Math.max(1, Math.min(60, Number(ctx.options.duration ?? 5)));
    const width = Math.max(64, Math.min(1920, Number(ctx.options.width ?? 480)));
    const fps = String(ctx.options.fps ?? "12");
    const dir = workdir(ctx);
    const output = `${dir}/out.gif`;
    ctx.setProgress(10, "Analyzing colors…");
    // two-pass palette for high quality
    await run(EXTERNAL_BINARIES.ffmpeg, [
      "-y", "-ss", String(start), "-t", String(duration), "-i", uploadPath(input.id),
      "-vf", `fps=${fps},scale=${width}:-2:flags=lanczos,palettegen=max_colors=128`,
      dir + "/palette.png",
    ], { timeoutMs: ctx.signalTimeoutMs });
    ctx.setProgress(40, "Generating GIF…");
    await run(EXTERNAL_BINARIES.ffmpeg, [
      "-y", "-ss", String(start), "-t", String(duration), "-i", uploadPath(input.id),
      "-i", dir + "/palette.png",
      "-lavfi", `fps=${fps},scale=${width}:-2:flags=lanczos[x];[x][1:v]paletteuse=dither=bayer:bayer_scale=3`,
      "-loop", "0",
      output,
    ], { timeoutMs: ctx.signalTimeoutMs });
    ctx.setProgress(85, "Saving…");
    const meta = await registerFile(ctx, output, outName(input, "", "gif"), "image/gif");
    return { outputs: [meta], message: `${duration}s @ ${fps} fps, ${width}px wide.` };
  },

  "av.extractAudio": async (ctx) => {
    const format = String(ctx.options.format ?? "mp3");
    const bitrate = String(ctx.options.bitrate ?? "auto");
    const outputs = [];
    let idx = 0;
    for (const input of ctx.inputs) {
      idx++;
      const dir = workdir(ctx);
      const output = `${dir}/${idx}.${format}`;
      const duration = await probeDuration(uploadPath(input.id));
      ctx.setProgress(8, `Extracting from ${input.name}…`);
      const args = ["-y", "-i", uploadPath(input.id), "-vn", ...(AUDIO_CODECS[format] || ["-c:a", "libmp3lame"])];
      if (bitrate !== "auto" && !["wav", "flac"].includes(format)) args.push("-b:a", bitrate);
      args.push(output);
      await runLive(EXTERNAL_BINARIES.ffmpeg, args, ffProgress(ctx, "Extracting", duration), {
        timeoutMs: ctx.signalTimeoutMs,
      });
      outputs.push(await registerFile(ctx, output, outName(input, "", format), `audio/${format === "mp3" ? "mpeg" : format}`));
    }
    return { outputs };
  },
};

export type AvProcessors = typeof avProcessors;
