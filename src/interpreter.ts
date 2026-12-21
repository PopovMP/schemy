interface ScopeFrame {
  env: Env
  scopeStart: number
}

// A tail-position expression handed back to the trampoline in `evalExpr`.
class TailCall {
  public readonly expr: Expr
  public readonly env: Env
  public readonly frames: ScopeFrame[]

  constructor(expr: Expr, env: Env, frames: ScopeFrame[] = []) {
    this.expr = expr
    this.env = env
    this.frames = frames
  }
}

type SpecialForm = (inter: Interpreter, expr: Expr[], env: Env) => any

// Core evaluation engine: the trampoline, application, scoping and argument
// validation. The special forms themselves live in `src/forms/*`.
class Interpreter {
  public isDebug: boolean
  private readonly libs: ILib[]
  private readonly specialForms: Record<string, SpecialForm> = {
    and: evalAnd,
    apply: evalApply,
    begin: evalBegin,
    case: evalCase,
    cond: evalCond,
    debug: evalDebug,
    define: evalDefine,
    'define-values': evalDefineValues,
    display: evalDisplay,
    do: evalDo,
    error: evalError,
    eval: evalEval,
    format: evalFormat,
    if: evalIf,
    lambda: evalLambda,
    let: evalLet,
    'let*': evalLet,
    'let*-values': evalLet,
    'let-values': evalLet,
    letrec: evalLet,
    'letrec*': evalLet,
    newline: evalNewline,
    or: evalOr,
    parse: evalParse,
    quasiquote: evalQuasiquote,
    quote: evalQuote,
    raise: evalRaise,
    'set!': evalSet,
    unless: evalUnless,
    values: evalValues,
    when: evalWhen
  }

  public readonly builtinHash: Record<string, boolean> = {}
  public options: Options

  constructor() {
    this.isDebug = false
    this.libs = []
    this.options = new Options()

    for (const form of Object.keys(this.specialForms)) this.builtinHash[form] = true
  }

  public evalCodeTree(codeTree: Expr[], options: Options, callback?: (...args: any[]) => any): any {
    this.options = options
    this.libs.length = 0
    this.libs.push(...LibManager.getBuiltinLibs(options.libs, this))

    if (typeof callback === 'function') {
      LibManager.manageImports(
        codeTree,
        (resolvedCodeTree: Expr[]) => {
          let result: any

          try {
            result = this.evalExprList(resolvedCodeTree, [])
          } catch (e: any) {
            callback(String(e))
            return
          }

          callback(result)
        },
        (message: string) => callback(message)
      )
      return
    }

    if (LibManager.hasImport(codeTree)) throw "Error: 'import' requires a callback."

    return this.evalExprList(codeTree, [])
  }

  public evalExprList(exprLst: Expr[], env: Env): any {
    let res: any

    for (let i: number = 0; i < exprLst.length; ++i) res = this.evalExpr(exprLst[i], env)

    return res
  }

  // Evaluates all but the last expression and requests a tail evaluation of the last one.
  public evalTailList(exprLst: Expr[], env: Env): any {
    if (exprLst.length === 0) return undefined

    for (let i: number = 0; i < exprLst.length - 1; ++i) this.evalExpr(exprLst[i], env)

    return new TailCall(exprLst[exprLst.length - 1], env)
  }

  public mapExprList(exprLst: Expr[], env: Env): SchemeValue[] {
    const res: SchemeValue[] = new Array(exprLst.length)

    for (let i: number = 0; i < exprLst.length; ++i) res[i] = this.evalExpr(exprLst[i], env)

    return res
  }

  // Trampoline: tail calls are executed iteratively without growing the JS stack.
  public evalExpr(expr: Expr, env: Env): any {
    const frames: ScopeFrame[] = []
    let currentExpr: Expr = expr
    let currentEnv: Env = env
    let result: any

    while (true) {
      result = this.evalExprOnce(currentExpr, currentEnv)

      if (!(result instanceof TailCall)) break

      for (const frame of result.frames) frames.push(frame)
      currentExpr = result.expr
      currentEnv = result.env
    }

    for (let i: number = frames.length - 1; i >= 0; --i) {
      const frame: ScopeFrame = frames[i]

      if (isClosure(result)) frame.env.splice(frame.scopeStart, 1)
      else Env.clear(Env.SCOPE_TAG, frame.env)
    }

    return result
  }

