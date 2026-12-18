export function UnmappedBlockPlaceholder({ type }: { type: string }) {
  return (
    <div role="note" className="unmapped-block">
      Unmapped paragraph type: {type}
    </div>
  );
}
