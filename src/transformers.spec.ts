import { flushPromises, mount } from '@vue/test-utils'
import { test as baseTest } from 'vitest'
import { defineComponent } from 'vue'
import { getRouter } from 'vue-router-mock'

import * as transformers from './transformers'
import { useQuerySync } from './useQuerySync'

// @see https://vitest.dev/guide/test-context.html#test-extend
const test = baseTest
  .extend('router', () => getRouter())
  .extend('route', ({ router }) => router.currentRoute)

describe('useQuerySync/transformers', () => {
  describe('removeEmptyValues', () => {
    test.for(['', null, undefined])(
      'on computed: empty values are set to undefined',
      async (emptyValue, { router, route }) => {
        const TestComponent = defineComponent({
          setup() {
            const { computedQS } = useQuerySync()

            return {
              remove: computedQS('remove', {
                queryTransformer: transformers.removeEmptyValues,
              }),
            }
          },
          render: () => null,
        })

        router.setQuery({ remove: 'me' })
        const wrapper = mount(TestComponent)

        expect(route.value.fullPath).toBe('/?remove=me')

        wrapper.vm.remove = emptyValue

        await flushPromises()

        expect(route.value.fullPath).toBe('/')
      }
    )

    test.for(['', null, undefined])(
      'on composable: empty values are set to undefined',
      async (emptyValue, { router, route }) => {
        const TestComponent = defineComponent({
          setup() {
            const { computedQS } = useQuerySync({
              finalQueryTransformer: transformers.removeEmptyValues,
            })

            return {
              remove: computedQS('remove'),
            }
          },
          render: () => null,
        })

        router.setQuery({ remove: 'me' })
        const wrapper = mount(TestComponent)

        expect(route.value.fullPath).toBe('/?remove=me')

        wrapper.vm.remove = emptyValue

        await flushPromises()

        expect(route.value.fullPath).toBe('/')
      }
    )
  })

  describe('convertToBoolean', () => {
    test('arbirary values are falsy', async ({ router }) => {
      expect.hasAssertions()
      const TestComponent = defineComponent({
        setup() {
          const { computedQS } = useQuerySync()

          return {
            decode: computedQS('decode', {
              transformer: transformers.decodeToBoolean,
            }),
          }
        },
        render: () => null,
      })

      router.setQuery({ decode: 'a,b,c' })

      const wrapper = mount(TestComponent)

      await flushPromises()
      expect(wrapper.vm.decode).toEqual(false)
    })

    test.for(['true', 'yes', '1'])(
      'truthy values "%s"',
      async (value, { router }) => {
        expect.hasAssertions()
        const TestComponent = defineComponent({
          setup() {
            const { computedQS } = useQuerySync()

            return {
              decode: computedQS('decode', {
                transformer: transformers.decodeToBoolean,
              }),
            }
          },
          render: () => null,
        })

        router.setQuery({ decode: value })

        const wrapper = mount(TestComponent)

        await flushPromises()
        expect(wrapper.vm.decode).toEqual(true)
      }
    )
  })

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

  test('compactTimestamp', async ({ router, route }) => {
    expect.hasAssertions()
    const TestComponent = defineComponent({
      setup() {
        const { computedQS } = useQuerySync()

        return {
          encode: computedQS('encode', {
            transformer: { set: transformers.compactISO.set },
          }),
          decode: computedQS('decode', {
            transformer: transformers.compactISO.get,
          }),
        }
      },
      render: () => null,
    })

    router.setQuery({ decode: '1797124870441' })

    const wrapper = mount(TestComponent)
    wrapper.vm.encode = '2026-12-13T01:21:10.441Z'

    await flushPromises()
    expect(route.value.query.encode).toEqual(['1797124870441'])
    expect(wrapper.vm.decode).toEqual('2026-12-13T01:21:10.441Z')
  })

  test('compactDate', async ({ router, route }) => {
    expect.hasAssertions()
    const TestComponent = defineComponent({
      setup() {
        const { computedQS } = useQuerySync()

        return {
          encode: computedQS('encode', {
            transformer: { set: transformers.compactDate.set },
          }),
          decode: computedQS('decode', {
            transformer: transformers.compactDate.get,
          }),
        }
      },
      render: () => null,
    })

    router.setQuery({ decode: '1797124870441' })

    const wrapper = mount(TestComponent)
    wrapper.vm.encode = '2026-12-13T01:21:10.441Z'

    await flushPromises()
    expect(route.value.query.encode).toEqual(['1797124870441'])
    expect(wrapper.vm.decode).toEqual(new Date('2026-12-13T01:21:10.441Z'))

    // Test that
    // a) encoding a Date object works
    // b) it doesn't trigger a new router event
    wrapper.vm.encode = new Date('2026-12-13T01:21:10.441Z')

    await flushPromises()
    expect(router.push).toHaveBeenCalledOnce()
    expect(route.value.query.encode).toEqual(['1797124870441'])
  })
})
