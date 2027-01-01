import js from "@eslint/js";
import tseslint from "typescript-eslint";

export default tseslint.config(
  {
    ignores: ["dist/**", "site-dist/**", "pages-dist/**", "node_modules/**", "coverage/**", "playground/**", "editors/**", "prelaunch/dist-direct/**"],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ["**/*.ts"],
    rules: {
      "@typescript-eslint/no-unused-vars": [
        "error",
        { argsIgnorePattern: "^_", varsIgnorePattern: "^_" },
      ],
      "@typescript-eslint/consistent-type-imports": [
        "error",
        { prefer: "type-imports", fixStyle: "inline-type-imports" },
      ],
    },
  },
  {
    files: ["prelaunch/**/*.{js,mjs}"],
    languageOptions: {
      globals: Object.fromEntries([
        "AbortSignal", "Buffer", "console", "crypto", "document", "fetch", "history",
        "location", "process", "Request", "Response", "sessionStorage", "TextDecoder",
        "TextEncoder", "URL", "URLSearchParams", "window",
      ].map(name => [name, "readonly"])),
    },
    rules: { "no-empty": ["error", { allowEmptyCatch: true }] },
  },
  {
    files: ["scripts/**/*.mjs", "eslint.config.js", "vitest.config.ts"],
    languageOptions: {
      globals: {
        console: "readonly",
        process: "readonly",
      },
    },
  },
);
