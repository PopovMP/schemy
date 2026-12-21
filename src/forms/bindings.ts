function parseVariableBinding(binding: Expr, form: string): [SchemeSymbol, Expr] {
  if (!Array.isArray(binding) || binding.length !== 2 || !isSymbol(binding[0]))
    throw `Error: Improper '${form}' binding. Given: ${Printer.write(binding)}`

  return binding as [SchemeSymbol, Expr]
}

function parseValuesBinding(binding: Expr, form: string): [SchemeSymbol[], Expr] {
  if (!Array.isArray(binding) || binding.length !== 2 || !Array.isArray(binding[0]))
    throw `Error: Improper '${form}' binding. Given: ${Printer.write(binding)}`

  const formals: SchemeSymbol[] = []

  for (const formal of binding[0]) {
    if (!isSymbol(formal)) throw `Error: Improper '${form}' binding. Given: ${Printer.write(binding)}`
    formals.push(formal)
  }

  return [formals, binding[1]]
}

function extractMultipleValues(result: any, count: number, form: string): SchemeValue[] {
  if (!isMultipleValues(result)) throw `Error: Multiple values required in '${form}'`

  if (result.values.length !== count)
    throw `Error: Values count does not match. Required: ${count}, got: ${result.values.length}`

  return result.values
}

function bindLetVariables(inter: Interpreter, form: string, bindings: Expr[], env: Env): void {
  const parsedBindings: [SchemeSymbol, Expr][] = bindings.map((binding: Expr): [SchemeSymbol, Expr] =>
    parseVariableBinding(binding, form)
  )

  switch (form) {
    case 'let': {
      const values: SchemeValue[] = parsedBindings.map((binding: [SchemeSymbol, Expr]): any =>
        inter.evalExpr(binding[1], env)
      )

      for (let i: number = 0; i < parsedBindings.length; ++i) Env.add(parsedBindings[i][0], values[i], env)

      break
    }

    case 'let*': {
      for (const binding of parsedBindings) Env.add(binding[0], inter.evalExpr(binding[1], env), env)

      break
    }

    case 'letrec': {
      for (const binding of parsedBindings) Env.add(binding[0], null, env)

      const values: SchemeValue[] = parsedBindings.map((binding: [SchemeSymbol, Expr]): any =>
        inter.evalExpr(binding[1], env)
      )

      for (let i: number = 0; i < parsedBindings.length; ++i) Env.set(parsedBindings[i][0], values[i], env)

      break
    }

    case 'letrec*': {
      for (const binding of parsedBindings) Env.add(binding[0], null, env)

      for (const binding of parsedBindings) Env.set(binding[0], inter.evalExpr(binding[1], env), env)

      break
    }
  }
}

// (let-values ([(name+) (value+)]+) expr+)
// All value expressions are evaluated in the outer environment before binding.
function bindLetValues(inter: Interpreter, bindings: Expr[], env: Env, form: string): void {
  const parsed: [SchemeSymbol[], Expr][] = bindings.map((binding: Expr): [SchemeSymbol[], Expr] =>
    parseValuesBinding(binding, form)
  )

  const evaluated: [SchemeSymbol[], SchemeValue[]][] = parsed.map(
    ([formals, valueExpr]): [SchemeSymbol[], SchemeValue[]] => {
      const result: any = inter.evalExpr(valueExpr, env)
      return [formals, extractMultipleValues(result, formals.length, form)]
    }
  )

  for (const [formals, values] of evaluated)
    for (let i: number = 0; i < formals.length; ++i) Env.add(formals[i], values[i], env)
}

// (let*-values ([(name+) (value+)]+) expr+)
// Each binding is visible to the following value expressions.
function bindLetStarValues(inter: Interpreter, bindings: Expr[], env: Env, form: string): void {
  for (const binding of bindings) {
    const [formals, valueExpr]: [SchemeSymbol[], Expr] = parseValuesBinding(binding, form)
    const result: any = inter.evalExpr(valueExpr, env)
    const values: SchemeValue[] = extractMultipleValues(result, formals.length, form)

    for (let i: number = 0; i < formals.length; ++i) Env.add(formals[i], values[i], env)
  }
}

