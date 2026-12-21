class StringToken {
  public readonly value: string

  constructor(value: string) {
    this.value = value
  }
}

class Parser {
  private isOpenParen = (ch: string): boolean => ['(', '[', '{'].includes(ch)
  private isOpenVector = (ch: string): boolean => ch === '#('
  private isOpenBracket = (ch: string): boolean => this.isOpenParen(ch) || this.isOpenVector(ch)
  private isCloseParen = (ch: string): boolean => [')', ']', '}'].includes(ch)
  private isDelimiter = (ch: string): boolean => ['(', ')', '[', ']', '{', '}', "'", '`', ',', '"'].includes(ch)
  private isWhiteSpace = (ch: string): boolean => [' ', '\t', '\r', '\n'].includes(ch)
  private isLineComment = (ch: string): boolean => ch === ';'
  private isTokenTerminator = (ch: string): boolean =>
    this.isWhiteSpace(ch) || this.isDelimiter(ch) || this.isLineComment(ch)
  private isTextNumber = (tx: string): boolean => /^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/.test(tx)

  private parseNumberLexeme = (tx: string): number | null => {
    if (this.isTextNumber(tx)) return Number(tx)

    const radixMatch: RegExpExecArray | null = /^#([xXbBoO])([+-]?)([0-9a-fA-F]+)$/.exec(tx)
    if (!radixMatch) return null

    const prefix: string = radixMatch[1].toLowerCase()
    const sign: string = radixMatch[2]
    const digits: string = radixMatch[3]
    const radix: number = prefix === 'x' ? 16 : prefix === 'b' ? 2 : 8
    const validDigits: RegExp = radix === 16 ? /^[0-9a-fA-F]+$/ : radix === 2 ? /^[01]+$/ : /^[0-7]+$/

    if (!validDigits.test(digits)) return null

    return parseInt(sign + digits, radix)
  }

  private isStringToken(token: any): token is StringToken {
    return token instanceof StringToken
  }

  private isPunctuationToken(token: any): token is string {
    return typeof token === 'string'
  }

  public parse(codeText: string): any[] {
    const abbrevList: [string, string][] = [
      ["'", 'quote'],
      ['`', 'quasiquote'],
      [',@', 'unquote-splicing'],
      [',', 'unquote']
    ]

    const codeList: any[] = this.tokenize(codeText)

    this.checkMatchingParens(codeList)

    const abbrevResolved: any[] = this.expandAbbreviations(codeList, abbrevList)

    return this.nest(abbrevResolved)
  }

  private expandAbbreviations(codeList: any[], abbrevList: [string, string][]): any[] {
    const abbreviations: Map<string, string> = new Map(abbrevList)

    // Expands one datum starting at index and returns its flat token sequence.
    const expandDatum = (index: number): [any[], number] => {
      const token: any = codeList[index]
      const fullForm: string | undefined = this.isPunctuationToken(token) ? abbreviations.get(token) : undefined

      if (fullForm !== undefined) {
        const [inner, nextIndex]: [any[], number] = expandDatum(index + 1)
        return [['(', SchemeSymbol.intern(fullForm), ...inner, ')'], nextIndex]
      }

      if (this.isPunctuationToken(token) && this.isOpenBracket(token)) {
        const output: any[] = [token]
        let i: number = index + 1

        while (i < codeList.length) {
          const nextToken: any = codeList[i]

          if (this.isPunctuationToken(nextToken) && this.isCloseParen(nextToken)) {
            output.push(nextToken)
            return [output, i + 1]
          }

          const [expanded, nextIndex]: [any[], number] = expandDatum(i)
          output.push(...expanded)
          i = nextIndex
        }

        return [output, i]
      }

      return [[token], index + 1]
    }

    const result: any[] = []
    let i: number = 0

    while (i < codeList.length) {
      const [expanded, nextIndex]: [any[], number] = expandDatum(i)
      result.push(...expanded)
      i = nextIndex
    }

    return result
  }

