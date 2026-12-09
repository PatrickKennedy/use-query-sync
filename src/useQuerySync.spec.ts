import { flushPromises, mount } from '@vue/test-utils'
import { test as baseTest } from 'vitest'
import { defineComponent } from 'vue'
import { getRouter } from 'vue-router-mock'

import * as transformers from './transformers'
import { useQuerySync } from './useQuerySync'

const DEBOUNCE_TIME = 300

/** Return a new component, really just exists to extract the type */
const componentFactory = () =>
  defineComponent({
    setup() {
      const { computedQS, DefaultSymbol } = useQuerySync()
      const multiValueBehavior = ref<'array' | 'first' | 'last'>('array')
      const readonly = ref(false)
      const cacheonly = ref(false)
      const restoreCache = ref(false)

      // Tests debounce handling
      const debouncedParam = computedQS('debounced', {
        debounce: DEBOUNCE_TIME,
        readonly,
        cacheonly,
        restoreCache,
      })

      // Tests behavior when there are multiple instances of a param in the query string
      const multiValue = computedQS('multiValue', {
        multiValueBehavior,
        readonly,
        cacheonly,
        restoreCache,
      })

      // Tests that changing one param can affect another
      const search = computedQS('q', {
        transformer: { set: query => ({ ...query, page: null }) },
        readonly,
        cacheonly,
        restoreCache,
      })

      // Tests array handling
      const selected = computedQS('selected', {
        transformer: Number,
        readonly,
        cacheonly,
        restoreCache,
      })

      // Tests default value handling
      const page = computedQS('page', {
        defaultValue: 0,
        transformer: Number,
        readonly,
        cacheonly,
        restoreCache,
      })
      const resetPage = () => {
        page.value = DefaultSymbol
      }

      return {
        DefaultSymbol,
        multiValueBehavior,
        readonly,
        cacheonly,
        restoreCache,
        debouncedParam,
        multiValue,
        search,
        selected,
        page,
        resetPage,
      }
    },
    render: () => null,
  })

// @see https://vitest.dev/guide/test-context.html#test-extend
const test = baseTest
  .extend('router', () => getRouter())
  .extend('route', ({ router }) => router.currentRoute)
  .extend('component', ({}) => componentFactory())

const it = test

