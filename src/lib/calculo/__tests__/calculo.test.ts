import { describe, expect, it } from "vitest";
import { dividirArredondando, ratear } from "../arredondamento";
import { dobradicasPorPorta } from "../convencoes";
import { ErroCalculo, type CodigoErro } from "../erros";
import { calcularOrcamento, montarSnapshot } from "../orcamento";
import { gerarModulo, tamanhoCorredica } from "../pecas";
import { parametrosModuloSchema } from "../schemas";
import { aereoTeste1, catalogo, config, item, orcar } from "./fixtures";

/** Peças como "descrição qtd× comp×larg" para comparar fácil. */
const resumo = (pecas: { descricao: string; quantidade: number; comprimento_mm: number; largura_mm: number }[]) =>
  pecas.map((p) => `${p.descricao} ${p.quantidade}× ${p.comprimento_mm}×${p.largura_mm}`);

function erroDe(fn: () => unknown): CodigoErro {
  try {
    fn();
  } catch (e) {
    if (e instanceof ErroCalculo) return e.codigo;
    throw e;
  }
  throw new Error("esperava ErroCalculo");
}

const modulo = (parametros: Record<string, unknown>) => parametrosModuloSchema.parse({ chapa_caixa_id: "mdf15", chapa_frente_id: "mdf15", chapa_fundo_id: "hdf6", ...parametros });

describe("Teste 1 — aéreo 1200 × 700 × 350, 2 portas, 1 prateleira (números de docs/REGRAS-CALCULO.md)", () => {
  it("gera as peças e ferragens esperadas", () => {
    const g = gerarModulo(parametrosModuloSchema.parse(aereoTeste1.parametros), catalogo());
    expect(resumo(g.pecas)).toEqual([
      "Lateral 2× 700×350",
      "Base 1× 1170×350",
      "Topo 1× 1170×350",
      "Prateleira 1× 1170×330",
      "Fundo 1× 1200×700",
      "Porta 2× 595×694",
    ]);
    expect(g.ferragens).toEqual([
      { ferragem_id: "dob", quantidade: 4 },
      { ferragem_id: "pux", quantidade: 2 },
    ]);
  });

  it("modo chapa inteira", () => {
    const r = orcar([aereoTeste1]);
    expect(r.chapas).toMatchObject([
      { chapa_id: "mdf15", area_mm2: 2_520_960, chapas_inteiras: 1, custo_centavos: 25000 },
      { chapa_id: "hdf6", area_mm2: 840_000, chapas_inteiras: 1, custo_centavos: 9500 },
    ]);
    expect(r.fitas).toMatchObject([{ fita_id: "fita22", custo_centavos: 1107 }]);
    expect(r.fitas[0].metros_com_perda).toBeCloseTo(11.0726, 6);
    expect(r.ferragens.map((f) => f.custo_centavos)).toEqual([3200, 3000]);
    expect(r.minutos_producao).toBe(180);
    expect(r.custos).toEqual({ chapas: 34500, fita: 1107, ferragens: 6200, insumos: 2090, producao: 12000, servicos: 0, direto: 55897 });
    expect(r.preco).toEqual({
      sugerido: 103513,
      desconto: 0,
      final: 103513,
      imposto: 6211,
      comissao: 5176,
      despesas_fixas: 15527,
      lucro_liquido: 20702,
      lucro_real_bp: 2000,
      status: "ok",
    });
    expect(r.parcelas).toEqual({ entrada: 51757, saldo: 51756 });
    expect(r.itens).toEqual([{ id: "i0", custo_centavos: 55897 }]);
  });

  it("modo área com perda", () => {
    const r = orcar([aereoTeste1], { cfg: config({ modo_cobranca_chapa: "area_com_perda" }) });
    expect(r.chapas.map((c) => [c.chapas_inteiras, c.custo_centavos])).toEqual([
      [null, 15569],
      [null, 1971],
    ]);
    expect(r.custos.direto).toBe(38089);
    expect(r.preco).toMatchObject({ sugerido: 70535, imposto: 4232, comissao: 3527, despesas_fixas: 10580, lucro_liquido: 14107, status: "ok" });
  });
});

