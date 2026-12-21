// Scope frames are separated by a sentinel cell so `define` stops its duplicate
// check at the frame boundary while `lookup` still searches the whole chain.
const SCOPE_TAG: unique symbol = Symbol('scope')

type ScopeKey = SchemeSymbol | typeof SCOPE_TAG
type Cell = [key: ScopeKey, value: SchemeValue]
type Env = Cell[]

// Operations on environment chains. `Env` is also the type of the chain itself.
const Env = {
  SCOPE_TAG: SCOPE_TAG as typeof SCOPE_TAG,

  add(symbol: SchemeSymbol, value: SchemeValue, env: Env): void {
    if (value === undefined) throw `Error: Cannot set unspecified value to identifier: ${symbol.name}.`

    for (let i: number = env.length - 1; i > -1; --i) {
      const cellKey: ScopeKey = env[i][0]

      if (cellKey === SCOPE_TAG) break

      if (cellKey === symbol) throw `Error: Identifier already defined: ${symbol.name}`
    }

    env.push([symbol, value])
  },

  set(symbol: SchemeSymbol, value: SchemeValue, env: Env): void {
    if (value === undefined) throw `Error: Cannot set unspecified value to identifier: ${symbol.name}.`

    for (let i: number = env.length - 1; i > -1; --i) {
      if (env[i][0] === symbol) {
        env[i][1] = value
        return
      }
    }

    throw `Error: Identifier is not defined: ${symbol.name}`
  },

  lookup(symbol: SchemeSymbol, env: Env, libs: ILib[]): SchemeValue {
    for (let i: number = env.length - 1; i > -1; --i) {
      if (symbol === env[i][0]) {
        const val: SchemeValue = env[i][1]

        if (val === null) throw `Error: Unspecified value of identifier: ${symbol.name}`

        return val
      }
    }

    for (const lib of libs) if (lib.builtinHash[symbol.name]) return BuiltinProc.intern(symbol.name)

    throw `Error: Unbound identifier: ${symbol.name}`
  },

  hasLocal(symbol: SchemeSymbol, env: Env): boolean {
    for (let i: number = env.length - 1; i > -1; --i) if (symbol === env[i][0]) return true

    return false
  },

  // Pops cells up to and including the given scope tag.
  clear(tag: ScopeKey, env: Env): void {
    while (env.length > 0) {
      const cell: Cell = env.pop() as Cell
      if (cell[0] === tag) return
    }

    throw 'Error: Scope frame not found while clearing the environment.'
  }
}
