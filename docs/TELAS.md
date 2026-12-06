# Telas (mobile-first)

Uso real: celular, na obra, às vezes com a mão suja. A interface precisa de alto contraste, números grandes e botões de pelo menos 48 px. Toda tela tem os estados de carregando, vazio e erro, além de toasts.
A direção visual será definida (com uma skill de design) e aprovada antes da Etapa 2.

| # | Tela | Rota | Etapa |
|---|---|---|---|
| 1 | Login / cadastro (e-mail + senha, link mágico) | `/entrar` | 2 |
| 2 | Onboarding em 3 passos: marcenaria → parâmetros de preço → cadastros de exemplo | `/comecar` | 2 |
| 3 | Painel: recentes, contagem por status, "Novo orçamento" | `/painel` | 2 |
| 4 | Cadastros: chapas, fitas, ferragens, serviços, clientes (inativar; nunca apagar o que já foi usado) | `/cadastros/*` | 2 |
| 5 | Editor de orçamento: ambientes, itens, total ao vivo, barra de margem, detalhamento, desconto, autosave | `/orcamentos/[id]` | 3 |
| 6 | Pré-visualizar e enviar pelo WhatsApp | `/orcamentos/[id]/enviar` | 4 |
| 7 | Proposta pública + aprovação + impressão (`noindex`) | `/p/[token]` | 4 |
| 8 | Lista de orçamentos: filtros, busca, duplicar, nova revisão, recusar | `/orcamentos` | 4 |

## Barra de margem

| Status | Cor | Quando |
|---|---|---|
| ok | verde | lucro real ≥ alvo |
| atencao | amarelo | entre o mínimo e o alvo |
| abaixo | vermelho | abaixo do mínimo |
| prejuizo | preto | lucro negativo |