describe("Teste 2 — balcão com 3 gavetas", () => {
  const balcao = { tipo: "balcao", largura_mm: 600, altura_mm: 720, profundidade_mm: 550, gavetas: 3, puxador_id: "pux" };

  it("escolhe a corrediça e gera a caixa das gavetas", () => {
    const g = gerarModulo(modulo(balcao), catalogo());
    expect(g.corredica_mm).toBe(500);
    expect(resumo(g.pecas)).toEqual([
      "Lateral 2× 720×550",
      "Base 1× 570×550",
      "Fundo 1× 600×720",
      "Frente de gaveta 3× 594×236",
      "Lateral de gaveta 6× 500×196",
      "Frente/traseira interna de gaveta 6× 544×196",
      "Fundo de gaveta 3× 544×500",
    ]);
    expect(g.ferragens).toEqual([
      { ferragem_id: "cor500", quantidade: 3 },
      { ferragem_id: "pux", quantidade: 3 },
    ]);
  });

  it("sugere minutos: base + gavetas", () => {
    expect(orcar([{ tipo: "modulo", parametros: modulo(balcao) }]).minutos_producao).toBe(120 + 3 * 60);
  });

  it("tabela de corrediças: maior tamanho ≤ P − 30", () => {
    expect(tamanhoCorredica(480)).toBe(450);
    expect(tamanhoCorredica(580)).toBe(550);
    expect(erroDe(() => tamanhoCorredica(270))).toBe("MODULO_INVALIDO");
  });

  it("frentes com alturas informadas e portas no mesmo módulo", () => {
    const g = gerarModulo(
      modulo({ tipo: "balcao", largura_mm: 800, altura_mm: 720, profundidade_mm: 550, gavetas: 1, portas: 2, alturas_frentes_mm: [150], dobradica_id: "dob", corredica_id: "cor450" }),
      catalogo(),
    );
    // porta = 720 − 150 − 3 × 3 folgas = 561
    expect(resumo(g.pecas)).toContain("Porta 2× 395×561");
    expect(g.ferragens).toEqual([
      { ferragem_id: "dob", quantidade: 4 },
      { ferragem_id: "cor450", quantidade: 1 },
    ]);
  });
});

describe("Teste 3 — roupeiro", () => {
  it("porta de 2394 mm leva 5 dobradiças", () => {
    const g = gerarModulo(modulo({ tipo: "roupeiro", largura_mm: 1000, altura_mm: 2400, profundidade_mm: 600, portas: 2, dobradica_id: "dob" }), catalogo());
    // largura = piso((1000 − 3 × 3) / 2) = 495
    expect(resumo(g.pecas)).toContain("Porta 2× 495×2394");
    expect(g.ferragens).toEqual([{ ferragem_id: "dob", quantidade: 10 }]);
  });

  it("faixas de dobradiça por altura", () => {
    expect([900, 901, 1500, 1501, 2000, 2001].map(dobradicasPorPorta)).toEqual([2, 3, 3, 4, 4, 5]);
  });
});

describe("Teste 4 — dois módulos do mesmo MDF dividem chapas", () => {
  const pequeno = { tipo: "modulo", parametros: { ...aereoTeste1.parametros, largura_mm: 600, portas: 1, prateleiras: 0 } };

  it("1 chapa no total (separados seriam 2)", () => {
    expect(orcar([pequeno]).chapas[0].chapas_inteiras).toBe(1);
    const r = orcar([pequeno, pequeno]);
    expect(r.chapas[0]).toMatchObject({ chapa_id: "mdf15", area_mm2: 2 * 1_301_236, chapas_inteiras: 1, custo_centavos: 25000 });
  });

  it("detalhe por item soma exatamente o custo direto", () => {
    const r = orcar([pequeno, pequeno, aereoTeste1]);
    expect(r.itens.reduce((a, i) => a + i.custo_centavos, 0)).toBe(r.custos.direto);
    expect(r.itens[0].custo_centavos).toBeLessThan(r.itens[2].custo_centavos);
  });

  it("quantidade do item multiplica tudo", () => {
    const cfg = config();
    const snap = montarSnapshot(item(pequeno), catalogo(), cfg);
    const r = calcularOrcamento({ itens: [{ id: "x", quantidade: 2, snapshot: snap }], config: cfg, entrada_bp: 5000 });
    expect(r).toEqual({ ...orcar([pequeno, pequeno]), itens: [{ id: "x", custo_centavos: r.custos.direto }], servicos: [] });
  });
});

describe("Teste 5 — desconto e alerta de margem", () => {
  it("10.000 → atenção, 20.000 → abaixo, 35.000 → prejuízo", () => {
    expect(orcar([aereoTeste1], { desconto: 10000 }).preco).toMatchObject({ final: 93513, lucro_liquido: 13302, lucro_real_bp: 1422, status: "atencao" });
    expect(orcar([aereoTeste1], { desconto: 20000 }).preco).toMatchObject({ final: 83513, lucro_liquido: 5902, lucro_real_bp: 707, status: "abaixo" });
    expect(orcar([aereoTeste1], { desconto: 35000 }).preco).toMatchObject({ final: 68513, lucro_liquido: -5198, status: "prejuizo" });
  });
});

