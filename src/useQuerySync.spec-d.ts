import { describe, expect, expectTypeOf, test } from 'vitest'
import type { WritableComputedRef } from 'vue'

import {
  QuerySyncTransformers as transformers,
  useQuerySync,
} from './useQuerySync'

describe('useQuerySync', () => {
  describe('type narrowed by transformers', () => {
    test('native transformers', () => {
      expect.hasAssertions()

      const { computedQS } = useQuerySync()
      const numberQS = computedQS('number', { transformer: Number })

      expectTypeOf(numberQS).toEqualTypeOf<
        WritableComputedRef<number | number[] | undefined>
      >()
    })

    test('complex transformers', () => {
      expect.hasAssertions()

      const { computedQS } = useQuerySync()
      const compactArrayQS = computedQS('compact', {
        transformer: transformers.compactArray,
      })

      expectTypeOf(compactArrayQS).toEqualTypeOf<
        WritableComputedRef<string[] | undefined>
      >()
    })
  })

  describe('array type narrowed by multiValueBehavior', () => {
    test('default', () => {
      expect.hasAssertions()

      const { computedQS } = useQuerySync()
      const numberQS = computedQS('number', {
        transformer: Number,
      })

      expectTypeOf(numberQS).toEqualTypeOf<
        WritableComputedRef<number | number[] | undefined>
      >()
    })

    test('array', () => {
      expect.hasAssertions()

      const { computedQS } = useQuerySync()
      const numberQS = computedQS('number', {
        transformer: Number,
        multiValueBehavior: 'array',
      })

      expectTypeOf(numberQS).toEqualTypeOf<
        WritableComputedRef<number | number[] | undefined>
      >()
    })

    test('first', () => {
      expect.hasAssertions()

      const { computedQS } = useQuerySync()
      const numberQS = computedQS('number', {
        transformer: Number,
        multiValueBehavior: 'first',
      })

      expectTypeOf(numberQS).toEqualTypeOf<
        WritableComputedRef<number | undefined>
      >()
    })

    test('last', () => {
      expect.hasAssertions()

      const { computedQS } = useQuerySync()
      const numberQS = computedQS('number', {
        transformer: Number,
        multiValueBehavior: 'last',
      })

      expectTypeOf(numberQS).toEqualTypeOf<
        WritableComputedRef<number | undefined>
      >()
    })
  })
})
