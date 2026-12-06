import { dividirArredondando, dividirParaCima, ratear } from "./arredondamento";
import { ErroCalculo } from "./erros";
import { buscarChapa, buscarFerragem, gerarModulo } from "./pecas";
import type {
  Catalogo,
  ChapaPreco,
  ConfigCalculo,
  FerragemPreco,
  FitaPreco,
  ItemEntrada,
  SnapshotItem,
} from "./schemas";

const BP = 10000; // 100% em pontos-base

// ============================================================
// 1) Snapshot: congela peças e preços do catálogo no item
// ============================================================

export function minutosSugeridos(cfg: ConfigCalculo, portas: number, gavetas: number): number {
  return cfg.minutos_base_modulo + portas * cfg.minutos_por_porta + gavetas * cfg.minutos_por_gaveta;
}

/** Monta o snapshot de um item: peças geradas + preços do momento. */
export function montarSnapshot(item: ItemEntrada, cat: Catalogo, cfg: ConfigCalculo): SnapshotItem {
  const snap: SnapshotItem = {
    pecas: [],
    ferragens: [],
    servicos: [],
    minutos_producao: 0,
    precos: { chapas: {}, fitas: {}, ferragens: {} },
  };

  if (item.tipo === "servico") {
    const s = cat.servicos.find((x) => x.id === item.servico_id && x.ativo);
    if (!s) throw new ErroCalculo("MATERIAL_INEXISTENTE", "Escolha o serviço.");
    const quantidade_centesimos = Math.round(item.quantidade * 100);
    if (quantidade_centesimos <= 0) throw new ErroCalculo("QUANTIDADE_INVALIDA", "Quantidade deve ser maior que zero.");
    snap.servicos.push({
      servico_id: s.id,
      nome: s.nome,
      tipo_cobranca: s.tipo_cobranca,
      custo_centavos: s.custo_centavos,
      quantidade_centesimos,
    });
    return snap;
  }

  if (item.tipo === "modulo") {
    const g = gerarModulo(item.parametros, cat);
    snap.pecas = g.pecas;
    snap.ferragens = g.ferragens;
    snap.minutos_producao = item.minutos_producao ?? minutosSugeridos(cfg, g.portas, g.gavetas);
  } else {
    snap.pecas = item.pecas.map((p) => ({ ...p }));
    snap.ferragens = item.ferragens.map((f) => ({ ...f }));
    snap.minutos_producao = item.minutos_producao;
  }

  for (const p of snap.pecas) {
    if (p.comprimento_mm <= 0 || p.largura_mm <= 0)
      throw new ErroCalculo("MEDIDA_INVALIDA", `Medida de "${p.descricao}" deve ser maior que zero.`);
    if (p.quantidade <= 0) throw new ErroCalculo("QUANTIDADE_INVALIDA", `Quantidade de "${p.descricao}" deve ser maior que zero.`);
    const c = buscarChapa(cat, p.chapa_id, `chapa de "${p.descricao}"`);
    const cabe =
      (p.comprimento_mm <= c.comprimento_mm && p.largura_mm <= c.largura_mm) ||
      (p.comprimento_mm <= c.largura_mm && p.largura_mm <= c.comprimento_mm);
    if (!cabe)
      throw new ErroCalculo(
        "PECA_MAIOR_QUE_CHAPA",
        `"${p.descricao}" (${p.comprimento_mm} × ${p.largura_mm}) não cabe na chapa ${c.comprimento_mm} × ${c.largura_mm}.`,
      );
    snap.precos.chapas[c.id] = semAtivo(c);
    if (p.bordas.comprimento + p.bordas.largura > 0) {
      const f = cat.fitas.find((x) => x.id === c.fita_padrao_id && x.ativo);
      if (!f) throw new ErroCalculo("MATERIAL_INEXISTENTE", `Defina a fita padrão da chapa "${c.nome}".`);
      snap.precos.fitas[f.id] = semAtivo(f);
    }
  }
  for (const uso of snap.ferragens) {
    if (uso.quantidade <= 0) throw new ErroCalculo("QUANTIDADE_INVALIDA", "Quantidade de ferragem deve ser maior que zero.");
    snap.precos.ferragens[uso.ferragem_id] = semAtivo(buscarFerragem(cat, uso.ferragem_id, "ferragem"));
  }
  return snap;
}

/** Copia do cadastro só o que o cálculo usa (sem a flag ativo). */
function semAtivo<T extends { ativo: boolean }>(x: T): Omit<T, "ativo"> {
  const copia: Partial<T> = { ...x };
  delete copia.ativo;
  return copia as Omit<T, "ativo">;
}

// ============================================================
// 2) Cálculo do orçamento inteiro (só lê os snapshots)
// ============================================================

