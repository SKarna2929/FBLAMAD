// ESLint flat config (ESLint 9+). Expo's preset covers React, hooks and TypeScript rules.
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  {
    ignores: ['node_modules/**', '.expo/**', 'dist/**', 'coverage/**'],
  },
  {
    files: ['src/services/budgetCapService.ts'],
    rules: {
      // Private budget caps must never reach the cloud: this file may not import Supabase or sync.
      'no-restricted-imports': ['error', { patterns: ['@supabase/*', '@/config/supabase*', '@/data/supabase*', '@/data/session', '@/services/sync*'] }],
    },
  },
]);
