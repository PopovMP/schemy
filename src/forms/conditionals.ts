// (and)            => true
// (and expr)       => expr
// (and expr expr+) => the first faulty or the last one
function evalAnd(inter: Interpreter, expr: Expr[], env: Env): any {
  if (expr.length === 1) return true

  for (let i: number = 1; i < expr.length - 1; ++i) {
    const result: any = inter.evalExpr(expr[i], env)

    if (!inter.isTrue(result)) return result
  }

  return new TailCall(expr[expr.length - 1], env)
}

// (or)            => false
// (or expr)       => expr
// (or expr expr+) => the first truthy or the last one
function evalOr(inter: Interpreter, expr: Expr[], env: Env): any {
  if (expr.length === 1) return false

  for (let i: number = 1; i < expr.length - 1; ++i) {
    const result: any = inter.evalExpr(expr[i], env)

    if (inter.isTrue(result)) return result
  }

  return new TailCall(expr[expr.length - 1], env)
}

// (if test then else)
// (if test then)
function evalIf(inter: Interpreter, expr: Expr[], env: Env): any {
  if (expr.length < 3 || expr.length > 4) {
    const givenText: string = formatArgumentCount(expr.length - 1)
    throw `Error: 'if' requires 2 or 3 arguments. Given: ${givenText}`
  }

  return inter.isTrue(inter.evalExpr(expr[1], env)) ? new TailCall(expr[2], env) : new TailCall(expr[3], env)
}

// (unless test-expr expr+)
function evalUnless(inter: Interpreter, expr: Expr[], env: Env): any {
  if (expr.length === 1) throw "Error: Empty 'unless'"

  if (expr.length === 2) throw "Error: Empty 'unless' body"

  if (inter.isTrue(inter.evalExpr(expr[1], env))) return undefined

  return inter.evalInScope('unless', env, (scopeEnv: Env) => inter.evalTailList(expr.slice(2), scopeEnv))
}

// (when test-expr expr+)
function evalWhen(inter: Interpreter, expr: Expr[], env: Env): any {
  if (expr.length === 1) throw "Error: Empty 'when'"

  if (expr.length === 2) throw "Error: Empty 'when' body"

  if (!inter.isTrue(inter.evalExpr(expr[1], env))) return undefined

  return inter.evalInScope('when', env, (scopeEnv: Env) => inter.evalTailList(expr.slice(2), scopeEnv))
}

// (cond
//     [test expr+]
//     [test => proc]
//     ...
//     [else expr+])
function evalCond(inter: Interpreter, expr: Expr[], env: Env): any {
  const clauses: Expr[] = expr.slice(1)

  return inter.evalInScope('cond', env, (scopeEnv: Env) => {
    for (const clause of clauses) {
      if (!Array.isArray(clause) || clause.length === 0)
        throw `Error: Improper 'cond' clause. Given: ${Printer.write(clause)}`

      const test: any = isSymbolNamed(clause[0], 'else') ? true : inter.evalExpr(clause[0], scopeEnv)

      if (!inter.isTrue(test)) continue

      if (isSymbolNamed(clause[1], '=>')) {
        if (clause.length !== 3) throw `Error: Improper 'cond' clause. Given: ${Printer.write(clause)}`

        return new TailCall([clause[2], inter.literalExpr(test)], scopeEnv)
      }

      return clause.length === 2 ? new TailCall(clause[1], scopeEnv) : inter.evalTailList(clause.slice(1), scopeEnv)
    }

    return undefined
  })
}

// (case expr
//     [(datum+) expr]
//     [(datum+) => proc]
//     ...
//     [else     expr])
function evalCase(inter: Interpreter, expr: Expr[], env: Env): any {
  const key: any = inter.evalExpr(expr[1], env)
  const clauses: Expr[] = expr.slice(2)

  return inter.evalInScope('case', env, (scopeEnv: Env) => {
    for (const clause of clauses) {
      if (!Array.isArray(clause) || clause.length === 0)
        throw `Error: Improper 'case' clause. Given: ${Printer.write(clause)}`

      const datum: Expr = clause[0]
      const isElseClause: boolean = isSymbolNamed(datum, 'else')

      if (!Array.isArray(datum) && !isElseClause)
        throw `Error: 'case' requires datum to be in a list. Given: ${Printer.write(datum)}`
      if (clause.length <= 1) throw `Error: 'case' requires a clause with one or more expressions.`

      const isMatch: boolean = isElseClause || (datum as Expr[]).some((e: Expr) => valueEqv(e, key))

      if (!isMatch) continue

      if (isSymbolNamed(clause[1], '=>')) {
        if (clause.length !== 3) throw `Error: 'case' requires a clause with one or more expressions.`

        return new TailCall([clause[2], inter.literalExpr(key)], scopeEnv)
      }

      return clause.length === 2 ? new TailCall(clause[1], scopeEnv) : inter.evalTailList(clause.slice(1), scopeEnv)
    }

    return undefined
  })
}
