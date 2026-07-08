import type { LocationQueryValue } from 'vue-router'

/**
 * Mirrors the value portion of `LocationQuery` which doesn't have it's own type
 * definition in `vue-router`
 */
export type QueryValue = LocationQueryValue | LocationQueryValue[]

export type AnyPrimitive = string | number | boolean | null | undefined | symbol

// For simplicity, limit the possible types to primitives and arrays of primitives.
export type syncableTypes = AnyPrimitive | AnyPrimitive[]
