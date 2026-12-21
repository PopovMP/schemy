// (begin expr+)
function evalBegin(inter: Interpreter, expr: Expr[], env: Env): any {
  if (expr.length === 1) throw 'Error: Empty begin'

  return inter.evalInScope('begin', env, (scopeEnv: Env) => inter.evalTailList(expr.slice(1), scopeEnv))
}

// (apply proc arg* list)
function evalApply(inter: Interpreter, expr: Expr[], env: Env): any {
  if (expr.length < 3) {
    const given: number = expr.length - 1
    throw `Error: 'apply' requires at least 2 arguments. Given: ${formatArgumentCount(given)}`
  }

  const proc: Expr = expr[1]
  const leadingArgs: SchemeValue[] = []

  for (let i: number = 2; i < expr.length - 1; ++i) leadingArgs.push(inter.evalExpr(expr[i], env))

  const listArgs: any = inter.evalExpr(expr[expr.length - 1], env)

  if (!Array.isArray(listArgs))
    throw `Error: 'apply' requires a list of arguments. Given: ${typeName(listArgs)} ${truncateValue(listArgs)}`

  const callExpr: Expr[] = [proc]
  for (const arg of [...leadingArgs, ...listArgs]) callExpr.push(inter.literalExpr(arg))

  return new TailCall(callExpr, env)
}

// (values expr1 expr2 ...)
function evalValues(inter: Interpreter, expr: Expr[], env: Env): MultipleValues {
  return new MultipleValues(inter.mapExprList(expr.slice(1), env))
}

// (display expr)
function evalDisplay(inter: Interpreter, expr: Expr[], env: Env): void {
  const [obj] = inter.evalArgs<[any]>(['any'], expr, env)

  inter.options.printer(Printer.display(obj))
}

// (newline)
function evalNewline(inter: Interpreter, expr: Expr[], env: Env): void {
  inter.evalArgs([], expr, env)

  inter.options.printer('\r\n')
}

// (format pattern args...)
// (format #t pattern args...)
function evalFormat(inter: Interpreter, expr: Expr[], env: Env): string | undefined {
  if (expr.length < 2) throw "Error: 'format' requires a pattern."

  const form: SchemeValue[] = inter.mapExprList(expr.slice(1), env)
  const isPrint: boolean = form[0] === true
  const patternIndex: number = typeof form[0] === 'string' ? 0 : 1
  const pattern: any = form[patternIndex]

  if (pattern === undefined) throw "Error: 'format' requires a pattern."
  if (typeof pattern !== 'string')
    throw `Error: 'format' requires a string pattern. Given: ${typeName(pattern)} ${truncateValue(pattern)}`

  const values: SchemeValue[] = form.slice(patternIndex + 1)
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

    const value: SchemeValue = values[index++]
    text += spec === 'S' || spec === 's' ? Printer.write(value) : Printer.display(value)
  }

  if (!isPrint) return text

  inter.options.printer(text)
}

// (debug)
function evalDebug(inter: Interpreter, _expr: Expr[], env: Env): void {
  inter.isDebug = true
  const maxLen: number = 500
  const envDumpList: string[] = []

  for (let frame: Env | null = env; frame !== null && envDumpList.length < 20; frame = frame.parent) {
    for (let i: number = frame.cells.length - 1; i > -1 && envDumpList.length < 20; --i) {
      const cell: Cell = frame.cells[i]
      const keyText: string = cell[0].name
      const envText: string = Printer.write(cell[1])
      const textLine: string = envText.length > maxLen ? envText.slice(0, maxLen) + '...' : envText
      envDumpList.push(`${keyText} = ${textLine}`)
    }
  }

  inter.options.printer(`Environment:\n${envDumpList.join('\n')}\n`)
}

// (raise expr)
function evalRaise(inter: Interpreter, expr: Expr[], env: Env): void {
  if (expr.length !== 2) throw `Error: 'raise' requires 1 argument. Given: ${expr.length - 1}`

  throw inter.evalExpr(expr[1], env)
}

// (error message args...)
function evalError(inter: Interpreter, expr: Expr[], env: Env): never {
  if (expr.length < 2) throw `Error: 'error' requires at least 1 argument. Given: ${formatArgumentCount(0)}`

  const args: SchemeValue[] = inter.mapExprList(expr.slice(1), env)

  throw args.map((arg: SchemeValue): string => Printer.display(arg)).join(' ')
}

// (parse src)
function evalParse(inter: Interpreter, expr: Expr[], env: Env): Expr[] {
  const [src] = inter.evalArgs<[string]>(['string'], expr, env)

  return new Parser().parse(src)
}

// (eval src)
function evalEval(inter: Interpreter, expr: Expr[], env: Env): any {
  const [obj] = inter.evalArgs<[any]>(['any'], expr, env)

  // A list of expressions (as returned by parse) is evaluated as a code tree.
  if (Array.isArray(obj) && obj.length > 0 && Array.isArray(obj[0])) return inter.evalTailList(obj, Env.root())

  return new TailCall(obj, Env.root())
}