describe('useQuerySync', () => {
  it('should set query string values', async ({ router, component }) => {
    expect.hasAssertions()
    const wrapper = mount(component)

    expect(wrapper.vm.page).toBe(0)
    wrapper.vm.page = 3

    await flushPromises()
    expect(wrapper.vm.page).toBe(3)
    expect(router.push).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ query: { page: '3' } })
    )
  })

  it('should not apply query transforms when loading from the query string', async ({
    router,
    component,
  }) => {
    expect.hasAssertions()
    router.setQuery({ q: 'search string', page: 2 })
    const wrapper = mount(component)

    expect(wrapper.vm.page).toBe(2)
    expect(wrapper.vm.search).toBe('search string')
    expect(router.push).not.toHaveBeenCalled()
    expect(router.replace).not.toHaveBeenCalled()
  })

  it('should handle repeated query string params', async ({
    router,
    component,
  }) => {
    expect.hasAssertions()
    router.setQuery({ selected: ['1', '2', '3'] })

    const wrapper = mount(component)

    await flushPromises()
    expect(wrapper.vm.selected).toEqual([1, 2, 3])
  })

  it('should not update the query string when the value is readonly', async ({
    router,
    route,
    component,
  }) => {
    expect.hasAssertions()
    router.setQuery({ selected: ['1', '2', '3'] })

    const wrapper = mount(component)
    wrapper.vm.readonly = true
    wrapper.vm.selected = [1, 2, 3, 4]

    await flushPromises()
    expect(route.value.query.selected).toEqual(['1', '2', '3'])
  })

  it('should make no changes if setting the same value', async ({
    router,
    component,
  }) => {
    expect.hasAssertions()
    router.setQuery({ page: 3 })

    const wrapper = mount(component)

    wrapper.vm.page = 3
    await flushPromises()

    expect(wrapper.router.push).not.toHaveBeenCalled()
  })

  it('should correctly debounce rapid changes (when configured)', async ({
    route,
    component,
  }) => {
    expect.hasAssertions()
    vi.useFakeTimers()

    const wrapper = mount(component)
    wrapper.vm.debouncedParam = 'first'

    await flushPromises()
    expect(route.value.query.debounced).toBeUndefined()

    vi.advanceTimersByTime(DEBOUNCE_TIME / 2)
    wrapper.vm.debouncedParam = 'second'

    await flushPromises()
    expect(route.value.query.debounced).toBeUndefined()

    vi.advanceTimersByTime(DEBOUNCE_TIME)
    await flushPromises()
    expect(route.value.query.debounced).toBe('second')
  })

  describe('multiValueBehavior', () => {
    test.for([
      ['array', ['1', '2', '3']],
      ['first', '1'],
      ['last', '3'],
    ] as const)(
      'multiValueBehavior `%s` returns `%o`',
      async ([behavior, expected], { router, component }) => {
        expect.hasAssertions()
        router.setQuery({ multiValue: ['1', '2', '3'] })

        const wrapper = mount(component)
        wrapper.vm.multiValueBehavior = behavior

        await flushPromises()
        expect(wrapper.vm.multiValue).toEqual(expected)
      }
    )
  })

  describe('default values', () => {
    it('should set the query string to null when set to the default value', async ({
      router,
      route,
      component,
    }) => {
      expect.hasAssertions()
      router.setQuery({ page: 3 })

      const wrapper = mount(component)

      wrapper.vm.page = 0
      await flushPromises()

      expect(route.value.query.page).toBeUndefined()
      expect(router.push).toHaveBeenCalled()
    })

    it('should reset to the default value when set to the default symbol', async ({
      router,
      route,
      component,
    }) => {
      expect.hasAssertions()
      router.setQuery({ page: 3 })

      const wrapper = mount(component)

      wrapper.vm.resetPage()
      await flushPromises()

      expect(route.value.query.page).toBeUndefined()
    })

    it('should reset to the default value when the param is set to null by a transformer', async ({
      router,
      route,
      component,
    }) => {
      expect.hasAssertions()
      router.setQuery({ page: 3, q: 'search' })

      const wrapper = mount(component)
      wrapper.vm.search = 'new search'

      await flushPromises()
      expect(wrapper.vm.page).toBe(0)
      expect(route.value.query.page).toBeUndefined()
      expect(route.value.query.q).toBe('new search')
    })
  })

  describe('cacheonly', () => {
    it('should not update the query string when the value is cacheonly', async ({
      router,
      route,
      component,
    }) => {
      expect.hasAssertions()
      router.setQuery({ selected: ['1', '2', '3'] })

      const wrapper = mount(component)
      wrapper.vm.cacheonly = true
      wrapper.vm.selected = [1, 2]
      await flushPromises()

      expect(route.value.query.selected).toEqual(['1', '2', '3'])
    })

    it('should set and return the cached value when the value is cacheonly', async ({
      router,
      route,
      component,
    }) => {
      expect.hasAssertions()
      router.setQuery({ selected: ['1', '2', '3'] })

      const wrapper = mount(component)
      wrapper.vm.cacheonly = true
      wrapper.vm.selected = [1, 2]
      await flushPromises()

      expect(route.value.query.selected).toEqual(['1', '2', '3'])
    })

    it('should update the query string when the value is enabled and restoreCache is true', async ({
      router,
      route,
      component,
    }) => {
      expect.hasAssertions()
      router.setQuery({ selected: ['1', '2', '3'] })

      const wrapper = mount(component)
      wrapper.vm.cacheonly = true
      wrapper.vm.restoreCache = true
      wrapper.vm.selected = [1, 2]

      await flushPromises()
      expect(route.value.query.selected).toEqual(['1', '2', '3'])
      wrapper.vm.cacheonly = false

      await flushPromises()

      expect(route.value.query.selected).toEqual(['1', '2'])
    })

    it('should not update the query string when the value is enabled and restoreCache is false', async ({
      router,
      route,
      component,
    }) => {
      expect.hasAssertions()
      router.setQuery({ selected: ['1', '2', '3'] })

      const wrapper = mount(component)
      wrapper.vm.cacheonly = true
      wrapper.vm.restoreCache = false
      wrapper.vm.selected = [1, 2]

      await flushPromises()
      expect(route.value.query.selected).toEqual(['1', '2', '3'])
      wrapper.vm.cacheonly = false

      await flushPromises()

      expect(route.value.query.selected).toEqual(['1', '2', '3'])
    })
  })

  describe('transformers', () => {
    test('compactArray', async ({ router, route }) => {
      expect.hasAssertions()
      const TestComponent = defineComponent({
        setup() {
          const { computedQS } = useQuerySync()

          return {
            encode: computedQS('encode', {
              transformer: { set: transformers.compactArray.set },
            }),
            decode: computedQS('decode', {
              transformer: transformers.compactArray.get,
            }),
          }
        },
        render: () => null,
      })

      router.setQuery({ decode: 'a,b,c' })

      const wrapper = mount(TestComponent)
      wrapper.vm.encode = ['1', '2', '3']

      await flushPromises()
      expect(route.value.query.encode).toEqual('1,2,3')
      expect(wrapper.vm.decode).toEqual(['a', 'b', 'c'])
    })
  })
})
