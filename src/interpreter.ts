interface ScopeFrame {
  env: any[]
  scopeStart: number
}

class TailCall {
  public readonly expr: any
  public readonly env: any[]
  public readonly frames: ScopeFrame[]

  constructor(expr: any, env: any[], frames: ScopeFrame[] = []) {
    this.expr = expr
    this.env = env
    this.frames = frames
  }
}

class Interpreter {
  private isDebug: boolean
  private readonly libs: ILib[]
  private readonly specialForms: Record<string, (expr: any[], env: any[]) => any> = {
    and: this.evalAnd,
    apply: this.evalApply,
    begin: this.evalBegin,
    case: this.evalCase,
    cond: this.evalCond,
    debug: this.evalDebug,
    define: this.evalDefine,
    'define-values': this.evalDefineValues,
    display: this.evalDisplay,
    do: this.evalDo,
    error: this.evalError,
    eval: this.evalEval,
    format: this.evalFormat,
    if: this.evalIf,
    lambda: this.evalLambda,
    let: this.evalLet,
    'let*': this.evalLet,
    'let*-values': this.evalLet,
    'let-values': this.evalLet,
    letrec: this.evalLet,
    'letrec*': this.evalLet,
    newline: this.evalNewline,
    or: this.evalOr,
    parse: this.evalParse,
    quasiquote: this.evalQuasiquote,
    quote: this.evalQuote,
    raise: this.evalRaise,
    'set!': this.evalSet,
    unless: this.evalUnless,
    values: this.evalValues,
    when: this.evalWhen
  }

  public readonly builtinHash: Record<string, boolean> = {}
  public options: Options

  constructor() {
    this.isDebug = false
    this.libs = []
    this.options = new Options()

    for (const form of Object.keys(this.specialForms)) this.builtinHash[form] = true
  }

  public evalCodeTree(codeTree: any[], options: Options, callback?: (...args: any[]) => any): any {
    this.options = options
    this.libs.length = 0
    this.libs.push(...LibManager.getBuiltinLibs(options.libs, this))

    if (typeof callback === 'function') {
      LibManager.manageImports(codeTree, (resolvedCodeTree: any[]) => callback(this.evalExprList(resolvedCodeTree, [])))
    } else {
      return this.evalExprList(codeTree, [])
    }
  }

  public evalExprList(exprLst: any[], env: any[]): any {
    let res: any

    for (let i: number = 0; i < exprLst.length; ++i) res = this.evalExpr(exprLst[i], env)

    return res
  }

  // Evaluates all but the last expression and requests a tail evaluation of the last one.
  private evalTailList(exprLst: any[], env: any[]): any {
    if (exprLst.length === 0) return undefined

    for (let i: number = 0; i < exprLst.length - 1; ++i) this.evalExpr(exprLst[i], env)

    return new TailCall(exprLst[exprLst.length - 1], env)
  }

  public mapExprList(exprLst: any[], env: any[]): any[] {
    const res: any[] = new Array(exprLst.length)

    for (let i: number = 0; i < exprLst.length; ++i) res[i] = this.evalExpr(exprLst[i], env)

    return res
  }

  // Trampoline: tail calls are executed iteratively without growing the JS stack.
  public evalExpr(expr: any | any[], env: any[]): any {
    const frames: ScopeFrame[] = []
    let currentExpr: any = expr
    let currentEnv: any[] = env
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

  private evalExprOnce(expr: any | any[], env: any[]): any {
    if (expr === null) return null

    if (isLiteralExpr(expr)) return expr.value

    if (isSymbol(expr)) return Env.lookup(expr, env, this.libs)

    if (!Array.isArray(expr)) return expr

    if (this.isDebug) {
      this.isDebug = false
      this.dumpExpression(expr)
    }

    const form: any = expr[0]

    if (form === undefined) throw 'Error: Improper function application. Probably: ()'

    // Special form or a builtin proc
    if (isSymbol(form)) {
      const name: string = form.name

      if (this.builtinHash[name]) return this.specialForms[name].call(this, expr, env)

      // A local definition shadows a library procedure with the same name.
      if (Env.hasLocal(form, env)) return this.evalApplication(expr, env)

      for (let i: number = 0; i < this.libs.length; ++i)
        if (this.libs[i].builtinHash[name]) return this.libs[i].libEvalExpr(expr, env)
    }

    // User proc
    return this.evalApplication(expr, env)
  }

  public evalArgs(argTypes: (string | [string, any])[], expr: any[], env: any[]): any[] {
    const optionalCount: number = argTypes.filter(Array.isArray).length
    this.assertArity(expr, argTypes.length, optionalCount)

    const args: any[] = new Array(argTypes.length)

    for (let i: number = 0; i < argTypes.length; ++i) {
      const argType: string | [string, any] = argTypes[i]
      const isRequired: boolean = !Array.isArray(argType)

      args[i] = isRequired || i + 1 < expr.length ? this.evalExpr(expr[i + 1], env) : argTypes[i][1]

      this.assertArgType(expr[0], args[i], (isRequired ? argType : argType[0]) as string)
    }

    return args
  }

  public assertType(arg: any, argType: string): boolean {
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
        return typeof arg === argType
    }
  }

