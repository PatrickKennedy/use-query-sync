import type {
  DecoderFunction,
  EncoderFunction,
  QueryTransformerFunction,
  StorableTypes,
} from './types'

/**
 * A convenience function to ensure a param is wrapped in an array
 * @param value the value to be transformed
 * @returns the value, or the value wrapped in an array
 */
export const guaranteeArray = <T>(value: T | T[]): T[] =>
  Array.isArray(value) ? value : [value]

// #region Transformers

/**
 * Will convert a string representation of a boolean to a boolean
 * @param value the value to be transformed
 * @returns the value as a boolean
 *
 * @example
 * decodeToBoolean('true') // true
 * decodeToBoolean('false') // false
 * decodeToBoolean('non-boolean') // null
 *
 * Also useful for converting arrays of strings to arrays of booleans
 * value => guaranteeArray(value).map(decodeToBoolean)
 */
export const decodeToBoolean: DecoderFunction<boolean | null> = value => {
  if (!value) return null
  if (['true', 'yes', 'y', '1'].includes(value.toLowerCase())) return true
  if (['false', 'no', 'n', '0'].includes(value.toLowerCase())) return false
  return null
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
export const decodeArray: DecoderFunction<string[]> = value => {
  if (value == null || value === '') return []
  return value.split(',').map(decodeURIComponent)
}

/**
 * Encodes an array of values into a CSV string so large arrays can be easily
 * represented in the search string without cluttering it with repeated params
 *
 * @param value the value to be transformed
 * @returns a URI encoded representation of the array
 *
 * @example
 * encodeArray(['a', 'b', 'c']) // 'a,b,c'
 */
export const encodeArray: EncoderFunction<StorableTypes> = value => {
  if (value == null || value === '') return null
  return guaranteeArray(value)
    .map(v => encodeURIComponent(String(v)))
    .join(',')
}

/**
 * Provides a compact representation of an array in the search string where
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
export const compactArray = {
  get: decodeArray,
  set: encodeArray,
}

/**
 * Transforms a timestamp into an ISO date string
 */
export const decodeTimestamp: DecoderFunction<string | null> = value => {
  if (value == null || value === '') return null
  const timestamp = Number(value)
  return Number.isNaN(timestamp) ? null : new Date(timestamp).toISOString()
}

/**
 * Transforms a date string into a timestamp
 */
export const encodeISODate: EncoderFunction<string | number | null> = value => {
  if (value == null || value === '') return null
  return guaranteeArray(value).map(v => {
    const date = new Date(String(v))
    return Number.isNaN(date.getTime()) ? null : String(date.getTime())
  })
}

export const compactISO = {
  get: decodeTimestamp,
  set: encodeISODate,
}

/**
 * Transforms a timestamp into a Date object
 */
export const decodeDate: DecoderFunction<Date | null> = value => {
  if (value == null || value === '') return null
  const timestamp = Number(value)
  return Number.isNaN(timestamp) ? null : new Date(timestamp)
}

/**
 * Transforms a Date or date string into a timestamp
 */
export const encodeDate: EncoderFunction<Date | string | null> = value => {
  if (value == null) return null
  return guaranteeArray(value).map(v => {
    const date = v instanceof Date ? v : new Date(String(v))
    return Number.isNaN(date.getTime()) ? null : String(date.getTime())
  })
}

export const compactDate = {
  get: decodeDate,
  set: encodeDate,
}

// #endregion

// #region Query Transformers

/**
 * If a parameter is set to Null or an empty string remove it from the query
 *
 * @example
 * useSearchSync({
 *   finalQueryTransformer: transformers.removeEmptyValues,
 * })
 *
 * computedSearch('remove', {
 *   queryTransformer: transformers.removeEmptyValues,
 * })
 */
export const removeEmptyValues: QueryTransformerFunction = (
  query,
  param,
  restoringCache
) => {
  if (restoringCache) return query

  const localQuery = { ...query }

  const keys = param?.name ? [param.name] : Object.keys(localQuery)

  for (const key of keys) {
    if (localQuery[key] === '' || localQuery[key] == null)
      localQuery[key] = undefined
  }

  return localQuery
}

// #endregion
