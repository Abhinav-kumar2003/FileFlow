/**
 * Runs once when the Next.js server boots (Node runtime):
 * - ensures data directories exist
 * - starts the TTL cleanup loop that deletes expired uploads/outputs
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { ensureDirs } = await import("./server/config");
  const { cleanupExpired } = await import("./server/storage");
  const { flush } = await import("./server/store");

  ensureDirs();

  const tick = async () => {
    try {
      const { files } = await cleanupExpired();
      if (files > 0) {
        console.log(`[fileflow] TTL cleanup removed ${files} expired file(s)`);
      }
      await flush();
    } catch (e) {
      console.error("[fileflow] cleanup error", e);
    }
  };

  setInterval(() => void tick(), 10 * 60_000).unref?.();
  setTimeout(() => void tick(), 30_000).unref?.();
}
