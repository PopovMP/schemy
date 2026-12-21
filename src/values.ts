// Runtime values range from `SchemeValue` (any Scheme datum) to the narrower `Expr`
// (a parsed or constructed expression tree node).
type SchemeValue = any

type ArgType = 'any' | 'list' | 'vector' | 'string' | 'symbol' | 'char' | 'number' | 'boolean' | 'procedure' | 'scalar'

type Expr =
  SchemeSymbol | SchemeChar | SchemeVector | LiteralExpr | number | boolean | string | null | undefined | Expr[]

class SchemeSymbol {
  private static readonly pool: Map<string, SchemeSymbol> = new Map<string, SchemeSymbol>()

  public readonly name: string

  private constructor(name: string) {
    this.name = name
  }

  public static intern(name: string): SchemeSymbol {
    let symbol: SchemeSymbol | undefined = SchemeSymbol.pool.get(name)

    if (symbol === undefined) {
      symbol = new SchemeSymbol(name)
      SchemeSymbol.pool.set(name, symbol)
    }

    return symbol
  }

  public toString(): string {
    return this.name
  }
}

class SchemeChar {
  public readonly codePoint: number
  public readonly value: string

  constructor(codePoint: number) {
    if (
      !Number.isInteger(codePoint) ||
      codePoint < 0 ||
      codePoint > 0x10ffff ||
      (codePoint >= 0xd800 && codePoint <= 0xdfff)
    )
      throw `Error: Invalid character code point: ${codePoint}`

    this.codePoint = codePoint
    this.value = String.fromCodePoint(codePoint)
  }

  public static fromString(text: string): SchemeChar {
    if (text.length === 0) throw 'Error: Empty character literal.'

    return new SchemeChar(text.codePointAt(0) as number)
  }

  public toString(): string {
    return this.value
  }
}

class SchemeVector {
  public readonly items: SchemeValue[]

  constructor(items: SchemeValue[]) {
    this.items = items
  }
}

class Closure {
  public readonly params: SchemeSymbol | Expr[]
  public readonly body: Expr[]
  public readonly env: Env

  constructor(params: SchemeSymbol | Expr[], body: Expr[], env: Env) {
    this.params = params
    this.body = body
    this.env = env
  }
}

class BuiltinProc {
  private static readonly pool: Map<string, BuiltinProc> = new Map<string, BuiltinProc>()

  public readonly name: string

  private constructor(name: string) {
    this.name = name
  }

  public static intern(name: string): BuiltinProc {
    let proc: BuiltinProc | undefined = BuiltinProc.pool.get(name)

    if (proc === undefined) {
      proc = new BuiltinProc(name)
      BuiltinProc.pool.set(name, proc)
    }

    return proc
  }

  public toString(): string {
    return `#<procedure:${this.name}>`
  }
}

class MultipleValues {
  public readonly values: SchemeValue[]

  constructor(values: SchemeValue[]) {
    this.values = values
  }
}

class LiteralExpr {
  public readonly value: SchemeValue

  constructor(value: SchemeValue) {
    this.value = value
  }
}

const CHAR_NAME_TO_CODE: Record<string, number> = {
  alarm: 0x07,
  backspace: 0x08,
  delete: 0x7f,
  escape: 0x1b,
  newline: 0x0a,
  null: 0x00,
  nul: 0x00,
  return: 0x0d,
  space: 0x20,
  tab: 0x09
}

const CHAR_CODE_TO_NAME: Record<number, string> = {
  0x07: 'alarm',
  0x08: 'backspace',
  0x7f: 'delete',
  0x1b: 'escape',
  0x0a: 'newline',
  0x00: 'null',
  0x0d: 'return',
  0x20: 'space',
  0x09: 'tab'
}

function isSymbol(value: any): value is SchemeSymbol {
  return value instanceof SchemeSymbol
}

function isChar(value: any): value is SchemeChar {
  return value instanceof SchemeChar
}

function isVector(value: any): value is SchemeVector {
  return value instanceof SchemeVector
}

function isClosure(value: any): value is Closure {
  return value instanceof Closure
}

function isBuiltinProc(value: any): value is BuiltinProc {
  return value instanceof BuiltinProc
}

function isMultipleValues(value: any): value is MultipleValues {
  return value instanceof MultipleValues
}

function isLiteralExpr(value: any): value is LiteralExpr {
  return value instanceof LiteralExpr
}

function isSymbolNamed(value: any, name: string): boolean {
  return value instanceof SchemeSymbol && value.name === name
}

function typeName(value: SchemeValue): string {
  if (value === undefined) return 'undefined'
  if (value === null) return 'null'
  if (isSymbol(value)) return 'symbol'
  if (isChar(value)) return 'char'
  if (isVector(value)) return 'vector'
  if (isClosure(value) || isBuiltinProc(value)) return 'procedure'
  if (isMultipleValues(value)) return 'values'
  if (Array.isArray(value)) return 'list'
  return typeof value
}

// eq? / eqv? value semantics for the immutable scalar types, identity for lists.
function valueEq(obj1: any, obj2: any): boolean {
  if (obj1 === obj2) return true

  if (isSymbol(obj1) && isSymbol(obj2)) return obj1.name === obj2.name
  if (isChar(obj1) && isChar(obj2)) return obj1.codePoint === obj2.codePoint

  return Array.isArray(obj1) && obj1.length === 0 && Array.isArray(obj2) && obj2.length === 0
}

function valueEqv(obj1: any, obj2: any): boolean {
  return valueEq(obj1, obj2)
}

function itemsEqual(items1: any[], items2: any[]): boolean {
  if (items1.length !== items2.length) return false

  for (let i: number = 0; i < items1.length; ++i) if (!valueEqual(items1[i], items2[i])) return false

  return true
}

function valueEqual(obj1: any, obj2: any): boolean {
  if (valueEqv(obj1, obj2)) return true

  if (isVector(obj1) || isVector(obj2)) return isVector(obj1) && isVector(obj2) && itemsEqual(obj1.items, obj2.items)

  if (!Array.isArray(obj1) || !Array.isArray(obj2)) return false

  return itemsEqual(obj1, obj2)
}

function isPlainSymbolName(name: string): boolean {
  if (name.length === 0) return false
  if (name === 'λ') return false
  if (name.startsWith('#')) return false
  if (/^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/.test(name)) return false
  if (/[\s()[\]{}'`,";|\\]/.test(name)) return false

  return true
}

if (typeof module === 'object') {
  module.exports.SchemeSymbol = SchemeSymbol
  module.exports.SchemeChar = SchemeChar
  module.exports.SchemeVector = SchemeVector
  module.exports.Closure = Closure
  module.exports.BuiltinProc = BuiltinProc
  module.exports.MultipleValues = MultipleValues
  module.exports.LiteralExpr = LiteralExpr
  module.exports.isSymbol = isSymbol
  module.exports.isChar = isChar
  module.exports.isVector = isVector
  module.exports.typeName = typeName
  module.exports.valueEq = valueEq
  module.exports.valueEqv = valueEqv
  module.exports.valueEqual = valueEqual
}
