import type { LocationQuery, LocationQueryRaw } from 'vue-router'

import { debounce } from './debounce'
import {
  getItemInWebStorage,
  removeItemInWebStorage,
  setItemInWebStorage,
  type WebStorageConfig,
} from './webStorage'
import type {
  DecoderFunction,
  DefaultValueOption,
  EncoderFunction,
  MaybeDefaulted,
  MultiValueBehavior,
  QueryValue,
  ReturnShape,
  useSearchSyncOptions,
  WatchParamOptions,
} from './types'

/**
 * A generator function that returns a set of `console` compatible functions
 */
export type LoggerType = (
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

export const LoggerInjectKey: InjectionKey<LoggerType> = Symbol.for(
  'qSync:logger factory'
)

const loggerNoop = () => {}
const noopCreateLogger: LoggerType = () => ({
  debug: loggerNoop,
  log: loggerNoop,
  warn: loggerNoop,
  error: loggerNoop,
})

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
const normalizeValue = (value: unknown, inArray = false): QueryValue => {
  // strings are what we're normalizing to so we can short circuit the logic
  if (typeof value === 'string') return value

  if (!inArray && Array.isArray(value)) {
    // Downstream in the search string comparison if we expect an array but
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

  // captures null/undefined
  if (value == null) return value

  // this converts all remaining primitives to strings
  return JSON.stringify(value)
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
 * QuerySync removes the need to manually manage the search string.
 * It utilizes a WriteableComputed to manage read/write operations and
 * utilizes web-storage to persist those values to localStorage.
 *
 * @param storageConfig provide to be able to store values locally
 * @param removeEmptyValues if true, will remove keys with no value from the search string
 * @returns a function that can be used to watch a param in the route
 *
 * @example
 * const { computedSearch } = useSearchSync(context, {
 *  storageConfig: {
 *    key: 'my-app-query-string',
 *    store: localStorage,
 *  }
 * })
 * const page = computedSearch('page', {
 *  defaultValue: 0,
 *  transformer: Number
 * })
 * const searchField = computedSearch('search', {
 *  transformer: (v) => (Array.isArray(v) ? v[0] : v) // force to `string`
 *  debounce: true,
 * })
 * searchField.value = 'windows'
 * page.value = undefined // resets to default value
 */
export const useSearchSync = (options?: useSearchSyncOptions) => {
  const syncOptions: useSearchSyncOptions = {
    storageConfig: null,
    ...options,
  }

  // Bundle query changes into a single execution to prevent multiple route
  // changes from being fired when multiple values are changed in quick succession.
  // This is effectively a debounce, but with logic to join changes and at the
  // speed of Vue instead of an arbitrary timeout.
  type BundleStrategies = 'push' | 'replace'
  const bundle = ref<LocationQueryRaw | null>(null)
  const bundleStrategy = ref<BundleStrategies>('push')

  const createLogger = inject(LoggerInjectKey, noopCreateLogger)

  const logger = createLogger('qSync', syncOptions.debugName)
  const router = useRouter()
  const route = useRoute()

  /** Add to the bundle and queue  */
  const addToBundle = (q: LocationQueryRaw, strategy: BundleStrategies) => {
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
   * `const definitelyABoolean = computedSearch<boolean>('foo');`
   *
   * Whatever comes out of the search string will be a string without a transformer
   * So in this example `definitelyABoolean.value` will be a string, but typed as
   * a boolean.
   *
   * @param name the name of the param to watch
   * @param options the watch options
   * @returns a writable computed ref
   */
  function computedSearch<
    // assigning to a default doesn't prevent the type from being inferred
    // this makes it safe to return the raw query back
    T = string | null | (string | null)[],
    B extends MultiValueBehavior = undefined,
    D extends DefaultValueOption<T> = undefined,
  >(
    name: string,
    options: WatchParamOptions<T, B, D> = {}
  ): WritableComputedRef<MaybeDefaulted<ReturnShape<T, B>, D>, T | undefined> {
    type InternalValue = T | undefined
    type InternalReturnType = MaybeDefaulted<ReturnShape<T, B>, D>

    /** The last seen/known value to be returned if cacheonly */
    const cachedValue = ref<InternalReturnType>()
    // Track when the cache is being restored by the watcher, so that we don't
    // debounce the changes which would break up the cache restoration bundle.
    let restoringCache = false
    const noOpTransformer: DecoderFunction<T> = v => v as T
    let transformGet: DecoderFunction<T> = noOpTransformer
    let transformSet: EncoderFunction<T> = normalizeValue

    if (typeof options.transformer === 'function') {
      transformGet = options.transformer
    } else {
      transformGet = options.transformer?.get ?? noOpTransformer
      transformSet = options.transformer?.set ?? normalizeValue
    }

    if (syncOptions.storageConfig)
      _initializeRouteFromStorage(syncOptions.storageConfig)
    else _initializeFromRoute()

    // watch for changes to the cacheonly status
    if (isRef(options.cacheonly)) {
      const unwatch = watch(options.cacheonly, cacheonly => {
        logger.debug('[%s] cacheonly changed to %s', name, cacheonly)
        if (!cacheonly && cachedValue.value !== route.query[name]) {
          logger.log('[%s] restoring cache', name, cachedValue.value)

          restoringCache = true
          handleSet(cachedValue.value as T)
          restoringCache = false
        }
      })

      onScopeDispose(unwatch)
    }

    /**
     * Updates the route with storage values if necessary
     */
    function _initializeRouteFromStorage(config: WebStorageConfig) {
      logger.debug('initializing value from storage')
      const storedValue = getItemInWebStorage<QueryValue>(config)?.[name]

      if (storedValue === undefined)
        return logger.debug('[%s] no stored value', name)

      logger.log('[%s] restoring stored value', name)
      handleSet(_getTransformedValue(storedValue) as T)
    }

    function _initializeFromRoute() {
      logger.debug('initializing value from route')

      cachedValue.value = _getValueFromRoute()
    }

    /**
     * Handles adding the query to the bundle
     */
    function _applyQueryChange(normalQuery: LocationQuery) {
      const currentParam = {
        name,
        value: normalQuery[name],
      }
      // provide a chance to modify the query before it's committed
      // ex. resetting the page when the limit changes
      const nextQuery = options.queryTransformer
        ? options.queryTransformer(normalQuery, currentParam, restoringCache)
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

    /** Convenience method for retrieving the default value + typing */
    function _getDefaultValue() {
      return toValue(options.defaultValue) as InternalValue
    }

    /** Normalized procedure for decoding a query value */
    function _getTransformedValue(value: QueryValue) {
      if (value === undefined) return undefined

      if (!Array.isArray(value)) return transformGet(value)

      switch (unref(options.multiValueBehavior)) {
        case 'first':
          return transformGet(value[0])
        case 'last':
          return transformGet(value[value.length - 1])
        case 'array':
        default:
          return value.flatMap(transformGet) as InternalReturnType
      }
    }

    /**
     * Normalized procedure for loading a value from the route
     */
    function _getValueFromRoute() {
      const routeValue = route.query[name]

      // Explicitly comparing to undefined because `null` and `''` are valid
      // values that are represented as `/?null&empty=` respectively.
      if (routeValue === undefined)
        return _getDefaultValue() as InternalReturnType

      // it's up to the user to pass a transformer if they want something
      // other than a string. If they don't and explicitly set a non-string
      // type then this will lie.
      return _getTransformedValue(routeValue) as InternalReturnType
    }

    /**
     * Processes value requests for the synced value
     * It will return:
     * 1. the cached value if cacheonly
     * 2. the query value if it exists
     */
    function handleGet() {
      const _get = (): InternalReturnType => {
        if (unref(options.cacheonly)) {
          const cached =
            cachedValue.value === undefined
              ? _getDefaultValue()
              : cachedValue.value

          logger.debug(`[${name}] cacheonly, returned cache:`, cached)
          return cached as InternalReturnType
        }

        return _getValueFromRoute()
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
    function handleSet(value: MaybeRef<InternalValue>) {
      let newValue = unref(value)
      // Always resolve the value to the default first if needed so logging
      // is effectively normalized
      if (newValue === undefined) {
        newValue = _getDefaultValue()
        logger.debug('resetting to default [%s] (%s)', name, newValue)
      }

      // Short circuit if readonly mode is enabled
      if (unref(options.readonly)) {
        logger.debug('readonly, set skipped [%s] (%s)', name, newValue)
        return
      }

      // Check to see if the new value is the same as the current value
      const normalizedValue = transformSet(newValue)

      if (compareNormalizedValues(normalizedValue, route.query[name])) {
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

      // Using LocationQueryRaw here allows values to be set to undefined
      // which our internal QueryValue type includes
      let normalQuery: LocationQueryRaw
      const normalizedDefault = transformSet(_getDefaultValue())

      // If the value is the same as the default, remove it from the query and storage
      if (compareNormalizedValues(normalizedValue, normalizedDefault)) {
        logger.debug(
          '[%s] matches default, removing from query and storage',
          name
        )
        if (syncOptions.storageConfig)
          removeItemInWebStorage(syncOptions.storageConfig)

        normalQuery = { [name]: undefined }
      } else {
        if (syncOptions.storageConfig) {
          setItemInWebStorage(
            { [name]: normalizedValue },
            syncOptions.storageConfig,
            true
          )
        }

        normalQuery = { [name]: normalizedValue }
      }

      _applyQueryChange(normalQuery as LocationQuery)
    }

    const debouncedSet = debounce(handleSet, options.debounce)

    const handler = computed({
      get: handleGet,
      // if we're restoring the cache, don't debounce any changes
      // doing so would result in the appears of laggy behavior
      set: restoringCache ? handleSet : debouncedSet,
    })

    return handler
  }

  return {
    computedSearch,
    // Effectively make the bundle value readonly
    bundling: computed(() => bundle.value != null),
  }
}
