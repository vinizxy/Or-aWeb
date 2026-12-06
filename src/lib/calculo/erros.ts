export type CodigoErro =
  | "MEDIDA_INVALIDA"
  | "QUANTIDADE_INVALIDA"
  | "PECA_MAIOR_QUE_CHAPA"
  | "MODULO_INVALIDO"
  | "MATERIAL_INEXISTENTE"
  | "PERCENTUAIS_INVALIDOS"
  | "PRECO_INVALIDO";

/** Erro de regra de negócio do motor. A mensagem é exibível ao marceneiro. */
export class ErroCalculo extends Error {
  readonly codigo: CodigoErro;

  constructor(codigo: CodigoErro, mensagem: string) {
    super(mensagem);
    this.name = "ErroCalculo";
    this.codigo = codigo;
  }
}
