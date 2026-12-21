class SymbolLib implements ILib {
  private readonly inter: Interpreter
  private readonly methods: Record<string, (expr: any[], env: any[]) => any> = {
    'symbol=?': this.symbolEqual,
    'symbol->string': this.symbolToString,
    'string->symbol': this.stringToSymbol
  }

  public readonly builtinFunc: string[]
  public readonly builtinHash: Record<string, boolean> = {}

  constructor(interpreter: Interpreter) {
    this.inter = interpreter

    this.builtinFunc = Object.keys(this.methods)
    for (const func of this.builtinFunc) this.builtinHash[func] = true
  }

  public libEvalExpr(expr: any[], env: any[]): any {
    const name: string = isSymbol(expr[0]) ? expr[0].name : String(expr[0])
    return this.methods[name].call(this, expr, env)
  }

  // (symbol=? symbol1 symbol2 ...)
  private symbolEqual(expr: any[], env: any[]): boolean {
    if (expr.length - 1 < 2) {
      const given: number = expr.length - 1
      const givenText: string = given === 1 ? '1 argument' : `${given} arguments`
      throw `Error: 'symbol=?' requires at least 2 arguments. Given: ${givenText}`
    }

    const symbols: any[] = this.inter.mapExprList(expr.slice(1), env)

    for (const symbol of symbols)
      if (!isSymbol(symbol))
        throw `Error: 'symbol=?' requires symbol. Given: ${typeName(symbol)} ${Printer.display(symbol)}`

    for (let i: number = 0; i < symbols.length - 1; ++i) if (symbols[i].name !== symbols[i + 1].name) return false

    return true
  }

  // (symbol->string symbol)
  private symbolToString(expr: any[], env: any[]): string {
    const [symbol]: [SchemeSymbol] = <[SchemeSymbol]>this.inter.evalArgs(['symbol'], expr, env)

    return symbol.name
  }

  // (string->symbol string)
  private stringToSymbol(expr: any[], env: any[]): SchemeSymbol {
    const [str]: [string] = <[string]>this.inter.evalArgs(['string'], expr, env)

    return SchemeSymbol.intern(str)
  }
}
