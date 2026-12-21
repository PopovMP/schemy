// Environments are linked scope frames. Each frame owns its bindings, so
// leaving a scope needs no mutation: the frame simply becomes unreachable.
// Cells are shared tuples, which lets `set!` update a binding seen by closures.
type Cell = [key: SchemeSymbol, value: SchemeValue]

interface Env {
  readonly parent: Env | null
  readonly scope: string
  readonly cells: Cell[]
}

const Env = {
  root(): Env {
    return { parent: null, scope: 'top-level', cells: [] }
  },

  extend(scope: string, parent: Env): Env {
    return { parent, scope, cells: [] }
  },

  add(symbol: SchemeSymbol, value: SchemeValue, env: Env): void {
    if (value === undefined) throw `Error: Cannot set unspecified value to identifier: ${symbol.name}.`

    for (const cell of env.cells) if (cell[0] === symbol) throw `Error: Identifier already defined: ${symbol.name}`

    env.cells.push([symbol, value])
  },

  set(symbol: SchemeSymbol, value: SchemeValue, env: Env): void {
    if (value === undefined) throw `Error: Cannot set unspecified value to identifier: ${symbol.name}.`

    for (let frame: Env | null = env; frame !== null; frame = frame.parent) {
      for (let i: number = frame.cells.length - 1; i > -1; --i) {
        if (frame.cells[i][0] === symbol) {
          frame.cells[i][1] = value
          return
        }
      }
    }

    throw `Error: Identifier is not defined: ${symbol.name}`
  },

  lookup(symbol: SchemeSymbol, env: Env, libs: ILib[]): SchemeValue {
    for (let frame: Env | null = env; frame !== null; frame = frame.parent) {
      for (let i: number = frame.cells.length - 1; i > -1; --i) {
        if (symbol === frame.cells[i][0]) {
          const val: SchemeValue = frame.cells[i][1]

          if (val === null) throw `Error: Unspecified value of identifier: ${symbol.name}`

          return val
        }
      }
    }

    for (const lib of libs) if (lib.builtinHash[symbol.name]) return BuiltinProc.intern(symbol.name)

    throw `Error: Unbound identifier: ${symbol.name}`
  },

  hasLocal(symbol: SchemeSymbol, env: Env): boolean {
    for (let frame: Env | null = env; frame !== null; frame = frame.parent)
      for (let i: number = frame.cells.length - 1; i > -1; --i) if (symbol === frame.cells[i][0]) return true

    return false
  }
}
