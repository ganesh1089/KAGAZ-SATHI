import { GoogleGenAI } from "@google/genai";

export const PRIMARY_MODEL = "gemini-3.1-flash-lite";
export const FALLBACK_MODEL = "gemini-4-hydrogen";

export interface KeyPoolStatus {
  poolSize: number;
  activeSlot: number;
  autoSwitchReady: boolean;
  primaryModel: string;
  fallbackModel: string;
}

export interface KeyExecutionMeta {
  activeSlot: number;
  poolSize: number;
  failoverOccurred: boolean;
  switchedFromSlot?: number;
  modelUsed: string;
  elapsedMs: number;
}

interface KeyEntry {
  slot: number;
  apiKey: string;
}

const FAST_PER_KEY_TIMEOUT_MS = 10000;
const FINAL_ATTEMPT_TIMEOUT_MS = 16000;
const RETRY_DELAY_MS = 1500;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function raceWithTimeout<T>(
  task: (signal: AbortSignal) => Promise<T>,
  timeoutMs: number
): Promise<T> {
  const controller = new AbortController();

  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      controller.abort();
      reject(new Error(`KEY_TIMEOUT_${timeoutMs}MS`));
    }, timeoutMs);

    task(controller.signal)
      .then((value) => {
        clearTimeout(timer);
        resolve(value);
      })
      .catch((err) => {
        clearTimeout(timer);
        reject(err);
      });
  });
}

class GeminiKeyPoolManager {
  private roundRobinCursor = 0;
  private lastActiveSlot = 1;

  private loadKeyEntries(): KeyEntry[] {
    const numberedKeys: Array<{ num: number; raw: string }> = [];

    for (const [envName, envVal] of Object.entries(process.env)) {
      const match = /^GEMINI_API_KEY_(\d+)$/.exec(envName);
      if (match && typeof envVal === "string") {
        const cleaned = envVal.trim();
        if (cleaned && cleaned !== "MY_GEMINI_API_KEY") {
          numberedKeys.push({ num: Number(match[1]), raw: cleaned });
        }
      }
    }

    numberedKeys.sort((a, b) => a.num - b.num);

    const seen = new Set<string>();
    const pool: KeyEntry[] = [];

    const primary = (process.env.GEMINI_API_KEY ?? "").trim();
    if (primary && primary !== "MY_GEMINI_API_KEY" && !seen.has(primary)) {
      seen.add(primary);
      pool.push({ slot: pool.length + 1, apiKey: primary });
    }

    for (const item of numberedKeys) {
      if (!seen.has(item.raw)) {
        seen.add(item.raw);
        pool.push({ slot: pool.length + 1, apiKey: item.raw });
      }
    }

    return pool;
  }

  public getStatus(): KeyPoolStatus {
    const pool = this.loadKeyEntries();
    return {
      poolSize: Math.max(pool.length, 0),
      activeSlot: pool.length > 0 ? this.lastActiveSlot : 0,
      autoSwitchReady: pool.length > 0,
      primaryModel: PRIMARY_MODEL,
      fallbackModel: FALLBACK_MODEL,
    };
  }

  private createClient(apiKey: string): GoogleGenAI {
    return new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build",
        },
      },
    });
  }

  private getErrorStatus(err: unknown): number {
    if (typeof err === "object" && err !== null && "status" in err) {
      return Number((err as { status?: unknown }).status) || 0;
    }
    return 0;
  }

  private isModelNotFoundError(err: unknown): boolean {
    const status = this.getErrorStatus(err);
    const message = err instanceof Error ? err.message : String(err);
    return status === 404 || /NOT_FOUND|not found|is not supported/i.test(message);
  }

  private isFailoverError(err: unknown): boolean {
    const message = err instanceof Error ? err.message : String(err);
    const status = this.getErrorStatus(err);

    return (
      status === 429 ||
      status === 403 ||
      status === 404 ||
      (status >= 500 && status < 600) ||
      /KEY_TIMEOUT|ABORT|RESOURCE_EXHAUSTED|429|quota|rate limit|NOT_FOUND|ECONNRESET|ETIMEDOUT|fetch failed|network/i.test(
        message
      )
    );
  }

  /**
   * Executes a Gemini API call using round-robin key rotation on PRIMARY_MODEL
   * (`gemini-2.5-flash-lite`) with automatic fallback to FALLBACK_MODEL (`gemini-2.5-flash`).
   * Waits 1.5 seconds between retries so requests never burst all keys simultaneously.
   */
  public async executeWithRotation<T>(
    operation: (
      ai: GoogleGenAI,
      model: string,
      abortSignal: AbortSignal
    ) => Promise<T>
  ): Promise<{ result: T; keyMeta: KeyExecutionMeta }> {
    const startedAt = Date.now();
    const pool = this.loadKeyEntries();
    if (pool.length === 0) {
      throw new Error(
        "No Gemini API key is configured. Please set GEMINI_API_KEY in Settings > Secrets."
      );
    }

    const startIndex = this.roundRobinCursor % pool.length;
    this.roundRobinCursor = (this.roundRobinCursor + 1) % pool.length;
    const firstSlot = pool[startIndex].slot;

    const modelsToTry = [PRIMARY_MODEL, FALLBACK_MODEL];
    let lastError: unknown;
    let totalAttempts = 0;

    for (let mIdx = 0; mIdx < modelsToTry.length; mIdx++) {
      const model = modelsToTry[mIdx];
      const isLastModel = mIdx === modelsToTry.length - 1;

      for (let kOffset = 0; kOffset < pool.length; kOffset++) {
        const entry = pool[(startIndex + kOffset) % pool.length];
        const isLastKeyInModel = kOffset === pool.length - 1;
        const isFinalOverallAttempt = isLastModel && isLastKeyInModel;

        // Wait 1.5 seconds between retries so we don't burst all keys at once
        if (totalAttempts > 0) {
          await sleep(RETRY_DELAY_MS);
        }
        totalAttempts += 1;

        const ai = this.createClient(entry.apiKey);
        const timeoutMs = isFinalOverallAttempt
          ? FINAL_ATTEMPT_TIMEOUT_MS
          : FAST_PER_KEY_TIMEOUT_MS;

        try {
          const result = await raceWithTimeout(
            (signal) => operation(ai, model, signal),
            timeoutMs
          );
          this.lastActiveSlot = entry.slot;
          return {
            result,
            keyMeta: {
              activeSlot: entry.slot,
              poolSize: pool.length,
              failoverOccurred: totalAttempts > 1,
              switchedFromSlot:
                entry.slot !== firstSlot ? firstSlot : undefined,
              modelUsed: model,
              elapsedMs: Date.now() - startedAt,
            },
          };
        } catch (err: unknown) {
          lastError = err;

          // If this model itself isn't available (404), jump straight to the fallback model
          if (this.isModelNotFoundError(err) && !isLastModel) {
            break;
          }

          const canRetry = this.isFailoverError(err) && !isFinalOverallAttempt;
          if (!canRetry) {
            throw err;
          }
        }
      }
    }

    throw lastError;
  }
}

export const geminiKeyPool = new GeminiKeyPoolManager();