// (let name ([var value]+) expr+)
function evalNamedLet(inter: Interpreter, expr: Expr[], env: Env): any {
  if (expr.length < 4) throw "Error: Improper named 'let' syntax. Missing body."

  const name: SchemeSymbol = expr[1] as SchemeSymbol
  const bindings: [SchemeSymbol, Expr][] = (expr[2] as Expr[]).map((binding: Expr): [SchemeSymbol, Expr] =>
    parseVariableBinding(binding, 'let')
  )
  const vars: SchemeSymbol[] = bindings.map((binding: [SchemeSymbol, Expr]): SchemeSymbol => binding[0])
  const values: Expr[] = bindings.map((binding: [SchemeSymbol, Expr]): Expr => binding[1])
  const body: Expr[] = expr.slice(3)

  const begin: Expr[] = [
    SchemeSymbol.intern('begin'),
    [SchemeSymbol.intern('define'), name, [SchemeSymbol.intern('lambda'), [...vars], ...body]],
    [name, ...values]
  ]

  return evalBegin(inter, begin, env)
}

// (let ([name value]+) expr+)
// (let* ...) / (letrec ...) / (letrec* ...)
// (let-values ([(name+) (value+)]+) expr+)
// (let*-values ...)
function evalLet(inter: Interpreter, expr: Expr[], env: Env): any {
  if (expr.length < 3) throw `Error: Improper '${formName(expr)}' syntax. Missing body.`

  const proc: string = formName(expr)

  if (proc === 'let' && isSymbol(expr[1]) && Array.isArray(expr[2])) return evalNamedLet(inter, expr, env)

  if (!Array.isArray(expr[1])) throw `Error: Improper '${proc}' bindings. Given: ${Printer.write(expr[1])}`

  const bindings: Expr[] = expr[1]

  return inter.evalInScope(proc, env, (scopeEnv: Env) => {
    if (proc === 'let-values') bindLetValues(inter, bindings, scopeEnv, 'let-values')
    else if (proc === 'let*-values') bindLetStarValues(inter, bindings, scopeEnv, 'let*-values')
    else bindLetVariables(inter, proc, bindings, scopeEnv)

    return inter.evalTailList(expr.slice(2), scopeEnv)
  })
}

function formName(expr: Expr[]): string {
  return isSymbol(expr[0]) ? expr[0].name : ''
}

// (do ([name init step]+) (test res) expr+)
function evalDo(inter: Interpreter, expr: Expr[], env: Env): any {
  if (expr.length < 3) throw `Error: Improper 'do' syntax. Given: ${Printer.write(expr)}`
  if (!Array.isArray(expr[1])) throw `Error: Improper 'do' bindings. Given: ${Printer.write(expr[1])}`
  if (!Array.isArray(expr[2]) || expr[2].length === 0)
    throw `Error: Improper 'do' test clause. Given: ${Printer.write(expr[2])}`

  const bindings: [SchemeSymbol, Expr, Expr?][] = (expr[1] as Expr[]).map(
    (binding: Expr): [SchemeSymbol, Expr, Expr?] => {
      if (!Array.isArray(binding) || binding.length < 2 || binding.length > 3 || !isSymbol(binding[0]))
        throw `Error: Improper 'do' binding. Given: ${Printer.write(binding)}`

      return binding as [SchemeSymbol, Expr, Expr?]
    }
  )

  const testClause: Expr[] = expr[2] as Expr[]
  const body: Expr[] = expr.slice(3)

  return inter.evalInScope('do', env, (scopeEnv: Env) => {
    // Evaluate initial values outside of the new bindings.
    const inits: SchemeValue[] = bindings.map((binding: [SchemeSymbol, Expr, Expr?]): any =>
      inter.evalExpr(binding[1], scopeEnv)
    )
    for (let i: number = 0; i < bindings.length; ++i) Env.add(bindings[i][0], inits[i], scopeEnv)

    while (!inter.isTrue(inter.evalExpr(testClause[0], scopeEnv))) {
      // Eval body
      if (body.length > 0) inter.evalExprList(body, scopeEnv)

      // Eval steps simultaneously before setting any variable.
      const stepValues: SchemeValue[] = []
      for (const binding of bindings) {
        if (binding.length === 3) stepValues.push(inter.evalExpr(binding[2] as Expr, scopeEnv))
      }

      let stepIndex: number = 0
      for (const binding of bindings) {
        if (binding.length === 3) Env.set(binding[0], stepValues[stepIndex++], scopeEnv)
      }
    }

    const resultExprs: Expr[] = testClause.slice(1)
    if (resultExprs.length === 0) return undefined
    return inter.evalTailList(resultExprs, scopeEnv)
  })
}
