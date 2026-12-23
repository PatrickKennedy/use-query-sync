# Use Search Sync

Reactive Location.search binding for Vue

```bash
npm install use-search-sync
```

```ts
import { useSearchSync } from "use-search-sync"

const { computedSearch } = useSearchSync()
const search = computedSearch('q')

search.value = 'Can haz sync query?'
// URL -> /?q=Can+haz+sync+query?

search.value = undefined
// URL -> /
```

## How It Works

`useSearchSync` acts as a scheduler for changes to Location.search string values via a bundling process to ensure all changes during a single Vue tick are committed to the Location (via the Router) together.

The `computedSearch` is tied to an instance of the composable and generates a `WritableComputedRef` providing access to specific Search value, perform value serialization, and add changes to the bundle.

By instancing the scheduler it allows components to carry their own search string related state, or different parts of a component sharing related state.

Note: There are some references to `query`s in parts of the library, e.g. `queryTransformer` which are in reference to a `vue-router` query.

## Features

### Debounce changes

`[debounce: false] = number | boolean`

As the name suggests it delays adding changes to the bundle for the specified duration. If true it uses the default of 750ms.

```ts
// Given: /?q=search
const debounced = computedSearch('q', { debounce: 500 })

debounced.value = 'search f'
debounced.value = 'search fo'
debounced.value = 'search for'
// 500ms later -> /?q=search+for
```

### Default values

`[defaultValue: undefined] = T`

Beyond the obvious effect setting a `defaultValue` helps maintain a clean search string as default values are removed from the bundle before being committed. There are a few ways to use defaults and they mostly have to be paired with a transformer

```ts
// Given: /?page=2
const { computedSearch } = useSearchSync()
const page = computedSearch('page', {
  defaultValue: 0,
  transformer: Number
})
```

When the value is set to the default the param is removed from the Query

```ts
page.value // 2
page.value = 0
// Then: -> /
```

Use `undefined` to reset the value without having to know what it is

```ts
page.value // 2
page.value = undefined
// Next Tick
page.value // 0
// Then: -> /
```

### Value transformations

`[transformer: undefined] = (value: string | string[]) => T | { get?: Transformer, set?: QueryTransformer }`

Because all values in a search string are strings it's often necessary to transform them, usually some form of encoding/decoding step. The resulting type of the value is usually set by the transformer but can be overwritten by passing a type as the first type param of `computedSearch<T>(...)` if necessary.

Transformers can be as simple as passing a primitive constructor e.g. `transformer: Number` as seen in the [Default values example](#default-values), but can just as easily encode/decode values in more compact forms like a timestamp vs. an ISO string or to instantiate an object, like a `Date`.

There are several of these convenience transformers that come packaged in `use-search-sync/transformers`

```ts
const enabled = computedSearch('enabled', {
  transformer: value => value ? ['1', 'y', 'yes', 'true'].includes(value) : false
})
```

### Query transformations

`[queryTransformer: undefined] = QueryTransformer`

Immedately before adding a query to the bundle it's passed to the query transformer, allowing for any kind of serialization or modifications to the partial query.

`finalQueryTransformer = QueryTransformer`

Immediately before passing the query to the router it's passed to the final query transformer, again allowing for any additional modifications, this time to the complete query object.

A common use for this is resetting `page` when filters change

```ts
const resetPageValue: QueryTransformerFunction = query => ({ ...query, page: undefined })

const search = computedSearch('q', { queryTransformer: resetPageValue })
```

Can also be used to generalize transforms to an entire instance, for example resetting the page whenever a search filter changes

```ts
const { computedSearch } = useSearchSync();

const selected = ref([])
const page = computedSearch('page')

const { computedSearch: filterComputed } = useSearchSync({
  finalQueryTransformer: query => {
    // reset to first page when filters change
    query.page = null;
    // reset the selection when filters change
    selected.value = [];
    return query;
  },
});

const search = filterComputed('q')
const style = filterComputed('style')
// ...
```

### Multiple values in query

`[multiValueBehavior: 'array'] = 'array' | 'first' | 'last'`

Control behavior when there are multiple instances of a value in the query e.g. `/?page=3&page=0`

```ts
// Given: '/?multi=1&multi=2&multi=3'
const all = computedSearch('multi') // default: { multivalueBehavior: 'array' }
const first = computedSearch('multi', {
  multiValueBehavior: 'first'
})
const last = computedSearch('multi', {
  multiValueBehavior: 'last'
})

all.value // ['1', '2', '3']
first.value // '1'
last.value // '3'
```

### Readonly Values

`[readonly: false] = boolean`

Prevents changes from being propegated to the search string or cache.

### State Caching

`[cacheonly: undefined] = boolean`

When set all changes are persisted in the computed. When `cacheonly` is unset that cached value will be restored to the search string.

This is particularly helpful for maintaining the state of tabs that use the same components

```ts
// TabComponent.ts
const props = defineProps<{ active: boolean }>()
const page = computedSearch('page', { defaultValue: 0, cacheonly: !props.active })
```

```pug
// Tabs.vue
tabs
  nav
    button(@click="tab = 1" :active="tab === 1")
    button(@click="tab = 2" :active="tab === 2")
  tab-component(:active="tab === 1")
  tab-component(:active="tab === 2")
```

### StorageAPI Support

`[storageConfig: null] = { key: string, store: Storage }`

Maintains the scheduler's current query under the given `key`. The values are loaded into the route by the computedSearch objects themselves to avoid unnecessary `router` calls and only populate the relevant parameters.

## License

[Modified MIT](./LICENSE)