  public isTrue(obj: any): boolean {
    return typeof obj !== 'boolean' || obj
  }

  // Wrap a runtime value into an expression that evaluates back to the same value.
  public literalExpr(value: any): any {
    return new LiteralExpr(value)
  }

  public isProcedure(value: any): boolean {
    return isClosure(value) || isBuiltinProc(value)
  }

  private getProcId(procExpr: any): string {
    if (isSymbol(procExpr)) return procExpr.name
    if (Array.isArray(procExpr) && isSymbolNamed(procExpr[0], 'lambda')) return 'lambda'

    return 'expression'
  }

  // (proc arg*)
  // ((lambda params expr+) arg*)
  private evalApplication(expr: any[], env: any[]): any {
    const procExpr: any = expr[0]
    const procId: string = this.getProcId(procExpr)

    const value: any = isSymbol(procExpr) ? Env.lookup(procExpr, env, this.libs) : this.evalExpr(procExpr, env)

    if (isBuiltinProc(value)) {
      const name: string = value.name
      const callExpr: any[] = [SchemeSymbol.intern(name), ...expr.slice(1)]

      for (const lib of this.libs) if (lib.builtinHash[name]) return lib.libEvalExpr(callExpr, env)

      throw `Error: Unbound identifier: ${name}`
    }

    if (!isClosure(value)) throw `Error: Improper function application. Given: ${Printer.write(value)}`

    const args: any[] = []
    for (let i: number = 1; i < expr.length; ++i) args[i - 1] = this.evalExpr(expr[i], env)

    const params: any = value.params
    const body: any[] = value.body
    const closureEnv: any[] = value.env.concat([
      [Env.SCOPE_TAG, procId],
      [SchemeSymbol.intern('#args'), args],
      [SchemeSymbol.intern('#name'), SchemeSymbol.intern(procId)]
    ])
    const scopeStart: number = closureEnv.length - 3

    this.validateParams(params, procId)

    const argsCount: number = args.length

    if (Array.isArray(params)) {
      const paramsCount: number = params.length
      const dotIndex: number = params.findIndex((param: any): boolean => isSymbolNamed(param, '.'))

      if (dotIndex >= 0) {
        if (dotIndex > argsCount)
          throw `Error: Wrong count of arguments of proc ${procId}. Required min ${dotIndex} but given: ${argsCount}`
      } else if (argsCount !== paramsCount) {
        throw `Error: Wrong count of arguments of proc ${procId}. Required ${paramsCount} but given: ${argsCount}`
      }

      for (let i: number = 0; i < params.length; ++i) {
        if (isSymbolNamed(params[i], '.')) {
          Env.add(params[i + 1], args.slice(i), 'arg', closureEnv)
          break
        }

        Env.add(params[i], args[i], 'arg', closureEnv)
      }
    } else {
      // Bind all arguments to the catch-all parameter.
      Env.add(params, args, 'arg', closureEnv)
    }

    for (let i: number = 0; i < body.length - 1; ++i) this.evalExpr(body[i], closureEnv)

    return new TailCall(body[body.length - 1], closureEnv, [{ env: closureEnv, scopeStart }])
  }

