# OrçaWeb

SaaS para marcenarias pequenas montarem, pelo celular e em poucos minutos, o orçamento de móveis planejados, com o custo e o lucro real visíveis. A proposta vai por link no WhatsApp, com aprovação online.

- Produto e etapas: [docs/PRODUCT.md](docs/PRODUCT.md)
- Regras de cálculo (com exemplo feito à mão): [docs/REGRAS-CALCULO.md](docs/REGRAS-CALCULO.md)
- Banco e RLS: [docs/BANCO.md](docs/BANCO.md)
- Telas: [docs/TELAS.md](docs/TELAS.md)

## Rodar localmente

```powershell
npm install
```
```powershell
Copy-Item .env.example .env.local
```
```powershell
npm run dev
```

## Verificações

```powershell
npm run lint
```
```powershell
npm run typecheck
```
```powershell
npm test
```

Os testes de RLS (`npm run db:test`) precisam do Docker e também rodam no CI.

Stack: Next.js, TypeScript, Tailwind, Supabase e Vercel.