describe("Teste 6 — preço manual", () => {
  it("ignora o sugerido e o desconto", () => {
    expect(orcar([aereoTeste1], { manual: 120000, desconto: 5000 }).preco).toEqual({
      sugerido: 103513,
      desconto: 0,
      final: 120000,
      imposto: 7200,
      comissao: 6000,
      despesas_fixas: 18000,
      lucro_liquido: 32903,
      lucro_real_bp: 2742,
      status: "ok",
    });
  });
});

describe("Teste 7 — erros tipados", () => {
  it("percentuais somando 100% ou mais", () => {
    expect(erroDe(() => orcar([aereoTeste1], { cfg: config({ lucro_alvo_bp: 7400 }) }))).toBe("PERCENTUAIS_INVALIDOS");
  });

  it("medida zero", () => {
    expect(erroDe(() => orcar([{ ...aereoTeste1, parametros: { ...aereoTeste1.parametros, largura_mm: 0 } }]))).toBe("MEDIDA_INVALIDA");
    expect(erroDe(() => gerarModulo(modulo({ tipo: "painel", largura_mm: 500, altura_mm: 0 }), catalogo()))).toBe("MEDIDA_INVALIDA");
    expect(erroDe(() => gerarModulo(modulo({ tipo: "tampo", largura_mm: 500, profundidade_mm: 0 }), catalogo()))).toBe("MEDIDA_INVALIDA");
    const livre = { tipo: "livre", pecas: [{ descricao: "Peça", comprimento_mm: 0, largura_mm: 100, quantidade: 1, chapa_id: "mdf15", bordas: { comprimento: 0, largura: 0 } }] };
    expect(erroDe(() => orcar([livre]))).toBe("MEDIDA_INVALIDA");
  });

  it("peça maior que a chapa nos dois sentidos (girada cabe)", () => {
    const painel = (L: number, A: number) => ({ tipo: "modulo", parametros: { tipo: "painel", largura_mm: L, altura_mm: A, chapa_caixa_id: "mdf15" } });
    expect(erroDe(() => orcar([painel(2000, 2700)]))).toBe("PECA_MAIOR_QUE_CHAPA");
    expect(erroDe(() => orcar([painel(1800, 2800)]))).toBe("PECA_MAIOR_QUE_CHAPA");
    expect(orcar([painel(1800, 2700)]).chapas[0].area_mm2).toBe(1800 * 2700); // cabe girada
    expect(orcar([painel(2700, 1800)]).chapas[0].area_mm2).toBe(2700 * 1800); // cabe direto
  });

  it("quantidades inválidas", () => {
    const peca = { descricao: "Peça", comprimento_mm: 100, largura_mm: 100, quantidade: 0, chapa_id: "mdf15", bordas: { comprimento: 0, largura: 0 } };
    expect(erroDe(() => orcar([{ tipo: "livre", pecas: [peca] }]))).toBe("QUANTIDADE_INVALIDA");
    expect(erroDe(() => orcar([{ tipo: "livre", pecas: [], ferragens: [{ ferragem_id: "dob", quantidade: 0 }] }]))).toBe("QUANTIDADE_INVALIDA");
    expect(erroDe(() => orcar([{ tipo: "servico", servico_id: "frete", quantidade: 0.001 }]))).toBe("QUANTIDADE_INVALIDA");
    const snap = montarSnapshot(item(aereoTeste1), catalogo(), config());
    expect(erroDe(() => calcularOrcamento({ itens: [{ id: "x", quantidade: 0, snapshot: snap }], config: config(), entrada_bp: 5000 }))).toBe("QUANTIDADE_INVALIDA");
  });

  it("módulos inválidos", () => {
    const cat = catalogo();
    const caixa = { largura_mm: 600, altura_mm: 700, profundidade_mm: 350 };
    const erro = (p: Record<string, unknown>) => erroDe(() => gerarModulo(modulo({ ...caixa, ...p }), cat));
    expect(erro({ tipo: "roupeiro", portas: 0 })).toBe("MODULO_INVALIDO");
    expect(erro({ tipo: "gaveteiro", gavetas: 0 })).toBe("MODULO_INVALIDO");
    expect(erro({ tipo: "nicho", portas: 1 })).toBe("MODULO_INVALIDO");
    expect(erro({ tipo: "aereo", largura_mm: 30 })).toBe("MODULO_INVALIDO");
    expect(erro({ tipo: "balcao", gavetas: 2, alturas_frentes_mm: [200] })).toBe("MODULO_INVALIDO");
    expect(erro({ tipo: "balcao", gavetas: 1, portas: 1, dobradica_id: "dob" })).toBe("MODULO_INVALIDO");
    expect(erro({ tipo: "balcao", gavetas: 2, alturas_frentes_mm: [400, 400] })).toBe("MODULO_INVALIDO");
    expect(erro({ tipo: "balcao", gavetas: 1, portas: 1, alturas_frentes_mm: [694], dobradica_id: "dob" })).toBe("MODULO_INVALIDO");
    expect(erro({ tipo: "aereo", portas: 300, dobradica_id: "dob" })).toBe("MODULO_INVALIDO");
    expect(erro({ tipo: "gaveteiro", gavetas: 20, profundidade_mm: 550 })).toBe("MODULO_INVALIDO");
    expect(erro({ tipo: "gaveteiro", gavetas: 1, alturas_frentes_mm: [0] })).toBe("MEDIDA_INVALIDA");
  });

  it("material inexistente ou inativo", () => {
    const cat = catalogo();
    expect(erroDe(() => gerarModulo(modulo({ tipo: "aereo", largura_mm: 600, altura_mm: 700, profundidade_mm: 350, chapa_caixa_id: "nao-existe" }), cat))).toBe("MATERIAL_INEXISTENTE");
    expect(erroDe(() => gerarModulo(modulo({ tipo: "aereo", largura_mm: 600, altura_mm: 700, profundidade_mm: 350, portas: 1 }), cat))).toBe("MATERIAL_INEXISTENTE");
    // corrediça de 550 não cadastrada
    expect(erroDe(() => gerarModulo(modulo({ tipo: "gaveteiro", largura_mm: 600, altura_mm: 700, profundidade_mm: 600, gavetas: 1 }), cat))).toBe("MATERIAL_INEXISTENTE");
    expect(erroDe(() => orcar([{ tipo: "servico", servico_id: "nao-existe", quantidade: 1 }]))).toBe("MATERIAL_INEXISTENTE");
    // chapa sem fita padrão em peça com borda
    const semFita = { tipo: "livre", pecas: [{ descricao: "Peça", comprimento_mm: 100, largura_mm: 100, quantidade: 1, chapa_id: "hdf6", bordas: { comprimento: 1, largura: 0 } }] };
    expect(erroDe(() => orcar([semFita]))).toBe("MATERIAL_INEXISTENTE");
    cat.chapas[0].ativo = false;
    expect(erroDe(() => orcar([aereoTeste1], { cat }))).toBe("MATERIAL_INEXISTENTE");
  });

  it("preço final inválido", () => {
    expect(erroDe(() => orcar([aereoTeste1], { desconto: -1 }))).toBe("PRECO_INVALIDO");
    expect(erroDe(() => orcar([aereoTeste1], { desconto: 103513 }))).toBe("PRECO_INVALIDO");
    expect(erroDe(() => orcar([aereoTeste1], { manual: 0 }))).toBe("PRECO_INVALIDO");
  });
});

