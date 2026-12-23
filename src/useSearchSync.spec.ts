import { flushPromises, mount } from '@vue/test-utils'
import { test as baseTest } from 'vitest'
import { defineComponent } from 'vue'
import { getRouter } from 'vue-router-mock'

import { useSearchSync } from './useSearchSync'

const DEBOUNCE_TIME = 300

/** Return a new component, really just exists to extract the type */
const componentFactory = () =>
  defineComponent({
    setup() {
      const { computedSearch } = useSearchSync()
      const multiValueBehavior = ref<'array' | 'first' | 'last'>('array')
      const readonly = ref(false)
      const cacheonly = ref(false)

      // Tests replacing the the route rather than pushing it
      const replace = computedSearch('replace', {
        replaceRoute: true,
      })

      // Tests debounce handling
      const debouncedParam = computedSearch('debounced', {
        debounce: DEBOUNCE_TIME,
        readonly,
        cacheonly,
      })

      // Tests behavior when there are multiple instances of a param in the search string
      const multiValue = computedSearch('multiValue', {
        multiValueBehavior,
        readonly,
        cacheonly,
      })

      // Tests behavior of empty values in the system
      const empty = computedSearch('empty', {
        readonly,
        cacheonly,
      })
      const emptyDefault = computedSearch('emptydefault', {
        defaultValue: 'default',
        readonly,
        cacheonly,
      })

      // Tests that changing one param can affect another
      const search = computedSearch('q', {
        queryTransformer: query => ({ ...query, page: undefined }),
        readonly,
        cacheonly,
      })

      // Tests array handling
      const selected = computedSearch('selected', {
        transformer: Number,
        readonly,
        cacheonly,
      })

      // Tests default value handling
      const page = computedSearch('page', {
        defaultValue: 0,
        transformer: Number,
        readonly,
        cacheonly,
      })

      // Assigning to `wrapper.vm.page` is treated as a type error
      const resetPage = () => {
        page.value = undefined
      }

      return {
        multiValueBehavior,
        readonly,
        cacheonly,
        replace,
        debouncedParam,
        multiValue,
        empty,
        emptyDefault,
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

describe('useSearchSync', () => {
  it('should set search string values', async ({ router, component }) => {
    const wrapper = mount(component)

    expect(wrapper.vm.page).toBe(0)
    wrapper.vm.page = 3

    await flushPromises()
    expect(wrapper.vm.page).toBe(3)
    expect(router.push).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ query: { page: '3' } })
    )
  })

  it('should only push once regardless of change count', async ({
    router,
    component,
  }) => {
    const wrapper = mount(component)

    expect(wrapper.vm.page).toBe(0)
    wrapper.vm.selected = 2
    wrapper.vm.page = 3

    await flushPromises()
    expect(wrapper.vm.page).toBe(3)
    expect(router.push).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ query: { selected: '2', page: '3' } })
    )
  })

  it('should not apply query transforms when loading from the search string', async ({
    router,
    component,
  }) => {
    router.setQuery({ q: 'search string', page: 2 })
    const wrapper = mount(component)

    expect(wrapper.vm.page).toBe(2)
    expect(wrapper.vm.search).toBe('search string')
    expect(router.push).not.toHaveBeenCalled()
    expect(router.replace).not.toHaveBeenCalled()
  })

  it('should handle repeated search string params', async ({
    router,
    component,
  }) => {
    router.setQuery({ selected: ['1', '2', '3'] })

    const wrapper = mount(component)

    await flushPromises()
    expect(wrapper.vm.selected).toEqual([1, 2, 3])
  })

  it('should not update the search string when the value is readonly', async ({
    router,
    route,
    component,
  }) => {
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
    router.setQuery({ page: 3 })

    const wrapper = mount(component)

    wrapper.vm.page = 3
    await flushPromises()

    expect(wrapper.router.push).not.toHaveBeenCalled()
  })

  it('should replace the location if configured', async ({ component }) => {
    const wrapper = mount(component)

    wrapper.vm.replace = 'replace'
    await flushPromises()

    expect(wrapper.router.replace).toHaveBeenCalled()
  })

  it('should correctly debounce rapid changes if configured', async ({
    route,
    component,
  }) => {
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
        router.setQuery({ multiValue: ['1', '2', '3'] })

        const wrapper = mount(component)
        wrapper.vm.multiValueBehavior = behavior

        await flushPromises()
        expect(wrapper.vm.multiValue).toEqual(expected)
      }
    )
  })

  describe('default values', () => {
    it('should set the search string to null when set to the default value', async ({
      router,
      route,
      component,
    }) => {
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
      router.setQuery({ page: 3 })

      const wrapper = mount(component)

      wrapper.vm.resetPage()
      await flushPromises()

      expect(wrapper.vm.page).toBe(0)
      expect(route.value.query.page).toBeUndefined()
    })

    it('should reset to the default value when the param is set to undefined by a transformer', async ({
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
    it('should not update the search string when cacheonly is true', async ({
      router,
      route,
      component,
    }) => {
      router.setQuery({ selected: ['1', '2', '3'] })

      const wrapper = mount(component)
      wrapper.vm.cacheonly = true
      wrapper.vm.selected = [1, 2]
      await flushPromises()

      expect(route.value.query.selected).toEqual(['1', '2', '3'])
    })

    it('should set and return the cached value when cacheonly is true', async ({
      router,
      route,
      component,
    }) => {
      router.setQuery({ selected: ['1', '2', '3'] })

      const wrapper = mount(component)
      wrapper.vm.cacheonly = true
      wrapper.vm.selected = [1, 2]
      await flushPromises()

      expect(wrapper.vm.selected).toEqual([1, 2])
      expect(route.value.query.selected).toEqual(['1', '2', '3'])
    })

    it('should update the search string with the cached values when cacheonly is toggled false', async ({
      router,
      route,
      component,
    }) => {
      router.setQuery({ selected: ['1', '2', '3'] })

      const wrapper = mount(component)
      wrapper.vm.cacheonly = true
      wrapper.vm.selected = [1, 2]

      await flushPromises()
      expect(route.value.query.selected).toEqual(['1', '2', '3'])
      wrapper.vm.cacheonly = false

      await flushPromises()

      expect(route.value.query.selected).toEqual(['1', '2'])
    })

    it('should not update the search string when cacheonly is toggled and readonly is true', async ({
      router,
      route,
      component,
    }) => {
      router.setQuery({ selected: ['1', '2', '3'] })

      const wrapper = mount(component)
      wrapper.vm.cacheonly = true
      wrapper.vm.readonly = true
      wrapper.vm.selected = [1, 2]

      await flushPromises()
      expect(route.value.query.selected).toEqual(['1', '2', '3'])
      wrapper.vm.cacheonly = false

      await flushPromises()

      expect(route.value.query.selected).toEqual(['1', '2', '3'])
    })
  })

  describe.for([
    { value: undefined, path: '/' },
    { value: null, path: '/?empty' },
    { value: '', path: '/?empty=' },
  ])('empty values "$value"', empty => {
    const createComponent = () =>
      defineComponent({
        setup() {
          const { computedSearch } = useSearchSync()
          const cacheonly = ref(false)

          const empty = computedSearch('empty', {
            cacheonly,
          })
          const emptyDefault = computedSearch('emptydefault', {
            defaultValue: 'default',
            cacheonly,
          })

          return {
            cacheonly,
            empty,
            emptyDefault,
          }
        },
        render: () => null,
      })

    test(`route retains value`, async ({ route }) => {
      const wrapper = mount(createComponent())

      wrapper.vm.empty = empty.value

      await flushPromises()
      expect(route.value.fullPath).toEqual(empty.path)
    })

    test('computed reads value', async ({ router }) => {
      router.setQuery({ empty: empty.value })

      const wrapper = mount(createComponent())

      await flushPromises()
      expect(wrapper.vm.empty).toEqual(empty.value)
    })

    test('cache returns value', async ({ router }) => {
      router.setQuery({ emptydefault: empty.value })

      const wrapper = mount(createComponent())
      wrapper.vm.cacheonly = true

      await flushPromises()
      const expected = empty.value === undefined ? 'default' : empty.value
      expect(wrapper.vm.emptyDefault).toEqual(expected)
    })
  })

  describe('webStorage', () => {
    const STORAGE_KEY = 'qs-test'

    const createComponent = () =>
      defineComponent({
        setup() {
          const { computedSearch } = useSearchSync({
            storageConfig: {
              key: STORAGE_KEY,
              store: localStorage,
            },
          })

          const page = computedSearch('page', {
            defaultValue: 0,
            transformer: Number,
          })
          const search = computedSearch('q', {
            defaultValue: 'default',
          })
          const resetSearch = () => {
            search.value = undefined
          }

          return {
            page,
            search,
            resetSearch,
          }
        },
        render: () => null,
      })

    beforeEach(() => {
      // This doesn't appear to be necessary, but better safe than sorry
      localStorage.clear()
    })

    it('saves changes to the configured storage', async () => {
      const wrapper = mount(createComponent())

      expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!)).toEqual(null)

      wrapper.vm.search = 'search'

      await flushPromises()
      expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!)).toEqual({
        q: 'search',
      })
    })

    it('saves all changes to the configured storage', async () => {
      const wrapper = mount(createComponent())

      expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!)).toEqual(null)

      wrapper.vm.page = 3
      wrapper.vm.search = 'search'

      await flushPromises()
      expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!)).toEqual({
        page: '3',
        q: 'search',
      })
    })

    it('loads values from the configured storage', async ({ route }) => {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ q: 'search' }))

      const wrapper = mount(createComponent())

      await flushPromises()
      expect(route.value.query.q).toBe('search')
      expect(wrapper.vm.search).toEqual('search')
    })

    it('skips bundling if the storage and route match on initialization', async ({
      router,
    }) => {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ q: 'search' }))
      router.setQuery({ q: 'search' })

      mount(createComponent())

      await flushPromises()
      expect(router.push).not.toHaveBeenCalled()
    })

    it('removes values from the configured storage when the default is set', async ({
      route,
    }) => {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ q: 'search' }))

      const wrapper = mount(createComponent())
      await flushPromises()

      expect(wrapper.vm.search).toEqual('search')
      wrapper.vm.resetSearch()

      await flushPromises()
      expect(route.value.query.q).toBeUndefined()
      expect(wrapper.vm.search).toEqual('default')
      expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!)).toEqual(null)
    })
  })
})
