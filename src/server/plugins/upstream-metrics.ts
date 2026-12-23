import { defineNitroPlugin } from "nitropack/runtime";
import {
  ensureMetricsStore,
  flushUpstreamMetrics,
  pruneUpstreamMetrics,
} from "../upstreamMetricsStore";

const FLUSH_INTERVAL_MS = 60_000;
const PRUNE_INTERVAL_MS = 60 * 60 * 1000;

export default defineNitroPlugin((nitro) => {
  let running = false;
  let lastPruneAt = 0;

  const tick = async () => {
    if (running) return;
    running = true;
    try {
      await flushUpstreamMetrics();
      if (Date.now() - lastPruneAt >= PRUNE_INTERVAL_MS) {
        lastPruneAt = Date.now();
        await pruneUpstreamMetrics();
      }
    } catch (error) {
      console.error("[metrics] flush failed:", error);
    } finally {
      running = false;
    }
  };

  void ensureMetricsStore().catch((error) => {
    console.error("[metrics] migration failed:", error);
  });

  const timer = setInterval(() => {
    void tick();
  }, FLUSH_INTERVAL_MS);
  timer.unref?.();

  nitro.hooks.hook("close", async () => {
    clearInterval(timer);
    await tick();
  });

  process.once("SIGTERM", () => {
    void tick();
  });
});
