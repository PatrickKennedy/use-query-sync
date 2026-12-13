import type { LocationQuery, LocationQueryValue } from 'vue-router'

import type { WebStorageConfig } from './webStorage'

/**
 * Mirrors the value portion of `LocationQuery` which doesn't have it's own type
 * definition in `vue-router`
 */
export type QueryValue = LocationQueryValue | LocationQueryValue[]

export type AnyPrimitive = string | number | boolean | null | undefined

// For simplicity, limit the possible types to primitives and arrays of primitives.
export type StorableTypes = AnyPrimitive | AnyPrimitive[]

export interface UseQuerySyncOptions {
  /** The storage method to use for persisting the query string values */
  storageConfig?: WebStorageConfig | null
  /** if true, will remove keys with no value from the query string */
  removeEmptyValues?: boolean
  /** a value to include with console output */
  debugName?: string
  /**
   * if true, replace the route when restoring the cache
   * this is useful if you track the active state of a component with a query param
   */
  replaceRouteOnRestore?: boolean
  /**
   * A final transformer function that can modify the query before it's committed
   * Useful for resetting a param when any of the params built using this
   * configuration change, e.g. resetting `page` when a set of filters change.
   *
   * Runs prior to removing empty values (if applicable)
   */
  finalQueryTransformer?: QueryTransformerFunction
}

/**
 * A function to transform a value before it's loaded from the query string.
 * Array values will be mapped to this function so the value is always a single
 */
export type DecoderFunction<T> = (value: LocationQueryValue) => T

/**
 * A function to transform a value before it's assigned to the query string.
 */
export type EncoderFunction<T> = (value: T) => QueryValue

/**
 * A function to transform a value before it's saved to the query string
 * @param query the new query object
 * @param param the query parameter actively being transformed
 * @param restoringCache if true, the query is being restored from the cache
 * @returns the new query object
 */
export type QueryTransformerFunction = (
  query: LocationQuery,
  param: {
    name: string
    value: QueryValue
  } | null,
  restoringCache: boolean
) => LocationQuery

/**
 * Either a function to transform a value before it's loaded from the query string
 * or an object with:
 * - `get` to transform values loaded from the query string
 * - `set` to transform values before they're saved to the query string.
 */
export type Transformer<T> =
  | DecoderFunction<T>
  | {
      get?: DecoderFunction<T>
      set?: EncoderFunction<T>
    }

export type MultiValueBehavior = undefined | 'array' | 'first' | 'last'
export type DefaultValueOption<T> = undefined | T | (() => T)

/**
 * Calculate the actual return type based on the passed behavior
 *
 * Because `QueryValue` can be either a single or array of values we have to
 * provide the user a way to constrain them if desired. This type centralizes
 * the logic for what type can be returned.
 */
export type ReturnShape<T, B extends MultiValueBehavior> = B extends
  'first' | 'last'
  ? T
  : // Ensure that transformers that return arrays don't have their type wrapped
    // in another array. The value goes through a flatMap but because of where the
    // type is inferred it doesn't realize that the array is being flattened.
    T | (T extends (infer U)[] ? U : T)[]

/**
 * If the default value is not provided, then the type could be undefined or null
 */
export type MaybeDefaulted<T, D> = undefined extends D
  ? T | undefined | null
  : T

export interface WatchParamOptions<
  T,
  B extends MultiValueBehavior = undefined,
  D extends DefaultValueOption<T> = undefined,
> {
  /**
   * a value to use if the query is empty
   */
  defaultValue?: D
  /**
   * Provides a way of (de)serializing values as they're read from the query or
   * assigned back (including being persisted in storage).
   *
   * @see transformers.ts for examples
   */
  transformer?: Transformer<T>
  /**
   * A function that can be used to transform the query fragment before it's
   * added to the bundle.
   *
   * @example
   * const search = computedQS('q', {
   *  queryTransformer: query => ({ ...query, page: null })
   * })
   */
  queryTransformer?: QueryTransformerFunction
  /**
   * Determines how multiple values in the query string should be handled
   * 'array' will map the transformer function over all values
   * 'first' will take the left-most value
   * 'last' will take the right-most value
   */
  multiValueBehavior?: MaybeRef<B>
  /** if true will save and load from local storage (if configured) */
  useLocalStorage?: boolean
  /** if true will use `router.replace` instead of `router.push` */
  replaceRoute?: boolean
  /**
   * if true will delay committing the value to the url by 750ms.
   * if a number is provided it will be used as the delay in ms
   */
  debounce?: boolean | number
  /**
   * Allows the current value to be read but won't allow any updates to it or
   * the cache. Useful when dealing with transient states that may make several
   * changes to the ref value, e.g. the `page` of a table loading new values.
   */
  readonly?: MaybeRef<boolean>
  /**
   * Will read the current value and allow updates to the cached value, but won't
   * propagate those changes to the location itself
   *
   * This is useful for tabbed interfaces where each tab shares the same query
   * params and you want to retain the state of each tab when another is selected
   *
   * @example
   * // tabs.vue
   * tabs
   *  tab-nav
   *   tab(title="Tab 1" v-on:click="tab = 1" :active="tab === 1")
   *   tab(title="Tab 2" v-on:click="tab = 2" :active="tab === 2")
   *  tab-1(:visible="tab === 1")
   *  tab-2(:visible="tab === 2")
   *
   * // tab-1.ts
   * const props = defineProps<{visible: boolean}>()
   * const filter = computedQS('filter', {
   *  cacheonly: !props.visible
   *  restoreCache: true
   * })
   *
   * // tab-2.ts
   * const props = defineProps<{visible: boolean}>()
   * const filter = computedQS('filter', {
   *  cacheonly: !props.visible
   *  restoreCache: true
   * })
   */
  cacheonly?: MaybeRef<boolean>
  /**
   * if true when the param is renabled replace the query param with the cache.
   * no effect if cacheonly is not passed.
   */
  restoreCache?: MaybeRef<boolean>
}
