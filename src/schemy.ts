class Schemy {
  constructor() {}

  public evaluate(codeText: string, optionsParam?: Options, callback?: (...args: any[]) => any) {
    const options: Options = optionsParam ? Options.parse(optionsParam) : new Options()
    const parser: Parser = new Parser()
    const interpreter: Interpreter = new Interpreter()

    try {
      const ilCode: any[] = parser.parse(codeText)

      return interpreter.evalCodeTree(ilCode, options, callback)
    } catch (e: any) {
      if (typeof callback === 'function') callback(e.toString())
      else return e.toString()
    }
  }
}

if (typeof module === 'object') module.exports.Schemy = Schemy
