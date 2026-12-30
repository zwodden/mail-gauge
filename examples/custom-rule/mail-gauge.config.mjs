import { defineRule } from "../../dist/index.js";

export default {
  preset: "standard",
  customRules: [
    defineRule(
      {
        id: "custom-brand-mention",
        category: "content",
        severity: "warning",
        title: "Missing Harbor and Pine mention",
        summary: "Example custom rule for local checks.",
        rationale: "Teams can add project-specific checks without forking PreMailCheck.",
        fix: "Mention the fictional Harbor and Pine brand in the email body.",
      },
      (ctx) => (ctx.source.includes("Harbor and Pine") ? [] : [{ message: "The email does not mention Harbor and Pine.", line: 1, column: 1 }]),
    ),
  ],
};
