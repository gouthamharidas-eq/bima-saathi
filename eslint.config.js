'use strict';

// Flat ESLint config (ESLint 9). Correctness-focused — not a style bikeshed:
// the project has no formatter, so rules here catch real bugs (undeclared names,
// unused bindings, unreachable code), not whitespace.

const js = require('@eslint/js');
const globals = require('globals');

const rules = {
  'no-unused-vars': [
    'error',
    { args: 'none', caughtErrors: 'none', varsIgnorePattern: '^_' },
  ],
  'no-empty': ['error', { allowEmptyCatch: true }], // best-effort catches are intentional
};

module.exports = [
  { ignores: ['node_modules/**', 'designs/**', 'demo-media/**'] },
  js.configs.recommended,
  {
    // Node server, libraries, tests and this config (CommonJS).
    files: ['server.js', 'lib/**/*.js', 'test/**/*.js', 'eslint.config.js'],
    languageOptions: {
      sourceType: 'commonjs',
      ecmaVersion: 2023,
      globals: { ...globals.node },
    },
    rules,
  },
  {
    // Browser frontend — plain script, no build step.
    files: ['public/**/*.js'],
    languageOptions: {
      sourceType: 'script',
      ecmaVersion: 2021,
      globals: { ...globals.browser },
    },
    rules,
  },
];
