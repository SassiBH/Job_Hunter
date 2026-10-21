import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { loadPrompt, renderTemplate, splitPrompt } from "@/lib/claude/prompts";

describe("renderTemplate", () => {
  it("substitutes variables, allowing spaces inside braces", () => {
    expect(renderTemplate("Hi {{name}}, {{ role }}!", { name: "Ada", role: "dev" })).toBe("Hi Ada, dev!");
  });

  it("throws on a missing variable instead of sending a broken prompt", () => {
    expect(() => renderTemplate("{{missing}}", {})).toThrow(/missing/);
  });

  it("does not re-expand braces that appear inside values", () => {
    expect(renderTemplate("{{a}}", { a: "{{b}}" })).toBe("{{b}}");
  });
});

describe("splitPrompt", () => {
  it("splits system and user sections", () => {
    const { system, user } = splitPrompt("<!-- system -->\nS\n<!-- user -->\nU");
    expect(system).toBe("S");
    expect(user).toBe("U");
  });

  it("rejects files without both markers", () => {
    expect(() => splitPrompt("just text", "x")).toThrow(/x/);
  });
});

describe("prompt files", () => {
  it("every file in /prompts has both sections", async () => {
    const dir = path.join(process.cwd(), "prompts");
    for (const file of await readdir(dir)) {
      if (!file.endsWith(".md")) continue;
      const source = await readFile(path.join(dir, file), "utf8");
      expect(() => splitPrompt(source, file)).not.toThrow();
    }
  });

  it("extract-profile renders with its variables", async () => {
    const { user } = await loadPrompt("extract-profile", { resume_text: "RESUME", file_kind: "PDF" });
    expect(user).toContain("<resume>\nRESUME\n</resume>");
    expect(user).toContain("PDF file");
  });
});
