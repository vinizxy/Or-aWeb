/**
 * Divisão inteira com arredondamento half-up (metade se afasta do zero).
 * Usa BigInt para não estourar em área × custo × pontos-base.
 */
export function dividirArredondando(numerador: bigint | number, denominador: bigint | number): number {
  const n = BigInt(numerador);
  const d = BigInt(denominador);
  if (d <= 0n) throw new RangeError("Divisor deve ser positivo");
  const absoluto = n < 0n ? -n : n;
  const q = (absoluto * 2n + d) / (2n * d);
  return Number(n < 0n ? -q : q);
}

/** Divisão inteira arredondando para cima (n ≥ 0, d > 0). */
export function dividirParaCima(numerador: bigint | number, denominador: bigint | number): number {
  const n = BigInt(numerador);
  const d = BigInt(denominador);
  return Number((n + d - 1n) / d);
}

/**
 * Reparte um total inteiro proporcionalmente aos pesos, sem perder centavo
 * (maior resto recebe a diferença).
 */
export function ratear(total: number, pesos: number[]): number[] {
  const soma = pesos.reduce((a, b) => a + b, 0);
  if (soma <= 0) return pesos.map((_, i) => (i === 0 ? total : 0));
  const brutos = pesos.map((p) => (total * p) / soma);
  const partes = brutos.map(Math.floor);
  let falta = total - partes.reduce((a, b) => a + b, 0);
  const ordem = brutos.map((b, i) => [b - Math.floor(b), i] as const).sort((a, b) => b[0] - a[0]);
  for (const [, i] of ordem) {
    if (falta <= 0) break;
    partes[i] += 1;
    falta -= 1;
  }
  return partes;
}
