// BYOK wizard — i18n catalog integrity.
// All guide text must live in the language config: every key present in `en`
// must exist in `om` and `am`, arrays must have equal lengths, and every
// {placeholder} token used in the English template must appear in the
// translated template (so interpolation never breaks across languages).
// om/am must stay flagged needsReview until native speakers sign off.

import { describe, expect, test } from "bun:test";
import {
  WIZARD_LANGUAGES,
  WIZARD_MESSAGES,
  formatWizardMessage,
} from "@/lib/i18n/wizard-messages";

function collect(value: unknown, path: string[] = []): {
  keys: Set<string>;
  arrays: Map<string, number>;
  strings: Map<string, string>;
} {
  const keys = new Set<string>();
  const arrays = new Map<string, number>();
  const strings = new Map<string, string>();
  const walk = (node: unknown, p: string[]) => {
    if (node === null || node === undefined) return;
    if (Array.isArray(node)) {
      const key = p.join(".");
      keys.add(key);
      arrays.set(key, node.length);
      return;
    }
    if (typeof node === "object") {
      for (const [k, v] of Object.entries(node)) walk(v, [...p, k]);
      return;
    }
    if (typeof node === "string") {
      const key = p.join(".");
      keys.add(key);
      strings.set(key, node);
      return;
    }
    keys.add(p.join("."));
  };
  walk(value, path);
  return { keys, arrays, strings };
}

describe("wizard i18n catalog", () => {
  const languages = ["en", "om", "am"] as const;

  test("exactly the three approved guide languages exist", () => {
    expect(WIZARD_LANGUAGES.map((l) => l.code)).toEqual(languages);
    expect(WIZARD_LANGUAGES.find((l) => l.code === "en")?.needsReview).toBe(false);
    // om/am are machine-drafted until native-speaker review.
    expect(WIZARD_LANGUAGES.find((l) => l.code === "om")?.needsReview).toBe(true);
    expect(WIZARD_LANGUAGES.find((l) => l.code === "am")?.needsReview).toBe(true);
  });

  test("every key in en exists in om and am (arrays with equal length)", () => {
    const en = collect(WIZARD_MESSAGES.en);
    for (const code of ["om", "am"] as const) {
      const other = collect(WIZARD_MESSAGES[code]);
      const missing = [...en.keys].filter((k) => !other.keys.has(k));
      const extra = [...other.keys].filter((k) => !en.keys.has(k));
      expect(missing, `${code} missing keys`).toEqual([]);
      expect(extra, `${code} extra keys`).toEqual([]);
      for (const [key, len] of en.arrays) {
        expect(other.arrays.get(key), `${code} ${key} length`).toBe(len);
      }
    }
  });

  test("every {placeholder} in en appears in the translated template", () => {
    const en = collect(WIZARD_MESSAGES.en);
    for (const code of ["om", "am"] as const) {
      const other = collect(WIZARD_MESSAGES[code]);
      for (const [key, template] of en.strings) {
        const tokens = [...template.matchAll(/\{(\w+)\}/g)].map((m) => m[1]);
        if (tokens.length === 0) continue;
        const translated = other.strings.get(key) ?? "";
        for (const token of tokens) {
          expect(translated).toContain(`{${token}}`);
        }
      }
    }
  });

  test("formatWizardMessage resolves tokens and keeps unknown ones visible", () => {
    expect(formatWizardMessage("Key ending {last4} is ready", { last4: "ab12" })).toBe(
      "Key ending ab12 is ready"
    );
    expect(formatWizardMessage("Step {n}: {title}", { n: "2" })).toBe("Step 2: {title}");
  });
});
