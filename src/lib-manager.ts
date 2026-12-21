interface ILib {
  libEvalExpr(expr: Expr[], env: Env): SchemeValue

  builtinFunc: string[]
  builtinHash: Record<string, boolean>
}

class LibManager {
  public static getBuiltinLibs(libList: string[], inter: Interpreter): ILib[] {
    return libList.map((lib: string): ILib => LibManager.createLib(lib, inter))
  }

  public static createLib(libName: string, inter: Interpreter): ILib {
    switch (libName) {
      case 'core-lib':
        return new CoreLib(inter)
      case 'ext-lib':
        return new ExtLib(inter)
      case 'list-lib':
        return new ListLib(inter)
      case 'vector-lib':
        return new VectorLib(inter)
      case 'string-lib':
        return new StringLib(inter)
      case 'char-lib':
        return new CharLib(inter)
      case 'symbol-lib':
        return new SymbolLib(inter)
      default:
        throw `Error: Unknown lib: ${libName}`
    }
  }

  public static hasImport(codeTree: Expr[]): boolean {
    return codeTree.some((expr: Expr): boolean => LibManager.isImportForm(expr))
  }

  private static isImportForm(expr: Expr): expr is Expr[] {
    return Array.isArray(expr) && isSymbolNamed(expr[0], 'import')
  }

  // (import (lib-name url))
  private static importUrl(expr: Expr[]): string {
    if (expr.length !== 2 || !Array.isArray(expr[1]) || expr[1].length !== 2 || !isSymbol(expr[1][0]))
      throw `Error: Improper 'import' syntax. Given: ${Printer.write(expr)}`

    const urlNode: Expr = expr[1][1]
    const libUrl: any = isSymbol(urlNode) ? urlNode.name : urlNode

    if (typeof libUrl !== 'string' || libUrl.length === 0) throw 'Error: Empty library name'

    return libUrl
  }

  // Resolves `(import ...)` forms in order and calls `onReady` with the
  // combined code tree (imported code is inserted in place of the import).
  public static manageImports(
    codeTree: Expr[],
    onReady: (codeTree: Expr[]) => void,
    onError: (message: string) => void
  ): void {
    const resolved: Expr[] = []
    let index: number = 0

    const next = (): void => {
      try {
        while (index < codeTree.length) {
          const expr: Expr = codeTree[index++]

          if (!LibManager.isImportForm(expr)) {
            resolved.push(expr)
            continue
          }

          const libUrl: string = LibManager.importUrl(expr)

          LibManager.importLibrary(
            libUrl,
            (libCode: Expr[]) => {
              resolved.push(...libCode)
              next()
            },
            onError
          )

          return
        }

        onReady(resolved)
      } catch (e: any) {
        onError(String(e))
      }
    }

    next()
  }

  public static importLibrary(
    libUrl: string,
    onSuccess: (libCode: Expr[]) => void,
    onError: (message: string) => void
  ): void {
    let storedLib: any

    try {
      storedLib = IoService.getItemFromLocalStorage(libUrl)
    } catch (e: any) {
      onError(String(e))
      return
    }

    if (typeof storedLib === 'string' && storedLib.length > 0) {
      LibManager.parseLibrary(libUrl, storedLib, onSuccess, onError)
      return
    }

    IoService.get(
      libUrl,
      (libText: string) => {
        try {
          IoService.setItemToLocalStorage(libUrl, libText)
        } catch (e: any) {
          onError(String(e))
          return
        }

        LibManager.parseLibrary(libUrl, libText, onSuccess, onError)
      },
      onError
    )
  }

  private static parseLibrary(
    libUrl: string,
    libText: string,
    onSuccess: (libCode: Expr[]) => void,
    onError: (message: string) => void
  ): void {
    if (typeof libText !== 'string') {
      onError('Error: Cannot load library content: ' + libUrl)
      return
    }

    try {
      onSuccess(new Parser().parse(libText))
    } catch (e: any) {
      onError(String(e))
    }
  }
}
