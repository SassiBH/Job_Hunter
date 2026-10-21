import type { GetJsonOptions, SourceContext } from "@/lib/sources/types";

/**
 * A SourceContext that serves canned responses and records requests.
 * Responses are looked up by cacheKey when given (keyed APIs), else by URL;
 * strings are served to getText, other values to getJson.
 */
export function fakeContext(responses: Record<string, unknown>) {
  const requests: { url: string; options: GetJsonOptions }[] = [];
  const logs: string[] = [];
  const lookup = (url: string, options: GetJsonOptions) => {
    requests.push({ url, options });
    const key = options.cacheKey ?? url;
    if (!(key in responses)) throw new Error(`Unexpected request: ${key}`);
    return responses[key];
  };
  const ctx: SourceContext = {
    async getJson<T>(url: string, options: GetJsonOptions) {
      return lookup(url, options) as T;
    },
    async getText(url: string, options: GetJsonOptions) {
      return String(lookup(url, options));
    },
    log: (message) => logs.push(message),
  };
  return { ctx, requests, logs };
}

export const emptyQuery = { titles: [], skills: [] };
