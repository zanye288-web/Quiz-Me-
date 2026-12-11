import type { ExportNumberingStyle } from '../types/customizationExport';

function toRoman(num: number): string {
  const lookup: Array<[number, string]> = [
    [1000, 'M'],
    [900, 'CM'],
    [500, 'D'],
    [400, 'CD'],
    [100, 'C'],
    [90, 'XC'],
    [50, 'L'],
    [40, 'XL'],
    [10, 'X'],
    [9, 'IX'],
    [5, 'V'],
    [4, 'IV'],
    [1, 'I'],
  ];
  let n = Math.max(1, Math.min(3999, Math.floor(num)));
  let out = '';
  for (const [val, sym] of lookup) {
    while (n >= val) {
      out += sym;
      n -= val;
    }
  }
  return out;
}

export function formatQuestionNumber(index: number, style: ExportNumberingStyle): string {
  const n = index + 1;
  switch (style) {
    case 'q_prefix':
      return `Q${n}`;
    case 'paren':
      return `${n})`;
    case 'roman':
      return `${toRoman(n)}.`;
    case 'numeric_dot':
    default:
      return `${n}.`;
  }
}
