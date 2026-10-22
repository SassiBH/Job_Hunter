import { AsyncLocalStorage } from "node:async_hooks";

// The signed-in user and their AI settings for the current request. Set once
// per request by withUser() (src/lib/auth/route.ts); background tasks started
// during the request keep it, because AsyncLocalStorage follows promises and
// timers. Library code reads it with currentUserId() / currentAi().

export type AiProvider = "anthropic" | "gemini" | "ollama";

export interface AiConfig {
  provider: AiProvider;
  /** Where the config came from, for messages: the user's own key, or the server's default. */
  source: "user" | "server";
  geminiKey?: string;
  geminiModel?: string;
}

export interface RequestContext {
  userId: string;
  ai: AiConfig;
}

const storage = new AsyncLocalStorage<RequestContext>();

export function runWithContext<T>(context: RequestContext, fn: () => T): T {
  return storage.run(context, fn);
}

export class NoUserContextError extends Error {
  constructor() {
    super("No signed-in user for this operation");
    this.name = "NoUserContextError";
  }
}

export function currentContext(): RequestContext {
  const context = storage.getStore();
  if (!context) throw new NoUserContextError();
  return context;
}

export function currentUserId(): string {
  return currentContext().userId;
}

export function currentAi(): AiConfig {
  return currentContext().ai;
}
