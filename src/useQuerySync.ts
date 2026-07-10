import type { LocationQuery, LocationQueryValue } from 'vue-router'

import { debounce } from './debounce'
import { useLogger } from './useLogger'
import {
  getItemInWebStorage,
  removeItemInWebStorage,
  setItemInWebStorage,
  type WebStorageConfig,
} from './webStorage'
import type { QueryValue, syncableTypes } from './types'

/**
 * A generator function that returns a set of `console` compatible functions
 */
type LoggerType = (
  module: string,
  name?: string
) => {
  debug: typeof console.debug
  log: typeof console.log
  warn: typeof console.warn
  error: typeof console.error
  group?: typeof console.group
  groupEnd?: typeof console.groupEnd
}

export const LoggerKey: InjectionKey<LoggerType> =
  Symbol.for('useQuerySyncLogger')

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
export type TransformerFunction<T, AcceptArray = false> = (
  value: AcceptArray extends true ? QueryValue : LocationQueryValue
) => T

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
  | TransformerFunction<T>
  | {
      get?: TransformerFunction<T>
      set?: QueryTransformerFunction
    }

type MultiValueBehavior = undefined | 'array' | 'first' | 'last'
type DefaultValueOption<T> = undefined | T | (() => T)

/**
 * Calculate the actual return type based on the passed behavior
 *
 * Because `QueryValue` can be either a single or array of values we have to
 * provide the user a way to constrain them if desired. This type centralizes
 * the logic for what type can be returned.
 */
type ReturnShape<T, B extends MultiValueBehavior> = B extends 'first' | 'last'
  ? T
  : // Ensure that transformers that return arrays don't have their type wrapped
    // in another array. The value goes through a flatMap but because of where the
    // type is inferred it doesn't realize that the array is being flattened.
    T | (T extends (infer U)[] ? U : T)[]

/**
 * If the default value is not provided, then the type could be undefined or null
 */
type MaybeDefaulted<T, D> = undefined extends D ? T | undefined | null : T

export interface WatchParamOptions<
  T,
  B extends MultiValueBehavior = undefined,
  D extends DefaultValueOption<T> = undefined,
