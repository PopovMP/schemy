class Schemy {
  public evaluate(codeText: string, optionsParam?: Options, callback?: (...args: any[]) => any) {
    const options: Options = optionsParam ? Options.parse(optionsParam) : new Options()
    const parser: Parser = new Parser()
    const interpreter: Interpreter = new Interpreter()

    try {
      const ilCode: Expr[] = parser.parse(codeText)

      return interpreter.evalCodeTree(ilCode, options, callback)
    } catch (e: any) {
      if (typeof callback === 'function') callback(String(e), true)
      else return String(e)
    }
  }
}

if (typeof module === 'object') module.exports.Schemy = Schemy
