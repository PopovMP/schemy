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

  public mapExprList(exprLst: any[], env: any[]): any[] {
    const res: any[] = new Array(exprLst.length)

    for (let i: number = 0; i < exprLst.length; ++i) res[i] = this.evalExpr(exprLst[i], env)

    return res
  }

  public evalExpr(expr: any | any[], env: any[]): any {
    if (expr === null) return null

    // Types
    switch (typeof expr) {
      case 'number':
      case 'boolean':
      case 'undefined':
        return expr
      case 'string':
        return Env.lookup(expr, env, this.libs)
    }

    if (this.isDebug) {
      this.isDebug = false
      this.dumpExpression(expr)
    }

    const form: any = expr[0]

    if (form === undefined) throw 'Error: Improper function application. Probably: ()'

    // Special form or a builtin proc
    if (typeof form === 'string') {
      if (this.builtinHash[form]) return this.specialForms[form].call(this, expr, env)

      // A local definition shadows a library procedure with the same name.
      if (Env.hasLocal(form, env)) return this.evalApplication(expr, env)

      for (let i: number = 0; i < this.libs.length; ++i)
        if (this.libs[i].builtinHash[form]) return this.libs[i].libEvalExpr(expr, env)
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
      case 'scalar':
        return ['string', 'number'].includes(typeof arg)
      default:
        return typeof arg === argType
    }
  }

  public isTrue(obj: any): boolean {
    return typeof obj !== 'boolean' || obj
  }

  // Wrap a runtime value into an expression that evaluates back to the same value.
  public literalExpr(value: any): any {
    if (typeof value === 'string') return ['string', value]
    if (Array.isArray(value) && value[0] === 'string' && value.length === 2 && typeof value[1] === 'string')
      return value
    if (Array.isArray(value)) return ['quote', value]
    return value
  }

  public isProcedure(value: any, env: any[]): boolean {
    if (this.isClosure(value)) return true

    return typeof value === 'string' && Env.has(value, env, this.libs)
  }

  public evalCallArgs(expr: any, env: any[]): any {
    const args: any = Array.isArray(expr) && expr[0] === 'list' ? expr.slice(1) : this.evalExpr(expr, env)

    if (!Array.isArray(args)) return args

    // A string item from a quoted list is data, not an identifier lookup.
    for (let i: number = 0; i < args.length; ++i) {
      const arg: any = args[i]
      if (typeof arg === 'string') args[i] = ['string', arg]
    }

    return args
  }

  // (proc arg*)
  // ((lambda params expr+) arg*)
  private evalApplication(expr: any[], env: any[]): any {
    const procExpr: any = expr[0]
    const procId: string =
      typeof procExpr === 'string'
        ? procExpr
        : Array.isArray(procExpr) && procExpr[0] === 'lambda'
          ? 'lambda'
          : 'expression'

    const value: any =
      typeof procExpr === 'string' ? Env.lookup(procExpr, env, this.libs) : this.evalExpr(procExpr, env)
    const closure: any = this.resolveAlias(value, env)

    // A builtin procedure is represented by its own symbol name.
    if (typeof closure === 'string' && Env.has(closure, env, this.libs))
      return this.evalExpr([closure, ...expr.slice(1)], env)

    if (!this.isClosure(closure)) throw `Error: Improper function application. Given: ${Printer.stringify(closure)}`

    const args: any[] = []
    for (let i: number = 1; i < expr.length; ++i) args[i - 1] = this.evalExpr(expr[i], env)

    // (closure params body env)
    const params: any = closure[1]
    const body: any[] = closure[2]
    const closureEnv: any[] = closure[3].concat([
      ['#scope', procId],
      ['#args', args],
      ['#name', procId]
    ])
    const scopeStart: number = closureEnv.length - 1

    this.validateParams(params, procId)

    const argsCount: number = args.length

    if (Array.isArray(params)) {
      const paramsCount: number = params.length
      const dotIndex: number = params.indexOf('.')

      if (dotIndex >= 0) {
        if (dotIndex > argsCount)
          throw `Error: Wrong count of arguments of proc ${procId}. Required min ${dotIndex} but given: ${argsCount}`
      } else if (argsCount !== paramsCount) {
        throw `Error: Wrong count of arguments of proc ${procId}. Required ${paramsCount} but given: ${argsCount}`
      }

      for (let i: number = 0; i < params.length; ++i) {
        if (params[i] === '.') {
          Env.add(params[i + 1], args.slice(i), 'arg', closureEnv)
          break
        }

        Env.add(params[i], args[i], 'arg', closureEnv)
      }
    } else {
      // Bind all arguments to the catch-all parameter.
      Env.add(params, args, 'arg', closureEnv)
    }

    const res: any = this.evalExprList(body, closureEnv)

    if (this.isClosure(res)) {
      // Doesn't clean the scope to preserve the closure.
      // Remove only the initial scope tag
      closureEnv.splice(scopeStart, 1)
    } else {
      Env.clear('#scope', closureEnv)
    }

    return res
  }

  // Values of builtin procedures are represented by their symbol name (a string).
  // Resolve chained aliases while protecting against self-referencing names.
  private resolveAlias(closure: any, env: any[]): any {
    const seen: Set<string> = new Set<string>()
    let current: any = closure

    while (typeof current === 'string' && Env.has(current, env, this.libs)) {
      if (seen.has(current)) {
        if (!Env.hasLocal(current, env)) break
        throw `Error: Circular identifier reference: ${current}`
      }

      seen.add(current)

      const value: any = Env.lookup(current, env, this.libs)
      if (value === current) {
        // Builtin library names resolve to themselves. A local self-reference is circular.
        if (Env.hasLocal(current, env)) throw `Error: Circular identifier reference: ${current}`
        break
      }

      current = value
    }

    return current
  }

  private isClosure(value: any): boolean {
    return Array.isArray(value) && value[0] === 'closure'
  }

  // A dotted parameter list has exactly one rest parameter at the end.
  private validateParams(params: any, procId: string): void {
    if (typeof params === 'string') return

    if (!Array.isArray(params))
      throw `Error: Improper parameter list of proc ${procId}. Given: ${Printer.stringify(params)}`

    let dotIndex: number = -1

    for (let i: number = 0; i < params.length; ++i) {
      if (typeof params[i] !== 'string')
        throw `Error: Improper parameter list of proc ${procId}. Given: ${Printer.stringify(params)}`

      if (params[i] === '.') {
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
    env.push(['#scope', scope])
    const scopeStart: number = env.length - 1

    const res: any = body()

    if (this.isClosure(res)) env.splice(scopeStart, 1)
    else Env.clear('#scope', env)

    return res
  }

  // (define name expr)        ; Variable definition
  // (define (name p*) expr+)  ; Procedure definition
  // (define (name . p) expr+) ; Procedure definition - catch all args
  private evalDefine(expr: any[], env: any[]): void {
    if (expr.length < 2) throw `Error: Improper 'define' syntax. Given: ${Printer.stringify(expr)}`

    if (typeof expr[1] === 'string') {
      // Define variable
      const name: string = expr[1]
      const value: any = this.evalExpr(expr[2], env)
      Env.add(name, value, 'define', env)
    } else if (Array.isArray(expr[1]) && typeof expr[1][0] === 'string') {
      // Define procedure
      const name: string = expr[1][0]
      const params: any = expr[1][1] === '.' ? expr[1][2] : expr[1].slice(1)
      const body: any[] = expr.slice(2)
      const lambda: any[] = ['lambda', params, ...body]
      const closure: any = this.evalExpr(lambda, env)
      Env.add(name, closure, 'closure', env)
    } else {
      throw `Error: Improper 'define' syntax. Given: ${Printer.stringify(expr)}`
    }
  }

  // (define-values  (v1 v2 ...) (proc-that-produces-values))
  private evalDefineValues(expr: any[], env: any[]): void {
    if (expr.length !== 3 || !Array.isArray(expr[1]))
      throw `Error: Improper 'define-values' syntax. Given: ${Printer.stringify(expr)}`

    const formals: any[] = expr[1]
    for (const formal of formals)
      if (typeof formal !== 'string') throw `Error: Improper 'define-values' syntax. Given: ${Printer.stringify(expr)}`

    const result: any = this.evalExpr(expr[2], env)
    const values: any[] = this.extractMultipleValues(result, formals.length, 'define-values')

    for (let i: number = 0; i < formals.length; ++i) Env.add(formals[i], values[i + 1], 'define-values', env)
  }

  // (set! name expr) ; Variable assignment
  private evalSet(expr: any[], env: any[]): void {
    const name: string = expr[1]
    const value: any = this.evalExpr(expr[2], env)

    Env.set(name, value, 'set!', env)
  }

  // (lambda (p*)   expr+)
  // (lambda params expr+) ; Catch all args
  private evalLambda(expr: any[], env: any[]): any[] {
    if (expr.length < 3) throw `Error: Improper lambda. Given: ${Printer.stringify(expr)}`

    this.validateParams(expr[1], 'lambda')

    // (closure params body env)
    return ['closure', expr[1], expr.slice(2), env]
  }

  // (begin expr+)
  private evalBegin(expr: any[], env: any[]): any {
    if (expr.length === 1) throw 'Error: Empty begin'

    return this.evalInScope('begin', env, () => this.evalExprList(expr.slice(1), env))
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
      throw `Error: 'apply' requires a list of arguments. Given: ${typeof listArgs} ${this.argToStr(listArgs)}`

    const callExpr: any[] = [proc]
    for (const arg of [...leadingArgs, ...listArgs]) callExpr.push(this.literalExpr(arg))

    return this.evalExpr(callExpr, env)
  }

  // (let ([name value]+) expr+)
  // (let-values ([(name+) (value+)]+) expr+)
  private evalLet(expr: any[], env: any[]): any {
    const proc: string = expr[0]

    if (expr.length < 3) throw `Error: Improper '${proc}' syntax. Missing body.`

    if (proc === 'let' && typeof expr[1] === 'string' && Array.isArray(expr[2])) return this.evalNamedLet(expr, env)

    if (!Array.isArray(expr[1])) throw `Error: Improper '${proc}' bindings. Given: ${Printer.stringify(expr[1])}`

    return this.evalInScope(proc, env, () => {
      if (proc === 'let-values') this.bindLetValues(expr[1], env, 'let-values')
      else if (proc === 'let*-values') this.bindLetStarValues(expr[1], env, 'let*-values')
      else this.bindLetVariables(proc, expr[1], env)

      return this.evalExprList(expr.slice(2), env)
    })
  }

  // (let name ([var value]+) expr+)
  private evalNamedLet(expr: any[], env: any[]): any {
    if (expr.length < 4) throw "Error: Improper named 'let' syntax. Missing body."

    const name: string = expr[1]
    const bindings: [string, any][] = expr[2].map((binding: any): [string, any] =>
      this.parseVariableBinding(binding, 'let')
    )
    const vars: string[] = bindings.map((binding: [string, any]): string => binding[0])
    const values: any[] = bindings.map((binding: [string, any]): any => binding[1])
    const body: any[] = expr.slice(3)

    const begin = ['begin', ['define', name, ['lambda', [...vars], ...body]], [name, ...values]]

    return this.evalBegin(begin, env)
  }

  private parseVariableBinding(binding: any, form: string): [string, any] {
    if (!Array.isArray(binding) || binding.length !== 2 || typeof binding[0] !== 'string')
      throw `Error: Improper '${form}' binding. Given: ${Printer.stringify(binding)}`

    return binding as [string, any]
  }

  private bindLetVariables(form: string, bindings: any[], env: any[]): void {
    const parsedBindings: [string, any][] = bindings.map((binding: any): [string, any] =>
      this.parseVariableBinding(binding, form)
    )

    switch (form) {
      case 'let': {
        const values: any[] = parsedBindings.map((binding: [string, any]): any => this.evalExpr(binding[1], env))

        for (let i: number = 0; i < parsedBindings.length; ++i) Env.add(parsedBindings[i][0], values[i], form, env)

        break
      }

      case 'let*': {
        for (const binding of parsedBindings) Env.add(binding[0], this.evalExpr(binding[1], env), form, env)

        break
      }

      case 'letrec': {
        for (const binding of parsedBindings) Env.add(binding[0], null, form, env)

        const values: any[] = parsedBindings.map((binding: [string, any]): any => this.evalExpr(binding[1], env))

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

  private parseValuesBinding(binding: any, form: string): [string[], any] {
    if (!Array.isArray(binding) || binding.length !== 2 || !Array.isArray(binding[0]))
      throw `Error: Improper '${form}' binding. Given: ${Printer.stringify(binding)}`

    const formals: any[] = binding[0]
    for (const formal of formals)
      if (typeof formal !== 'string') throw `Error: Improper '${form}' binding. Given: ${Printer.stringify(binding)}`

    return [formals as string[], binding[1]]
  }

  private extractMultipleValues(result: any, count: number, form: string): any[] {
    if (!Array.isArray(result) || result[0] !== 'values') throw `Error: Multiple values required in '${form}'`

    if (result.length - 1 !== count)
      throw `Error: Values count does not match. Required: ${count}, got: ${result.length - 1}`

    return result
  }

  // (let-values ([(name+) (value+)]+) expr+)
  // All value expressions are evaluated in the outer environment before binding.
  private bindLetValues(bindings: any[], env: any[], form: string): void {
    const parsed: [string[], any][] = bindings.map((binding: any): [string[], any] =>
      this.parseValuesBinding(binding, form)
    )

    const evaluated: [string[], any[]][] = parsed.map(([formals, valueExpr]): [string[], any[]] => {
      const result: any = this.evalExpr(valueExpr, env)
      return [formals, this.extractMultipleValues(result, formals.length, form)]
    })

    for (const [formals, values] of evaluated)
      for (let i: number = 0; i < formals.length; ++i) Env.add(formals[i], values[i + 1], form, env)
  }

  // (let*-values ([(name+) (value+)]+) expr+)
  // Each binding is visible to the following value expressions.
  private bindLetStarValues(bindings: any[], env: any[], form: string): void {
    for (const binding of bindings) {
      const [formals, valueExpr]: [string[], any] = this.parseValuesBinding(binding, form)
      const result: any = this.evalExpr(valueExpr, env)
      const values: any[] = this.extractMultipleValues(result, formals.length, form)

      for (let i: number = 0; i < formals.length; ++i) Env.add(formals[i], values[i + 1], form, env)
    }
  }

  // (do ([name init step]+) (test res) expr+)
  private evalDo(expr: any[], env: any[]): any {
    if (expr.length < 3) throw `Error: Improper 'do' syntax. Given: ${Printer.stringify(expr)}`
    if (!Array.isArray(expr[1])) throw `Error: Improper 'do' bindings. Given: ${Printer.stringify(expr[1])}`
    if (!Array.isArray(expr[2]) || expr[2].length === 0)
      throw `Error: Improper 'do' test clause. Given: ${Printer.stringify(expr[2])}`

    const bindings: [string, any, any?][] = expr[1].map((binding: any): [string, any, any?] => {
      if (!Array.isArray(binding) || binding.length < 2 || binding.length > 3 || typeof binding[0] !== 'string')
        throw `Error: Improper 'do' binding. Given: ${Printer.stringify(binding)}`

      return binding as [string, any, any?]
    })

    return this.evalInScope('do', env, () => {
      // Evaluate initial values outside of the new bindings.
      const inits: any[] = bindings.map((binding: [string, any, any?]): any => this.evalExpr(binding[1], env))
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
      return resultExprs.length === 1 ? this.evalExpr(resultExprs[0], env) : this.evalExprList(resultExprs, env)
    })
  }

  // (and)            => true
  // (and expr)       => expr
  // (and expr expr+) => the first faulty or the last one
  private evalAnd(expr: any[], env: any[]): any {
    let result: any = true

    for (let i: number = 1; i < expr.length; ++i) {
      result = this.evalExpr(expr[i], env)

      if (!this.isTrue(result)) return result
    }

    return result
  }

  // (or)            => false
  // (or expr)       => expr
  // (or expr expr+) => the first truthy or the last one
  private evalOr(expr: any[], env: any[]): any {
    let result: any = false

    for (let i: number = 1; i < expr.length; ++i) {
      result = this.evalExpr(expr[i], env)

      if (this.isTrue(result)) return result
    }

    return result
  }

  // (if test then else)
  // (if test then)
  private evalIf(expr: any[], env: any[]): any {
    if (expr.length < 3 || expr.length > 4) {
      const given: number = expr.length - 1
      const givenText: string = given === 1 ? '1 argument' : `${given} arguments`
      throw `Error: 'if' requires 2 or 3 arguments. Given: ${givenText}`
    }

    return this.isTrue(this.evalExpr(expr[1], env)) ? this.evalExpr(expr[2], env) : this.evalExpr(expr[3], env)
  }

  // (unless test-expr
  //         expr+)
  private evalUnless(expr: any[], env: any[]): any {
    if (expr.length === 1) throw "Error: Empty 'unless'"

    if (expr.length === 2) throw "Error: Empty 'unless' body"

    if (this.isTrue(this.evalExpr(expr[1], env))) return undefined

    return this.evalInScope('unless', env, () => this.evalExprList(expr.slice(2), env))
  }

  // (values expr1 expr2 ...)
  private evalValues(expr: any[], env: any[]): any {
    return ['values', ...this.mapExprList(expr.slice(1), env)]
  }

  // (when test-expr
  //       expr+)
  private evalWhen(expr: any[], env: any[]): any {
    if (expr.length === 1) throw "Error: Empty 'when'"

    if (expr.length === 2) throw "Error: Empty 'when' body"

    if (!this.isTrue(this.evalExpr(expr[1], env))) return undefined

    return this.evalInScope('when', env, () => this.evalExprList(expr.slice(2), env))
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
          throw `Error: Improper 'cond' clause. Given: ${Printer.stringify(clause)}`

        const test: any = clause[0] === 'else' ? true : this.evalExpr(clause[0], env)

        if (!this.isTrue(test)) continue

        if (clause[1] === '=>') {
          if (clause.length !== 3) throw `Error: Improper 'cond' clause. Given: ${Printer.stringify(clause)}`

          return this.evalExpr([clause[2], this.literalExpr(test)], env)
        }

        return clause.length === 2 ? this.evalExpr(clause[1], env) : this.evalExprList(clause.slice(1), env)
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
          throw `Error: Improper 'case' clause. Given: ${Printer.stringify(clause)}`

        const datum: any[] | string = clause[0]
        if (!Array.isArray(datum) && datum !== 'else')
          throw `Error: 'case' requires datum to be in a list. Given: ${Printer.stringify(datum)}`
        if (clause.length <= 1) throw `Error: 'case' requires a clause with one or more expressions.`

        const isMatch: boolean =
          datum === 'else' || datum.some((e: any | any[]) => e === key || (e[0] === 'string' && e[1] === key))

        if (!isMatch) continue

        if (clause[1] === '=>') {
          if (clause.length !== 3) throw `Error: 'case' requires a clause with one or more expressions.`

          return this.evalExpr([clause[2], this.literalExpr(key)], env)
        }

        return clause.length === 2 ? this.evalExpr(clause[1], env) : this.evalExprList(clause.slice(1), env)
      }

      return undefined
    })
  }

  // (display expr)
  private evalDisplay(expr: any[], env: any[]): void {
    const [obj] = <[any]>this.evalArgs(['any'], expr, env)

    this.options.printer(Printer.stringify(obj))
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
    if (!Array.isArray(datum)) return datum

    if (datum.length === 2) {
      if (datum[0] === 'unquote') {
        if (depth === 1) return this.evalExpr(datum[1], env)
        return ['unquote', this.quasiquoteEval(datum[1], env, depth - 1)]
      }

      if (datum[0] === 'unquote-splicing') {
        if (depth === 1) throw "Error: 'unquote-splicing' requires a list context."

        return ['unquote-splicing', this.quasiquoteEval(datum[1], env, depth - 1)]
      }

      if (datum[0] === 'quasiquote') return ['quasiquote', this.quasiquoteEval(datum[1], env, depth + 1)]
    }

    const result: any[] = []

    for (const element of datum) {
      if (depth === 1 && Array.isArray(element) && element.length === 2 && element[0] === 'unquote') {
        result.push(this.evalExpr(element[1], env))
        continue
      }

      if (depth === 1 && Array.isArray(element) && element.length === 2 && element[0] === 'unquote-splicing') {
        const value: any = this.evalExpr(element[1], env)
        if (!Array.isArray(value))
          throw `Error: 'unquote-splicing' requires a list. Given: ${typeof value} ${Printer.stringify(value)}`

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
    const isPrint: boolean = typeof form[0] === 'boolean' && form[0]
    const patternIndex: number = typeof form[0] === 'string' ? 0 : 1
    const pattern: any = form[patternIndex]

    if (pattern === undefined) throw "Error: 'format' requires a pattern."
    if (typeof pattern !== 'string')
      throw `Error: 'format' requires a string pattern. Given: ${typeof pattern} ${this.argToStr(pattern)}`

    const values: any[] = form.slice(patternIndex + 1)
    let index: number = 0
    let text: string = ''

    for (let i: number = 0; i < pattern.length; ++i) {
      if (pattern[i] !== '~') {
        text += pattern[i]
        continue
      }

      if (i + 1 >= pattern.length) throw `Error: 'format' has an incomplete placeholder.`

      const spec: string = pattern[++i]

      if (spec === '~') {
        text += '~'
        continue
      }

      if (spec === '%') {
        text += '\n'
        continue
      }

      if (index >= values.length) throw `Error: 'format' has not enough arguments for the pattern.`

      text += Printer.stringify(values[index++])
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
      const envText: string = Printer.stringify(env[i][1])
      const textLine: string = envText.length > maxLen ? envText.slice(0, maxLen) + '...' : envText
      envDumpList.push(`${env[i][0]} = ${textLine}`)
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

    throw args.map((arg: any): string => Printer.stringify(arg)).join(' ')
  }

  // (parse src)
  private evalParse(expr: any[], env: any[]): any[] {
    const [scr]: [string] = <[string]>this.evalArgs(['string'], expr, env)

    return new Parser().parse(scr)
  }

  // (eval src)
  private evalEval(expr: any[], env: any[]): any {
    const [obj]: [any] = <[any]>this.evalArgs(['any'], expr, env)

    return this.evalCodeTree(obj, this.options)
  }

  private dumpExpression(expr: any[]): void {
    this.options.printer(`Expression:\n${Printer.stringify(expr)}\n`)
  }

  public assertArity(expr: any[], argsCount: number, optionalCount: number): void {
    const argText = (count: number): string => (count === 1 ? '1 argument' : count + ' arguments')

    if (optionalCount === 0 && expr.length !== argsCount + 1)
      throw `Error: '${expr[0]}' requires ${argText(argsCount)}. Given: ${argText(expr.length - 1)}`

    if (optionalCount !== 0 && (expr.length - 1 < argsCount - optionalCount || expr.length - 1 > argsCount)) {
      throw (
        `Error: '${expr[0]}' requires from ${argText(argsCount - optionalCount)} to ${argText(argsCount)}.` +
        ` Given: ${argText(expr.length - 1)}`
      )
    }
  }

  private assertArgType(name: string, arg: any, argType: string): void {
    if (!this.assertType(arg, argType))
      throw `Error: '${name}' requires ${argType}. Given: ${typeof arg} ${this.argToStr(arg)}`
  }

  private argToStr(arg: any): string {
    const maxLength: number = 25
    const argText: string = Printer.stringify(arg)

    return argText.length > maxLength ? argText.substring(0, maxLength) + '...' : argText
  }
}
