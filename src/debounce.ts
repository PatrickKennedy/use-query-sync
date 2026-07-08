/** 750ms is long enough to avoid the initial gap when holding a button */
export const DEFAULT_DEBOUNCE_DELAY = 750

/**
 * Absolutely basic debounce function
 *
 * @param fn The function to debounce
 * @param delay The delay in milliseconds or true for the default delay and
 * false to return `fn` unchanged
 *
 * @see https://stackoverflow.com/a/53486112
 */
export function debounce<T extends (...args: unknown[]) => unknown>(
  this: unknown,
  fn: T,
  delay?: boolean | number
) {
  if (!delay) return fn
  if (typeof delay !== 'number') delay = DEFAULT_DEBOUNCE_DELAY
  let timeoutID: number
  return ((...args: unknown[]) => {
    clearTimeout(timeoutID)
    timeoutID = setTimeout(() => {
      fn.apply(this, args)
    }, delay as number)
  }) as T
}
