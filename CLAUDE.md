@AGENTS.md

# OrçaWeb

SaaS de orçamento para marcenarias (móveis planejados), mobile-first. O produto está em `docs/PRODUCT.md`, as telas em `docs/TELAS.md`, o banco em `docs/BANCO.md` e as regras de cálculo em `docs/REGRAS-CALCULO.md`.

## Quem decide

O Vini decide o produto e não programa. Explique escolhas técnicas em 1–2 linhas, em português. Os comandos são para PowerShell (Windows 11).
O trabalho segue em etapas (ver PRODUCT.md): uma por vez. Ao fim de cada etapa, rode lint, typecheck e testes, mostre o checklist "Pronto quando" e PARE até ele aprovar.

## Regras inegociáveis

- Next.js App Router + TypeScript strict + Tailwind + Supabase (Auth, Postgres, Storage, RLS) + Vercel.
- **Zod em toda entrada** (formulário, server action, rota).
- **Dinheiro em centavos, medidas em mm, percentuais em pontos-base, tempo em minutos.** Sempre inteiros, nenhum float no banco.
- **O servidor recalcula tudo** com o motor e grava os snapshots. O total vindo do cliente nunca é confiado.
- **Snapshot de preços** em cada item: mudar um cadastro não altera orçamentos existentes.
- O motor fica em `src/lib/calculo/`: funções puras, sem banco, com 100% de cobertura (Vitest). As convenções de construção ficam em `convencoes.ts`.
- Preço por **divisor** (os percentuais incidem sobre a venda), nunca markup sobre o custo.
- Migrations em `supabase/migrations`, RLS em todas as tabelas, `anon` sem acesso a tabelas. A proposta pública nunca expõe custo, imposto, comissão, lucro ou margem.
- Segredos só no `.env.local` (mantenha o `.env.example` em dia).
- Commits pequenos, em português, um por bloco lógico.

## Comandos

```powershell
npm run dev
```
```powershell
npm run lint
```
```powershell
npm run typecheck
```
```powershell
npm test
```

`npm test` roda o motor com cobertura. Os testes de RLS (`npm run db:test`) precisam do Docker e rodam no CI.
