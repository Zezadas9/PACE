/**
 * Códigos de barras de embalagens: EAN-13, EAN-8 e UPC-A.
 *
 * O último algarismo confirma os outros. É isso que apanha um número mal
 * copiado antes de se ir procurar um produto que não é aquele.
 */

/** O código limpo e com 13 algarismos (8 no EAN-8), ou null se não bater certo. */
export function normalizeBarcode(raw: string): string | null {
  const digits = raw.replace(/\D/g, '');
  if (digits.length !== 8 && digits.length !== 12 && digits.length !== 13) return null;
  if (!hasValidCheckDigit(digits)) return null;
  // Um UPC-A americano é um EAN-13 com um zero à esquerda: o mesmo produto.
  return digits.length === 12 ? `0${digits}` : digits;
}

function hasValidCheckDigit(digits: string): boolean {
  const values = [...digits].map(Number);
  const check = values.pop()!;
  // A contar do fim, os pesos são 3, 1, 3, 1…
  const sum = values.reverse().reduce((total, digit, i) => total + digit * (i % 2 === 0 ? 3 : 1), 0);
  return (10 - (sum % 10)) % 10 === check;
}

export function sameBarcode(a: string | null, b: string): boolean {
  if (!a) return false;
  return a === b || normalizeBarcode(a) === normalizeBarcode(b);
}

/**
 * Um código que a própria loja imprime: o queijo ou a carne pesados ao balcão.
 *
 * Leva o peso ou o preço lá dentro, muda de embalagem para embalagem, e não está
 * em base de dados nenhuma.
 */
export function isStoreCode(code: string): boolean {
  return code.length === 13 && code.startsWith('2');
}
