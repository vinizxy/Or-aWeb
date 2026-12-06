import { z } from "zod";

/**
 * Formatos de entrada do motor. Zod valida o FORMATO (inteiros, ids, enums);
 * as regras de negócio (medida > 0, peça cabe na chapa…) viram ErroCalculo no motor.
 * Dinheiro em centavos, medidas em mm, percentuais em pontos-base (650 = 6,50%).
 */

const inteiro = z.number().int();
const naoNegativo = inteiro.min(0);
const pontosBase = inteiro.min(0).max(10000);
const id = z.string().min(1);

// ---------- Catálogo (cadastros da marcenaria) ----------

export const chapaSchema = z.object({
  id,
  nome: z.string().min(1),
  espessura_mm: inteiro.positive(),
  comprimento_mm: inteiro.positive(),
  largura_mm: inteiro.positive(),
  custo_chapa_centavos: naoNegativo,
  fita_padrao_id: id.nullable(),
  ativo: z.boolean(),
});

export const fitaSchema = z.object({
  id,
  nome: z.string().min(1),
  custo_metro_centavos: naoNegativo,
  ativo: z.boolean(),
});

export const categoriasFerragem = ["dobradica", "corredica", "puxador", "pistao", "pe", "cabideiro", "trilho", "outro"] as const;

export const ferragemSchema = z.object({
  id,
  nome: z.string().min(1),
  categoria: z.enum(categoriasFerragem),
  custo_centavos: naoNegativo,
  tamanho_mm: inteiro.positive().nullable(),
  ativo: z.boolean(),
});

export const servicoSchema = z.object({
  id,
  nome: z.string().min(1),
  tipo_cobranca: z.enum(["fixo", "hora", "km"]),
  custo_centavos: naoNegativo,
  ativo: z.boolean(),
});

export type Chapa = z.infer<typeof chapaSchema>;
export type Fita = z.infer<typeof fitaSchema>;
export type Ferragem = z.infer<typeof ferragemSchema>;
export type Servico = z.infer<typeof servicoSchema>;
export type Catalogo = { chapas: Chapa[]; fitas: Fita[]; ferragens: Ferragem[]; servicos: Servico[] };

// ---------- Parâmetros da empresa usados no cálculo ----------

export const configCalculoSchema = z.object({
  imposto_bp: pontosBase,
  comissao_bp: pontosBase,
  despesas_fixas_bp: pontosBase,
  lucro_alvo_bp: pontosBase,
  lucro_minimo_bp: pontosBase,
  insumos_bp: pontosBase,
  aproveitamento_bp: inteiro.min(1).max(10000),
  perda_fita_bp: pontosBase,
  modo_cobranca_chapa: z.enum(["chapa_inteira", "area_com_perda"]),
  custo_hora_producao_centavos: naoNegativo,
  minutos_base_modulo: naoNegativo,
  minutos_por_porta: naoNegativo,
  minutos_por_gaveta: naoNegativo,
});
export type ConfigCalculo = z.infer<typeof configCalculoSchema>;

// ---------- Itens do orçamento ----------

const borda = z.union([z.literal(0), z.literal(1), z.literal(2)]);
export const bordasSchema = z.object({ comprimento: borda, largura: borda });

export const pecaSchema = z.object({
  descricao: z.string().min(1).max(120),
  comprimento_mm: inteiro,
  largura_mm: inteiro,
  quantidade: inteiro,
  chapa_id: id,
  bordas: bordasSchema,
});
export type Peca = z.infer<typeof pecaSchema>;

export const ferragemUsoSchema = z.object({ ferragem_id: id, quantidade: inteiro });
export type FerragemUso = z.infer<typeof ferragemUsoSchema>;

export const tiposModulo = ["aereo", "balcao", "gaveteiro", "roupeiro", "nicho", "painel", "prateleira_avulsa", "tampo"] as const;
export type TipoModulo = (typeof tiposModulo)[number];

export const parametrosModuloSchema = z.object({
  tipo: z.enum(tiposModulo),
  largura_mm: inteiro,
  altura_mm: inteiro.default(0),
  profundidade_mm: inteiro.default(0),
  portas: naoNegativo.default(0),
  gavetas: naoNegativo.default(0),
  prateleiras: naoNegativo.default(0),
  divisorias: naoNegativo.default(0),
  /** Altura de cada frente de gaveta; vazio = divide igualmente. */
  alturas_frentes_mm: z.array(inteiro).optional(),
  chapa_caixa_id: id,
  chapa_frente_id: id.nullable().default(null),
  chapa_fundo_id: id.nullable().default(null),
  dobradica_id: id.nullable().default(null),
  /** Opcional: sem ele o motor escolhe a corrediça cadastrada do tamanho calculado. */
  corredica_id: id.nullable().default(null),
  /** null = sem puxador (cava). */
  puxador_id: id.nullable().default(null),
});
export type ParametrosModulo = z.infer<typeof parametrosModuloSchema>;

export const itemEntradaSchema = z.discriminatedUnion("tipo", [
  z.object({
    tipo: z.literal("modulo"),
    parametros: parametrosModuloSchema,
    /** Sobrescreve a sugestão de minutos de produção. */
    minutos_producao: naoNegativo.nullable().default(null),
  }),
  z.object({
    tipo: z.literal("livre"),
    pecas: z.array(pecaSchema),
    ferragens: z.array(ferragemUsoSchema).default([]),
    minutos_producao: naoNegativo.default(0),
  }),
  z.object({
    tipo: z.literal("servico"),
    servico_id: id,
    /** Unidades, horas ou km (até 2 casas decimais). */
    quantidade: z.number().positive(),
  }),
]);
export type ItemEntrada = z.infer<typeof itemEntradaSchema>;

// ---------- Snapshot gravado em cada item ----------

export type ChapaPreco = Omit<Chapa, "ativo">;
export type FitaPreco = Omit<Fita, "ativo">;
export type FerragemPreco = Omit<Ferragem, "ativo">;

export type ServicoUso = {
  servico_id: string;
  nome: string;
  tipo_cobranca: Servico["tipo_cobranca"];
  custo_centavos: number;
  /** Quantidade × 100 (1,5 h = 150), para não guardar float. */
  quantidade_centesimos: number;
};

/** Tudo que o cálculo precisa de um item, com os preços do momento em que foi montado. */
export type SnapshotItem = {
  pecas: Peca[];
  ferragens: FerragemUso[];
  servicos: ServicoUso[];
  minutos_producao: number;
  precos: {
    chapas: Record<string, ChapaPreco>;
    fitas: Record<string, FitaPreco>;
    ferragens: Record<string, FerragemPreco>;
  };
};
