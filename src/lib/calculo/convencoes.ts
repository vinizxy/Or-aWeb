/**
 * Convenções de construção dos módulos. Tudo em milímetros.
 * Mude aqui para adaptar ao jeito de cada marceneiro; os testes em
 * docs/REGRAS-CALCULO.md assumem estes valores.
 */

/** Quantas bordas levam fita: nos lados do comprimento e nos lados da largura (0, 1 ou 2). */
export type Bordas = { comprimento: 0 | 1 | 2; largura: 0 | 1 | 2 };

export const CONVENCOES = {
  /** Folga entre portas, frentes de gaveta e a borda do módulo. */
  folga_frente_mm: 3,
  /** Prateleira fica recuada em relação à profundidade. */
  recuo_prateleira_mm: 20,
  /** Corrediça = maior tamanho comercial ≤ profundidade − esta folga. */
  folga_corredica_mm: 30,
  tamanhos_corredica_mm: [250, 300, 350, 400, 450, 500, 550],
  /** Caixa da gaveta: largura = vão interno − 26; altura = frente − 40. */
  desconto_largura_caixa_gaveta_mm: 26,
  desconto_altura_caixa_gaveta_mm: 40,
  /** Dobradiças por porta, pela altura da porta (primeira faixa que couber). */
  dobradicas_por_altura: [
    { ate_mm: 900, quantidade: 2 },
    { ate_mm: 1500, quantidade: 3 },
    { ate_mm: 2000, quantidade: 4 },
    { ate_mm: Infinity, quantidade: 5 },
  ],
  /**
   * Fita de borda por tipo de peça. Nas peças da caixa o "comprimento"
   * é a medida da borda frontal (ex.: lateral A × P → borda frontal = A).
   */
  fita: {
    frente: { comprimento: 2, largura: 2 },
    caixa: { comprimento: 1, largura: 0 },
    nenhuma: { comprimento: 0, largura: 0 },
    painel: { comprimento: 2, largura: 2 },
    tampo: { comprimento: 1, largura: 0 },
    prateleira_avulsa: { comprimento: 1, largura: 0 },
  } satisfies Record<string, Bordas>,
} as const;

export function dobradicasPorPorta(alturaPortaMm: number): number {
  return CONVENCOES.dobradicas_por_altura.find((f) => alturaPortaMm <= f.ate_mm)!.quantidade;
}