export type StatusMargem = "ok" | "atencao" | "abaixo" | "prejuizo";

export type EntradaOrcamento = {
  itens: { id: string; quantidade: number; snapshot: SnapshotItem }[];
  config: ConfigCalculo;
  desconto_centavos?: number;
  preco_manual_centavos?: number | null;
  entrada_bp: number;
};

export type ResultadoOrcamento = {
  chapas: { chapa_id: string; nome: string; area_mm2: number; area_m2: number; chapas_inteiras: number | null; custo_centavos: number }[];
  fitas: { fita_id: string; nome: string; metros_com_perda: number; custo_centavos: number }[];
  ferragens: { ferragem_id: string; nome: string; quantidade: number; custo_centavos: number }[];
  servicos: { item_id: string; servico_id: string; nome: string; custo_centavos: number }[];
  minutos_producao: number;
  custos: {
    chapas: number;
    fita: number;
    ferragens: number;
    insumos: number;
    producao: number;
    servicos: number;
    direto: number;
  };
  preco: {
    sugerido: number;
    desconto: number;
    final: number;
    imposto: number;
    comissao: number;
    despesas_fixas: number;
    lucro_liquido: number;
    lucro_real_bp: number;
    status: StatusMargem;
  };
  parcelas: { entrada: number; saldo: number };
  /** Custo direto repartido por item (soma bate exato com custos.direto). */
  itens: { id: string; custo_centavos: number }[];
};

type Grupo<T> = { preco: T; total: bigint; porItem: number[] };

function acumular<T>(mapa: Map<string, Grupo<T>>, chave: string, preco: T, valor: bigint, item: number, nItens: number) {
  let g = mapa.get(chave);
  if (!g) mapa.set(chave, (g = { preco, total: 0n, porItem: Array<number>(nItens).fill(0) }));
  g.total += valor;
  g.porItem[item] += Number(valor);
}

