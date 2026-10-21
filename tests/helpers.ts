import type { GetJsonOptions, SourceContext } from "@/lib/sources/types";

/** A SourceContext that serves canned responses by URL and records requests. */
export function fakeContext(responses: Record<string, unknown>) {
  const requests: { url: string; options: GetJsonOptions }[] = [];
  const logs: string[] = [];
  const ctx: SourceContext = {
    async getJson<T>(url: string, options: GetJsonOptions) {
      requests.push({ url, options });
      if (!(url in responses)) throw new Error(`Unexpected request: ${url}`);
      return responses[url] as T;
    },
    log: (message) => logs.push(message),
  };
  return { ctx, requests, logs };
}

export const emptyQuery = { titles: [], skills: [] };
