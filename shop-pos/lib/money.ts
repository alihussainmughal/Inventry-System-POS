export function toPaisa(value: string | number): number {
  const text = String(value).trim();
  if (!/^-?\d+(\.\d{0,2})?$/.test(text))
    throw new Error('Enter rupees with at most 2 decimal places.');
  const [whole, fraction = ''] = text.replace('-', '').split('.');
  const result =
    (Number(whole) * 100 + Number(fraction.padEnd(2, '0'))) * (text.startsWith('-') ? -1 : 1);
  if (!Number.isSafeInteger(result)) throw new Error('Amount is too large.');
  return result;
}
export function formatPKR(paisa: number, decimals = false): string {
  return `Rs. ${new Intl.NumberFormat('en-PK', { minimumFractionDigits: decimals || paisa % 100 !== 0 ? 2 : 0, maximumFractionDigits: 2 }).format(paisa / 100)}`;
}
export function rupees(paisa: number): string {
  return (paisa / 100).toFixed(2);
}