export function calcularOrcamento(entrada: EntradaOrcamento): ResultadoOrcamento {
  const { itens, config: cfg } = entrada;
  const n = itens.length;
  const somaBp = cfg.imposto_bp + cfg.comissao_bp + cfg.despesas_fixas_bp + cfg.lucro_alvo_bp;
  if (somaBp >= BP)
    throw new ErroCalculo("PERCENTUAIS_INVALIDOS", "Imposto + comissão + despesas + lucro precisam somar menos de 100%.");

  const chapas = new Map<string, Grupo<ChapaPreco>>();
  const fitas = new Map<string, Grupo<FitaPreco>>();
  const ferragens = new Map<string, Grupo<FerragemPreco>>();
  // Custo bruto por item, só para o rateio: materiais (recebem insumos) e o resto.
  const pesoMateriais = Array<number>(n).fill(0);
  const pesoOutros = Array<number>(n).fill(0);
  const servicos: ResultadoOrcamento["servicos"] = [];
  let minutos = 0;

  itens.forEach(({ id, quantidade: q, snapshot: s }, i) => {
    if (!Number.isInteger(q) || q <= 0) throw new ErroCalculo("QUANTIDADE_INVALIDA", "Quantidade do item deve ser maior que zero.");
    for (const p of s.pecas) {
      const c = s.precos.chapas[p.chapa_id];
      const qt = BigInt(p.quantidade * q);
      acumular(chapas, `${c.id}:${c.custo_chapa_centavos}`, c, BigInt(p.comprimento_mm) * BigInt(p.largura_mm) * qt, i, n);
      const mm = (p.comprimento_mm * p.bordas.comprimento + p.largura_mm * p.bordas.largura) * p.quantidade * q;
      if (mm > 0) {
        const f = s.precos.fitas[c.fita_padrao_id!];
        acumular(fitas, `${f.id}:${f.custo_metro_centavos}`, f, BigInt(mm), i, n);
      }
    }
    for (const u of s.ferragens) {
      const f = s.precos.ferragens[u.ferragem_id];
      acumular(ferragens, `${f.id}:${f.custo_centavos}`, f, BigInt(u.quantidade * q), i, n);
    }
    for (const sv of s.servicos) {
      const custo = dividirArredondando(BigInt(sv.custo_centavos) * BigInt(sv.quantidade_centesimos) * BigInt(q), 100);
      servicos.push({ item_id: id, servico_id: sv.servico_id, nome: sv.nome, custo_centavos: custo });
      pesoOutros[i] += custo;
    }
    minutos += s.minutos_producao * q;
    pesoOutros[i] += (s.minutos_producao * q * cfg.custo_hora_producao_centavos) / 60;
  });

  // Chapas: agrupadas no orçamento inteiro (módulos do mesmo material dividem chapas)
  const linhasChapa = [...chapas.values()].map(({ preco: c, total: area, porItem }) => {
    const util = BigInt(c.comprimento_mm) * BigInt(c.largura_mm) * BigInt(cfg.aproveitamento_bp);
    let chapas_inteiras: number | null = null;
    let custo: number;
    if (cfg.modo_cobranca_chapa === "chapa_inteira") {
      chapas_inteiras = dividirParaCima(area * BigInt(BP), util);
      custo = chapas_inteiras * c.custo_chapa_centavos;
    } else {
      custo = dividirArredondando(area * BigInt(c.custo_chapa_centavos) * BigInt(BP), util);
    }
    porItem.forEach((a, i) => (pesoMateriais[i] += (custo * a) / Number(area)));
    return { chapa_id: c.id, nome: c.nome, area_mm2: Number(area), area_m2: Number(area) / 1e6, chapas_inteiras, custo_centavos: custo };
  });

  // Fita: metros × (1 + perda) × custo/metro
  const linhasFita = [...fitas.values()].map(({ preco: f, total: mm, porItem }) => {
    const custo = dividirArredondando(mm * BigInt(BP + cfg.perda_fita_bp) * BigInt(f.custo_metro_centavos), 1000n * BigInt(BP));
    porItem.forEach((x, i) => (pesoMateriais[i] += (custo * x) / Number(mm)));
    return { fita_id: f.id, nome: f.nome, metros_com_perda: (Number(mm) * (BP + cfg.perda_fita_bp)) / BP / 1000, custo_centavos: custo };
  });

  // Ferragens: quantidade × custo (par conta como 1 unidade)
  const linhasFerragem = [...ferragens.values()].map(({ preco: f, total: qtd, porItem }) => {
    porItem.forEach((x, i) => (pesoMateriais[i] += x * f.custo_centavos));
    return { ferragem_id: f.id, nome: f.nome, quantidade: Number(qtd), custo_centavos: Number(qtd) * f.custo_centavos };
  });

  const soma = (xs: { custo_centavos: number }[]) => xs.reduce((a, x) => a + x.custo_centavos, 0);
  const custoChapas = soma(linhasChapa);
  const custoFita = soma(linhasFita);
  const custoFerragens = soma(linhasFerragem);
  const materiais = custoChapas + custoFita + custoFerragens;
  const insumos = dividirArredondando(materiais * cfg.insumos_bp, BP);
  const producao = dividirArredondando(BigInt(minutos) * BigInt(cfg.custo_hora_producao_centavos), 60);
  const custoServicos = soma(servicos);
  const direto = materiais + insumos + producao + custoServicos;

  // Preço por divisor: os percentuais incidem sobre o preço de venda
  const sugerido = dividirArredondando(BigInt(direto) * BigInt(BP), BP - somaBp);
  const desconto = entrada.desconto_centavos ?? 0;
  const manual = entrada.preco_manual_centavos ?? null;
  if (desconto < 0) throw new ErroCalculo("PRECO_INVALIDO", "Desconto não pode ser negativo.");
  const final = manual ?? sugerido - desconto;
  if (final <= 0) throw new ErroCalculo("PRECO_INVALIDO", "O preço final precisa ser maior que zero.");

  const imposto = dividirArredondando(final * cfg.imposto_bp, BP);
  const comissao = dividirArredondando(final * cfg.comissao_bp, BP);
  const despesas_fixas = dividirArredondando(final * cfg.despesas_fixas_bp, BP);
  const lucro_liquido = final - direto - imposto - comissao - despesas_fixas;
  const lucro_real_bp = dividirArredondando(BigInt(lucro_liquido) * BigInt(BP), final);
  const status: StatusMargem =
    lucro_liquido < 0 ? "prejuizo" : lucro_real_bp < cfg.lucro_minimo_bp ? "abaixo" : lucro_real_bp < cfg.lucro_alvo_bp ? "atencao" : "ok";

  const entradaParcela = dividirArredondando(final * entrada.entrada_bp, BP);
  const rateio = ratear(direto, itens.map((_, i) => pesoMateriais[i] * (1 + cfg.insumos_bp / BP) + pesoOutros[i]));

  return {
    chapas: linhasChapa,
    fitas: linhasFita,
    ferragens: linhasFerragem,
    servicos,
    minutos_producao: minutos,
    custos: {
      chapas: custoChapas,
      fita: custoFita,
      ferragens: custoFerragens,
      insumos,
      producao,
      servicos: custoServicos,
      direto,
    },
    preco: { sugerido, desconto: manual === null ? desconto : 0, final, imposto, comissao, despesas_fixas, lucro_liquido, lucro_real_bp, status },
    parcelas: { entrada: entradaParcela, saldo: final - entradaParcela },
    itens: itens.map((it, i) => ({ id: it.id, custo_centavos: rateio[i] })),
  };
}
