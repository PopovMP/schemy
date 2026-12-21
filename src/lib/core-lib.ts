class CoreLib implements ILib {
  private readonly inter: Interpreter
  private readonly methods: Record<string, (expr: any[], env: any[]) => any> = {
    // Types
    'atom?': this.isAtom,
    'boolean?': this.isBoolean,
    'number?': this.isNumber,
    'string?': this.isString,
    'symbol?': this.isSymbol,
    'char?': this.isChar,
    'null?': this.isNull,
    'pair?': this.isPair,
    'list?': this.isList,
    'vector?': this.isVector,

    // Primitive numerical procedures
    '+': this.add,
    '-': this.subtract,
    '*': this.multiply,
    '/': this.divide,
    modulo: this.modulo,
    quotient: this.quotient,
    remainder: this.remainder,
    'zero?': this.isZero,
    'even?': this.isEven,
    'odd?': this.isOdd,
    'positive?': this.isPositive,
    'negative?': this.isNegative,
    abs: this.abs,
    min: this.min,
    max: this.max,
    expt: this.expt,
    sqrt: this.sqrt,

    // Numerical comparison
    '=': this.numEqual,
    '!=': this.numNotEqual,
    '>': this.numGreater,
    '>=': this.numGreaterOrEqual,
    '<': this.numLower,
    '<=': this.numLowerOrEqual,

    // General comparison
    'eq?': this.isEq,
    'eqv?': this.isEqv,
    'equal?': this.isEqual,

    not: this.not,

    // Procedures
    'procedure?': this.isProcedure,
    'call-with-values': this.callWithValues
  }

  public readonly builtinFunc: string[]
  public readonly builtinHash: Record<string, boolean> = {}

  constructor(interpreter: Interpreter) {
    this.inter = interpreter

    this.builtinFunc = Object.keys(this.methods)

    for (const func of this.builtinFunc) this.builtinHash[func] = true
  }

  public libEvalExpr(expr: any[], env: any[]): any {
    const name: string = isSymbol(expr[0]) ? expr[0].name : String(expr[0])
    return this.methods[name].call(this, expr, env)
  }

  // (atom? expr)
  private isAtom(expr: any[], env: any[]): boolean {
    const [obj] = <[any]>this.inter.evalArgs(['any'], expr, env)

    return !Array.isArray(obj) || obj.length === 0
  }

  // (boolean? expr)
  private isBoolean(expr: any[], env: any[]): boolean {
    const [obj] = <[any]>this.inter.evalArgs(['any'], expr, env)

    return typeof obj === 'boolean'
  }

  // (number? expr)
  private isNumber(expr: any[], env: any[]): boolean {
    const [obj] = <[any]>this.inter.evalArgs(['any'], expr, env)

    return typeof obj === 'number'
  }

  // (string? expr)
  private isString(expr: any[], env: any[]): boolean {
    const [obj] = <[any]>this.inter.evalArgs(['any'], expr, env)

    return typeof obj === 'string'
  }

  // (symbol? expr)
  private isSymbol(expr: any[], env: any[]): boolean {
    const [obj] = <[any]>this.inter.evalArgs(['any'], expr, env)

    return isSymbol(obj)
  }

  // (char? expr)
  private isChar(expr: any[], env: any[]): boolean {
    const [obj] = <[any]>this.inter.evalArgs(['any'], expr, env)

    return isChar(obj)
  }

  // (null? expr)
  private isNull(expr: any[], env: any[]): boolean {
    const [obj] = <[any]>this.inter.evalArgs(['any'], expr, env)

    return Array.isArray(obj) && obj.length === 0
  }

  // (pair? expr)
  private isPair(expr: any[], env: any[]): boolean {
    const [obj] = <[any]>this.inter.evalArgs(['any'], expr, env)

    return Array.isArray(obj) && obj.length > 0
  }

  // (list? expr)
  private isList(expr: any[], env: any[]): boolean {
    const [obj] = <[any]>this.inter.evalArgs(['any'], expr, env)

    return Array.isArray(obj)
  }

  // (vector? expr)
  private isVector(expr: any[], env: any[]): boolean {
    const [obj] = <[any]>this.inter.evalArgs(['any'], expr, env)

    return isVector(obj)
  }

  // (+ num1 num2 ...)
  private add(expr: any[], env: any[]): number {
    let sum: number = 0

    for (let i: number = 1; i < expr.length; ++i) {
      const num: any = this.inter.evalExpr(expr[i], env)
      if (typeof num !== 'number') throw `Error: '+' requires number. Given: ${typeName(num)} ${Printer.display(num)}`

      sum += num
    }

    return sum
  }

  // (- num1 num2)
  private subtract(expr: any[], env: any[]): number {
    const [num1, num2]: [number, number] = <[number, number]>this.inter.evalArgs(['number', 'number'], expr, env)

    return num1 - num2
  }

  // (* num1 num2 ...)
  private multiply(expr: any[], env: any[]): number {
    let res: number = 1

    for (let i: number = 1; i < expr.length; ++i) {
      const num: any = this.inter.evalExpr(expr[i], env)
      if (typeof num !== 'number') throw `Error: '*' requires number. Given: ${typeName(num)} ${Printer.display(num)}`

      res *= num
    }

    return res
  }

  // (/ num1 num2)
  private divide(expr: any[], env: any[]): number {
    const [num1, num2]: [number, number] = <[number, number]>this.inter.evalArgs(['number', 'number'], expr, env)

    if (num2 === 0) throw "Error: '/' division by zero."

    return num1 / num2
  }

  // (modulo num1 num2)
  private modulo(expr: any[], env: any[]): number {
    const [num1, num2]: [number, number] = <[number, number]>this.inter.evalArgs(['number', 'number'], expr, env)

    if (num2 === 0) throw "Error: 'modulo' division by zero."

    return num1 % num2
  }

  // (zero? num)
  private isZero(expr: any[], env: any[]): boolean {
    const [num]: [number] = <[number]>this.inter.evalArgs(['number'], expr, env)

    return num === 0
  }

  // (quotient num1 num2)
  private quotient(expr: any[], env: any[]): number {
    const [num1, num2]: [number, number] = <[number, number]>this.inter.evalArgs(['number', 'number'], expr, env)

    if (num2 === 0) throw "Error: 'quotient' division by zero."

    return Math.trunc(num1 / num2)
  }

  // (remainder num1 num2)
  private remainder(expr: any[], env: any[]): number {
    const [num1, num2]: [number, number] = <[number, number]>this.inter.evalArgs(['number', 'number'], expr, env)

    if (num2 === 0) throw "Error: 'remainder' division by zero."

    return num1 % num2
  }

  // (even? num)
  private isEven(expr: any[], env: any[]): boolean {
    const [num]: [number] = <[number]>this.inter.evalArgs(['number'], expr, env)

    return num % 2 === 0
  }

  // (odd? num)
  private isOdd(expr: any[], env: any[]): boolean {
    const [num]: [number] = <[number]>this.inter.evalArgs(['number'], expr, env)

    return Math.abs(num % 2) === 1
  }

  // (positive? num)
  private isPositive(expr: any[], env: any[]): boolean {
    const [num]: [number] = <[number]>this.inter.evalArgs(['number'], expr, env)

    return num > 0
  }

  // (negative? num)
  private isNegative(expr: any[], env: any[]): boolean {
    const [num]: [number] = <[number]>this.inter.evalArgs(['number'], expr, env)

    return num < 0
  }

  // (abs num)
  private abs(expr: any[], env: any[]): number {
    const [num]: [number] = <[number]>this.inter.evalArgs(['number'], expr, env)

    return Math.abs(num)
  }

  // (min num1 num2 ...)
  private min(expr: any[], env: any[]): number {
    return this.numericAggregate('min', expr, env, Math.min)
  }

  // (max num1 num2 ...)
  private max(expr: any[], env: any[]): number {
    return this.numericAggregate('max', expr, env, Math.max)
  }

  private numericAggregate(form: string, expr: any[], env: any[], fn: (...nums: number[]) => number): number {
    if (expr.length < 2) throw `Error: '${form}' requires at least 1 argument. Given: 0 arguments`

    const nums: number[] = this.inter.mapExprList(expr.slice(1), env)

    for (const num of nums)
      if (typeof num !== 'number')
        throw `Error: '${form}' requires number. Given: ${typeName(num)} ${Printer.display(num)}`

    return fn(...nums)
  }

  // (expt base exponent)
  private expt(expr: any[], env: any[]): number {
    const [base, exponent]: [number, number] = <[number, number]>this.inter.evalArgs(['number', 'number'], expr, env)

    return Math.pow(base, exponent)
  }

  // (sqrt num)
  private sqrt(expr: any[], env: any[]): number {
    const [num]: [number] = <[number]>this.inter.evalArgs(['number'], expr, env)

    return Math.sqrt(num)
  }

  // (= num1 num2)
  private numEqual(expr: any[], env: any[]): boolean {
    const [num1, num2]: [number, number] = <[number, number]>this.inter.evalArgs(['number', 'number'], expr, env)

    return num1 === num2
  }

  // (> num1 num2)
  private numGreater(expr: any[], env: any[]): boolean {
    const [num1, num2]: [number, number] = <[number, number]>this.inter.evalArgs(['number', 'number'], expr, env)

    return num1 > num2
  }

  // (< num1 num2)
  private numLower(expr: any[], env: any[]): boolean {
    const [num1, num2]: [number, number] = <[number, number]>this.inter.evalArgs(['number', 'number'], expr, env)

    return num1 < num2
  }

  // (!= num1 num2)
  private numNotEqual(expr: any[], env: any[]): boolean {
    const [num1, num2]: [number, number] = <[number, number]>this.inter.evalArgs(['number', 'number'], expr, env)

    return num1 !== num2
  }

  // (>= num1 num2)
  private numGreaterOrEqual(expr: any[], env: any[]): boolean {
    const [num1, num2]: [number, number] = <[number, number]>this.inter.evalArgs(['number', 'number'], expr, env)

    return num1 >= num2
  }

  // (<= num1 num2)
  private numLowerOrEqual(expr: any[], env: any[]): boolean {
    const [num1, num2]: [number, number] = <[number, number]>this.inter.evalArgs(['number', 'number'], expr, env)

    return num1 <= num2
  }

  // (eq? expr1 expr2)
  private isEq(expr: any[], env: any[]): boolean {
    const [obj1, obj2]: [any, any] = <[any, any]>this.inter.evalArgs(['any', 'any'], expr, env)

    return valueEq(obj1, obj2)
  }

  // (eqv? expr1 expr2)
  private isEqv(expr: any[], env: any[]): boolean {
    const [obj1, obj2]: [any, any] = <[any, any]>this.inter.evalArgs(['any', 'any'], expr, env)

    return valueEqv(obj1, obj2)
  }

  // (equal? expr1 expr2)
  private isEqual(expr: any[], env: any[]): boolean {
    const [obj1, obj2]: [any, any] = <[any, any]>this.inter.evalArgs(['any', 'any'], expr, env)

    return valueEqual(obj1, obj2)
  }

  // (not expr)
  private not(expr: any[], env: any[]): boolean {
    const [obj]: [any] = <[any]>this.inter.evalArgs(['any'], expr, env)

    return !this.inter.isTrue(obj)
  }

  // (procedure? expr)
  private isProcedure(expr: any[], env: any[]): boolean {
    const [obj]: [any] = <[any]>this.inter.evalArgs(['any'], expr, env)

    return this.inter.isProcedure(obj)
  }

  // (call-with-values producer consumer)
  private callWithValues(expr: any[], env: any[]): any {
    this.inter.assertArity(expr, 2, 0)

    const produced: any = this.inter.evalExpr([expr[1]], env)
    const values: any[] = isMultipleValues(produced) ? produced.values : [produced]

    return this.inter.evalExpr([expr[2], ...values.map((value: any): any => this.inter.literalExpr(value))], env)
  }
}
