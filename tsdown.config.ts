import { defineConfig } from 'tsdown'

export default defineConfig((_, { ci }) => ({
  entry: 'src/index.ts',
  dts: true,
  tsconfig: 'tsconfig.app.json',
  exports: true,
  fromVite: true,
  deps: {
    neverBundle: ['vue', 'vue-router']
  },
  minify: ci,
  sourcemap: ci,
}))