# Regras de cálculo

Código: `src/lib/calculo/`. São funções puras, sem acesso ao banco, com 100% de cobertura (`npm test`).
As convenções de construção ficam em `convencoes.ts`. Mude ali para adaptar ao jeito de cada marceneiro.

## Unidades

| Grandeza | Unidade guardada | Exemplo |
|---|---|---|
| Dinheiro | centavos (inteiro) | R$ 250,00 = `25000` |
| Medidas | milímetros (inteiro) | `1200` |
| Percentuais | pontos-base (inteiro) | 6,5% = `650`, 100% = `10000` |
| Tempo de produção | minutos (inteiro) | 3 h = `180` |
| Quantidade de serviço | centésimos (inteiro) | 1,5 h = `150` |

O arredondamento é half-up (a metade sobe) em centavos, linha a linha. O total é a soma das linhas.
As contas com área usam BigInt para não estourar.

## Fluxo

1. **`montarSnapshot(item, catálogo, config)`** gera as peças (módulo), valida tudo e copia para o item os preços de chapa, fita e ferragem **do momento**.
2. **`calcularOrcamento({ itens, config, desconto, preço manual, entrada })`** lê **só os snapshots**. Mudar o cadastro depois não altera o orçamento salvo.

## Peças dos módulos (`e` = espessura da chapa da caixa)

| Peça | Medida (comprimento × largura) | Fita |
|---|---|---|
| Laterais | 2 × A × P | 1 borda (frontal, lado A) |
| Base / topo | (L − 2e) × P (o balcão não tem topo) | frontal |
| Prateleiras | n × (L − 2e) × (P − 20) | frontal |
| Divisórias | n × (A − 2e) × P | frontal |
| Fundo (chapa de fundo, sobreposto) | L × A | nenhuma |
| Portas | piso((L − 3(n+1)) / n) × altura da porta | 4 lados |
| Frente de gaveta | (L − 6) × h | 4 lados |
| Laterais da gaveta | 2 × corrediça × (h − 40) | nenhuma |
| Frente e traseira internas | 2 × (L − 2e − 26) × (h − 40) | nenhuma |
| Fundo da gaveta (chapa de fundo) | (L − 2e − 26) × corrediça | nenhuma |
| Painel | L × A | 4 lados |
| Tampo / prateleira avulsa | L × P | frontal |

- **Frentes empilhadas:** cada gaveta é uma linha, e as portas ocupam o resto da altura. Há 3 mm de folga em cima, embaixo e entre as linhas.
  Só portas: altura = A − 6. Só gavetas: h = piso((A − 3(n+1)) / n), ou a altura informada para cada frente. Com portas e gavetas, informar a altura das frentes é obrigatório.
- **Corrediça:** maior tamanho de [250…550] que seja ≤ P − 30. O motor escolhe a corrediça cadastrada desse tamanho, ou a que o marceneiro indicar. Entra 1 par por gaveta.
- **Dobradiças por porta:** até 900 mm → 2; até 1500 → 3; até 2000 → 4; acima disso → 5.
- **Puxadores:** 1 por porta e 1 por gaveta. Sem puxador (cava) não entra nenhum.
- **Minutos sugeridos:** base + portas × min/porta + gavetas × min/gaveta. O valor é editável.

## Custos

- **Chapas:** as peças são agrupadas no **orçamento inteiro** por chapa (`id` + preço do snapshot). A área usada é a soma de comprimento × largura × quantidade.
  - `chapa_inteira`: nº de chapas = teto(área / (área da chapa × aproveitamento)) → custo = nº × preço da chapa.
  - `area_com_perda`: custo = área / aproveitamento × (preço da chapa / área da chapa).
- **Fita:** soma das bordas em mm / 1000 × (1 + perda) × custo por metro da fita padrão da chapa.
- **Ferragens:** quantidade × custo (um par conta como 1 unidade).
- **Insumos:** (chapas + fita + ferragens) × insumos%.
- **Produção:** minutos × custo da hora / 60.
- **Serviços:** custo × quantidade (fixo, hora ou km).
- **Custo direto** = chapas + fita + ferragens + insumos + produção + serviços.
- **Detalhe por item:** o custo direto é repartido entre os itens pelo peso de cada um (rateio pelo maior resto). A soma das partes bate exato com o total.

## Preço (divisor, nunca markup)

```
soma% = imposto + comissão + despesas fixas + lucro alvo        (erro se ≥ 100%)
preço sugerido = custo direto / (1 − soma%)
preço final    = preço manual ?? (sugerido − desconto)          (erro se ≤ 0)
imposto, comissão, despesas = preço final × % de cada um
lucro líquido  = final − direto − imposto − comissão − despesas
lucro real %   = lucro líquido / final (arredondado em pontos-base)
status: prejuizo (< 0) | abaixo (< mínimo) | atencao (< alvo) | ok
entrada = final × entrada%;  saldo = final − entrada  (soma exata)
```

O status compara o lucro real **já arredondado** em pontos-base. Sem isso, o arredondamento de centavos dos impostos faria um preço sugerido aparecer como "atenção" (19,9994%).

## Erros tipados (`ErroCalculo.codigo`)

`MEDIDA_INVALIDA` · `QUANTIDADE_INVALIDA` · `PECA_MAIOR_QUE_CHAPA` (não cabe nem girada) · `MODULO_INVALIDO` (ex.: roupeiro sem porta, frentes que não cabem) · `MATERIAL_INEXISTENTE` (ou inativo) · `PERCENTUAIS_INVALIDOS` · `PRECO_INVALIDO`.

