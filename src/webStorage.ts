import type { syncableTypes } from './types'

// TODO: Add a type generic for this to provide a type for the `state` that gets stored
export interface WebStorageConfig {
  key: string
  store: Storage
}

export type WebStorageValue<T extends syncableTypes> = Record<string, T>

/**
 * A helper function for storing states in the browser's local or session storage.
 * @param state a single-depth object to store
 * @param storageConfig
 * @param merge set this to `true` to merge new value properties with already
 * existing value properties, otherwise the existing value will be overwrited
 */
export function setItemInWebStorage<T extends syncableTypes>(
  state: WebStorageValue<T>,
  storageConfig: WebStorageConfig,
  merge = false
) {
  const { key, store } = storageConfig
  const toStore = merge
    ? { ...getItemInWebStorage(storageConfig), ...state }
    : state
  store.setItem(key, JSON.stringify(toStore))
}

/**
 * A helper function for removing a state from the browser's local or session storage.
 * @param storageConfig
 */
export function removeItemInWebStorage(storageConfig: WebStorageConfig) {
  const { key, store } = storageConfig
  store.removeItem(key)
}

/**
 * A helper function for retrieving a state value from the browser's local or session storage.
 * @param storageConfig
 */
export function getItemInWebStorage<T extends syncableTypes>(
  storageConfig: WebStorageConfig,
  defaultValue: WebStorageValue<T> = {} as WebStorageValue<T>
) {
  const { key, store } = storageConfig
  const value = store.getItem(key)

  // If there is no value we need to default to an empty object for setItemInWebStorage to work
  if (value === null) return defaultValue

  try {
    return JSON.parse(value) as WebStorageValue<T>
  } catch (e) {
    // if we can't parse the value, throw it out
    if (e instanceof SyntaxError) {
      console.error(`SyntaxError parsing JSON from storage: [${key}] ${value}`)
      store.removeItem(key)
      return defaultValue
    }

    throw e
  }
}
