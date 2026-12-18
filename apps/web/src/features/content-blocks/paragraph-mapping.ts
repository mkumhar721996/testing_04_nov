import type { ComponentType } from 'react';
import type { ContentBlockProps, ParagraphComponentMap } from './types';

/** The one Drupal paragraph type to component mapping. See README.md. */
export const PARAGRAPH_COMPONENTS: ParagraphComponentMap = {};

export function resolveParagraphComponent(
  type: string,
  map: ParagraphComponentMap = PARAGRAPH_COMPONENTS,
): ComponentType<ContentBlockProps> | undefined {
  return Object.hasOwn(map, type) ? map[type] : undefined;
}
