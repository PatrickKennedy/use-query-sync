// vite.config.js
import { fileURLToPath } from 'node:url'

import Vue from '@vitejs/plugin-vue'
import AutoImport from 'unplugin-auto-import/vite'
import { defineConfig, mergeConfig } from 'vite'

// import * as childProcess from 'child_process'
// import * as fs from 'fs'

// let lastCommitRef = ''
// try {
//   lastCommitRef = childProcess
//     .execSync('git rev-parse --short HEAD')
//     .toString()
//     .trim()
// } catch (e) {
//   console.error(e)
// }

// const packageJson = fs.readFileSync('./package.json')
// const version = JSON.parse(packageJson).version || '0'

// // Update env variables to make them available in the app via import.meta.env
// process.env.VITE_VERSION = version
// process.env.VITE_COMMIT_REF = lastCommitRef
// process.env.VITE_BUILD_TIMESTAMP = Date.now()
// process.env.VITE_DEPLOY_ID = process.env.DEPLOY_ID

export const baseConfig = defineConfig({
  plugins: [
    Vue({ features: { optionsAPI: false } }),
    // Checker({ vueTsc: true }),

    // https://github.com/antfu/unplugin-auto-import
    AutoImport({
      // targets to transform
      include: [
        /\.[tj]sx?$/, // .ts, .tsx, .js, .jsx
      ],

      imports: ['vue', 'vue-router'],
      dts: true,
      eslintrc: {
        enabled: true,
      },
    }),
  ],
})

// https://vitejs.dev/config/
export default mergeConfig(
  baseConfig,
  defineConfig({
    build: {
      sourcemap: true,
    },
  })
)
