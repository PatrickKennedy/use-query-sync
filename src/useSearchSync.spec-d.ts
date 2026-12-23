import { describe, expect, expectTypeOf, test } from 'vitest'
import type { WritableComputedRef } from 'vue'

import * as transformers from './transformers'
import { useSearchSync } from './useSearchSync'

describe('useSearchSync', () => {
  describe('undefined narrowed by defaultValue', () => {
    test('no default value', () => {
      expect.hasAssertions()

      const { computedSearch } = useSearchSync()
      const numberQS = computedSearch('number', { transformer: Number })

      expectTypeOf(numberQS).toEqualTypeOf<
        WritableComputedRef<number | number[] | undefined | null>
      >()
    })

    test('with default value', () => {
      expect.hasAssertions()

      const { computedSearch } = useSearchSync()
      const numberQS = computedSearch('number', {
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

      const { computedSearch } = useSearchSync()
      const numberQS = computedSearch('number', { transformer: Number })

      expectTypeOf(numberQS).toEqualTypeOf<
        WritableComputedRef<number | number[] | undefined | null>
      >()
    })

    test('complex transformers', () => {
      expect.hasAssertions()

      const { computedSearch } = useSearchSync()
      const compactArrayQS = computedSearch('compact', {
        transformer: transformers.compactArray,
      })

      expectTypeOf(compactArrayQS).toEqualTypeOf<
        WritableComputedRef<string[] | undefined | null>
      >()
    })

    test('object transformers', () => {
      expect.hasAssertions()

      const { computedSearch } = useSearchSync()
      const compactDateQS = computedSearch('compact', {
        transformer: transformers.compactDate,
      })

      expectTypeOf(compactDateQS).toEqualTypeOf<
        WritableComputedRef<Date | undefined | null | (Date | null)[]>
      >()
    })

    test('inline transformers', () => {
      expect.hasAssertions()

      const { computedSearch } = useSearchSync()
      const inlineTransformerQS = computedSearch('inline', {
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

      const { computedSearch } = useSearchSync()
      const numberQS = computedSearch('number', {
        transformer: Number,
      })

      expectTypeOf(numberQS).toEqualTypeOf<
        WritableComputedRef<number | number[] | undefined | null>
      >()
    })

    test('array', () => {
      expect.hasAssertions()

      const { computedSearch } = useSearchSync()
      const numberQS = computedSearch('number', {
        transformer: Number,
        multiValueBehavior: 'array',
      })

      expectTypeOf(numberQS).toEqualTypeOf<
        WritableComputedRef<number | number[] | undefined | null>
      >()
    })

    test('first', () => {
      expect.hasAssertions()

      const { computedSearch } = useSearchSync()
      const numberQS = computedSearch('number', {
        transformer: Number,
        multiValueBehavior: 'first',
      })

      expectTypeOf(numberQS).toEqualTypeOf<
        WritableComputedRef<number | undefined | null>
      >()
    })

    test('last', () => {
      expect.hasAssertions()

      const { computedSearch } = useSearchSync()
      const numberQS = computedSearch('number', {
        transformer: Number,
        multiValueBehavior: 'last',
      })

      expectTypeOf(numberQS).toEqualTypeOf<
        WritableComputedRef<number | undefined | null>
      >()
    })
  })
})
