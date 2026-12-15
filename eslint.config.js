import js from "@eslint/js";
import ts from "typescript-eslint";
export default [
  { ignores: ["dist/**", "dist-labs/**", "coverage/**"] },
  js.configs.recommended,
  ...ts.configs.recommended,
  {
    files: ["src/core/**/*.{ts,tsx}"],
    ignores: ["**/*.test.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              regex: "^(?!\\.)",
              message: "Use relative imports within the portable core.",
            },
          ],
        },
      ],
    },
  },
  {
    files: ["src/app/**/*.{ts,tsx}", "src/main.tsx"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              regex: "(^|/)core/(?!index$)",
              message: "Use the public core entry point.",
            },
          ],
        },
      ],
    },
  },
];