  private readString(code: string, start: number): [string, number] {
    const chars: string[] = []
    let closed = false
    let j = start + 1

    while (j < code.length) {
      const c: string = code[j]

      if (c === '"') {
        closed = true
        ++j
        break
      }

      if (c === '\\') {
        const escaped: string | undefined = code[j + 1]
        if (escaped === undefined) break

        switch (escaped) {
          case 'a':
            chars.push('\x07')
            j += 2
            break
          case 'b':
            chars.push('\b')
            j += 2
            break
          case 't':
            chars.push('\t')
            j += 2
            break
          case 'n':
            chars.push('\n')
            j += 2
            break
          case 'r':
            chars.push('\r')
            j += 2
            break
          case '"':
            chars.push('"')
            j += 2
            break
          case '\\':
            chars.push('\\')
            j += 2
            break
          case '|':
            chars.push('|')
            j += 2
            break
          case 'x': {
            let k: number = j + 2
            let hex: string = ''

            while (k < code.length && /[0-9a-fA-F]/.test(code[k])) {
              hex += code[k]
              ++k
            }

            if (hex.length === 0 || code[k] !== ';') throw 'Invalid hex string escape!'

            chars.push(new SchemeChar(parseInt(hex, 16)).value)
            j = k + 1
            break
          }
          default:
            throw `Unknown string escape sequence: \\${escaped}`
        }

        continue
      }

      chars.push(c)
      ++j
    }

    if (!closed) throw 'Unterminated string!'

    return [chars.join(''), j]
  }

  private readCharLiteral(code: string, start: number): [SchemeChar, number] {
    const j: number = start + 2

    if (j >= code.length) throw 'Unterminated character literal!'

    const firstCodePoint: number = code.codePointAt(j) as number
    const firstChar: string = String.fromCodePoint(firstCodePoint)

    if (this.isWhiteSpace(firstChar)) throw 'Invalid character literal!'

    if (this.isTokenTerminator(firstChar)) return [new SchemeChar(firstCodePoint), j + firstChar.length]

    let k: number = j
    while (k < code.length && !this.isTokenTerminator(code[k])) ++k

    const lexeme: string = code.slice(j, k)
    const chars: string[] = Array.from(lexeme)

    if (chars.length === 1) return [new SchemeChar(chars[0].codePointAt(0) as number), k]

    const lower: string = lexeme.toLowerCase()

    if (Object.prototype.hasOwnProperty.call(CHAR_NAME_TO_CODE, lower))
      return [new SchemeChar(CHAR_NAME_TO_CODE[lower]), k]

    if ((lexeme[0] === 'x' || lexeme[0] === 'X') && /^[0-9a-fA-F]+$/.test(lexeme.slice(1)))
      return [new SchemeChar(parseInt(lexeme.slice(1), 16)), k]

    throw `Unknown character name: #\\${lexeme}`
  }

  private readPipeSymbol(code: string, start: number): [SchemeSymbol, number] {
    const chars: string[] = []
    let closed = false
    let j: number = start + 1

    while (j < code.length) {
      const c: string = code[j]

      if (c === '|') {
        closed = true
        ++j
        break
      }

      if (c === '\\') {
        const escaped: string | undefined = code[j + 1]
        if (escaped === undefined) break

        switch (escaped) {
          case 'a':
            chars.push('\x07')
            j += 2
            break
          case 'b':
            chars.push('\b')
            j += 2
            break
          case 't':
            chars.push('\t')
            j += 2
            break
          case 'n':
            chars.push('\n')
            j += 2
            break
          case 'r':
            chars.push('\r')
            j += 2
            break
          case '|':
            chars.push('|')
            j += 2
            break
          case '\\':
            chars.push('\\')
            j += 2
            break
          case 'x': {
            let k: number = j + 2
            let hex: string = ''

            while (k < code.length && /[0-9a-fA-F]/.test(code[k])) {
              hex += code[k]
              ++k
            }

            if (hex.length === 0 || code[k] !== ';') throw 'Invalid hex symbol escape!'

            chars.push(new SchemeChar(parseInt(hex, 16)).value)
            j = k + 1
            break
          }
          default:
            throw `Unknown symbol escape sequence: \\${escaped}`
        }

        continue
      }

      chars.push(c)
      ++j
    }

    if (!closed) throw 'Unterminated symbol!'

    return [SchemeSymbol.intern(chars.join('')), j]
  }

