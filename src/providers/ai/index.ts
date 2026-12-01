import type { AIProvider } from "./types";
import { MockAIProvider } from "./mock";
import { AnthropicAIProvider } from "./anthropic";

export * from "./types";
export { maskIdNumbers, maskDeep } from "./mask";

let provider: AIProvider | null = null;

/** Claude when ANTHROPIC_API_KEY is set (and AI_PROVIDER isn't "mock"); otherwise the deterministic mock. */
export function getAIProvider(): AIProvider {
  if (!provider) {
    provider = process.env.ANTHROPIC_API_KEY && process.env.AI_PROVIDER !== "mock" ? new AnthropicAIProvider() : new MockAIProvider();
  }
  return provider;
}
