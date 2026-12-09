module.exports = {
  root: true,
  env: { browser: true, es2022: true, node: true },
  extends: [
    "eslint:recommended",
    "plugin:react/recommended",
    "plugin:react/jsx-runtime",
    "plugin:react-hooks/recommended",
  ],
  parserOptions: { ecmaVersion: "latest", sourceType: "module" },
  settings: { react: { version: "18.2" } },
  plugins: ["react-refresh"],
  rules: {
    "react/prop-types": "off",
    "react-refresh/only-export-components": "warn",
  },
  ignorePatterns: ["dist", "node_modules", "public/sw.js"],
  overrides: [
    { files: ["extension/**"], globals: { chrome: "readonly" } },
    // Hook-only modules are fine to export from .jsx files.
    { files: ["src/components/Citations.jsx"], rules: { "react-refresh/only-export-components": "off" } },
  ],
};