  private evalExprOnce(expr: Expr, env: Env): any {
    if (expr === null) return null

    if (isLiteralExpr(expr)) return expr.value

    if (isSymbol(expr)) return Env.lookup(expr, env, this.libs)

    if (!Array.isArray(expr)) return expr

    if (this.isDebug) {
      this.isDebug = false
      this.dumpExpression(expr)
    }

    const form: Expr | undefined = expr[0]

    if (form === undefined) throw 'Error: Improper function application. Probably: ()'

    // Special form or a builtin proc
    if (isSymbol(form)) {
      const name: string = form.name

      if (this.builtinHash[name]) return this.specialForms[name](this, expr, env)

      // A local definition shadows a library procedure with the same name.
      if (Env.hasLocal(form, env)) return this.evalApplication(expr, env)

      for (let i: number = 0; i < this.libs.length; ++i)
        if (this.libs[i].builtinHash[name]) return this.libs[i].libEvalExpr(expr, env)
    }

    // User proc
    return this.evalApplication(expr, env)
  }

  // Evaluates arguments against a positional type specification. An argument
  // spec is either a required type or a `[type, defaultValue]` pair.
  public evalArgs<T extends SchemeValue[] = SchemeValue[]>(
    argTypes: (ArgType | [ArgType, SchemeValue])[],
    expr: Expr[],
    env: Env
  ): T {
    const optionalCount: number = argTypes.filter(Array.isArray).length
    this.assertArity(expr, argTypes.length, optionalCount)

    const args: SchemeValue[] = new Array(argTypes.length)

    for (let i: number = 0; i < argTypes.length; ++i) {
      const argSpec: ArgType | [ArgType, SchemeValue] = argTypes[i]

      if (Array.isArray(argSpec)) {
        const [argType, defaultValue] = argSpec as [ArgType, SchemeValue]

        if (i + 1 >= expr.length) {
          args[i] = defaultValue
          continue
        }

        const value: SchemeValue = this.evalExpr(expr[i + 1], env)
        this.assertArgType(expr[0], value, argType)
        args[i] = value
        continue
      }

      const value: SchemeValue = this.evalExpr(expr[i + 1], env)
      this.assertArgType(expr[0], value, argSpec)
      args[i] = value
    }

    return args as T
  }

  public assertType(arg: SchemeValue, argType: ArgType): boolean {
    switch (argType) {
      case 'any':
        return true
      case 'list':
        return Array.isArray(arg)
      case 'vector':
        return isVector(arg)
      case 'string':
        return typeof arg === 'string'
      case 'symbol':
        return isSymbol(arg)
      case 'char':
        return isChar(arg)
      case 'number':
        return typeof arg === 'number'
      case 'boolean':
        return typeof arg === 'boolean'
      case 'procedure':
        return this.isProcedure(arg)
      case 'scalar':
        return ['string', 'number'].includes(typeof arg) || isChar(arg) || isSymbol(arg)
      default:
        return false
    }
  }

  public isTrue(obj: SchemeValue): boolean {
    return typeof obj !== 'boolean' || obj
  }

  // Wrap a runtime value into an expression that evaluates back to the same value.
  public literalExpr(value: SchemeValue): LiteralExpr {
    return new LiteralExpr(value)
  }

  public isProcedure(value: SchemeValue): boolean {
    return isClosure(value) || isBuiltinProc(value)
  }

  private getProcId(procExpr: Expr): string {
    if (isSymbol(procExpr)) return procExpr.name
    if (Array.isArray(procExpr) && isSymbolNamed(procExpr[0], 'lambda')) return 'lambda'

    return 'expression'
  }

