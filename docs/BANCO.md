# Banco de dados

Supabase (Postgres + Auth + Storage). Migrations em `supabase/migrations/`, testes pgTAP em `supabase/tests/`.

## Convenções

- Multi-tenant por `empresa_id`. **RLS ligado em todas as tabelas.** A política padrão é `empresa_id in (select minhas_empresas())`.
- Dinheiro em `*_centavos` (int). Medidas em `*_mm` (int). Percentuais em `*_bp`, pontos-base (int, 10000 = 100%). Tempo em `minutos_*` (int). Nenhum float.
- **FKs compostas** `(x_id, empresa_id)` impedem que uma linha aponte para um registro de outra empresa, mesmo que alguém descubra o id.
- O papel `anon` não tem permissão em nenhuma tabela nem função. A proposta pública passa por uma rota no servidor (Etapa 4).
- Cadastros e orçamentos não têm política de DELETE. Para tirar de uso, inative (`ativo = false`) ou mude o status para recusado/expirado.

## Tabelas

| Tabela | O que guarda |
|---|---|
| `empresas` | Dados da marcenaria + parâmetros de preço (`imposto_bp`, `comissao_bp`, `despesas_fixas_bp`, `lucro_alvo_bp`, `lucro_minimo_bp`), custos (`custo_hora_*_centavos`, `insumos_bp`), chapas (`aproveitamento_bp`, `modo_cobranca_chapa`, `perda_fita_bp`), minutos sugeridos, padrões da proposta e `proximo_numero_orcamento` |
| `membros` | `empresa_id` × `user_id`, papel `dono` (`vendedor` fica reservado) |
| `chapas`, `fitas`, `ferragens`, `servicos`, `clientes` | Cadastros (ver `docs/REGRAS-CALCULO.md`) |
| `orcamentos` | `numero` + `revisao`, status, validade, `token_publico` (32 bytes aleatórios), condições, desconto, preço manual, `snapshot_totais` (resultado do motor), dados da aprovação, `orcamento_origem_id` |
| `orcamento_ambientes` | Ambientes do orçamento ("Cozinha"), com ordem |
| `orcamento_itens` | `tipo` (modulo, livre, servico), `parametros` (jsonb validado por Zod), `snapshot` (peças + preços usados), `minutos_producao`, `custo_total_centavos` |
| `orcamento_pecas_livres` | Peças digitadas à mão de um item livre |

### Diferenças em relação ao prompt mestre (decididas na Etapa 1)

- Os `*_pct` viraram `*_bp` (pontos-base), para aceitar percentuais como 6,5% sem usar float.
- `horas_*` virou `minutos_*` (inteiro).
- As `condicoes` do orçamento viraram colunas: `entrada_bp`, `parcelas_texto`, `prazo_dias_uteis`.

## Regras no banco

- **Número sequencial:** um trigger reserva o próximo número travando a linha da empresa, então não há número repetido quando dois salvam ao mesmo tempo. As revisões passam o mesmo número com `revisao + 1`.
- **Aprovado congelado:** com o status `aprovado`, os triggers recusam UPDATE e DELETE no orçamento e qualquer mudança em ambientes, itens e peças. Editar exige criar uma nova revisão.
- **Onboarding:** `criar_empresa(nome)` cria a empresa e o usuário como dono numa só transação (1 marcenaria por usuário).
- **Logo:** bucket público `logos`. Só a própria empresa escreve, e no caminho `<empresa_id>/logo.<ext>`.

## Testes de RLS

`supabase/tests/rls.test.sql` tem 24 asserções. Elas provam que A não lê, cria, altera, move nem pendura dados em B; que `anon` não acessa nada; e cobrem a numeração, o token e o congelamento.

```powershell
npx supabase start
```
```powershell
npx supabase test db
```

Esses dois comandos precisam do Docker Desktop. Sem ele, os testes rodam no CI do GitHub.
