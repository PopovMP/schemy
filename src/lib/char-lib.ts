class CharLib implements ILib {
  private readonly inter: Interpreter
  private readonly methods: Record<string, (expr: any[], env: any[]) => any> = {
    'char=?': this.charEqual,
    'char<?': this.charLower,
    'char>?': this.charGreater,
    'char<=?': this.charLowerOrEqual,
    'char>=?': this.charGreaterOrEqual,
    'char-ci=?': this.charCaseInsensitiveEqual,
    'char-ci<?': this.charCaseInsensitiveLower,
    'char-ci>?': this.charCaseInsensitiveGreater,
    'char-ci<=?': this.charCaseInsensitiveLowerOrEqual,
    'char-ci>=?': this.charCaseInsensitiveGreaterOrEqual,
    'char->integer': this.charToInteger,
    'integer->char': this.integerToChar,
    'char->string': this.charToString,
    'char-upcase': this.charUpcase,
    'char-downcase': this.charDowncase,
    'char-alphabetic?': this.charAlphabetic,
    'char-numeric?': this.charNumeric,
    'char-whitespace?': this.charWhitespace,
    'char-upper-case?': this.charUpperCase,
    'char-lower-case?': this.charLowerCase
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

  private requireChar(form: string, value: any): SchemeChar {
    if (!isChar(value)) throw `Error: '${form}' requires char. Given: ${typeName(value)} ${Printer.display(value)}`

    return value
  }

  private compareChars(
    form: string,
    expr: any[],
    env: any[],
    foldCase: boolean,
    compare: (a: number, b: number) => boolean
  ): boolean {
    if (expr.length - 1 < 2) {
      const given: number = expr.length - 1
      const givenText: string = given === 1 ? '1 argument' : `${given} arguments`
      throw `Error: '${form}' requires at least 2 arguments. Given: ${givenText}`
    }

    const chars: SchemeChar[] = this.inter
      .mapExprList(expr.slice(1), env)
      .map((value: any): SchemeChar => this.requireChar(form, value))

    const codes: number[] = chars.map((char: SchemeChar): number => {
      if (!foldCase) return char.codePoint

      const folded: string = char.value.toLowerCase()
      return folded.codePointAt(0) as number
    })

    for (let i: number = 0; i < codes.length - 1; ++i) if (!compare(codes[i], codes[i + 1])) return false

    return true
  }

  // (char=? char1 char2 ...)
  private charEqual(expr: any[], env: any[]): boolean {
    return this.compareChars('char=?', expr, env, false, (a: number, b: number): boolean => a === b)
  }

  // (char<? char1 char2 ...)
  private charLower(expr: any[], env: any[]): boolean {
    return this.compareChars('char<?', expr, env, false, (a: number, b: number): boolean => a < b)
  }

  // (char>? char1 char2 ...)
  private charGreater(expr: any[], env: any[]): boolean {
    return this.compareChars('char>?', expr, env, false, (a: number, b: number): boolean => a > b)
  }

  // (char<=? char1 char2 ...)
  private charLowerOrEqual(expr: any[], env: any[]): boolean {
    return this.compareChars('char<=?', expr, env, false, (a: number, b: number): boolean => a <= b)
  }

  // (char>=? char1 char2 ...)
  private charGreaterOrEqual(expr: any[], env: any[]): boolean {
    return this.compareChars('char>=?', expr, env, false, (a: number, b: number): boolean => a >= b)
  }

  // (char-ci=? char1 char2 ...)
  private charCaseInsensitiveEqual(expr: any[], env: any[]): boolean {
    return this.compareChars('char-ci=?', expr, env, true, (a: number, b: number): boolean => a === b)
  }

  // (char-ci<? char1 char2 ...)
  private charCaseInsensitiveLower(expr: any[], env: any[]): boolean {
    return this.compareChars('char-ci<?', expr, env, true, (a: number, b: number): boolean => a < b)
  }

  // (char-ci>? char1 char2 ...)
  private charCaseInsensitiveGreater(expr: any[], env: any[]): boolean {
    return this.compareChars('char-ci>?', expr, env, true, (a: number, b: number): boolean => a > b)
  }

  // (char-ci<=? char1 char2 ...)
  private charCaseInsensitiveLowerOrEqual(expr: any[], env: any[]): boolean {
    return this.compareChars('char-ci<=?', expr, env, true, (a: number, b: number): boolean => a <= b)
  }

  // (char-ci>=? char1 char2 ...)
  private charCaseInsensitiveGreaterOrEqual(expr: any[], env: any[]): boolean {
    return this.compareChars('char-ci>=?', expr, env, true, (a: number, b: number): boolean => a >= b)
  }

  // (char->integer char)
  private charToInteger(expr: any[], env: any[]): number {
    const [char]: [SchemeChar] = <[SchemeChar]>this.inter.evalArgs(['char'], expr, env)

    return char.codePoint
  }

  // (integer->char n)
  private integerToChar(expr: any[], env: any[]): SchemeChar {
    const [codePoint]: [number] = <[number]>this.inter.evalArgs(['number'], expr, env)

    if (!Number.isInteger(codePoint)) throw `Error: 'integer->char' requires an integer. Given: ${codePoint}`

    return new SchemeChar(codePoint)
  }

  // (char->string char)
  private charToString(expr: any[], env: any[]): string {
    const [char]: [SchemeChar] = <[SchemeChar]>this.inter.evalArgs(['char'], expr, env)

    return char.value
  }

  private mapCharCase(form: string, expr: any[], env: any[], toUpper: boolean): SchemeChar {
    const [char]: [SchemeChar] = <[SchemeChar]>this.inter.evalArgs(['char'], expr, env)
    const mapped: string = toUpper ? char.value.toUpperCase() : char.value.toLowerCase()
    const chars: string[] = Array.from(mapped)

    if (chars.length !== 1) return char

    return new SchemeChar(chars[0].codePointAt(0) as number)
  }

  // (char-upcase char)
  private charUpcase(expr: any[], env: any[]): SchemeChar {
    return this.mapCharCase('char-upcase', expr, env, true)
  }

  // (char-downcase char)
  private charDowncase(expr: any[], env: any[]): SchemeChar {
    return this.mapCharCase('char-downcase', expr, env, false)
  }

  // (char-alphabetic? char)
  private charAlphabetic(expr: any[], env: any[]): boolean {
    const [char]: [SchemeChar] = <[SchemeChar]>this.inter.evalArgs(['char'], expr, env)

    return /^\p{L}$/u.test(char.value)
  }

  // (char-numeric? char)
  private charNumeric(expr: any[], env: any[]): boolean {
    const [char]: [SchemeChar] = <[SchemeChar]>this.inter.evalArgs(['char'], expr, env)

    return /^\p{Nd}$/u.test(char.value)
  }

  // (char-whitespace? char)
  private charWhitespace(expr: any[], env: any[]): boolean {
    const [char]: [SchemeChar] = <[SchemeChar]>this.inter.evalArgs(['char'], expr, env)

    return /^\s$/u.test(char.value)
  }

  // (char-upper-case? char)
  private charUpperCase(expr: any[], env: any[]): boolean {
    const [char]: [SchemeChar] = <[SchemeChar]>this.inter.evalArgs(['char'], expr, env)

    return /^\p{Lu}$/u.test(char.value)
  }

  // (char-lower-case? char)
  private charLowerCase(expr: any[], env: any[]): boolean {
    const [char]: [SchemeChar] = <[SchemeChar]>this.inter.evalArgs(['char'], expr, env)

    return /^\p{Ll}$/u.test(char.value)
  }
}