describe("Teste 8 — parcelas", () => {
  it("valor ímpar em centavos: soma bate exato", () => {
    const r = orcar([aereoTeste1]);
    expect(r.parcelas.entrada + r.parcelas.saldo).toBe(r.preco.final);
    expect(orcar([aereoTeste1], { manual: 100001, entrada_bp: 3000 }).parcelas).toEqual({ entrada: 30000, saldo: 70001 });
    expect(orcar([aereoTeste1], { manual: 100005, entrada_bp: 3000 }).parcelas).toEqual({ entrada: 30002, saldo: 70003 });
  });
});

describe("Teste 9 — snapshot de preços", () => {
  it("mudar o custo da chapa não altera o orçamento salvo", () => {
    const cfg = config();
    const cat = catalogo();
    const salvo = montarSnapshot(item(aereoTeste1), cat, cfg);
    const antes = calcularOrcamento({ itens: [{ id: "a", quantidade: 1, snapshot: salvo }], config: cfg, entrada_bp: 5000 });

    cat.chapas[0].custo_chapa_centavos = 99999; // cadastro mudou depois
    const depois = calcularOrcamento({ itens: [{ id: "a", quantidade: 1, snapshot: salvo }], config: cfg, entrada_bp: 5000 });
    expect(depois).toEqual(antes);

    const novo = montarSnapshot(item(aereoTeste1), cat, cfg);
    expect(calcularOrcamento({ itens: [{ id: "a", quantidade: 1, snapshot: novo }], config: cfg, entrada_bp: 5000 }).custos.chapas).toBe(99999 + 9500);
  });

  it("mesma chapa com preços diferentes em itens diferentes não se mistura", () => {
    const cfg = config();
    const cat = catalogo();
    const velho = montarSnapshot(item(aereoTeste1), cat, cfg);
    cat.chapas[0].custo_chapa_centavos = 30000;
    const novo = montarSnapshot(item(aereoTeste1), cat, cfg);
    const r = calcularOrcamento({ itens: [{ id: "a", quantidade: 1, snapshot: velho }, { id: "b", quantidade: 1, snapshot: novo }], config: cfg, entrada_bp: 5000 });
    expect(r.chapas.filter((c) => c.chapa_id === "mdf15").map((c) => c.custo_centavos)).toEqual([25000, 30000]);
  });
});

