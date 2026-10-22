import { readFile } from "node:fs/promises";
import path from "node:path";

// Prompt files live in /prompts as Markdown with two sections:
//   <!-- system -->  ...system prompt...
//   <!-- user -->    ...user message, with {{variables}}...
// Edit them freely; they are read from disk on every call.

const PROMPTS_DIR = path.join(process.cwd(), "prompts");

export interface RenderedPrompt {
  system: string;
  user: string;
}

export function renderTemplate(template: string, vars: Record<string, string>): string {
  return template.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_match, name: string) => {
    if (!(name in vars)) throw new Error(`Prompt variable "{{${name}}}" was not provided`);
    return vars[name];
  });
}

export function splitPrompt(source: string, name = "prompt"): RenderedPrompt {
  const systemMarker = source.indexOf("<!-- system -->");
  const userMarker = source.indexOf("<!-- user -->");
  if (systemMarker === -1 || userMarker === -1 || userMarker < systemMarker) {
    throw new Error(
      `Prompt "${name}" must contain a "<!-- system -->" section followed by a "<!-- user -->" section`,
    );
  }
  return {
    system: source.slice(systemMarker + "<!-- system -->".length, userMarker).trim(),
    user: source.slice(userMarker + "<!-- user -->".length).trim(),
  };
}

export async function loadPrompt(
  name: string,
  vars: Record<string, string>,
): Promise<RenderedPrompt> {
  // Windows checkouts may have CRLF line endings.
  const source = (await readFile(path.join(PROMPTS_DIR, `${name}.md`), "utf8")).replace(/\r\n/g, "\n");
  const { system, user } = splitPrompt(source, name);
  return { system: renderTemplate(system, vars), user: renderTemplate(user, vars) };
}
