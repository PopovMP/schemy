class SymbolLib extends BuiltinLib {
  constructor(interpreter: Interpreter) {
    super(interpreter)

    this.registerMethods({
      'symbol=?': this.symbolEqual,
      'symbol->string': this.symbolToString,
      'string->symbol': this.stringToSymbol
    })
  }

  // (symbol=? symbol1 symbol2 ...)
  private symbolEqual(expr: Expr[], env: Env): boolean {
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
  private symbolToString(expr: Expr[], env: Env): string {
    const [symbol] = this.inter.evalArgs<[SchemeSymbol]>(['symbol'], expr, env)

    return symbol.name
  }

  // (string->symbol string)
  private stringToSymbol(expr: Expr[], env: Env): SchemeSymbol {
    const [str] = this.inter.evalArgs<[string]>(['string'], expr, env)

    return SchemeSymbol.intern(str)
  }
}
