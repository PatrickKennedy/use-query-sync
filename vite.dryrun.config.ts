import config from './vite.config'

// Will fully build the app but won't write to disk
// https://vitejs.dev/config/build-options.html#build-write
config.build.write = false
config.build.sourcemap = false

export default config
