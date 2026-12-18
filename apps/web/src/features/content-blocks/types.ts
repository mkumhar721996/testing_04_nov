import type { ComponentType } from 'react';

/** One Drupal paragraph. `fields` is the field data exactly as the existing Drupal field mappings deliver it. */
export type ContentBlock = {
  id: string;
  type: string;
  fields: Record<string, unknown>;
};

export type ContentBlockProps = { block: ContentBlock };

/** Drupal paragraph machine name to the component that renders it. */
export type ParagraphComponentMap = Record<string, ComponentType<ContentBlockProps>>;
