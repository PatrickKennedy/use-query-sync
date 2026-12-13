import { describe, expect, expectTypeOf, test } from 'vitest'
import type { WritableComputedRef } from 'vue'

import * as transformers from './transformers'
import { useQuerySync } from './useQuerySync'

describe('useQuerySync', () => {
  describe('undefined narrowed by defaultValue', () => {
    test('no default value', () => {
      expect.hasAssertions()

      const { computedQS } = useQuerySync()
      const numberQS = computedQS('number', { transformer: Number })

      expectTypeOf(numberQS).toEqualTypeOf<
        WritableComputedRef<number | number[] | undefined | null>
      >()
    })

    test('with default value', () => {
      expect.hasAssertions()

      const { computedQS } = useQuerySync()
      const numberQS = computedQS('number', {
        transformer: Number,
        defaultValue: 0,
      })

      expectTypeOf(numberQS).toEqualTypeOf<
        WritableComputedRef<number | number[]>
      >()
    })
  })

  describe('type narrowed by transformers', () => {
    test('native transformers', () => {
      expect.hasAssertions()

      const { computedQS } = useQuerySync()
      const numberQS = computedQS('number', { transformer: Number })

      expectTypeOf(numberQS).toEqualTypeOf<
        WritableComputedRef<number | number[] | undefined | null>
      >()
    })

    test('complex transformers', () => {
      expect.hasAssertions()

      const { computedQS } = useQuerySync()
      const compactArrayQS = computedQS('compact', {
        transformer: transformers.compactArray,
      })

      expectTypeOf(compactArrayQS).toEqualTypeOf<
        WritableComputedRef<string[] | undefined | null>
      >()
    })

    test('object transformers', () => {
      expect.hasAssertions()

      const { computedQS } = useQuerySync()
      const compactDateQS = computedQS('compact', {
        transformer: transformers.compactDate,
      })

      expectTypeOf(compactDateQS).toEqualTypeOf<
        WritableComputedRef<Date | undefined | null | (Date | null)[]>
      >()
    })

    test('inline transformers', () => {
      expect.hasAssertions()

      const { computedQS } = useQuerySync()
      const inlineTransformerQS = computedQS('inline', {
        transformer: v => new Date(v ?? ''),
      })

      expectTypeOf(inlineTransformerQS).toEqualTypeOf<
        WritableComputedRef<Date | Date[] | undefined | null>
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
        WritableComputedRef<number | number[] | undefined | null>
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
        WritableComputedRef<number | number[] | undefined | null>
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
        WritableComputedRef<number | undefined | null>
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
        WritableComputedRef<number | undefined | null>
      >()
    })
  })
})
