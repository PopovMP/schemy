class Printer {
  private static escapeString(text: string): string {
    let result: string = '"'

    for (const ch of text) {
      const codePoint: number = ch.codePointAt(0) as number

      switch (ch) {
        case '"':
          result += '\\"'
          break
        case '\\':
          result += '\\\\'
          break
        case '\x07':
          result += '\\a'
          break
        case '\b':
          result += '\\b'
          break
        case '\t':
          result += '\\t'
          break
        case '\n':
          result += '\\n'
          break
        case '\r':
          result += '\\r'
          break
        default:
          result += codePoint < 0x20 || codePoint === 0x7f ? `\\x${codePoint.toString(16)};` : ch
      }
    }

    return result + '"'
  }

  private static escapeSymbol(name: string): string {
    if (isPlainSymbolName(name)) return name

    let result: string = '|'

    for (const ch of name) {
      const codePoint: number = ch.codePointAt(0) as number

      switch (ch) {
        case '|':
          result += '\\|'
          break
        case '\\':
          result += '\\\\'
          break
        case '\x07':
          result += '\\a'
          break
        case '\b':
          result += '\\b'
          break
        case '\t':
          result += '\\t'
          break
        case '\n':
          result += '\\n'
          break
        case '\r':
          result += '\\r'
          break
        default:
          result += codePoint < 0x20 || codePoint === 0x7f ? `\\x${codePoint.toString(16)};` : ch
      }
    }

    return result + '|'
  }

  private static writeChar(char: SchemeChar): string {
    const name: string | undefined = CHAR_CODE_TO_NAME[char.codePoint]

    if (name !== undefined) return `#\\${name}`
    if (char.codePoint < 0x20 || char.codePoint === 0x7f) return `#\\x${char.codePoint.toString(16)}`

    return `#\\${char.value}`
  }

  private static formatValue(input: any, displayMode: boolean): string {
    if (input === undefined) return 'undefined'
    if (input === null) return '#<unspecified>'

    if (typeof input === 'boolean') return input ? '#t' : '#f'
    if (typeof input === 'number') return String(input)
    if (typeof input === 'string') return displayMode ? input : Printer.escapeString(input)

    if (isChar(input)) return displayMode ? input.value : Printer.writeChar(input)
    if (isSymbol(input)) return Printer.escapeSymbol(input.name)
    if (isClosure(input)) return '#<procedure>'
    if (isBuiltinProc(input)) return `#<procedure:${input.name}>`
    if (isMultipleValues(input))
      return `#<values ${input.values.map((v: any): string => Printer.formatValue(v, false)).join(' ')}>`

    if (Array.isArray(input)) {
      const parts: string[] = input.map((item: any): string => Printer.formatValue(item, displayMode))
      return `(${parts.join(' ')})`
    }

    if (isVector(input)) {
      const parts: string[] = input.items.map((item: any): string => Printer.formatValue(item, displayMode))
      return `#(${parts.join(' ')})`
    }

    if (isLiteralExpr(input)) return Printer.formatValue(input.value, displayMode)

    return String(input)
  }

  public static write(input: any): string {
    return Printer.formatValue(input, false)
  }

  public static display(input: any): string {
    return Printer.formatValue(input, true)
  }

  public static stringify(input: any): string {
    return Printer.write(input)
  }
}

if (typeof module === 'object') module.exports.Printer = Printer