  // A dotted parameter list has exactly one rest parameter at the end.
  private validateParams(params: any, procId: string): void {
    if (isSymbol(params)) return

    if (!Array.isArray(params))
      throw `Error: Improper parameter list of proc ${procId}. Given: ${Printer.write(params)}`

    let dotIndex: number = -1

    for (let i: number = 0; i < params.length; ++i) {
      if (!isSymbol(params[i]))
        throw `Error: Improper parameter list of proc ${procId}. Given: ${Printer.write(params)}`

      if (params[i].name === '.') {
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
  private evalInScope(scope: string, env: any[], body: () => any): any {
    env.push([Env.SCOPE_TAG, scope])
    const scopeStart: number = env.length - 1

    const res: any = body()
    const frame: ScopeFrame = { env, scopeStart }

    if (res instanceof TailCall) return new TailCall(res.expr, res.env, [frame, ...res.frames])

    if (isClosure(res)) env.splice(scopeStart, 1)
    else Env.clear(Env.SCOPE_TAG, env)

    return res
  }

  // (define name expr)        ; Variable definition
  // (define (name p*) expr+)  ; Procedure definition
  // (define (name . p) expr+) ; Procedure definition - catch all args
  private evalDefine(expr: any[], env: any[]): void {
    if (expr.length < 2) throw `Error: Improper 'define' syntax. Given: ${Printer.write(expr)}`

    if (isSymbol(expr[1])) {
      // Define variable
      const name: SchemeSymbol = expr[1]
      const value: any = this.evalExpr(expr[2], env)
      Env.add(name, value, 'define', env)
    } else if (Array.isArray(expr[1]) && expr[1].length > 0 && isSymbol(expr[1][0])) {
      // Define procedure
      const name: SchemeSymbol = expr[1][0]
      const params: any = isSymbolNamed(expr[1][1], '.') ? expr[1][2] : expr[1].slice(1)
      const body: any[] = expr.slice(2)
      const lambda: any[] = [SchemeSymbol.intern('lambda'), params, ...body]
      const closure: any = this.evalExpr(lambda, env)
      Env.add(name, closure, 'closure', env)
    } else {
      throw `Error: Improper 'define' syntax. Given: ${Printer.write(expr)}`
    }
  }

  // (define-values  (v1 v2 ...) (proc-that-produces-values))
  private evalDefineValues(expr: any[], env: any[]): void {
    if (expr.length !== 3 || !Array.isArray(expr[1]))
      throw `Error: Improper 'define-values' syntax. Given: ${Printer.write(expr)}`

    const formals: any[] = expr[1]
    for (const formal of formals)
      if (!isSymbol(formal)) throw `Error: Improper 'define-values' syntax. Given: ${Printer.write(expr)}`

    const result: any = this.evalExpr(expr[2], env)
    const values: any[] = this.extractMultipleValues(result, formals.length, 'define-values')

    for (let i: number = 0; i < formals.length; ++i) Env.add(formals[i], values[i], 'define-values', env)
  }

  // (set! name expr) ; Variable assignment
  private evalSet(expr: any[], env: any[]): void {
    if (!isSymbol(expr[1])) throw `Error: Improper 'set!' syntax. Given: ${Printer.write(expr)}`

    const name: SchemeSymbol = expr[1]
    const value: any = this.evalExpr(expr[2], env)

    Env.set(name, value, 'set!', env)
  }

  // (lambda (p*)   expr+)
  // (lambda params expr+) ; Catch all args
  private evalLambda(expr: any[], env: any[]): any {
    if (expr.length < 3) throw `Error: Improper lambda. Given: ${Printer.write(expr)}`

    this.validateParams(expr[1], 'lambda')

    return new Closure(expr[1], expr.slice(2), env)
  }

  // (begin expr+)
  private evalBegin(expr: any[], env: any[]): any {
    if (expr.length === 1) throw 'Error: Empty begin'

    return this.evalInScope('begin', env, () => this.evalTailList(expr.slice(1), env))
  }

  // (apply proc arg* list)
  private evalApply(expr: any[], env: any[]): any {
    if (expr.length < 3) {
      const given: number = expr.length - 1
      const givenText: string = given === 1 ? '1 argument' : `${given} arguments`
      throw `Error: 'apply' requires at least 2 arguments. Given: ${givenText}`
    }

    const proc: any = expr[1]
    const leadingArgs: any[] = []

    for (let i: number = 2; i < expr.length - 1; ++i) leadingArgs.push(this.evalExpr(expr[i], env))

    const listArgs: any = this.evalExpr(expr[expr.length - 1], env)

    if (!Array.isArray(listArgs))
      throw `Error: 'apply' requires a list of arguments. Given: ${typeName(listArgs)} ${this.argToStr(listArgs)}`

    const callExpr: any[] = [proc]
    for (const arg of [...leadingArgs, ...listArgs]) callExpr.push(this.literalExpr(arg))

    return new TailCall(callExpr, env)
  }

  // (let ([name value]+) expr+)
  // (let-values ([(name+) (value+)]+) expr+)
  private evalLet(expr: any[], env: any[]): any {
    const proc: string = isSymbol(expr[0]) ? expr[0].name : ''

    if (expr.length < 3) throw `Error: Improper '${proc}' syntax. Missing body.`

    if (proc === 'let' && isSymbol(expr[1]) && Array.isArray(expr[2])) return this.evalNamedLet(expr, env)

    if (!Array.isArray(expr[1])) throw `Error: Improper '${proc}' bindings. Given: ${Printer.write(expr[1])}`

    return this.evalInScope(proc, env, () => {
      if (proc === 'let-values') this.bindLetValues(expr[1], env, 'let-values')
      else if (proc === 'let*-values') this.bindLetStarValues(expr[1], env, 'let*-values')
      else this.bindLetVariables(proc, expr[1], env)

      return this.evalTailList(expr.slice(2), env)
    })
  }

  // (let name ([var value]+) expr+)
  private evalNamedLet(expr: any[], env: any[]): any {
    if (expr.length < 4) throw "Error: Improper named 'let' syntax. Missing body."

    const name: SchemeSymbol = expr[1]
    const bindings: [SchemeSymbol, any][] = expr[2].map((binding: any): [SchemeSymbol, any] =>
      this.parseVariableBinding(binding, 'let')
    )
    const vars: SchemeSymbol[] = bindings.map((binding: [SchemeSymbol, any]): SchemeSymbol => binding[0])
    const values: any[] = bindings.map((binding: [SchemeSymbol, any]): any => binding[1])
    const body: any[] = expr.slice(3)

    const begin: any[] = [
      SchemeSymbol.intern('begin'),
      [SchemeSymbol.intern('define'), name, [SchemeSymbol.intern('lambda'), [...vars], ...body]],
      [name, ...values]
    ]

    return this.evalBegin(begin, env)
  }

  private parseVariableBinding(binding: any, form: string): [SchemeSymbol, any] {
    if (!Array.isArray(binding) || binding.length !== 2 || !isSymbol(binding[0]))
      throw `Error: Improper '${form}' binding. Given: ${Printer.write(binding)}`

    return binding as [SchemeSymbol, any]
  }

  private bindLetVariables(form: string, bindings: any[], env: any[]): void {
    const parsedBindings: [SchemeSymbol, any][] = bindings.map((binding: any): [SchemeSymbol, any] =>
      this.parseVariableBinding(binding, form)
    )

    switch (form) {
      case 'let': {
        const values: any[] = parsedBindings.map((binding: [SchemeSymbol, any]): any => this.evalExpr(binding[1], env))

        for (let i: number = 0; i < parsedBindings.length; ++i) Env.add(parsedBindings[i][0], values[i], form, env)

        break
      }

      case 'let*': {
        for (const binding of parsedBindings) Env.add(binding[0], this.evalExpr(binding[1], env), form, env)

        break
      }

      case 'letrec': {
        for (const binding of parsedBindings) Env.add(binding[0], null, form, env)

        const values: any[] = parsedBindings.map((binding: [SchemeSymbol, any]): any => this.evalExpr(binding[1], env))

        for (let i: number = 0; i < parsedBindings.length; ++i) Env.set(parsedBindings[i][0], values[i], form, env)

        break
      }

      case 'letrec*': {
        for (const binding of parsedBindings) Env.add(binding[0], null, form, env)

        for (const binding of parsedBindings) Env.set(binding[0], this.evalExpr(binding[1], env), form, env)

        break
      }
    }
  }

  private parseValuesBinding(binding: any, form: string): [SchemeSymbol[], any] {
    if (!Array.isArray(binding) || binding.length !== 2 || !Array.isArray(binding[0]))
      throw `Error: Improper '${form}' binding. Given: ${Printer.write(binding)}`

    const formals: any[] = binding[0]
    for (const formal of formals)
      if (!isSymbol(formal)) throw `Error: Improper '${form}' binding. Given: ${Printer.write(binding)}`

    return [formals as SchemeSymbol[], binding[1]]
  }

  private extractMultipleValues(result: any, count: number, form: string): any[] {
    if (!isMultipleValues(result)) throw `Error: Multiple values required in '${form}'`

    if (result.values.length !== count)
      throw `Error: Values count does not match. Required: ${count}, got: ${result.values.length}`

    return result.values
  }

  // (let-values ([(name+) (value+)]+) expr+)
  // All value expressions are evaluated in the outer environment before binding.
  private bindLetValues(bindings: any[], env: any[], form: string): void {
    const parsed: [SchemeSymbol[], any][] = bindings.map((binding: any): [SchemeSymbol[], any] =>
      this.parseValuesBinding(binding, form)
    )

    const evaluated: [SchemeSymbol[], any[]][] = parsed.map(([formals, valueExpr]): [SchemeSymbol[], any[]] => {
      const result: any = this.evalExpr(valueExpr, env)
      return [formals, this.extractMultipleValues(result, formals.length, form)]
    })

    for (const [formals, values] of evaluated)
      for (let i: number = 0; i < formals.length; ++i) Env.add(formals[i], values[i], form, env)
  }

  // (let*-values ([(name+) (value+)]+) expr+)
  // Each binding is visible to the following value expressions.
  private bindLetStarValues(bindings: any[], env: any[], form: string): void {
    for (const binding of bindings) {
      const [formals, valueExpr]: [SchemeSymbol[], any] = this.parseValuesBinding(binding, form)
      const result: any = this.evalExpr(valueExpr, env)
      const values: any[] = this.extractMultipleValues(result, formals.length, form)

      for (let i: number = 0; i < formals.length; ++i) Env.add(formals[i], values[i], form, env)
    }
  }

  // (do ([name init step]+) (test res) expr+)
  private evalDo(expr: any[], env: any[]): any {
    if (expr.length < 3) throw `Error: Improper 'do' syntax. Given: ${Printer.write(expr)}`
    if (!Array.isArray(expr[1])) throw `Error: Improper 'do' bindings. Given: ${Printer.write(expr[1])}`
    if (!Array.isArray(expr[2]) || expr[2].length === 0)
      throw `Error: Improper 'do' test clause. Given: ${Printer.write(expr[2])}`

    const bindings: [SchemeSymbol, any, any?][] = expr[1].map((binding: any): [SchemeSymbol, any, any?] => {
      if (!Array.isArray(binding) || binding.length < 2 || binding.length > 3 || !isSymbol(binding[0]))
        throw `Error: Improper 'do' binding. Given: ${Printer.write(binding)}`

      return binding as [SchemeSymbol, any, any?]
    })

    return this.evalInScope('do', env, () => {
      // Evaluate initial values outside of the new bindings.
      const inits: any[] = bindings.map((binding: [SchemeSymbol, any, any?]): any => this.evalExpr(binding[1], env))
      for (let i: number = 0; i < bindings.length; ++i) Env.add(bindings[i][0], inits[i], 'init', env)

      while (!this.isTrue(this.evalExpr(expr[2][0], env))) {
        // Eval body
        if (expr.length > 3) this.evalExprList(expr.slice(3), env)

        // Eval steps simultaneously before setting any variable.
        const stepValues: any[] = []
        for (const binding of bindings) {
          if (binding.length === 3) stepValues.push(this.evalExpr(binding[2], env))
        }

        let stepIndex: number = 0
        for (const binding of bindings) {
          if (binding.length === 3) Env.set(binding[0], stepValues[stepIndex++], 'step', env)
        }
      }

      const resultExprs: any[] = expr[2].slice(1)
      if (resultExprs.length === 0) return undefined
      return this.evalTailList(resultExprs, env)
    })
  }

  // (and)            => true
  // (and expr)       => expr
  // (and expr expr+) => the first faulty or the last one
  private evalAnd(expr: any[], env: any[]): any {
    if (expr.length === 1) return true

    for (let i: number = 1; i < expr.length - 1; ++i) {
      const result: any = this.evalExpr(expr[i], env)

      if (!this.isTrue(result)) return result
    }

    return new TailCall(expr[expr.length - 1], env)
  }

  // (or)            => false
  // (or expr)       => expr
  // (or expr expr+) => the first truthy or the last one
  private evalOr(expr: any[], env: any[]): any {
    if (expr.length === 1) return false

    for (let i: number = 1; i < expr.length - 1; ++i) {
      const result: any = this.evalExpr(expr[i], env)

      if (this.isTrue(result)) return result
    }

    return new TailCall(expr[expr.length - 1], env)
  }

  // (if test then else)
  // (if test then)
  private evalIf(expr: any[], env: any[]): any {
    if (expr.length < 3 || expr.length > 4) {
      const given: number = expr.length - 1
      const givenText: string = given === 1 ? '1 argument' : `${given} arguments`
      throw `Error: 'if' requires 2 or 3 arguments. Given: ${givenText}`
    }

    return this.isTrue(this.evalExpr(expr[1], env)) ? new TailCall(expr[2], env) : new TailCall(expr[3], env)
  }

  // (unless test-expr
  //         expr+)
  private evalUnless(expr: any[], env: any[]): any {
    if (expr.length === 1) throw "Error: Empty 'unless'"

    if (expr.length === 2) throw "Error: Empty 'unless' body"

    if (this.isTrue(this.evalExpr(expr[1], env))) return undefined

    return this.evalInScope('unless', env, () => this.evalTailList(expr.slice(2), env))
  }

  // (values expr1 expr2 ...)
  private evalValues(expr: any[], env: any[]): any {
    return new MultipleValues(this.mapExprList(expr.slice(1), env))
  }

  // (when test-expr
  //       expr+)
  private evalWhen(expr: any[], env: any[]): any {
    if (expr.length === 1) throw "Error: Empty 'when'"

    if (expr.length === 2) throw "Error: Empty 'when' body"

    if (!this.isTrue(this.evalExpr(expr[1], env))) return undefined

    return this.evalInScope('when', env, () => this.evalTailList(expr.slice(2), env))
  }

  // (cond
  //     [test expr+]
  //     [test => proc]
  //     ...
  //     [else expr+])
  private evalCond(expr: any, env: any[]): any {
    const clauses: any[] = expr.slice(1)

    return this.evalInScope('cond', env, () => {
      for (const clause of clauses) {
        if (!Array.isArray(clause) || clause.length === 0)
          throw `Error: Improper 'cond' clause. Given: ${Printer.write(clause)}`

        const test: any = isSymbolNamed(clause[0], 'else') ? true : this.evalExpr(clause[0], env)

        if (!this.isTrue(test)) continue

        if (isSymbolNamed(clause[1], '=>')) {
          if (clause.length !== 3) throw `Error: Improper 'cond' clause. Given: ${Printer.write(clause)}`

          return new TailCall([clause[2], this.literalExpr(test)], env)
        }

        return clause.length === 2 ? new TailCall(clause[1], env) : this.evalTailList(clause.slice(1), env)
      }

      return undefined
    })
  }

  // (case expr
  //     [(datum+) expr]
  //     [(datum+) => proc]
  //     ...
  //     [else     expr])
  private evalCase(expr: any, env: any[]): any {
    const key: any = this.evalExpr(expr[1], env)
    const clauses: any[] = expr.slice(2)

    return this.evalInScope('case', env, () => {
      for (const clause of clauses) {
        if (!Array.isArray(clause) || clause.length === 0)
          throw `Error: Improper 'case' clause. Given: ${Printer.write(clause)}`

        const datum: any = clause[0]
        const isElseClause: boolean = isSymbolNamed(datum, 'else')

        if (!Array.isArray(datum) && !isElseClause)
          throw `Error: 'case' requires datum to be in a list. Given: ${Printer.write(datum)}`
        if (clause.length <= 1) throw `Error: 'case' requires a clause with one or more expressions.`

        const isMatch: boolean = isElseClause || datum.some((e: any) => valueEqv(e, key))

        if (!isMatch) continue

        if (isSymbolNamed(clause[1], '=>')) {
          if (clause.length !== 3) throw `Error: 'case' requires a clause with one or more expressions.`

          return new TailCall([clause[2], this.literalExpr(key)], env)
        }

        return clause.length === 2 ? new TailCall(clause[1], env) : this.evalTailList(clause.slice(1), env)
      }

      return undefined
    })
  }

  // (display expr)
  private evalDisplay(expr: any[], env: any[]): void {
    const [obj] = <[any]>this.evalArgs(['any'], expr, env)

    this.options.printer(Printer.display(obj))
  }

  // (newline)
  private evalNewline(expr: any[], env: any[]): void {
    this.evalArgs([], expr, env)

    this.options.printer('\r\n')
  }

  // (quote obj) => obj
  private evalQuote(expr: any[]): any {
    if (expr.length !== 2) throw "Error: 'quote' requires 1 argument. Given: " + (expr.length - 1)

    return expr[1]
  }

  // (quasiquote obj) => obj
  private evalQuasiquote(expr: any[], env: any[]): any {
    if (expr.length !== 2) throw `Error: 'quasiquote' requires 1 argument. Given: ${expr.length - 1}`

    return this.quasiquoteEval(expr[1], env, 1)
  }

  private quasiquoteEval(datum: any, env: any[], depth: number): any {
    if (isVector(datum)) return new SchemeVector(this.quasiquoteElements(datum.items, env, depth))

    if (!Array.isArray(datum)) return datum

    if (datum.length === 2) {
      if (isSymbolNamed(datum[0], 'unquote')) {
        if (depth === 1) return this.evalExpr(datum[1], env)
        return [SchemeSymbol.intern('unquote'), this.quasiquoteEval(datum[1], env, depth - 1)]
      }

      if (isSymbolNamed(datum[0], 'unquote-splicing')) {
        if (depth === 1) throw "Error: 'unquote-splicing' requires a list context."

        return [SchemeSymbol.intern('unquote-splicing'), this.quasiquoteEval(datum[1], env, depth - 1)]
      }

      if (isSymbolNamed(datum[0], 'quasiquote'))
        return [SchemeSymbol.intern('quasiquote'), this.quasiquoteEval(datum[1], env, depth + 1)]
    }

    return this.quasiquoteElements(datum, env, depth)
  }

  private quasiquoteElements(elements: any[], env: any[], depth: number): any[] {
    const result: any[] = []

    for (const element of elements) {
      if (depth === 1 && Array.isArray(element) && element.length === 2 && isSymbolNamed(element[0], 'unquote')) {
        result.push(this.evalExpr(element[1], env))
        continue
      }

      if (
        depth === 1 &&
        Array.isArray(element) &&
        element.length === 2 &&
        isSymbolNamed(element[0], 'unquote-splicing')
      ) {
        const value: any = this.evalExpr(element[1], env)
        if (!Array.isArray(value))
          throw `Error: 'unquote-splicing' requires a list. Given: ${typeName(value)} ${this.argToStr(value)}`

        result.push(...value)
        continue
      }

      result.push(this.quasiquoteEval(element, env, depth))
    }

    return result
  }

  // (format pattern args...)
  // (format #t pattern args...)
  private evalFormat(expr: any[], env: any[]): string | undefined {
    if (expr.length < 2) throw "Error: 'format' requires a pattern."

    const form: any[] = this.mapExprList(expr.slice(1), env)
    const isPrint: boolean = form[0] === true
    const patternIndex: number = typeof form[0] === 'string' ? 0 : 1
    const pattern: any = form[patternIndex]

    if (pattern === undefined) throw "Error: 'format' requires a pattern."
    if (typeof pattern !== 'string')
      throw `Error: 'format' requires a string pattern. Given: ${typeName(pattern)} ${this.argToStr(pattern)}`

    const values: any[] = form.slice(patternIndex + 1)
    let index: number = 0
    let text: string = ''

    for (let i: number = 0; i < pattern.length; ++i) {
      if (pattern[i] !== '~') {
        text += pattern[i]
        continue
      }

      if (i + 1 >= pattern.length) throw "Error: 'format' has an incomplete placeholder."

      const spec: string = pattern[++i]

      if (spec === '~') {
        text += '~'
        continue
      }

      if (spec === '%') {
        text += '\n'
        continue
      }

      if (spec !== 'S' && spec !== 's' && spec !== 'A' && spec !== 'a')
        throw `Error: 'format' has an unknown placeholder: ~${spec}`

      if (index >= values.length) throw "Error: 'format' has not enough arguments for the pattern."

      const value: any = values[index++]
      text += spec === 'S' || spec === 's' ? Printer.write(value) : Printer.display(value)
    }

    if (!isPrint) return text

    this.options.printer(text)
  }

  // (debug)
  private evalDebug(_expr: any[], env: any): void {
    this.isDebug = true
    const maxLen: number = 500
    const envDumpList: string[] = []

    for (let i: number = Math.min(env.length - 1, 20); i > -1; --i) {
      const keyText: string = isSymbol(env[i][0]) ? env[i][0].name : String(env[i][0])
      const envText: string = Printer.write(env[i][1])
      const textLine: string = envText.length > maxLen ? envText.slice(0, maxLen) + '...' : envText
      envDumpList.push(`${keyText} = ${textLine}`)
    }

    this.options.printer(`Environment:\n${envDumpList.join('\n')}\n`)
  }

  // (raise expr)
  private evalRaise(expr: any[], env: any): void {
    if (expr.length !== 2) throw `Error: 'raise' requires 1 argument. Given: ${expr.length - 1}`

    throw this.evalExpr(expr[1], env)
  }

  // (error message args...)
  private evalError(expr: any[], env: any[]): never {
    if (expr.length < 2) throw `Error: 'error' requires at least 1 argument. Given: 0 arguments`

    const args: any[] = this.mapExprList(expr.slice(1), env)

    throw args.map((arg: any): string => Printer.display(arg)).join(' ')
  }

  // (parse src)
  private evalParse(expr: any[], env: any[]): any[] {
    const [scr]: [string] = <[string]>this.evalArgs(['string'], expr, env)

    return new Parser().parse(scr)
  }

  // (eval src)
  private evalEval(expr: any[], env: any[]): any {
    const [obj]: [any] = <[any]>this.evalArgs(['any'], expr, env)

    // A list of expressions (as returned by parse) is evaluated as a code tree.
    if (Array.isArray(obj) && obj.length > 0 && Array.isArray(obj[0])) return this.evalTailList(obj, [])

    return new TailCall(obj, [])
  }

  private dumpExpression(expr: any[]): void {
    this.options.printer(`Expression:\n${Printer.write(expr)}\n`)
  }

  public assertArity(expr: any[], argsCount: number, optionalCount: number): void {
    const formName: string = isSymbol(expr[0]) ? expr[0].name : String(expr[0])
    const argText = (count: number): string => (count === 1 ? '1 argument' : count + ' arguments')

    if (optionalCount === 0 && expr.length !== argsCount + 1)
      throw `Error: '${formName}' requires ${argText(argsCount)}. Given: ${argText(expr.length - 1)}`

    if (optionalCount !== 0 && (expr.length - 1 < argsCount - optionalCount || expr.length - 1 > argsCount)) {
      throw (
        `Error: '${formName}' requires from ${argText(argsCount - optionalCount)} to ${argText(argsCount)}.` +
        ` Given: ${argText(expr.length - 1)}`
      )
    }
  }

  private assertArgType(name: any, arg: any, argType: string): void {
    const formName: string = isSymbol(name) ? name.name : String(name)

    if (!this.assertType(arg, argType))
      throw `Error: '${formName}' requires ${argType}. Given: ${typeName(arg)} ${this.argToStr(arg)}`
  }

  private argToStr(arg: any): string {
    const maxLength: number = 25
    const argText: string = Printer.display(arg)

    return argText.length > maxLength ? argText.substring(0, maxLength) + '...' : argText
  }
}
