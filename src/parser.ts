class Parser {
  private isOpenParen = (ch: string): boolean => ['(', '[', '{'].includes(ch)
  private isCloseParen = (ch: string): boolean => [')', ']', '}'].includes(ch)
  private isDelimiter = (ch: string): boolean => ['(', ')', '[', ']', '{', '}', "'", '`', ','].includes(ch)
  private isWhiteSpace = (ch: string): boolean => [' ', '\t', '\r', '\n'].includes(ch)
  private isLineComment = (ch: string): boolean => ch === ';'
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

  // A string token is kept as an object so it cannot be confused with a
  // regular symbol named "string" or with brackets inside the string value.
  private isStringToken(token: any): token is { type: 'string'; value: string } {
    return token !== null && typeof token === 'object' && token.type === 'string'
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
      const fullForm: string | undefined = typeof token === 'string' ? abbreviations.get(token) : undefined

      if (fullForm !== undefined) {
        const [inner, nextIndex]: [any[], number] = expandDatum(index + 1)
        return [['(', fullForm, ...inner, ')'], nextIndex]
      }

      if (typeof token === 'string' && this.isOpenParen(token)) {
        const output: any[] = [token]
        let i: number = index + 1

        while (i < codeList.length) {
          const nextToken: any = codeList[i]

          if (typeof nextToken === 'string' && this.isCloseParen(nextToken)) {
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

  public tokenize(code: string): any[] {
    const output: any[] = []
    let lexeme = ''

    const flushLexeme = (): void => {
      if (lexeme === '') return

      const numberValue: number | null = this.parseNumberLexeme(lexeme)
      const value: string | number | boolean =
        numberValue !== null
          ? numberValue
          : lexeme === '#t'
            ? true
            : lexeme === '#f'
              ? false
              : lexeme === 'λ'
                ? 'lambda'
                : lexeme

      output.push(value)
      lexeme = ''
    }

    let i = 0
    while (i < code.length) {
      const ch: string = code[i]

      // Strings are tokenized as one object token.
      if (ch === '"') {
        flushLexeme()

        const chars: string[] = []
        let closed = false
        let j = i + 1

        while (j < code.length) {
          const c: string = code[j]

          if (c === '\\') {
            const escaped: string | undefined = code[j + 1]
            if (escaped === undefined) break

            switch (escaped) {
              case 'n':
                chars.push('\n')
                break
              case 't':
                chars.push('\t')
                break
              case 'r':
                chars.push('\r')
                break
              default:
                chars.push(escaped)
            }

            j += 2
            continue
          }

          if (c === '"') {
            // Doubled quotes are the escaped quote character.
            if (code[j + 1] === '"') {
              chars.push('"')
              j += 2
              continue
            }

            closed = true
            ++j
            break
          }

          chars.push(c)
          ++j
        }

        if (!closed) throw 'Unterminated string!'

        output.push({ type: 'string', value: chars.join('') })
        i = j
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
      const curr: string = input[i]
      const next: string = input[i + 1]

      if (curr === abbrevChar && !this.isOpenParen(next) && next !== abbrevChar) {
        output.push('(', fullForm, next, ')')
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
      const curr: string = input[i]
      const next: string = input[i + 1]

      if (!flag && curr === abbrevChar && this.isOpenParen(next)) {
        output.push('(', fullForm)
        flag = true
        continue
      }

      output.push(curr)

      if (flag && this.isOpenParen(curr)) ++paren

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
        stack[stack.length - 1].push(['string', token.value])
        continue
      }

      if (typeof token === 'string' && this.isOpenParen(token)) {
        const list: any[] = []
        stack[stack.length - 1].push(list)
        stack.push(list)
        continue
      }

      if (typeof token === 'string' && this.isCloseParen(token)) {
        stack.pop()
        continue
      }

      stack[stack.length - 1].push(token)
    }

    return root
  }

  public checkMatchingParens(codeList: any[]): void {
    const matchingClose: Record<string, string> = { '(': ')', '[': ']', '{': '}' }
    const braceName: Record<string, string> = {
      '(': 'round',
      ')': 'round',
      '[': 'square',
      ']': 'square',
      '{': 'curly',
      '}': 'curly'
    }
    const stack: string[] = []

    for (const token of codeList) {
      if (typeof token !== 'string') continue

      if (this.isOpenParen(token)) {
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
