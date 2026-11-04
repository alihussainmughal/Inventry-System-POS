export interface StockLine {
  productId: string | null;
  qty: number;
}
export function quantities(lines: StockLine[]) {
  const map: Record<string, number> = {};
  for (const l of lines)
    if (l.productId) map[l.productId] = Math.round(((map[l.productId] || 0) + l.qty) * 1000) / 1000;
  return map;
}
export function stockDiff(oldLines: StockLine[], newLines: StockLine[], direction: 1 | -1 = -1) {
  const old = quantities(oldLines),
    next = quantities(newLines);
  return Object.fromEntries(
    [...new Set([...Object.keys(old), ...Object.keys(next)])].map((id) => [
      id,
      Math.round(((next[id] || 0) - (old[id] || 0)) * direction * 1000) / 1000,
    ]),
  );
}
