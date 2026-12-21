class ExtLib implements ILib {
  private readonly inter: Interpreter
  public readonly builtinFunc: string[] = []
  public readonly builtinHash: any = {}

  constructor(interpreter: Interpreter) {
    this.inter = interpreter

    for (const funcName of Object.keys(this.inter.options.extFunctions)) {
      this.builtinFunc.push(funcName)
      this.builtinHash[funcName] = true
    }
  }

  public libEvalExpr(expr: Expr[], env: Env): SchemeValue {
    const funcName: string = isSymbol(expr[0]) ? expr[0].name : String(expr[0])
    const argsList: SchemeValue[] = this.inter.mapExprList(expr.slice(1), env)
    return this.inter.options.extFunctions[funcName].apply(this.inter.options.extContext, argsList)
  }
}
