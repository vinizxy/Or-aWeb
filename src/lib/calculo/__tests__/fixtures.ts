import { calcularOrcamento, montarSnapshot } from "../orcamento";
import { configCalculoSchema, itemEntradaSchema, type Catalogo, type ConfigCalculo } from "../schemas";

/** Catálogo dos exemplos de docs/REGRAS-CALCULO.md. */
export function catalogo(): Catalogo {
  return {
    chapas: [
      {
        id: "mdf15",
        nome: "MDF Branco TX 15mm",
        espessura_mm: 15,
        comprimento_mm: 2750,
        largura_mm: 1840,
        custo_chapa_centavos: 25000,
        fita_padrao_id: "fita22",
        ativo: true,
      },
      {
        id: "hdf6",
        nome: "HDF Branco 6mm",
        espessura_mm: 6,
        comprimento_mm: 2750,
        largura_mm: 1840,
        custo_chapa_centavos: 9500,
        fita_padrao_id: null,
        ativo: true,
      },
    ],
    fitas: [{ id: "fita22", nome: "Fita Branco TX 22mm", custo_metro_centavos: 100, ativo: true }],
    ferragens: [
      { id: "dob", nome: "Dobradiça 35mm reta", categoria: "dobradica", custo_centavos: 800, tamanho_mm: null, ativo: true },
      { id: "pux", nome: "Puxador 128mm", categoria: "puxador", custo_centavos: 1500, tamanho_mm: null, ativo: true },
      { id: "cor450", nome: "Corrediça telescópica 450mm (par)", categoria: "corredica", custo_centavos: 2500, tamanho_mm: 450, ativo: true },
      { id: "cor500", nome: "Corrediça telescópica 500mm (par)", categoria: "corredica", custo_centavos: 2800, tamanho_mm: 500, ativo: true },
    ],
    servicos: [
      { id: "frete", nome: "Frete", tipo_cobranca: "km", custo_centavos: 250, ativo: true },
      { id: "inst", nome: "Instalação", tipo_cobranca: "hora", custo_centavos: 6000, ativo: true },
    ],
  };
}

export function config(extra: Partial<ConfigCalculo> = {}): ConfigCalculo {
  return configCalculoSchema.parse({
    imposto_bp: 600,
    comissao_bp: 500,
    despesas_fixas_bp: 1500,
    lucro_alvo_bp: 2000,
    lucro_minimo_bp: 1000,
    insumos_bp: 500,
    aproveitamento_bp: 8000,
    perda_fita_bp: 1000,
    modo_cobranca_chapa: "chapa_inteira",
    custo_hora_producao_centavos: 4000,
    minutos_base_modulo: 120,
    minutos_por_porta: 30,
    minutos_por_gaveta: 60,
    ...extra,
  });
}

/** Atalho: valida a entrada com Zod como o servidor fará. */
export const item = (entrada: unknown) => itemEntradaSchema.parse(entrada);

export const aereoTeste1 = {
  tipo: "modulo",
  parametros: {
    tipo: "aereo",
    largura_mm: 1200,
    altura_mm: 700,
    profundidade_mm: 350,
    portas: 2,
    prateleiras: 1,
    chapa_caixa_id: "mdf15",
    chapa_frente_id: "mdf15",
    chapa_fundo_id: "hdf6",
    dobradica_id: "dob",
    puxador_id: "pux",
  },
};

/** Monta snapshots e calcula, como o servidor fará ao salvar. */
export function orcar(
  entradas: unknown[],
  opcoes: { cfg?: ConfigCalculo; cat?: Catalogo; desconto?: number; manual?: number | null; entrada_bp?: number } = {},
) {
  const cfg = opcoes.cfg ?? config();
  const cat = opcoes.cat ?? catalogo();
  return calcularOrcamento({
    itens: entradas.map((e, i) => ({ id: `i${i}`, quantidade: 1, snapshot: montarSnapshot(item(e), cat, cfg) })),
    config: cfg,
    desconto_centavos: opcoes.desconto,
    preco_manual_centavos: opcoes.manual,
    entrada_bp: opcoes.entrada_bp ?? 5000,
  });
}
