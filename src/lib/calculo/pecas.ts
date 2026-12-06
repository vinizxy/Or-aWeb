import { CONVENCOES as C, dobradicasPorPorta, type Bordas } from "./convencoes";
import { ErroCalculo } from "./erros";
import type { Catalogo, Chapa, Ferragem, FerragemUso, ParametrosModulo, Peca } from "./schemas";

export type ModuloGerado = {
  pecas: Peca[];
  ferragens: FerragemUso[];
  portas: number;
  gavetas: number;
  corredica_mm: number | null;
};

export function buscarChapa(cat: Catalogo, id: string | null, rotulo: string): Chapa {
  const chapa = cat.chapas.find((c) => c.id === id && c.ativo);
  if (!chapa) throw new ErroCalculo("MATERIAL_INEXISTENTE", `Escolha a ${rotulo}.`);
  return chapa;
}

export function buscarFerragem(cat: Catalogo, id: string | null | undefined, rotulo: string): Ferragem {
  const ferragem = cat.ferragens.find((f) => f.id === id && f.ativo);
  if (!ferragem) throw new ErroCalculo("MATERIAL_INEXISTENTE", `Escolha a ${rotulo}.`);
  return ferragem;
}

function exigirPositivo(valor: number, nome: string) {
  if (!(valor > 0)) throw new ErroCalculo("MEDIDA_INVALIDA", `${nome} deve ser maior que zero.`);
}

function invalido(mensagem: string): never {
  throw new ErroCalculo("MODULO_INVALIDO", mensagem);
}

export function tamanhoCorredica(profundidadeMm: number): number {
  const limite = profundidadeMm - C.folga_corredica_mm;
  const cabe = C.tamanhos_corredica_mm.filter((t) => t <= limite);
  if (cabe.length === 0) invalido(`Profundidade de ${profundidadeMm} mm é curta demais para gaveta.`);
  return Math.max(...cabe);
}

/** Junta linhas iguais (mesma descrição, medidas, chapa e fita). */
function juntar(pecas: Peca[]): Peca[] {
  const mapa = new Map<string, Peca>();
  for (const p of pecas) {
    const chave = [p.descricao, p.comprimento_mm, p.largura_mm, p.chapa_id, p.bordas.comprimento, p.bordas.largura].join("|");
    const existente = mapa.get(chave);
    if (existente) existente.quantidade += p.quantidade;
    else mapa.set(chave, { ...p });
  }
  return [...mapa.values()];
}

