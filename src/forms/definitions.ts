// (define name expr)        ; Variable definition
// (define (name p*) expr+)  ; Procedure definition
// (define (name . p) expr+) ; Procedure definition - catch all args
function evalDefine(inter: Interpreter, expr: Expr[], env: Env): void {
  if (expr.length < 2) throw `Error: Improper 'define' syntax. Given: ${Printer.write(expr)}`

  if (isSymbol(expr[1])) {
    const name: SchemeSymbol = expr[1]
    const value: any = inter.evalExpr(expr[2], env)
    Env.add(name, value, env)
  } else if (Array.isArray(expr[1]) && expr[1].length > 0 && isSymbol(expr[1][0])) {
    const name: SchemeSymbol = expr[1][0]
    const params: Expr = isSymbolNamed(expr[1][1], '.') ? expr[1][2] : expr[1].slice(1)
    const body: Expr[] = expr.slice(2)
    const lambda: Expr[] = [SchemeSymbol.intern('lambda'), params, ...body]
    const closure: any = inter.evalExpr(lambda, env)
    Env.add(name, closure, env)
  } else {
    throw `Error: Improper 'define' syntax. Given: ${Printer.write(expr)}`
  }
}

// (define-values  (v1 v2 ...) (proc-that-produces-values))
function evalDefineValues(inter: Interpreter, expr: Expr[], env: Env): void {
  if (expr.length !== 3 || !Array.isArray(expr[1]))
    throw `Error: Improper 'define-values' syntax. Given: ${Printer.write(expr)}`

  const formals: SchemeSymbol[] = []

  for (const formal of expr[1]) {
    if (!isSymbol(formal)) throw `Error: Improper 'define-values' syntax. Given: ${Printer.write(expr)}`
    formals.push(formal)
  }

  const result: any = inter.evalExpr(expr[2], env)
  const values: SchemeValue[] = extractMultipleValues(result, formals.length, 'define-values')

  for (let i: number = 0; i < formals.length; ++i) Env.add(formals[i], values[i], env)
}

// (set! name expr) ; Variable assignment
function evalSet(inter: Interpreter, expr: Expr[], env: Env): void {
  if (!isSymbol(expr[1])) throw `Error: Improper 'set!' syntax. Given: ${Printer.write(expr)}`

  const name: SchemeSymbol = expr[1]
  const value: any = inter.evalExpr(expr[2], env)

  Env.set(name, value, env)
}

// (lambda (p*)   expr+)
// (lambda params expr+) ; Catch all args
function evalLambda(inter: Interpreter, expr: Expr[], env: Env): Closure {
  if (expr.length < 3) throw `Error: Improper lambda. Given: ${Printer.write(expr)}`

  inter.validateParams(expr[1] as SchemeSymbol | Expr[], 'lambda')

  return new Closure(expr[1] as SchemeSymbol | Expr[], expr.slice(2), env)
}