describe("Outros tipos e itens", () => {
  const cat = catalogo();

  it("painel, tampo e prateleira avulsa", () => {
    expect(gerarModulo(modulo({ tipo: "painel", largura_mm: 600, altura_mm: 2000 }), cat).pecas).toEqual([
      { descricao: "Painel", comprimento_mm: 600, largura_mm: 2000, quantidade: 1, chapa_id: "mdf15", bordas: { comprimento: 2, largura: 2 } },
    ]);
    expect(resumo(gerarModulo(modulo({ tipo: "tampo", largura_mm: 1500, profundidade_mm: 600 }), cat).pecas)).toEqual(["Tampo 1× 1500×600"]);
    expect(gerarModulo(modulo({ tipo: "prateleira_avulsa", largura_mm: 800, profundidade_mm: 300 }), cat).pecas[0]).toMatchObject({
      descricao: "Prateleira",
      bordas: { comprimento: 1, largura: 0 },
    });
  });

  it("nicho com divisória, sem frentes", () => {
    const g = gerarModulo(modulo({ tipo: "nicho", largura_mm: 900, altura_mm: 400, profundidade_mm: 300, divisorias: 1 }), cat);
    expect(resumo(g.pecas)).toEqual(["Lateral 2× 400×300", "Base 1× 870×300", "Topo 1× 870×300", "Divisória 1× 370×300", "Fundo 1× 900×400"]);
    expect(g.ferragens).toEqual([]);
  });

  it("sem puxador (cava)", () => {
    const g = gerarModulo(modulo({ tipo: "aereo", largura_mm: 600, altura_mm: 700, profundidade_mm: 350, portas: 1, dobradica_id: "dob", puxador_id: null }), cat);
    expect(g.ferragens).toEqual([{ ferragem_id: "dob", quantidade: 2 }]);
  });

  it("item livre, serviços e minutos editados", () => {
    const r = orcar([
      { tipo: "livre", pecas: [{ descricao: "Peça", comprimento_mm: 1000, largura_mm: 500, quantidade: 2, chapa_id: "mdf15", bordas: { comprimento: 1, largura: 2 } }], ferragens: [{ ferragem_id: "dob", quantidade: 3 }], minutos_producao: 45 },
      { tipo: "servico", servico_id: "frete", quantidade: 35 },
      { tipo: "servico", servico_id: "inst", quantidade: 1.5 },
      { ...aereoTeste1, minutos_producao: 60 },
    ]);
    expect(r.servicos).toEqual([
      { item_id: "i1", servico_id: "frete", nome: "Frete", custo_centavos: 8750 },
      { item_id: "i2", servico_id: "inst", nome: "Instalação", custo_centavos: 9000 },
    ]);
    expect(r.custos.servicos).toBe(17750);
    expect(r.minutos_producao).toBe(45 + 60);
    // fita da peça livre: (1000×1 + 500×2) × 2 = 4000 mm
    expect(r.fitas[0].metros_com_perda).toBeCloseTo((10066 + 4000) * 1.1 / 1000, 6);
    expect(r.itens.reduce((a, i) => a + i.custo_centavos, 0)).toBe(r.custos.direto);
  });
});

describe("Arredondamento", () => {
  it("half-up, inclusive negativos", () => {
    expect([dividirArredondando(5, 2), dividirArredondando(-5, 2), dividirArredondando(4, 3), dividirArredondando(-4, 3)]).toEqual([3, -3, 1, -1]);
    expect(() => dividirArredondando(1, 0)).toThrow(RangeError);
  });

  it("rateio não perde centavos", () => {
    expect(ratear(100, [1, 1, 1])).toEqual([34, 33, 33]);
    expect(ratear(10, [0, 0])).toEqual([10, 0]);
  });
});
