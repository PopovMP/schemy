class StringLib implements ILib {
  private readonly inter: Interpreter
  private readonly methods: Record<string, (expr: any[], env: any[]) => any> = {
    string: this.string,
    'make-string': this.makeString,
    'string-append': this.stringAppend,
    'string-length': this.stringLength,
    'string->number': this.stringToNumber,
    'number->string': this.numberToString,
    'string->uppercase': this.stringToUppercase,
    'string-upcase': this.stringToUppercase,
    'string->downcase': this.stringToDowncase,
    'string-downcase': this.stringToDowncase,
    substring: this.substring,
    'string-ref': this.stringRef,
    'string->list': this.stringToList,
    'list->string': this.listToString,
    'string=?': this.stringEqual,
    'string<?': this.stringLower,
    'string>?': this.stringGreater,
    'string<=?': this.stringLowerOrEqual,
    'string>=?': this.stringGreaterOrEqual,
    'string-copy': this.stringCopy,
    'string-ci=?': this.stringEqualCaseInsensitive,
    'string-ci<?': this.stringCaseInsensitiveLower,
    'string-ci>?': this.stringCaseInsensitiveGreater,
    'string-ci<=?': this.stringCaseInsensitiveLowerOrEqual,
    'string-ci>=?': this.stringCaseInsensitiveGreaterOrEqual,
    'string-split': this.stringSplit,
    'string-join': this.stringJoin,
    'string-trim': this.stringTrim,
    'starts-with?': this.startsWith,
    'ends-with?': this.endsWith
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

  private requireString(form: string, value: any): string {
    if (typeof value !== 'string')
      throw `Error: '${form}' requires string. Given: ${typeName(value)} ${Printer.display(value)}`

    return value
  }

  private requireChar(form: string, value: any): SchemeChar {
    if (!isChar(value)) throw `Error: '${form}' requires char. Given: ${typeName(value)} ${Printer.display(value)}`

    return value
  }

  private requireInteger(form: string, value: any): number {
    if (typeof value !== 'number' || !Number.isInteger(value))
      throw `Error: '${form}' requires integer. Given: ${typeName(value)} ${Printer.display(value)}`

    return value
  }

  private charIndex(form: string, value: any, length: number): number {
    const index: number = this.requireInteger(form, value)

    if (index < 0 || index > length) throw `Error in '${form}': Index out of range: ${index}`

    return index
  }

  private compareCodePoints(str1: string, str2: string): number {
    const chars1: string[] = Array.from(str1)
    const chars2: string[] = Array.from(str2)
    const length: number = Math.min(chars1.length, chars2.length)

    for (let i: number = 0; i < length; ++i) {
      const cp1: number = chars1[i].codePointAt(0) as number
      const cp2: number = chars2[i].codePointAt(0) as number

      if (cp1 !== cp2) return cp1 < cp2 ? -1 : 1
    }

    return chars1.length === chars2.length ? 0 : chars1.length < chars2.length ? -1 : 1
  }

  // (string char ...)
  private string(expr: any[], env: any[]): string {
    const args: any[] = this.inter.mapExprList(expr.slice(1), env)
    const chars: string[] = []

    for (const arg of args) chars.push(this.requireChar('string', arg).value)

    return chars.join('')
  }

  // (make-string k [char])
  private makeString(expr: any[], env: any[]): string {
    const [size, fill]: [number, SchemeChar] = <[number, SchemeChar]>(
      this.inter.evalArgs(['number', ['char', new SchemeChar(0x20)]], expr, env)
    )

    if (!Number.isInteger(size) || size < 0)
      throw `Error: 'make-string' requires a non-negative integer size. Given: ${size}`

    return fill.value.repeat(size)
  }

  // (string-append expr*)
  private stringAppend(expr: any[], env: any[]): string {
    const args: any[] = this.inter.mapExprList(expr.slice(1), env)
    let result: string = ''

    for (const arg of args) result += this.requireString('string-append', arg)

    return result
  }

  // (string-length str)
  private stringLength(expr: any[], env: any[]): number {
    const [str]: [string] = <[string]>this.inter.evalArgs(['string'], expr, env)

    return Array.from(str).length
  }

  // (string->number str [radix])
  private stringToNumber(expr: any[], env: any[]): number | boolean {
    const [str, radix]: [string, number] = <[string, number]>this.inter.evalArgs(['string', ['number', 10]], expr, env)

    if (![2, 8, 10, 16].includes(radix)) throw `Error: 'string->number' requires radix 2, 8, 10, or 16. Given: ${radix}`

    return this.parseNumberString(str, radix)
  }

  private parseNumberString(text: string, radix: number): number | boolean {
    let tx: string = text
    let base: number = radix

    const prefixMatch: RegExpExecArray | null = /^#([bBoOdDxX])/.exec(tx)

    if (prefixMatch) {
      const prefix: string = prefixMatch[1].toLowerCase()
      base = prefix === 'b' ? 2 : prefix === 'o' ? 8 : prefix === 'd' ? 10 : 16
      tx = tx.slice(2)
    }

    if (base === 10 && /^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/.test(tx)) return Number(tx)

    const integerMatch: RegExpExecArray | null = /^([+-]?)([0-9a-fA-F]+)$/.exec(tx)

    if (!integerMatch) return false

    const sign: string = integerMatch[1]
    const digits: string = integerMatch[2]
    const validDigits: RegExp =
      base === 16 ? /^[0-9a-fA-F]+$/ : base === 2 ? /^[01]+$/ : base === 8 ? /^[0-7]+$/ : /^\d+$/

    if (!validDigits.test(digits)) return false

    const value: number = parseInt(digits, base)
    return sign === '-' ? -value : value
  }

  // (number->string number [radix])
  private numberToString(expr: any[], env: any[]): string {
    const [num, radix]: [number, number] = <[number, number]>this.inter.evalArgs(['number', ['number', 10]], expr, env)

    if (![2, 8, 10, 16].includes(radix)) throw `Error: 'number->string' requires radix 2, 8, 10, or 16. Given: ${radix}`

    if (radix !== 10 && !Number.isInteger(num))
      throw `Error: 'number->string' requires an integer for radix ${radix}. Given: ${num}`

    return num.toString(radix)
  }

  // (string->uppercase expr) / (string-upcase expr)
  private stringToUppercase(expr: any[], env: any[]): string {
    const [str]: [string] = <[string]>this.inter.evalArgs(['string'], expr, env)

    return str.toUpperCase()
  }

  // (string->downcase expr) / (string-downcase expr)
  private stringToDowncase(expr: any[], env: any[]): string {
    const [str]: [string] = <[string]>this.inter.evalArgs(['string'], expr, env)

    return str.toLowerCase()
  }

  // (substring str start end)
  private substring(expr: any[], env: any[]): string {
    const [str, start, end]: [string, number, number] = <[string, number, number]>(
      this.inter.evalArgs(['string', 'number', 'number'], expr, env)
    )

    const chars: string[] = Array.from(str)

    if (!Number.isInteger(start) || !Number.isInteger(end) || start < 0 || end < start || end > chars.length)
      throw `Error in 'substring': Index out of range: ${start} ${end}`

    return chars.slice(start, end).join('')
  }

  // (string-ref str k)
  private stringRef(expr: any[], env: any[]): SchemeChar {
    const [str, k]: [string, number] = <[string, number]>this.inter.evalArgs(['string', 'number'], expr, env)
    const chars: string[] = Array.from(str)

    if (!Number.isInteger(k) || k < 0 || k >= chars.length) throw `Error in 'string-ref': Index out of range: ${k}`

    return new SchemeChar(chars[k].codePointAt(0) as number)
  }

  // (string->list str [start [end]])
  private stringToList(expr: any[], env: any[]): SchemeChar[] {
    if (expr.length < 2 || expr.length > 4) {
      const given: number = expr.length - 1
      const givenText: string = given === 1 ? '1 argument' : `${given} arguments`
      throw `Error: 'string->list' requires from 1 argument to 3 arguments. Given: ${givenText}`
    }

    const str: string = this.requireString('string->list', this.inter.evalExpr(expr[1], env))
    const chars: string[] = Array.from(str)
    const start: number =
      expr.length > 2 ? this.charIndex('string->list', this.inter.evalExpr(expr[2], env), chars.length) : 0
    const end: number =
      expr.length > 3 ? this.charIndex('string->list', this.inter.evalExpr(expr[3], env), chars.length) : chars.length

    if (end < start) throw `Error in 'string->list': Index out of range: ${start} ${end}`

    return chars.slice(start, end).map((ch: string): SchemeChar => new SchemeChar(ch.codePointAt(0) as number))
  }

  // (list->string lst)
  private listToString(expr: any[], env: any[]): string {
    const [list]: [any[]] = <[any[]]>this.inter.evalArgs(['list'], expr, env)
    const parts: string[] = []

    for (const item of list) {
      const char: SchemeChar = this.requireChar('list->string', item)
      parts.push(char.value)
    }

    return parts.join('')
  }

  private requireStrings(form: string, expr: any[], env: any[], minimum: number): string[] {
    if (expr.length - 1 < minimum) {
      const given: number = expr.length - 1
      const givenText: string = given === 1 ? '1 argument' : `${given} arguments`
      throw `Error: '${form}' requires at least ${minimum} arguments. Given: ${givenText}`
    }

    return this.inter.mapExprList(expr.slice(1), env).map((value: any): string => this.requireString(form, value))
  }

  private compareStrings(form: string, expr: any[], env: any[], test: (comparison: number) => boolean): boolean {
    const strings: string[] = this.requireStrings(form, expr, env, 2)

    for (let i: number = 0; i < strings.length - 1; ++i)
      if (!test(this.compareCodePoints(strings[i], strings[i + 1]))) return false

    return true
  }

  // (string=? str1 str2 ...)
  private stringEqual(expr: any[], env: any[]): boolean {
    return this.compareStrings('string=?', expr, env, (c: number): boolean => c === 0)
  }

  // (string<? str1 str2 ...)
  private stringLower(expr: any[], env: any[]): boolean {
    return this.compareStrings('string<?', expr, env, (c: number): boolean => c < 0)
  }

  // (string>? str1 str2 ...)
  private stringGreater(expr: any[], env: any[]): boolean {
    return this.compareStrings('string>?', expr, env, (c: number): boolean => c > 0)
  }

  // (string<=? str1 str2 ...)
  private stringLowerOrEqual(expr: any[], env: any[]): boolean {
    return this.compareStrings('string<=?', expr, env, (c: number): boolean => c <= 0)
  }

  // (string>=? str1 str2 ...)
  private stringGreaterOrEqual(expr: any[], env: any[]): boolean {
    return this.compareStrings('string>=?', expr, env, (c: number): boolean => c >= 0)
  }

  // (string-copy str [start [end]])
  private stringCopy(expr: any[], env: any[]): string {
    if (expr.length < 2 || expr.length > 4) {
      const given: number = expr.length - 1
      const givenText: string = given === 1 ? '1 argument' : `${given} arguments`
      throw `Error: 'string-copy' requires from 1 argument to 3 arguments. Given: ${givenText}`
    }

    const str: string = this.requireString('string-copy', this.inter.evalExpr(expr[1], env))
    const chars: string[] = Array.from(str)
    const start: number =
      expr.length > 2 ? this.charIndex('string-copy', this.inter.evalExpr(expr[2], env), chars.length) : 0
    const end: number =
      expr.length > 3 ? this.charIndex('string-copy', this.inter.evalExpr(expr[3], env), chars.length) : chars.length

    if (end < start) throw `Error in 'string-copy': Index out of range: ${start} ${end}`

    return chars.slice(start, end).join('')
  }

  private compareStringsCaseInsensitive(
    form: string,
    expr: any[],
    env: any[],
    test: (comparison: number) => boolean
  ): boolean {
    const strings: string[] = this.requireStrings(form, expr, env, 2).map((str: string): string => str.toLowerCase())

    for (let i: number = 0; i < strings.length - 1; ++i)
      if (!test(this.compareCodePoints(strings[i], strings[i + 1]))) return false

    return true
  }

  // (string-ci=? str1 str2 ...)
  private stringEqualCaseInsensitive(expr: any[], env: any[]): boolean {
    return this.compareStringsCaseInsensitive('string-ci=?', expr, env, (c: number): boolean => c === 0)
  }

  // (string-ci<? str1 str2 ...)
  private stringCaseInsensitiveLower(expr: any[], env: any[]): boolean {
    return this.compareStringsCaseInsensitive('string-ci<?', expr, env, (c: number): boolean => c < 0)
  }

  // (string-ci>? str1 str2 ...)
  private stringCaseInsensitiveGreater(expr: any[], env: any[]): boolean {
    return this.compareStringsCaseInsensitive('string-ci>?', expr, env, (c: number): boolean => c > 0)
  }

  // (string-ci<=? str1 str2 ...)
  private stringCaseInsensitiveLowerOrEqual(expr: any[], env: any[]): boolean {
    return this.compareStringsCaseInsensitive('string-ci<=?', expr, env, (c: number): boolean => c <= 0)
  }

  // (string-ci>=? str1 str2 ...)
  private stringCaseInsensitiveGreaterOrEqual(expr: any[], env: any[]): boolean {
    return this.compareStringsCaseInsensitive('string-ci>=?', expr, env, (c: number): boolean => c >= 0)
  }

  // (string-split str sep)
  private stringSplit(expr: any[], env: any[]): string[] {
    const [str, sep]: [string, string] = <[string, string]>this.inter.evalArgs(['string', 'string'], expr, env)

    return sep === '' ? Array.from(str) : str.split(sep)
  }

  // (string-join lst sep)
  private stringJoin(expr: any[], env: any[]): string {
    const [list, sep]: [any[], string] = <[any[], string]>this.inter.evalArgs(['list', 'string'], expr, env)
    const parts: string[] = []

    for (const item of list) parts.push(this.requireString('string-join', item))

    return parts.join(sep)
  }

  // (string-trim str)
  private stringTrim(expr: any[], env: any[]): string {
    const [str]: [string] = <[string]>this.inter.evalArgs(['string'], expr, env)

    return str.trim()
  }

  // (starts-with? str prefix)
  private startsWith(expr: any[], env: any[]): boolean {
    const [str, prefix]: [string, string] = <[string, string]>this.inter.evalArgs(['string', 'string'], expr, env)

    return str.startsWith(prefix)
  }

  // (ends-with? str suffix)
  private endsWith(expr: any[], env: any[]): boolean {
    const [str, suffix]: [string, string] = <[string, string]>this.inter.evalArgs(['string', 'string'], expr, env)

    return str.endsWith(suffix)
  }
}
