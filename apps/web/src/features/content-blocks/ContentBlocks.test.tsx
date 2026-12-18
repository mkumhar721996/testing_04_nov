import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ContentBlocks } from './ContentBlocks';
import type { ContentBlockProps } from './types';

const Stub = ({ block }: ContentBlockProps) => <div data-testid="stub">{block.id}</div>;

afterEach(() => vi.unstubAllEnvs());

describe('ContentBlocks', () => {
  it('renders blocks in the order given (AC1)', () => {
    const blocks = [
      { id: 'b', type: 't_b', fields: {} },
      { id: 'a', type: 't_a', fields: {} },
      { id: 'c', type: 't_c', fields: {} },
    ];
    const mapping = { t_a: Stub, t_b: Stub, t_c: Stub };
    render(<ContentBlocks blocks={blocks} mapping={mapping} />);
    expect(screen.getAllByTestId('stub').map((n) => n.textContent)).toEqual(['b', 'a', 'c']);
  });

  it('resolves each block to the component for its type (AC2)', () => {
    const Hero = () => <div data-testid="hero">hero</div>;
    const Card = () => <div data-testid="card">card</div>;
    render(<ContentBlocks blocks={[{ id: '1', type: 'hero', fields: {} }]} mapping={{ hero: Hero, card: Card }} />);
    expect(screen.getByTestId('hero')).toBeInTheDocument();
    expect(screen.queryByTestId('card')).toBeNull();
  });

  it('passes fields to the component unchanged (AC3)', () => {
    const Spy = vi.fn((_props: ContentBlockProps) => null);
    const fields = { title: 'Hi', image: { url: '/a.png', alt: 'A' } };
    render(<ContentBlocks blocks={[{ id: '1', type: 'hero', fields }]} mapping={{ hero: Spy }} />);
    expect(Spy.mock.calls[0][0].block.fields).toBe(fields);
  });

  it('shows text and image values exactly as supplied (AC4)', () => {
    const Hero = ({ block }: ContentBlockProps) => {
      const image = block.fields.image as { url: string; alt: string };
      return (
        <div>
          <p>{block.fields.title as string}</p>
          <img src={image.url} alt={image.alt} />
        </div>
      );
    };
    const fields = { title: 'Hi', image: { url: '/a.png', alt: 'A' } };
    render(<ContentBlocks blocks={[{ id: '1', type: 'hero', fields }]} mapping={{ hero: Hero }} />);
    expect(screen.getByText('Hi')).toBeInTheDocument();
    expect(screen.getByRole('img')).toHaveAttribute('src', '/a.png');
  });

  it('shows a placeholder naming the type in the block position (AC5)', () => {
    const blocks = [
      { id: '1', type: 't', fields: {} },
      { id: 'x', type: 'mystery_type', fields: {} },
      { id: '2', type: 't', fields: {} },
    ];
    render(<ContentBlocks blocks={blocks} mapping={{ t: Stub }} showPlaceholders />);
    const note = screen.getByRole('note');
    expect(note).toHaveTextContent('Unmapped paragraph type: mystery_type');
    expect(note.closest('ul')?.children[1]).toBe(note.closest('li'));
  });

  it('shows nothing for an unmapped block when placeholders are off', () => {
    render(<ContentBlocks blocks={[{ id: 'x', type: 'mystery_type', fields: {} }]} mapping={{}} showPlaceholders={false} />);
    expect(screen.queryByRole('note')).toBeNull();
  });

  it('defaults placeholders to the dev flag', () => {
    const blocks = [{ id: 'x', type: 'mystery_type', fields: {} }];
    vi.stubEnv('DEV', false);
    const { unmount } = render(<ContentBlocks blocks={blocks} mapping={{}} />);
    expect(screen.queryByRole('note')).toBeNull();
    unmount();
    vi.stubEnv('DEV', true);
    render(<ContentBlocks blocks={blocks} mapping={{}} />);
    expect(screen.getByRole('note')).toBeInTheDocument();
  });
});
