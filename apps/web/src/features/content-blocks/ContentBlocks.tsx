import { PARAGRAPH_COMPONENTS, resolveParagraphComponent } from './paragraph-mapping';
import { UnmappedBlockPlaceholder } from './UnmappedBlockPlaceholder';
import type { ContentBlock, ParagraphComponentMap } from './types';

type ContentBlocksProps = {
  /** Blocks in the order Drupal lists them; never sorted here. */
  blocks: ContentBlock[];
  mapping?: ParagraphComponentMap;
  /** Show a placeholder for an unmapped block; on only when viewed locally. */
  showPlaceholders?: boolean;
};

export function ContentBlocks({
  blocks,
  mapping = PARAGRAPH_COMPONENTS,
  showPlaceholders = import.meta.env.DEV,
}: ContentBlocksProps) {
  return (
    <ul className="stack content-blocks">
      {blocks.map((block) => {
        const Component = resolveParagraphComponent(block.type, mapping);
        if (Component) {
          return (
            <li key={block.id}>
              <Component block={block} />
            </li>
          );
        }
        return showPlaceholders ? (
          <li key={block.id}>
            <UnmappedBlockPlaceholder type={block.type} />
          </li>
        ) : null;
      })}
    </ul>
  );
}
