// (quote obj) => obj
function evalQuote(_inter: Interpreter, expr: Expr[]): any {
  if (expr.length !== 2) throw "Error: 'quote' requires 1 argument. Given: " + (expr.length - 1)

  return expr[1]
}

// (quasiquote obj) => obj
function evalQuasiquote(inter: Interpreter, expr: Expr[], env: Env): any {
  if (expr.length !== 2) throw `Error: 'quasiquote' requires 1 argument. Given: ${expr.length - 1}`

  return quasiquoteEval(inter, expr[1], env, 1)
}

function quasiquoteEval(inter: Interpreter, datum: Expr, env: Env, depth: number): any {
  if (isVector(datum)) return new SchemeVector(quasiquoteElements(inter, datum.items, env, depth))

  if (!Array.isArray(datum)) return datum

  if (datum.length === 2) {
    if (isSymbolNamed(datum[0], 'unquote')) {
      if (depth === 1) return inter.evalExpr(datum[1], env)
      return [SchemeSymbol.intern('unquote'), quasiquoteEval(inter, datum[1], env, depth - 1)]
    }

    if (isSymbolNamed(datum[0], 'unquote-splicing')) {
      if (depth === 1) throw "Error: 'unquote-splicing' requires a list context."

      return [SchemeSymbol.intern('unquote-splicing'), quasiquoteEval(inter, datum[1], env, depth - 1)]
    }

    if (isSymbolNamed(datum[0], 'quasiquote'))
      return [SchemeSymbol.intern('quasiquote'), quasiquoteEval(inter, datum[1], env, depth + 1)]
  }

  return quasiquoteElements(inter, datum, env, depth)
}

function quasiquoteElements(inter: Interpreter, elements: SchemeValue[], env: Env, depth: number): any[] {
  const result: any[] = []

  for (const element of elements) {
    if (depth === 1 && Array.isArray(element) && element.length === 2 && isSymbolNamed(element[0], 'unquote')) {
      result.push(inter.evalExpr(element[1], env))
      continue
    }

    if (
      depth === 1 &&
      Array.isArray(element) &&
      element.length === 2 &&
      isSymbolNamed(element[0], 'unquote-splicing')
    ) {
      const value: any = inter.evalExpr(element[1], env)
      if (!Array.isArray(value))
        throw `Error: 'unquote-splicing' requires a list. Given: ${typeName(value)} ${truncateValue(value)}`

      result.push(...value)
      continue
    }

    result.push(quasiquoteEval(inter, element, env, depth))
  }

  return result
}
