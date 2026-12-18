# Content blocks

`ContentBlocks` renders a page's ordered list of Drupal paragraphs ("content blocks").

## The paragraph type to component mapping

`PARAGRAPH_COMPONENTS` in `paragraph-mapping.ts` is the **only** mapping from a Drupal
paragraph type to a React component. Do not add a second one per family; STORY-082 reads
this registry to report unmapped types.

- The key is the Drupal paragraph **machine name** (for example `hero`).
- The value is a component taking `{ block: ContentBlock }` (see `types.ts`).
- To add a type, add one entry to `PARAGRAPH_COMPONENTS`.

```ts
export const PARAGRAPH_COMPONENTS: ParagraphComponentMap = {
  hero: Hero,
};
```

## Behaviour

- Blocks render in the order given (Drupal's order); they are never sorted.
- `block.fields` is the field data exactly as the existing Drupal field mappings deliver it.
  The renderer passes it to the component unchanged.
- An unmapped type shows a visible placeholder, `Unmapped paragraph type: <type>`, in the
  block's position when viewed locally (`import.meta.env.DEV`, or `showPlaceholders`).
  Otherwise it renders nothing.
- Lookup uses `Object.hasOwn`, so a type such as `constructor` never resolves by accident.