> {
  /**
   * a value to use if the query is empty
   *
   * TYPE NOTE: If this is set you'll never receive a null value, however
   * typescript doesn't quite get that so the inferred type will still include null
   */
  defaultValue?: D
  transformer?: Transformer<T>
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
   * if true will delay committing the value to the url.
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

/**
 * Normalize the transformed values to strings and arrays of strings for
 * vue-router to work with. Only recurses into arrays once to effectively
 * flatten them.
 *
 * SAFETY NOTE: This function is not safe to use with non-primitive values.
 * For the sake of implementation simplicity it operates under the assumption
 * that the value has a `toString` method. Any expansion of the allowed types
 * will need to account for this in some way.
 *
 * @param value the object to be simplified
 * @param inArray this should never be set manually,
 * it causes `undefined` and arrays to be stringified
 * @returns a primitive or primitive array suitable for vue-router
 */
const normalizeValue = <T extends syncableTypes>(
  value: T,
  inArray = false
): QueryValue => {
  if (!inArray && Array.isArray(value)) {
    // Downstream in the query string comparison if we expect an array but
    // there's only one item the router will read it as just that one item
    // For example:
    //  `?foo=bar` -> { foo: 'bar' }
    //  `?foo=bar&foo=baz` -> { foo: ['bar', 'baz'] }
    //
    // So we have to unwrap, and normalize, single item arrays
    if (value.length === 1) return normalizeValue(value[0], true)
    // Cast to QueryValue because typescript doesn't realize we're not recursing
    // further into the array
    return value.map(v => normalizeValue(v, true)) as QueryValue
  }

  // explicitly meets the RouteQueryValue type of ONLY string | null in arrays
  if (inArray && value === undefined) return 'undefined'

  // captures null/undefined
  if (value == null) return null

  // this converts all remaining primitives to strings
  return value.toString()
}

/**
 * Compare two query values and return true if they are equal
 * Arrays can be compared order insensitive if `strict` is false
 *
 * @param v1 the first value to compare
 * @param v2 the second value to compare
 * @param strict if true, will compare arrays in order
 * @returns true if the values are equal
 *
 * @example
 * compareNormalizedValues('a', 'a') // true
 * compareNormalizedValues('a', 'b') // false
 * compareNormalizedValues(['a', 'b'], ['b', 'a']) // false
 * compareNormalizedValues(['a', 'b'], ['b', 'a'], false) // true
 */
const compareNormalizedValues = <T extends QueryValue>(
  v1: T,
  v2: T,
  strict = true
): boolean => {
  if (Array.isArray(v1) && Array.isArray(v2) && v1.length === v2.length) {
    if (strict) return v1.every((v, i) => v === v2[i])

    const sorted1 = [...v1].sort()
    const sorted2 = [...v2].sort()
    return sorted1.every((v, i) => v === sorted2[i])
  }

  return v1 === v2
}

/**
 * A convenience wrapper to automatically apply the transform function to the
 * parameter actively being transformed
 *
 * @returns a function that can be used in the `set` parameter of a transformer
 *
 * @example
 * applyToQuery(encodeArray)
 *
 * @see {@link compactArray}
 */
const applyToQuery =
  <T extends QueryValue>(
    transformerFn: TransformerFunction<T, true>
  ): QueryTransformerFunction =>
  (query, param) => {
    if (param) query[param.name] = transformerFn(param.value)

    return query
  }

// #region Transformers

/**
 * A convenience function to ensure a param is wrapped in an array
 * @param value the value to be transformed
 * @returns the value, or the value wrapped in an array
 */
const guaranteeArray = <T>(value: T | T[]): T[] =>
  Array.isArray(value) ? value : [value]

/**
 * A convenience function to ensure a param is not wrapped in an array
 * @param value the value to be transformed
 * @returns the value or the first index of the value
 */
const guaranteeSingle = <T>(value: T | T[]): T =>
  Array.isArray(value) ? value[0] : value

/**
 * Will convert a string representation of a boolean to a boolean
 * @param value the value to be transformed
 * @returns the value as a boolean
 *
 * @example
 * convertToBoolean('true') // true
 * convertToBoolean('false') // false
 *
 * Also useful for converting arrays of strings to arrays of booleans
 * value => guaranteeArray(value).map(convertToBoolean)
 */
const convertToBoolean = (value: unknown): boolean => {
  if (typeof value === 'string')
    return ['true', 'yes', '1'].includes(value.toLowerCase())
  return Boolean(value)
}

/**
 * Decode the URI encoded and CSV string representation of an array
 *
 * @param value the value to be transformed
 * @returns the value as an array
 *
 * @example
 * decodeArray('a,b,c') // ['a', 'b', 'c']
 */
const decodeArray = (value: LocationQueryValue) => {
  if (value == null || value === '') return []
  return value.split(',').map(decodeURIComponent)
}

/**
 * Encodes an array of values into a CSV string so large arrays can be easily
 * represented in the query string without cluttering it with repeated params
 *
 * @param value the value to be transformed
 * @returns a URI encoded representation of the array
 *
 * @example
 * encodeArray(['a', 'b', 'c']) // 'a,b,c'
 */
const encodeArray = (value: syncableTypes): string | null => {
  if (value == null || value === '') return null
  return guaranteeArray(value)
    .map(v => encodeURIComponent(String(v)))
    .join(',')
}

/**
 * Provides a compact representation of an array in the query string where
 * the values stored in a single param as a CSV string, rather than repeated
 * params with a single value each.
 *
 * @example
 * Without Compact Array:
 * college=CS&college=ENG&college=HIS
 *
 * With Compact Array:
 * college=CS,ENG,HIS
 */
const compactArray = {
  get: decodeArray,
  set: applyToQuery(encodeArray),
}

/**
 * Transforms a timestamp into an ISO date string
 */
const decodeDate: TransformerFunction<string | null> = value => {
  if (value == null || value === '') return null
  const timestamp = Number(value)
  return Number.isNaN(timestamp) ? null : new Date(timestamp).toISOString()
}

/**
 * Transforms a date string into a timestamp
 */
const encodeDate: TransformerFunction<QueryValue, true> = value => {
  if (value == null || value === '') return null
  return guaranteeArray(value).map(v => {
    const date = new Date(String(v))
    return Number.isNaN(date.getTime()) ? null : String(date.getTime())
  })
}

const compactDate = {
  get: decodeDate,
  set: applyToQuery(encodeDate),
}

export const QuerySyncTransformers = {
  applyToQuery,
  guaranteeArray,
  guaranteeSingle,
  convertToBoolean,
  compactArray,
  encodeDate,
  compactDate,
}

// #endregion

/**
 * A functionally unique non-value value that can be assigned to a query ref to
 * reset it to it's default value
 *
 * This allows components that receive a query ref to reset it without having any
 * knowledge of what the configured default value is.
 *
 * @example
 * ### parent.vue
 * ```ts
 * const page = computedQS('page', { defaultValue: 0 })
 * page.value = 5
 * page.value = DefaultSymbol // resets to 0
 * ```
 *
 * ### component.vue
 * ```ts
 * import { DefaultSymbol } from '@/composables/useQuerySync'
 * const props = defineProps<{ page: Ref<number> }>()
 * props.page.value = DefaultSymbol
 * ```
 */
export const DefaultSymbol = Symbol.for('qSync:reset to default value')

/**
 * QuerySync removes the need to manually manage the query string.
 * It utilizes a WriteableComputed to manage read/write operations and
 * utilizes web-storage to persist those values to localStorage.
 *
 * @param storageConfig provide to be able to store values locally
 * @param removeEmptyValues if true, will remove keys with no value from the query string
 * @returns a function that can be used to watch a param in the route
 *
 * @example
 * const { computedQS, DefaultSymbol } = useQuerySync(context, {
 *  storageConfig: {
 *    key: 'my-app-query-string',
 *    store: localStorage,
 *  }
 * })
 * const page = computedQS('page', {
 *  defaultValue: 0,
 *  transformer: Number
 * })
 * const searchField = computedQS('search', {
 *  transformer: (v) => (Array.isArray(v) ? v[0] : v) // force to `string`
 *  debounce: true,
 * })
 * searchField.value = 'windows'
 * page.value = DefaultSymbol // resets to default value
 */
export const useQuerySync = (options?: UseQuerySyncOptions) => {
  const syncOptions: UseQuerySyncOptions = {
    storageConfig: null,
    removeEmptyValues: true,
    ...options,
  }

  // Bundle query changes into a single execution to prevent multiple route
  // changes from being fired when multiple values are changed in quick succession.
  // This is effectively a debounce, but with logic to join changes and at the
  // speed of Vue instead of an arbitrary timeout.
  type bundleStrategies = 'push' | 'replace'
  const bundle = ref<LocationQuery | null>(null)
  const bundleStrategy = ref<bundleStrategies>('push')

  const createLogger = inject(LoggerKey, useLogger)

  const logger = createLogger('qSync', syncOptions.debugName)
  const router = useRouter()
  const route = useRoute()

  /** Add to the bundle and queue  */
  const addToBundle = (q: LocationQuery, strategy: bundleStrategies) => {
    if (bundle.value === null) {
      // shallow cloning fixes some logging oddities, which also makes me more
      // confident that this will avoid functional oddities too
      bundle.value = { ...q }
      nextTick(commitBundle)
      logger.debug('%cformally queuing bundle', 'font-weight:bold')
    } else {
      bundle.value = { ...bundle.value, ...q }
    }
    // TODO: current strategy is based on whatever value happened changed last
    // this could be improved to be smarter about which strategy to use
    bundleStrategy.value = strategy

    logger.debug('added to bundle', q)
  }

  /** Perform final processing and set the browser location */
  const commitBundle = () => {
    if (bundle.value === null) return

    let finalQuery = { ...route.query, ...bundle.value }
    if (syncOptions.finalQueryTransformer)
      finalQuery = syncOptions.finalQueryTransformer(finalQuery, null, false)

    if (syncOptions.removeEmptyValues) {
      Object.keys(finalQuery).forEach(key => {
        if (finalQuery[key] === '' || finalQuery[key] == null)
          delete finalQuery[key]
      })
    }

    switch (bundleStrategy.value) {
      case 'replace':
        router.replace({ query: finalQuery })
        break
      case 'push':
      default:
        router.push({ query: finalQuery })
    }

    logger.log('%cupdated query', 'font-weight:bold', finalQuery)
    logger.groupEnd?.()

    // reset bundling state
    bundle.value = null
    bundleStrategy.value = 'push'
  }

  /**
   * The meat and potatoes of the QuerySync. This will create a computed
   * for the given field.
   *
   * A note on typing: It is tuned to infer the type of the value.
   * The WatchParamOptions will fill in T using defaultValue and transformer.
   * In general you should avoid setting the type explicitly.
   *
   * This utility is not particularly wise, so for example, the following lies:
   *
   * `const definitelyABoolean = computedQS<boolean>('foo');`
   *
   * Whatever comes out of the query string will be a string without a transformer
   * So in this example `definitelyABoolean.value` will be a string, but typed as
   * a boolean.
   *
   * @param name the name of the param to watch
   * @param options the watch options
   * @returns a writable computed ref
   */
  function computedQS<
    // assigning to a default doesn't prevent the type from being inferred
    // this makes it safe to return the raw query back
    T extends syncableTypes = string | null | (string | null)[],
    B extends MultiValueBehavior = undefined,
    D extends DefaultValueOption<T> = undefined,
  >(
    name: string,
    options: WatchParamOptions<T, B, D> = {}
  ): WritableComputedRef<MaybeDefaulted<ReturnShape<T, B>, D>, T | symbol> {
    type InternalReturnType = MaybeDefaulted<ReturnShape<T, B>, D>

    /** The last seen/known value to be returned if cacheonly */
    const cachedValue = ref<T>()
    // Track when the cache is being restored by the watcher, so that we don't
    // debounce the changes which would break up the cache restoration bundle.
    let restoringCache = false
    let transformGet: TransformerFunction<T> | undefined
    let transformSet: QueryTransformerFunction | undefined

    if (typeof options.transformer === 'function') {
      transformGet = options.transformer
    } else {
      transformGet = options.transformer?.get
      transformSet = options.transformer?.set
    }

    // watch for changes to the cacheonly status
    if (
      isRef(options.cacheonly) &&
      (isRef(options.restoreCache) || options.restoreCache)
    ) {
      const unwatch = watch(options.cacheonly, cacheonly => {
        if (!unref(options.restoreCache)) return
        logger.debug('[%s] cacheonly changed to %s', name, cacheonly)
        if (!cacheonly && cachedValue.value !== route.query[name]) {
          logger.log('[%s] restoring cache', name, cachedValue.value)

          restoringCache = true
          handler.value = cachedValue.value
          restoringCache = false
        }
      })

      onScopeDispose(unwatch)
    }

    /**
     * Handles adding the query to the bundle
     */
    const _applyQueryChange = (normalQuery: LocationQuery) => {
      const currentParam = {
        name,
        value: normalQuery[name],
      }
      // provide a chance to modify the query before it's committed
      // ex. resetting the page when the limit changes
      const nextQuery = transformSet
        ? transformSet(normalQuery, currentParam, restoringCache)
        : normalQuery

      logger.debug('partial query', nextQuery)

      // replace the query when restoring the cache
      const routeStrategy =
        restoringCache && syncOptions.replaceRouteOnRestore
          ? 'replace'
          : options.replaceRoute
            ? 'replace'
            : 'push'
      addToBundle(nextQuery, routeStrategy)
    }

    /**
     * Processes value requests for the synced value
     * It will return:
     * 1. the cached value if cacheonly
     * 2. the query value if it exists
     * 3. the storage value if it  exists
     */
    const handleGet = () => {
      const _getDefaultValue = () =>
        options.defaultValue === undefined
          ? undefined
          : toValue(options.defaultValue)

      const _get = (): InternalReturnType => {
        if (unref(options.cacheonly)) {
          const cached = cachedValue.value ?? _getDefaultValue()

          logger.debug(`[${name}] cacheonly, returned cache:`, cached)
          return cached as InternalReturnType
        }

        let tempValue = route.query[name]

        if (!tempValue) {
          if (syncOptions.storageConfig) {
            tempValue = getItemInWebStorage<QueryValue>(
              syncOptions.storageConfig
            )?.[name]
          }
        }

        if (tempValue) {
          let selectedValue: QueryValue
          if (Array.isArray(tempValue)) {
            switch (unref(options.multiValueBehavior)) {
              case 'first':
                selectedValue = tempValue[0]
                break
              case 'last':
                selectedValue = tempValue[tempValue.length - 1]
                break
              case 'array':
              default:
                selectedValue = tempValue
                break
            }
          } else {
            selectedValue = tempValue
          }

          if (transformGet) {
            if (Array.isArray(selectedValue)) {
              return selectedValue.flatMap(v =>
                transformGet(v)
              ) as InternalReturnType
            }

            const value = transformGet(selectedValue)

            // logger.debug('[%s] transformed value: ', name, value)
            return value
          }

          // it's up to the user to pass a transformer if they want something
          // other than a string. If they don't and explicitly set a non-string
          // type then this will lie.
          return selectedValue as T
        }

        return _getDefaultValue() as InternalReturnType
      }

      const v = _get()

      logger.debug('[%s] get', name, v)

      return v
    }

    /**
     * The gate keeper for setting the synced value
     * It handles the business logic for:
     * - resetting to default
     * - readonly mode
     * - cacheonly mode
     * - deduplicating changes
     * - default value matching
     * - storing values to persistent storage
     */
    const handleSet = (value: MaybeRef) => {
      let newValue = unref(value)
      // Always resolve the value to the default first if needed so logging
      // is effectively normalized
      if (newValue === DefaultSymbol) {
        newValue = toValue(options.defaultValue)
        logger.debug('resetting to default [%s] (%s)', name, newValue)
      }

      // Short circuit if readonly mode is enabled
      if (unref(options.readonly)) {
        logger.debug('readonly, set skipped [%s] (%s)', name, newValue)
        return
      }

      // Check to see if the new value is the same as the current value
      const normalizedDefault = normalizeValue(toValue(options.defaultValue))
      const normalizedValue = normalizeValue(newValue)
      if (
        compareNormalizedValues(
          normalizedValue,
          route.query[name] ?? normalizedDefault
        )
      ) {
        logger.debug('no change in [%s] (%s)', name, newValue)
        return
      }

      // Always update the cache
      cachedValue.value = newValue
      // But then short circuit if cacheonly mode is enabled
      if (unref(options.cacheonly)) {
        logger.debug(
          'cacheonly, set query cache [%s] (%s)',
          `[${name}]`,
          newValue
        )
        return
      }

      // Begin console group before anything starts logging
      if (bundle.value === null) logger.group?.('Begin Bundling Query Changes')
      logger.log('set [%s] (%s)', name, newValue)

      let normalQuery: LocationQuery

      // If the value is the same as the default, remove it from the query and storage
      if (compareNormalizedValues(normalizedValue, normalizedDefault)) {
        logger.debug(
          '[%s] matches default, removing from query and storage',
          name
        )
        if (syncOptions.storageConfig)
          removeItemInWebStorage(syncOptions.storageConfig)

        normalQuery = { [name]: null }
      } else {
        if (syncOptions.storageConfig) {
          setItemInWebStorage<QueryValue>(
            { [name]: normalizedValue },
            syncOptions.storageConfig
          )
        }

        normalQuery = { [name]: normalizedValue }
      }

      _applyQueryChange(normalQuery)
    }

    const debouncedSet = debounce(handleSet, options.debounce)

    const handler = computed({
      get: handleGet,
      // if we're restoring the cache, don't debounce any changes
      // doing so would result in the appears of laggy behavior
      set: restoringCache ? handleSet : debouncedSet,
    })

    return handler as WritableComputedRef<
      MaybeDefaulted<ReturnShape<T, B>, D>,
      T | symbol
    >
  }

  return {
    computedQS,
    DefaultSymbol,
    // Effectively make the bundle value readonly
    bundling: computed(() => bundle.value !== null),
    transformers: QuerySyncTransformers,
  }
}
