import { config } from '@vue/test-utils'
import {
  createRouterMock,
  injectRouterMock,
  VueRouterMock,
} from 'vue-router-mock'

// create one router per test file
const router = createRouterMock()
// eslint-disable-next-line vitest/require-top-level-describe
beforeEach(() => {
  router.reset() // reset the router state
  injectRouterMock(router)
})

// Add properties to the wrapper
config.plugins.VueWrapper.install(VueRouterMock)
