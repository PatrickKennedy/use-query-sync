/// <reference types="vitest" />
// vite.config.js

import { defineConfig, mergeConfig } from 'vitest/config'

import { baseConfig } from './vite.config.js'

// https://vitejs.dev/config/
export default mergeConfig(
  baseConfig,
  defineConfig({
    test: {
      typecheck: {
        enabled: true,
        include: ['src/**/*.spec-d.ts'],
        tsconfig: 'tsconfig.vitest.json',
      },
      environment: 'jsdom',
      globals: true,
      setupFiles: ['./tests/router-mock-setup.ts', './tests/setup.ts'],
      expect: {
        requireAssertions: true,
      },
    },
  })
)