/** Gera a lista de peças e ferragens de um módulo paramétrico (por unidade). */
export function gerarModulo(p: ParametrosModulo, cat: Catalogo): ModuloGerado {
  const { tipo, largura_mm: L, altura_mm: A, profundidade_mm: P } = p;
  const pecas: Peca[] = [];
  const ferragens: FerragemUso[] = [];
  const add = (descricao: string, comprimento_mm: number, largura_mm: number, quantidade: number, chapa_id: string, bordas: Bordas) => {
    if (quantidade > 0) pecas.push({ descricao, comprimento_mm, largura_mm, quantidade, chapa_id, bordas });
  };
  const caixa = buscarChapa(cat, p.chapa_caixa_id, "chapa da caixa");
  const placa = { pecas, ferragens, portas: 0, gavetas: 0, corredica_mm: null };

  // Placas únicas
  if (tipo === "painel") {
    exigirPositivo(L, "Largura");
    exigirPositivo(A, "Altura");
    add("Painel", L, A, 1, caixa.id, C.fita.painel);
    return placa;
  }
  if (tipo === "tampo" || tipo === "prateleira_avulsa") {
    exigirPositivo(L, "Largura");
    exigirPositivo(P, "Profundidade");
    add(tipo === "tampo" ? "Tampo" : "Prateleira", L, P, 1, caixa.id, C.fita[tipo]);
    return placa;
  }

  // Caixas
  exigirPositivo(L, "Largura");
  exigirPositivo(A, "Altura");
  exigirPositivo(P, "Profundidade");
  const { portas, gavetas, prateleiras, divisorias } = p;
  if (tipo === "roupeiro" && portas === 0) invalido("Roupeiro precisa de pelo menos 1 porta.");
  if (tipo === "gaveteiro" && gavetas === 0) invalido("Gaveteiro precisa de pelo menos 1 gaveta.");
  if (tipo === "nicho" && portas + gavetas > 0) invalido("Nicho não tem portas nem gavetas.");

  const e = caixa.espessura_mm;
  const vao = L - 2 * e;
  if (vao <= 0) invalido("Largura menor que as duas laterais.");

  add("Lateral", A, P, 2, caixa.id, C.fita.caixa);
  add("Base", vao, P, 1, caixa.id, C.fita.caixa);
  if (tipo !== "balcao") add("Topo", vao, P, 1, caixa.id, C.fita.caixa);
  add("Prateleira", vao, P - C.recuo_prateleira_mm, prateleiras, caixa.id, C.fita.caixa);
  add("Divisória", A - 2 * e, P, divisorias, caixa.id, C.fita.caixa);
  const fundo = buscarChapa(cat, p.chapa_fundo_id, "chapa do fundo");
  add("Fundo", L, A, 1, fundo.id, C.fita.nenhuma);

  if (portas + gavetas === 0) return { ...placa, pecas: juntar(pecas) };

  // Frentes empilhadas: cada gaveta é uma linha, as portas ocupam o resto.
  const folga = C.folga_frente_mm;
  const linhas = gavetas + (portas > 0 ? 1 : 0);
  const folgas = folga * (linhas + 1);
  let alturas: number[] = [];
  if (gavetas > 0) {
    if (p.alturas_frentes_mm?.length) {
      if (p.alturas_frentes_mm.length !== gavetas) invalido("Informe uma altura para cada frente de gaveta.");
      p.alturas_frentes_mm.forEach((h) => exigirPositivo(h, "Altura da frente"));
      alturas = p.alturas_frentes_mm;
    } else if (portas > 0) {
      invalido("Com portas e gavetas no mesmo módulo, informe a altura das frentes das gavetas.");
    } else {
      alturas = Array<number>(gavetas).fill(Math.floor((A - folgas) / gavetas));
    }
  }
  const alturaPorta = A - alturas.reduce((a, b) => a + b, 0) - folgas;
  if (alturaPorta < (portas > 0 ? 1 : 0)) invalido("As frentes não cabem na altura do módulo.");

  const frente = buscarChapa(cat, p.chapa_frente_id, "chapa da frente");

  if (portas > 0) {
    const larguraPorta = Math.floor((L - folga * (portas + 1)) / portas);
    if (larguraPorta <= 0) invalido("Portas demais para essa largura.");
    add("Porta", larguraPorta, alturaPorta, portas, frente.id, C.fita.frente);
    const dobradica = buscarFerragem(cat, p.dobradica_id, "dobradiça");
    ferragens.push({ ferragem_id: dobradica.id, quantidade: portas * dobradicasPorPorta(alturaPorta) });
  }

  let corredica_mm: number | null = null;
  if (gavetas > 0) {
    corredica_mm = tamanhoCorredica(P);
    const larguraCaixa = vao - C.desconto_largura_caixa_gaveta_mm;
    for (const h of alturas) {
      const alturaCaixa = h - C.desconto_altura_caixa_gaveta_mm;
      if (alturaCaixa <= 0 || larguraCaixa <= 0) invalido("Gaveta pequena demais para a caixa interna.");
      add("Frente de gaveta", L - 2 * folga, h, 1, frente.id, C.fita.frente);
      add("Lateral de gaveta", corredica_mm, alturaCaixa, 2, caixa.id, C.fita.nenhuma);
      add("Frente/traseira interna de gaveta", larguraCaixa, alturaCaixa, 2, caixa.id, C.fita.nenhuma);
      add("Fundo de gaveta", larguraCaixa, corredica_mm, 1, fundo.id, C.fita.nenhuma);
    }
    const tamanho = corredica_mm;
    const corredicaId =
      p.corredica_id ?? cat.ferragens.find((f) => f.ativo && f.categoria === "corredica" && f.tamanho_mm === tamanho)?.id;
    const corredica = buscarFerragem(cat, corredicaId, `corrediça de ${tamanho} mm (cadastre uma)`);
    ferragens.push({ ferragem_id: corredica.id, quantidade: gavetas });
  }

  if (p.puxador_id !== null) {
    const puxador = buscarFerragem(cat, p.puxador_id, "puxador");
    ferragens.push({ ferragem_id: puxador.id, quantidade: portas + gavetas });
  }

  return { pecas: juntar(pecas), ferragens, portas, gavetas, corredica_mm };
}
