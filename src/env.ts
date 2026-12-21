class Env {
  public static readonly SCOPE_TAG: object = { scopeTag: true }

  public static add(symbol: SchemeSymbol, value: any, modifier: string, env: any[]): void {
    if (value === undefined) throw `Error: Cannot set unspecified value to identifier: ${symbol.name}.`

    for (let i: number = env.length - 1; i > -1; --i) {
      const cellKey: any = env[i][0]

      if (cellKey === Env.SCOPE_TAG) break

      if (cellKey === symbol) throw `Error: Identifier already defined: ${symbol.name}`
    }

    env.push([symbol, value, modifier])
  }

  public static set(symbol: SchemeSymbol, value: any, modifier: string, env: any[]): void {
    if (value === undefined) throw `Error: Cannot set unspecified value to identifier: ${symbol.name}.`

    for (let i: number = env.length - 1; i > -1; --i) {
      if (env[i][0] === symbol) {
        env[i][1] = value
        env[i][2] = modifier
        return
      }
    }

    throw `Error: Identifier is not defined: ${symbol.name}`
  }

  public static lookup(symbol: SchemeSymbol, env: any[], libs: any[]): any {
    for (let i: number = env.length - 1; i > -1; --i) {
      if (symbol === env[i][0]) {
        const val: any = env[i][1]

        if (val === null) throw `Error: Unspecified value of identifier: ${symbol.name}`

        return val
      }
    }

    for (const lib of libs) if (lib.builtinHash[symbol.name]) return BuiltinProc.intern(symbol.name)

    throw `Error: Unbound identifier: ${symbol.name}`
  }

  public static has(symbol: SchemeSymbol, env: any[], libs: any[]): boolean {
    if (Env.hasLocal(symbol, env)) return true

    for (const lib of libs) if (lib.builtinHash[symbol.name]) return true

    return false
  }

  public static hasLocal(symbol: SchemeSymbol, env: any[]): boolean {
    for (let i: number = env.length - 1; i > -1; --i) if (symbol === env[i][0]) return true

    return false
  }

  public static clear(tag: any, env: any[]): void {
    let cell: any
    do cell = env.pop()
    while (cell[0] !== tag)
  }
}
