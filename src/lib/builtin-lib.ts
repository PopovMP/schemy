type LibMethod = (expr: Expr[], env: Env) => SchemeValue

// Common bookkeeping for the built-in libraries: a map of Scheme names to
// methods, the lookup hash used by the interpreter, and dispatch.
abstract class BuiltinLib implements ILib {
  protected readonly inter: Interpreter
  protected methods: Record<string, LibMethod> = {}

  public builtinFunc: string[] = []
  public readonly builtinHash: Record<string, boolean> = {}

  constructor(interpreter: Interpreter) {
    this.inter = interpreter
  }

  // Called by subclasses from their constructor, once `this` is initialized.
  protected registerMethods(methods: Record<string, LibMethod>): void {
    this.methods = methods
    this.builtinFunc = Object.keys(methods)

    for (const func of this.builtinFunc) this.builtinHash[func] = true
  }

  public libEvalExpr(expr: Expr[], env: Env): SchemeValue {
    const name: string = isSymbol(expr[0]) ? expr[0].name : String(expr[0])

    return this.methods[name].call(this, expr, env)
  }
}
