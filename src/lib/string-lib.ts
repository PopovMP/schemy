class StringLib implements ILib {
  private readonly inter: Interpreter
  private readonly methods: Record<string, (expr: any[], env: any[]) => any> = {
    string: this.string,
    'string-append': this.stringAppend,
    'string-length': this.stringLength,
    'string->number': this.stringToNumber,
    'string->uppercase': this.stringToUppercase,
    'string->downcase': this.stringToDowncase,
    substring: this.substring,
    'string-ref': this.stringRef,
    'string->list': this.stringToList,
    'list->string': this.listToString,
    'string=?': this.stringEqual,
    'string<?': this.stringLower,
    'string>?': this.stringGreater,
    'string-ci=?': this.stringEqualCaseInsensitive,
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
    return this.methods[expr[0]].call(this, expr, env)
  }

  // (string expr)
  // The parser compiles string literals to (string <raw text>). A raw string
  // argument is therefore the literal content; anything else is evaluated.
  private string(expr: any[], env: any[]): string {
    if (expr.length !== 2) throw "Error: 'string' requires 1 argument. Given: " + (expr.length - 1)

    if (typeof expr[1] === 'string') return expr[1]

    const value: any = this.inter.evalExpr(expr[1], env)
    if (typeof value !== 'string')
      throw `Error: 'string' requires string. Given: ${typeof value} ${Printer.stringify(value)}`

    return value
  }

  // (string-append expr*)
  private stringAppend(expr: any[], env: any[]): string {
    return this.inter
      .mapExprList(expr.slice(1), env)
      .map(Printer.stringify)
      .reduce((acc: string, e: string) => acc + e, '')
  }

  // (string-length str)
  private stringLength(expr: any[], env: any): number {
    const [str]: [string] = <[string]>this.inter.evalArgs(['string'], expr, env)

    return str.length
  }

  // (string->number expr)
  private stringToNumber(expr: any[], env: any[]): number {
    const [str]: [string] = <[string]>this.inter.evalArgs(['string'], expr, env)

    return Number(str)
  }

  // (string->uppercase expr)
  private stringToUppercase(expr: any[], env: any[]): string {
    const [str]: [string] = <[string]>this.inter.evalArgs(['string'], expr, env)

    return str.toUpperCase()
  }

  // (string->downcase expr)
  private stringToDowncase(expr: any[], env: any[]): string {
    const [str]: [string] = <[string]>this.inter.evalArgs(['string'], expr, env)

    return str.toLowerCase()
  }

  // (substring str start end)
  private substring(expr: any[], env: any[]): string {
    const [str, start, end]: [string, number, number] = <[string, number, number]>(
      this.inter.evalArgs(['string', 'number', 'number'], expr, env)
    )

    if (!Number.isInteger(start) || !Number.isInteger(end) || start < 0 || end < start || end > str.length)
      throw `Error in 'substring': Index out of range: ${start} ${end}`

    return str.slice(start, end)
  }

  // (string-ref str k)
  private stringRef(expr: any[], env: any[]): string {
    const [str, k]: [string, number] = <[string, number]>this.inter.evalArgs(['string', 'number'], expr, env)

    if (!Number.isInteger(k) || k < 0 || k >= str.length) throw `Error in 'string-ref': Index out of range: ${k}`

    return str[k]
  }

  // (string->list str)
  private stringToList(expr: any[], env: any[]): string[] {
    const [str]: [string] = <[string]>this.inter.evalArgs(['string'], expr, env)

    return Array.from(str)
  }

  // (list->string lst)
  private listToString(expr: any[], env: any[]): string {
    const [list]: [any[]] = <[any[]]>this.inter.evalArgs(['list'], expr, env)
    const parts: string[] = []

    for (const item of list) {
      const str: string | null = this.itemToString(item)

      if (str === null) throw `Error: 'list->string' requires a list of strings. Given: ${Printer.stringify(list)}`

      parts.push(str)
    }

    return parts.join('')
  }

  // (string=? str1 str2)
  private stringEqual(expr: any[], env: any[]): boolean {
    const [str1, str2]: [string, string] = <[string, string]>this.inter.evalArgs(['string', 'string'], expr, env)

    return str1 === str2
  }

  // (string<? str1 str2)
  private stringLower(expr: any[], env: any[]): boolean {
    const [str1, str2]: [string, string] = <[string, string]>this.inter.evalArgs(['string', 'string'], expr, env)

    return str1 < str2
  }

  // (string>? str1 str2)
  private stringGreater(expr: any[], env: any[]): boolean {
    const [str1, str2]: [string, string] = <[string, string]>this.inter.evalArgs(['string', 'string'], expr, env)

    return str1 > str2
  }

  // (string-ci=? str1 str2)
  private stringEqualCaseInsensitive(expr: any[], env: any[]): boolean {
    const [str1, str2]: [string, string] = <[string, string]>this.inter.evalArgs(['string', 'string'], expr, env)

    return str1.toLowerCase() === str2.toLowerCase()
  }

  // (string-split str sep)
  private stringSplit(expr: any[], env: any[]): string[] {
    const [str, sep]: [string, string] = <[string, string]>this.inter.evalArgs(['string', 'string'], expr, env)

    return str.split(sep)
  }

  // (string-join lst sep)
  private stringJoin(expr: any[], env: any[]): string {
    const [list, sep]: [any[], string] = <[any[], string]>this.inter.evalArgs(['list', 'string'], expr, env)
    const parts: string[] = []

    for (const item of list) {
      const str: string | null = this.itemToString(item)

      if (str === null) throw `Error: 'string-join' requires a list of strings. Given: ${Printer.stringify(list)}`

      parts.push(str)
    }

    return parts.join(sep)
  }

  private itemToString(item: any): string | null {
    if (typeof item === 'string') return item

    if (Array.isArray(item) && item.length === 2 && item[0] === 'string' && typeof item[1] === 'string') return item[1]

    return null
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