  // (proc arg*)
  // ((lambda params expr+) arg*)
  private evalApplication(expr: Expr[], env: Env): any {
    const procExpr: Expr = expr[0]
    const procId: string = this.getProcId(procExpr)

    const value: any = isSymbol(procExpr) ? Env.lookup(procExpr, env, this.libs) : this.evalExpr(procExpr, env)

    if (isBuiltinProc(value)) {
      const name: string = value.name
      const callExpr: Expr[] = [SchemeSymbol.intern(name), ...expr.slice(1)]

      for (const lib of this.libs) if (lib.builtinHash[name]) return lib.libEvalExpr(callExpr, env)

      throw `Error: Unbound identifier: ${name}`
    }

    if (!isClosure(value)) throw `Error: Improper function application. Given: ${Printer.write(value)}`

    const args: SchemeValue[] = []
    for (let i: number = 1; i < expr.length; ++i) args[i - 1] = this.evalExpr(expr[i], env)

    const params: SchemeSymbol | Expr[] = value.params
    const body: Expr[] = value.body
    const scopeCells: Cell[] = [
      [Env.SCOPE_TAG, procId],
      [SchemeSymbol.intern('#args'), args],
      [SchemeSymbol.intern('#name'), SchemeSymbol.intern(procId)]
    ]
    const closureEnv: Env = value.env.concat(scopeCells)
    const scopeStart: number = closureEnv.length - scopeCells.length

    this.validateParams(params, procId)

    const argsCount: number = args.length

    if (Array.isArray(params)) {
      const paramsCount: number = params.length
      const dotIndex: number = params.findIndex((param: Expr): boolean => isSymbolNamed(param, '.'))

      if (dotIndex >= 0) {
        if (dotIndex > argsCount)
          throw `Error: Wrong count of arguments of proc ${procId}. Required min ${dotIndex} but given: ${argsCount}`
      } else if (argsCount !== paramsCount) {
        throw `Error: Wrong count of arguments of proc ${procId}. Required ${paramsCount} but given: ${argsCount}`
      }

      for (let i: number = 0; i < params.length; ++i) {
        if (isSymbolNamed(params[i], '.')) {
          Env.add(params[i + 1] as SchemeSymbol, args.slice(i), closureEnv)
          break
        }

        Env.add(params[i] as SchemeSymbol, args[i], closureEnv)
      }
    } else {
      // Bind all arguments to the catch-all parameter.
      Env.add(params, args, closureEnv)
    }

    for (let i: number = 0; i < body.length - 1; ++i) this.evalExpr(body[i], closureEnv)

    return new TailCall(body[body.length - 1], closureEnv, [{ env: closureEnv, scopeStart }])
  }

  // A dotted parameter list has exactly one rest parameter at the end.
  public validateParams(params: SchemeSymbol | Expr[], procId: string): void {
    if (isSymbol(params)) return

    if (!Array.isArray(params))
      throw `Error: Improper parameter list of proc ${procId}. Given: ${Printer.write(params)}`

    let dotIndex: number = -1

    for (let i: number = 0; i < params.length; ++i) {
      const param: Expr = params[i]

      if (!isSymbol(param)) throw `Error: Improper parameter list of proc ${procId}. Given: ${Printer.write(params)}`

      if (param.name === '.') {
        if (dotIndex >= 0) throw `Error: Unexpected dot (.) in proc ${procId}.`
        dotIndex = i
      }
    }

    if (dotIndex >= 0) {
      if (dotIndex === 0) throw `Error: Unexpected dot (.) as a first param in ${procId}.`
      if (dotIndex === params.length - 1) throw `Error: Unexpected dot (.) as a last param in ${procId}.`
      if (dotIndex !== params.length - 2) throw `Error: Unexpected param after the rest param in proc ${procId}.`
    }
  }

  // Runs body in a temporary scope and preserves the environment if it returns a closure.
  public evalInScope(scope: string, env: Env, body: () => any): any {
    env.push([Env.SCOPE_TAG, scope])
    const scopeStart: number = env.length - 1

    const res: any = body()
    const frame: ScopeFrame = { env, scopeStart }

    if (res instanceof TailCall) return new TailCall(res.expr, res.env, [frame, ...res.frames])

    if (isClosure(res)) env.splice(scopeStart, 1)
    else Env.clear(Env.SCOPE_TAG, env)

    return res
  }

  public assertArity(expr: Expr[], argsCount: number, optionalCount: number): void {
    const formName: string = isSymbol(expr[0]) ? expr[0].name : String(expr[0])
    const givenCount: number = expr.length - 1

    if (optionalCount === 0 && givenCount !== argsCount)
      throw `Error: '${formName}' requires ${formatArgumentCount(argsCount)}. Given: ${formatArgumentCount(givenCount)}`

    if (optionalCount !== 0 && (givenCount < argsCount - optionalCount || givenCount > argsCount)) {
      throw (
        `Error: '${formName}' requires from ${formatArgumentCount(argsCount - optionalCount)} to ${formatArgumentCount(argsCount)}.` +
        ` Given: ${formatArgumentCount(givenCount)}`
      )
    }
  }

  private assertArgType(name: Expr, arg: SchemeValue, argType: ArgType): void {
    const formName: string = isSymbol(name) ? name.name : String(name)

    if (!this.assertType(arg, argType)) throw typeError(formName, argType, arg)
  }

  private dumpExpression(expr: Expr[]): void {
    this.options.printer(`Expression:\n${Printer.write(expr)}\n`)
  }
}