  public tokenize(code: string): any[] {
    const output: any[] = []
    let lexeme = ''

    const flushLexeme = (): void => {
      if (lexeme === '') return

      const numberValue: number | null = this.parseNumberLexeme(lexeme)

      if (numberValue !== null) output.push(numberValue)
      else if (lexeme === '#t') output.push(true)
      else if (lexeme === '#f') output.push(false)
      else if (lexeme === 'λ') output.push(SchemeSymbol.intern('lambda'))
      else output.push(SchemeSymbol.intern(lexeme))

      lexeme = ''
    }

    let i = 0
    while (i < code.length) {
      const ch: string = code[i]

      // Strings are tokenized as a dedicated token so punctuation inside them is safe.
      if (ch === '"') {
        flushLexeme()
        const [value, nextIndex]: [string, number] = this.readString(code, i)
        output.push(new StringToken(value))
        i = nextIndex
        continue
      }

      // Character literals: #\a, #\space, #\x41 ...
      if (ch === '#' && code[i + 1] === '\\') {
        flushLexeme()
        const [charValue, nextIndex]: [SchemeChar, number] = this.readCharLiteral(code, i)
        output.push(charValue)
        i = nextIndex
        continue
      }

      // Escaped symbol: |...|
      if (ch === '|') {
        flushLexeme()
        const [symbolValue, nextIndex]: [SchemeSymbol, number] = this.readPipeSymbol(code, i)
        output.push(symbolValue)
        i = nextIndex
        continue
      }

      // Vector literal: #( ... )
      if (ch === '#' && code[i + 1] === '(' && lexeme === '') {
        output.push('#(')
        i += 2
        continue
      }

      // Eat line comment ; ...
      if (this.isLineComment(ch)) {
        flushLexeme()
        while (i < code.length && code[i] !== '\n') ++i
        continue
      }

      // Eat range comment #| ... |# (nested comments are supported).
      if (ch === '#' && code[i + 1] === '|') {
        flushLexeme()

        let depth = 1
        i += 2

        while (i < code.length && depth > 0) {
          if (code[i] === '#' && code[i + 1] === '|') {
            ++depth
            i += 2
            continue
          }

          if (code[i] === '|' && code[i + 1] === '#') {
            --depth
            i += 2
            continue
          }

          ++i
        }

        if (depth > 0) throw 'Unterminated range comment!'
        continue
      }

      if (this.isWhiteSpace(ch)) {
        flushLexeme()
        ++i
        continue
      }

      if (ch === ',' && code[i + 1] === '@') {
        flushLexeme()
        output.push(',@')
        i += 2
        continue
      }

      if (this.isDelimiter(ch)) {
        flushLexeme()
        output.push(ch)
        ++i
        continue
      }

      lexeme += ch
      ++i
    }

    flushLexeme()

    return output
  }

  public expandSymbolAbbreviation(input: any[], abbrevChar: string, fullForm: string): any[] {
    const output: any[] = []

    for (let i: number = 0; i < input.length; ++i) {
      const curr: any = input[i]
      const next: any = input[i + 1]

      if (curr === abbrevChar && !this.isOpenBracket(next) && next !== abbrevChar) {
        output.push('(', SchemeSymbol.intern(fullForm), next, ')')
        ++i
      } else {
        output.push(curr)
      }
    }

    return output
  }

  public expandListAbbreviation(input: any[], abbrevChar: string, fullForm: string): any[] {
    const output: any[] = []

    for (let i: number = 0, paren: number = 0, flag: boolean = false; i < input.length; i++) {
      const curr: any = input[i]
      const next: any = input[i + 1]

      if (!flag && curr === abbrevChar && this.isOpenBracket(next)) {
        output.push('(', SchemeSymbol.intern(fullForm))
        flag = true
        continue
      }

      output.push(curr)

      if (flag && this.isOpenBracket(curr)) ++paren

      if (flag && this.isCloseParen(curr)) --paren

      if (flag && paren === 0) {
        output.push(')')
        flag = false
      }
    }

    return output.length > input.length ? this.expandListAbbreviation(output, abbrevChar, fullForm) : output
  }

  public nest(input: any[]): any[] {
    const root: any[] = []
    const stack: any[][] = [root]

    for (const token of input) {
      if (this.isStringToken(token)) {
        stack[stack.length - 1].push(token.value)
        continue
      }

      if (this.isPunctuationToken(token) && this.isOpenBracket(token)) {
        const items: any[] = []
        stack[stack.length - 1].push(this.isOpenVector(token) ? new SchemeVector(items) : items)
        stack.push(items)
        continue
      }

      if (this.isPunctuationToken(token) && this.isCloseParen(token)) {
        stack.pop()
        continue
      }

      stack[stack.length - 1].push(token)
    }

    return root
  }

  public checkMatchingParens(codeList: any[]): void {
    const matchingClose: Record<string, string> = { '(': ')', '[': ']', '{': '}', '#(': ')' }
    const braceName: Record<string, string> = {
      '(': 'round',
      ')': 'round',
      '[': 'square',
      ']': 'square',
      '{': 'curly',
      '}': 'curly',
      '#(': 'vector'
    }
    const stack: string[] = []

    for (const token of codeList) {
      if (!this.isPunctuationToken(token)) continue

      if (this.isOpenBracket(token)) {
        stack.push(token)
        continue
      }

      if (!this.isCloseParen(token)) continue

      const open: string | undefined = stack.pop()

      if (open === undefined || matchingClose[open] !== token) throw `Non-matching ${braceName[token]} braces!`
    }

    if (stack.length > 0) throw `Non-matching ${braceName[stack[stack.length - 1]]} braces!`
  }
}

if (typeof module === 'object') module.exports.Parser = Parser
