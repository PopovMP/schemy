class VectorLib implements ILib {
  private readonly inter: Interpreter
  private readonly methods: Record<string, (expr: any[], env: any[]) => any> = {
    vector: this.vector,
    'make-vector': this.makeVector,
    'vector-length': this.vectorLength,
    'vector-ref': this.vectorRef,
    'vector-set!': this.vectorSet,
    'vector->list': this.vectorToList,
    'list->vector': this.listToVector,
    'vector->string': this.vectorToString,
    'string->vector': this.stringToVector,
    'vector-copy': this.vectorCopy,
    'vector-copy!': this.vectorCopyTo,
    'vector-append': this.vectorAppend,
    'vector-fill!': this.vectorFill,
    'vector-map': this.vectorMap,
    'vector-for-each': this.vectorForEach
  }

  public readonly builtinFunc: string[]
  public readonly builtinHash: Record<string, boolean> = {}

  constructor(interpreter: Interpreter) {
    this.inter = interpreter

    this.builtinFunc = Object.keys(this.methods)
    for (const func of this.builtinFunc) this.builtinHash[func] = true
  }

  public libEvalExpr(expr: any[], env: any[]): any | any[] {
    const name: string = isSymbol(expr[0]) ? expr[0].name : String(expr[0])
    return this.methods[name].call(this, expr, env)
  }

  private requireVector(form: string, value: any): SchemeVector {
    if (!isVector(value)) throw `Error: '${form}' requires vector. Given: ${typeName(value)} ${Printer.display(value)}`

    return value
  }

  private requireInteger(form: string, value: any): number {
    if (typeof value !== 'number' || !Number.isInteger(value))
      throw `Error: '${form}' requires integer. Given: ${typeName(value)} ${Printer.display(value)}`

    return value
  }

  // A non-negative size for 'make-vector'.
  private requireSize(form: string, value: number): number {
    if (!Number.isInteger(value) || value < 0)
      throw `Error: '${form}' requires a non-negative integer size. Given: ${value}`

    return value
  }

  // A valid element index: 0 <= index < length.
  private requireElementIndex(form: string, value: any, length: number): number {
    const index: number = this.requireInteger(form, value)

    if (index < 0 || index >= length) throw `Error in '${form}': Index out of range: ${index}`

    return index
  }

  // A valid slice boundary: 0 <= index <= length.
  private requireBoundaryIndex(form: string, value: any, length: number): number {
    const index: number = this.requireInteger(form, value)

    if (index < 0 || index > length) throw `Error in '${form}': Index out of range: ${index}`

    return index
  }

  private evalVector(form: string, expr: any[], env: any[], index: number): SchemeVector {
    return this.requireVector(form, this.inter.evalExpr(expr[index], env))
  }

  // Evaluates the optional [start [end]] arguments at `first` and `first + 1`.
  private evalRange(form: string, expr: any[], env: any[], first: number, length: number): [number, number] {
    const start: number =
      expr.length > first ? this.requireBoundaryIndex(form, this.inter.evalExpr(expr[first], env), length) : 0
    const end: number =
      expr.length > first + 1
        ? this.requireBoundaryIndex(form, this.inter.evalExpr(expr[first + 1], env), length)
        : length

    if (end < start) throw `Error in '${form}': Index out of range: ${start} ${end}`

    return [start, end]
  }

  // (vector obj ...)
  private vector(expr: any[], env: any[]): SchemeVector {
    return new SchemeVector(this.inter.mapExprList(expr.slice(1), env))
  }

  // (make-vector k [fill])
  private makeVector(expr: any[], env: any[]): SchemeVector {
    const [size, fill]: [number, any] = <[number, any]>this.inter.evalArgs(['number', ['any', null]], expr, env)

    return new SchemeVector(new Array(this.requireSize('make-vector', size)).fill(fill))
  }

  // (vector-length vector)
  private vectorLength(expr: any[], env: any[]): number {
    const [vec]: [SchemeVector] = <[SchemeVector]>this.inter.evalArgs(['vector'], expr, env)

    return vec.items.length
  }

  // (vector-ref vector k)
  private vectorRef(expr: any[], env: any[]): any {
    const [vec, k]: [SchemeVector, number] = <[SchemeVector, number]>(
      this.inter.evalArgs(['vector', 'number'], expr, env)
    )
    const index: number = this.requireElementIndex('vector-ref', k, vec.items.length)

    return vec.items[index]
  }

  // (vector-set! vector k obj)
  private vectorSet(expr: any[], env: any[]): void {
    const [vec, k, obj]: [SchemeVector, number, any] = <[SchemeVector, number, any]>(
      this.inter.evalArgs(['vector', 'number', 'any'], expr, env)
    )
    const index: number = this.requireElementIndex('vector-set!', k, vec.items.length)

    vec.items[index] = obj
  }

  // (vector->list vector [start [end]])
  private vectorToList(expr: any[], env: any[]): any[] {
    this.inter.assertArity(expr, 3, 2)

    const vec: SchemeVector = this.evalVector('vector->list', expr, env, 1)
    const [start, end]: [number, number] = this.evalRange('vector->list', expr, env, 2, vec.items.length)

    return vec.items.slice(start, end)
  }

  // (list->vector list)
  private listToVector(expr: any[], env: any[]): SchemeVector {
    const [list]: [any[]] = <[any[]]>this.inter.evalArgs(['list'], expr, env)

    return new SchemeVector([...list])
  }

  // (vector->string vector [start [end]])
  private vectorToString(expr: any[], env: any[]): string {
    this.inter.assertArity(expr, 3, 2)

    const vec: SchemeVector = this.evalVector('vector->string', expr, env, 1)
    const [start, end]: [number, number] = this.evalRange('vector->string', expr, env, 2, vec.items.length)
    const chars: string[] = []

    for (const item of vec.items.slice(start, end)) {
      if (!isChar(item))
        throw `Error: 'vector->string' requires a vector of chars. Given: ${typeName(item)} ${Printer.display(item)}`

      chars.push(item.value)
    }

    return chars.join('')
  }

  // (string->vector string [start [end]])
  private stringToVector(expr: any[], env: any[]): SchemeVector {
    this.inter.assertArity(expr, 3, 2)

    const str: any = this.inter.evalExpr(expr[1], env)

    if (typeof str !== 'string')
      throw `Error: 'string->vector' requires string. Given: ${typeName(str)} ${Printer.display(str)}`

    const chars: string[] = Array.from(str)
    const [start, end]: [number, number] = this.evalRange('string->vector', expr, env, 2, chars.length)
    const items: SchemeChar[] = chars
      .slice(start, end)
      .map((ch: string): SchemeChar => new SchemeChar(ch.codePointAt(0) as number))

    return new SchemeVector(items)
  }

  // (vector-copy vector [start [end]])
  private vectorCopy(expr: any[], env: any[]): SchemeVector {
    this.inter.assertArity(expr, 3, 2)

    const vec: SchemeVector = this.evalVector('vector-copy', expr, env, 1)
    const [start, end]: [number, number] = this.evalRange('vector-copy', expr, env, 2, vec.items.length)

    return new SchemeVector(vec.items.slice(start, end))
  }

  // (vector-copy! to at from [start [end]])
  private vectorCopyTo(expr: any[], env: any[]): void {
    this.inter.assertArity(expr, 5, 2)

    const to: SchemeVector = this.evalVector('vector-copy!', expr, env, 1)
    const atValue: any = this.inter.evalExpr(expr[2], env)
    const from: SchemeVector = this.evalVector('vector-copy!', expr, env, 3)
    const [start, end]: [number, number] = this.evalRange('vector-copy!', expr, env, 4, from.items.length)
    const at: number = this.requireBoundaryIndex('vector-copy!', atValue, to.items.length)

    if (at + end - start > to.items.length) throw `Error in 'vector-copy!': Index out of range: ${at} ${end - start}`

    // Copy through a temporary array so `to` and `from` may overlap or be the same vector.
    const copied: any[] = from.items.slice(start, end)

    for (let i: number = 0; i < copied.length; ++i) to.items[at + i] = copied[i]
  }

  // (vector-append vector ...)
  private vectorAppend(expr: any[], env: any[]): SchemeVector {
    const vectors: SchemeVector[] = this.inter
      .mapExprList(expr.slice(1), env)
      .map((value: any): SchemeVector => this.requireVector('vector-append', value))
    const items: any[] = []

    for (const vec of vectors) for (const item of vec.items) items.push(item)

    return new SchemeVector(items)
  }

  // (vector-fill! vector fill [start [end]])
  private vectorFill(expr: any[], env: any[]): void {
    this.inter.assertArity(expr, 4, 2)

    const vec: SchemeVector = this.evalVector('vector-fill!', expr, env, 1)
    const fill: any = this.inter.evalExpr(expr[2], env)
    const [start, end]: [number, number] = this.evalRange('vector-fill!', expr, env, 3, vec.items.length)

    for (let i: number = start; i < end; ++i) vec.items[i] = fill
  }

  // Evaluates the procedure and vectors of 'vector-map' / 'vector-for-each'.
  private evalVectorProcedureArguments(
    form: string,
    expr: any[],
    env: any[]
  ): { proc: any; vectors: SchemeVector[]; length: number } {
    if (expr.length < 3) {
      const given: number = expr.length - 1
      const givenText: string = given === 1 ? '1 argument' : `${given} arguments`
      throw `Error: '${form}' requires at least 2 arguments. Given: ${givenText}`
    }

    const proc: any = expr[1]
    const vectors: SchemeVector[] = this.inter
      .mapExprList(expr.slice(2), env)
      .map((value: any): SchemeVector => this.requireVector(form, value))
    const length: number = vectors[0].items.length

    if (vectors.some((vec: SchemeVector): boolean => vec.items.length !== length))
      throw `Error: '${form}' requires vectors of equal length.`

    return { proc, vectors, length }
  }

  private applyToVectorElements(proc: any, vectors: SchemeVector[], index: number, env: any[]): any {
    const args: any[] = vectors.map((vec: SchemeVector): any => this.inter.literalExpr(vec.items[index]))

    return this.inter.evalExpr([proc, ...args], env)
  }

  // (vector-map proc vector1 vector2 ...)
  private vectorMap(expr: any[], env: any[]): SchemeVector {
    const { proc, vectors, length } = this.evalVectorProcedureArguments('vector-map', expr, env)
    const items: any[] = []

    for (let i: number = 0; i < length; ++i) items.push(this.applyToVectorElements(proc, vectors, i, env))

    return new SchemeVector(items)
  }

  // (vector-for-each proc vector1 vector2 ...)
  private vectorForEach(expr: any[], env: any[]): void {
    const { proc, vectors, length } = this.evalVectorProcedureArguments('vector-for-each', expr, env)

    for (let i: number = 0; i < length; ++i) this.applyToVectorElements(proc, vectors, i, env)
  }
}
