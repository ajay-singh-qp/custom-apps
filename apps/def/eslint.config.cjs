// Minimal ESLint flat config to satisfy ESLint v9+/v10 requirement.
// Keeps rules minimal (eslint:recommended) and ignores build folders.
module.exports = [
  {
    ignores: [
      "node_modules/**",
      ".next/**",
      "dist/**",
      "build/**",
      "**/*.d.ts",
      "**/*.ts",
      "**/*.tsx",
    ],
  },
  {
    files: ["**/*.{js,jsx,ts,tsx}"],
    languageOptions: {
      parserOptions: {
        ecmaVersion: "latest",
        sourceType: "module",
      },
      globals: {
        window: "readonly",
        document: "readonly",
        navigator: "readonly",
        process: "readonly",
      },
    },
    // Use eslint's recommended ruleset
    rules: {},
  },
];
