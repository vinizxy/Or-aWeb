# OrçaWeb: produto

SaaS para marcenarias pequenas (1 a 10 pessoas) montarem, pelo celular e em poucos minutos, o orçamento de móveis planejados, vendo o custo e o lucro real. A proposta segue por link no WhatsApp, com aprovação online.

## Problema

O orçamento de hoje passa pelo WhatsApp, pela medição, por um croqui, pelo levantamento manual das peças e pela conta das chapas, da fita e das ferragens, até chegar a uma proposta improvisada. Os erros que mais dão prejuízo:
esquecer ferragens pequenas, fita e frete; não cobrar a medição e o projeto; dar validade longa; dar desconto sem saber a margem; produzir sem aceite.

## Diferencial

1. **Módulos paramétricos:** o marceneiro digita L × A × P, portas, gavetas e prateleiras, e o sistema gera as peças, as chapas, a fita e as ferragens.
2. **Margem real com alerta:** o preço é calculado por divisor (os percentuais incidem sobre a venda). A barra fica verde, amarela, vermelha ou preta conforme a margem.
3. **Proposta por link** com aprovação registrada (nome, data, navegador).

## Escopo do MVP

**Dentro:** conta da marcenaria (1 dono) e onboarding; cadastros (chapas, fitas, ferragens, serviços, clientes); orçamento → ambientes → itens (módulo, item livre, serviço); motor de cálculo; revisões (R1, R2…); status e validade; proposta pública `/p/[token]` com aprovação, WhatsApp e impressão em PDF; lista com filtros.

**Fora (o código fica preparado):** plano de corte, NF-e, estoque, produção, financeiro, 3D, importação do Promob/SketchUp, multiusuário, pagamento online, IA, app nativo.

## Etapas

1. Fundação e motor de cálculo
2. Conta, onboarding e cadastros
3. Editor de orçamento
4. Proposta, envio e aprovação
5. Estabilização e deploy