---

## Exemplo calculado à mão (teste 1)

**Módulo:** aéreo L 1200 × A 700 × P 350, 2 portas, 1 prateleira.
**Chapas:** caixa e portas em MDF Branco TX 15mm (2750 × 1840, R$ 250,00); fundo em HDF Branco 6mm (2750 × 1840, R$ 95,00).
**Fita:** Branco TX 22mm a R$ 1,00/m. **Ferragens:** dobradiça a R$ 8,00 e puxador a R$ 15,00.

**Parâmetros:** aproveitamento 80% · perda de fita 10% · insumos 5% · hora de produção R$ 40,00 · base de 120 min + 30 min/porta + 60 min/gaveta.
**Percentuais:** imposto 6% · comissão 5% · despesas fixas 15% · lucro alvo 20% · lucro mínimo 10% · entrada 50%.

### Peças

| Peça | Qtd | Medida | Área (mm²) | Fita (mm) |
|---|---|---|---|---|
| Lateral | 2 | 700 × 350 | 490.000 | 2 × 700 = 1.400 |
| Base + topo | 2 | 1170 × 350 | 819.000 | 2 × 1170 = 2.340 |
| Prateleira | 1 | 1170 × 330 | 386.100 | 1.170 |
| Porta | 2 | 595 × 694 | 825.860 | 2 × 2 × (595 + 694) = 5.156 |
| **MDF 15mm** | | | **2.520.960 (2,52 m²)** | **10.066** |
| Fundo (HDF 6mm) | 1 | 1200 × 700 | 840.000 (0,84 m²) | 0 |

Porta: largura = piso((1200 − 9) / 2) = 595; altura = 700 − 6 = 694 → 2 dobradiças por porta (≤ 900).

Área útil de uma chapa = 2750 × 1840 × 0,80 = 4.048.000 mm².

### Modo chapa inteira

| Linha | Conta | Centavos |
|---|---|---|
| MDF 15mm | teto(2.520.960 / 4.048.000) = 1 chapa × 25.000 | 25.000 |
| HDF 6mm | teto(840.000 / 4.048.000) = 1 chapa × 9.500 | 9.500 |
| Fita | 10,066 m × 1,10 = 11,0726 m × 100 = 1.107,26 | 1.107 |
| Dobradiças | 4 × 800 | 3.200 |
| Puxadores | 2 × 1.500 | 3.000 |
| Insumos | (25.000 + 9.500 + 1.107 + 6.200) × 5% = 2.090,35 | 2.090 |
| Produção | (120 + 2 × 30) = 180 min × 4.000 / 60 | 12.000 |
| **Custo direto** | | **55.897** |
| Preço sugerido | 55.897 / (1 − 0,46) = 103.512,96 | **103.513** |
| Imposto 6% | 6.210,78 | 6.211 |
| Comissão 5% | 5.175,65 | 5.176 |
| Despesas 15% | 15.526,95 | 15.527 |
| **Lucro líquido** | 103.513 − 55.897 − 6.211 − 5.176 − 15.527 | **20.702** |
| Lucro real | 20.702 / 103.513 = 19,9994% → 2000 bp = 20,00% | status **ok** |
| Entrada 50% | 51.756,5 | 51.757 |
| Saldo | 103.513 − 51.757 | 51.756 |

### Modo área com perda

| Linha | Conta | Centavos |
|---|---|---|
| MDF 15mm | 2.520.960 / 0,8 × 25.000 / 5.060.000 = 15.569,17 | 15.569 |
| HDF 6mm | 840.000 / 0,8 × 9.500 / 5.060.000 = 1.971,34 | 1.971 |
| Fita + ferragens | igual ao modo anterior | 1.107 + 6.200 |
| Insumos | 24.847 × 5% = 1.242,35 | 1.242 |
| Produção | | 12.000 |
| **Custo direto** | | **38.089** |
| Preço sugerido | 38.089 / 0,54 = 70.535,19 | **70.535** |
| Imposto / comissão / despesas | 4.232,1 / 3.526,75 / 10.580,25 | 4.232 / 3.527 / 10.580 |
| **Lucro líquido** | | **14.107** (20,00%, ok) |

### Descontos sobre o exemplo (teste 5)

| Desconto | Preço final | Lucro líquido | Lucro real | Status |
|---|---|---|---|---|
| R$ 100,00 | 93.513 | 13.302 | 14,22% | atencao |
| R$ 200,00 | 83.513 | 5.902 | 7,07% | abaixo |
| R$ 350,00 | 68.513 | −5.198 | — | prejuizo |
| Preço manual R$ 1.200,00 | 120.000 | 32.903 | 27,42% | ok |

### Outros casos testados

- **Balcão** 600 × 720 × 550 com 3 gavetas: corrediça de 500 (550 − 30 = 520). As frentes ficam com 594 × 236 (piso((720 − 12) / 3)). Cada gaveta leva laterais de 500 × 196, frente e traseira internas de 544 × 196 e fundo de 544 × 500.
- **Roupeiro** 1000 × 2400 × 600 com 2 portas: portas de 495 × 2394, com 5 dobradiças cada (10 no total).
- **Dois aéreos** 600 × 700 × 350 com 1 porta: 1.301.236 mm² cada. Juntos dão 2.602.472 mm², que cabem em 1 chapa (separados seriam 2).
