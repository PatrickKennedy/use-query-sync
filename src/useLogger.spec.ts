/* eslint-disable no-console */
import { flushPromises, mount } from '@vue/test-utils'

import { useLogger } from './useLogger'

describe('useLogger', () => {
  it('should log messages', () => {
    expect.hasAssertions()
    const { log } = useLogger('spec', 'first')

    vi.spyOn(console, 'log')
    log('Test message')
    expect(console.log).toHaveBeenCalled()
  })
})
