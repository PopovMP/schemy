class ListLib implements ILib {
  private readonly inter: Interpreter
  private readonly methods: Record<string, (expr: any[], env: any[]) => any> = {
    list: this.list,

    cons: this.cons,
    car: this.car,
    cdr: this.cdr,

    caar: this.caar,
    cadr: this.cadr,
    cdar: this.cdar,
    cddr: this.cddr,

    caddr: this.caddr,
    cadddr: this.cadddr,
    caddddr: this.caddddr,

    append: this.append,
    length: this.length,
    'list-ref': this.listRef,
    'list-tail': this.listTail,
    'make-list': this.makeList,
    map: this.map,
    'for-each': this.forEach,
    filter: this.filter,
    member: this.member,
    memq: this.memq,
    assoc: this.assoc,
    assq: this.assq,
    'list-copy': this.listCopy,
    last: this.last,
    take: this.take,
    drop: this.drop,
    reverse: this.reverse
  }

  public readonly builtinFunc: string[]
  public readonly builtinHash: Record<string, boolean> = {}

  constructor(interpreter: Interpreter) {
    this.inter = interpreter

    this.builtinFunc = Object.keys(this.methods)
    for (const func of this.builtinFunc) {
      this.builtinHash[func] = true
    }
  }

  public libEvalExpr(expr: any[], env: any[]): any | any[] {
    return this.methods[expr[0]].call(this, expr, env)
  }

  // (list expr*)
  private list(expr: any[], env: any[]): any[] {
    if (expr.length === 1) return []

    return this.inter.mapExprList(expr.slice(1), env)
  }

  // (cons expr1 expr2)
  private cons(expr: any[], env: any[]): any[] {
    const [obj1, obj2]: [any, any] = <[any, any]>this.inter.evalArgs(['any', 'any'], expr, env)
    return Array.isArray(obj2) ? (obj2.length === 0 ? [obj1] : [obj1, ...obj2]) : [obj1, obj2]
  }

  // (car expr)
  private car(expr: any[], env: any[]): any | any[] {
    const [obj]: any[] = <[any[]]>this.inter.evalArgs(['list'], expr, env)

    if (!Array.isArray(obj) || obj.length === 0)
      throw `Error in 'car': Incorrect list structure: ${Printer.stringify(obj)}`

    return obj[0]
  }

  // (cdr expr)
  private cdr(expr: any[], env: any[]): any | any[] {
    const [obj]: any[] = <[any[]]>this.inter.evalArgs(['list'], expr, env)

    if (!Array.isArray(obj) || obj.length === 0)
      throw `Error in 'cdr': Incorrect list structure: ${Printer.stringify(obj)}`

    return obj.slice(1)
  }

  // (caar expr)
  private caar(expr: any[], env: any[]): any | any[] {
    const [obj]: any[] = <[any[]]>this.inter.evalArgs(['list'], expr, env)

    if (!Array.isArray(obj) || !Array.isArray(obj[0]) || obj[0].length === 0)
      throw `Error in 'caar': Incorrect list structure: ${Printer.stringify(obj)}`

    return obj[0][0]
  }

  // (cdar expr)
  private cdar(expr: any[], env: any[]): any | any[] {
    const [obj]: any[] = <[any[]]>this.inter.evalArgs(['list'], expr, env)

    if (!Array.isArray(obj) || !Array.isArray(obj[0]) || obj[0].length === 0)
      throw `Error in 'cdar': Incorrect list structure: ${Printer.stringify(obj)}`

    return obj[0].slice(1)
  }

  // (cadr expr)
  private cadr(expr: any[], env: any[]): any | any[] {
    const [obj]: any[] = <[any[]]>this.inter.evalArgs(['list'], expr, env)

    if (!Array.isArray(obj) || obj.length < 2)
      throw `Error in 'cadr': Incorrect list structure: ${Printer.stringify(obj)}`

    return obj[1]
  }

  // (cddr expr)
  private cddr(expr: any[], env: any[]): any | any[] {
    const [obj]: any[] = <[any[]]>this.inter.evalArgs(['list'], expr, env)

    if (!Array.isArray(obj) || obj.length < 2)
      throw `Error in 'cddr': Incorrect list structure: ${Printer.stringify(obj)}`

    return obj.slice(2)
  }

  // (caddr expr)
  private caddr(expr: any[], env: any[]): any | any[] {
    const [obj]: any[] = <[any[]]>this.inter.evalArgs(['list'], expr, env)

    if (!Array.isArray(obj) || obj.length < 3)
      throw `Error in 'caddr': Incorrect list structure: ${Printer.stringify(obj)}`

    return obj[2]
  }

  // (cadddr expr)
  private cadddr(expr: any[], env: any[]): any | any[] {
    const [obj]: any[] = <[any[]]>this.inter.evalArgs(['list'], expr, env)

    if (!Array.isArray(obj) || obj.length < 4)
      throw `Error in 'cadddr': Incorrect list structure: ${Printer.stringify(obj)}`

    return obj[3]
  }

  // (caddddr expr)
  private caddddr(expr: any[], env: any[]): any | any[] {
    const [obj]: any[] = <[any[]]>this.inter.evalArgs(['list'], expr, env)

    if (!Array.isArray(obj) || obj.length < 5)
      throw `Error in 'caddddr': Incorrect list structure: ${Printer.stringify(obj)}`

    return obj[4]
  }

  // (append list ... last)
  private append(expr: any[], env: any[]): any {
    if (expr.length === 1) return []

    const items: any[] = this.inter.mapExprList(expr.slice(1), env)
    let result: any = items[0]

    for (let i: number = 1; i < items.length; ++i) {
      if (!Array.isArray(result))
        throw `Error: 'append' requires list. Given: ${typeof result} ${Printer.stringify(result)}`

      const item: any = items[i]
      result = result.length === 0 ? item : result.concat(item)
    }

    return result
  }

  // (length expr)
  private length(expr: any[], env: any[]): number {
    const [list]: any[] = <[any[]]>this.inter.evalArgs(['list'], expr, env)

    return list.length
  }

  // (reverse expr)
  private reverse(expr: any[], env: any[]): any[] {
    const [list]: any[] = <[any[]]>this.inter.evalArgs(['list'], expr, env)

    return [...list].reverse()
  }

  // (make-list size fill)
  private makeList(expr: any[], env: any[]): any[] {
    const [size, fill]: [number, any] = <[number, any]>this.inter.evalArgs(['number', 'any'], expr, env)

    if (!Number.isInteger(size) || size < 0)
      throw `Error: 'make-list' requires a non-negative integer size. Given: ${size}`

    return new Array(size).fill(fill)
  }

  private assertListIndex(form: string, k: number, max: number): void {
    if (!Number.isInteger(k) || k < 0 || k > max) throw `Error in '${form}': Index out of range: ${k}`
  }

  // (list-tail list k)
  private listTail(expr: any[], env: any[]): any[] {
    const [lst, k]: [any[], number] = <[any[], number]>this.inter.evalArgs(['list', 'number'], expr, env)

    this.assertListIndex('list-tail', k, lst.length)

    return lst.slice(k)
  }

  // (list-ref list k)
  private listRef(expr: any[], env: any[]): any {
    const [lst, k]: [any[], number] = <[any[], number]>this.inter.evalArgs(['list', 'number'], expr, env)

    this.assertListIndex('list-ref', k, lst.length - 1)

    return lst[k]
  }

  // (map proc lst1 lst2 ...)
  private map(expr: any[], env: any[]): any[] {
    const proc: any = expr[1]
    const lists: any[][] = this.evalLists('map', expr, env)
    const result: any[] = []

    for (let i: number = 0; i < lists[0].length; ++i) {
      const args: any[] = lists.map((list: any[]): any => this.inter.literalExpr(list[i]))
      result.push(this.inter.evalExpr([proc, ...args], env))
    }

    return result
  }

  // (for-each proc lst1 lst2 ...)
  private forEach(expr: any[], env: any[]): void {
    const proc: any = expr[1]
    const lists: any[][] = this.evalLists('for-each', expr, env)

    for (let i: number = 0; i < lists[0].length; ++i) {
      const args: any[] = lists.map((list: any[]): any => this.inter.literalExpr(list[i]))
      this.inter.evalExpr([proc, ...args], env)
    }
  }

  private evalLists(form: string, expr: any[], env: any[]): any[][] {
    if (expr.length < 3) {
      const given: number = expr.length - 1
      const givenText: string = given === 1 ? '1 argument' : `${given} arguments`
      throw `Error: '${form}' requires 2 arguments. Given: ${givenText}`
    }

    const lists: any[][] = []

    for (let i: number = 2; i < expr.length; ++i) {
      const list: any = this.inter.evalExpr(expr[i], env)

      if (!Array.isArray(list))
        throw `Error: '${form}' requires a list. Given: ${typeof list} ${Printer.stringify(list)}`

      lists.push(list)
    }

    const length: number = lists[0].length
    if (lists.some((list: any[]): boolean => list.length !== length))
      throw `Error: '${form}' requires lists of equal length.`

    return lists
  }

  // (filter proc lst)
  private filter(expr: any[], env: any[]): any[] {
    this.inter.assertArity(expr, 2, 0)

    const proc: any = expr[1]
    const list: any = this.inter.evalExpr(expr[2], env)

    if (!Array.isArray(list)) throw `Error: 'filter' requires a list. Given: ${typeof list} ${Printer.stringify(list)}`

    const result: any[] = []

    for (const item of list) {
      const itemExpr: any = this.inter.literalExpr(item)
      if (this.inter.isTrue(this.inter.evalExpr([proc, itemExpr], env))) result.push(item)
    }

    return result
  }

  // (member obj lst)
  private member(expr: any[], env: any[]): any {
    const [obj, list]: [any, any[]] = <[any, any[]]>this.inter.evalArgs(['any', 'list'], expr, env)
    const key: any = this.unwrapString(obj)

    for (let i: number = 0; i < list.length; ++i)
      if (this.isEqual(key, this.unwrapString(list[i]))) return list.slice(i)

    return false
  }

  // (memq obj lst)
  private memq(expr: any[], env: any[]): any {
    const [obj, list]: [any, any[]] = <[any, any[]]>this.inter.evalArgs(['any', 'list'], expr, env)
    const key: any = this.unwrapString(obj)

    for (let i: number = 0; i < list.length; ++i) if (this.isEq(key, this.unwrapString(list[i]))) return list.slice(i)

    return false
  }

  // (assoc key alist)
  private assoc(expr: any[], env: any[]): any {
    const [key, alist]: [any, any[]] = <[any, any[]]>this.inter.evalArgs(['any', 'list'], expr, env)
    const lookup: any = this.unwrapString(key)

    for (const entry of alist)
      if (Array.isArray(entry) && entry.length > 0 && this.isEqual(this.unwrapString(entry[0]), lookup)) return entry

    return false
  }

  // (assq key alist)
  private assq(expr: any[], env: any[]): any {
    const [key, alist]: [any, any[]] = <[any, any[]]>this.inter.evalArgs(['any', 'list'], expr, env)
    const lookup: any = this.unwrapString(key)

    for (const entry of alist)
      if (Array.isArray(entry) && entry.length > 0 && this.isEq(this.unwrapString(entry[0]), lookup)) return entry

    return false
  }

  private unwrapString(item: any): any {
    if (Array.isArray(item) && item.length === 2 && item[0] === 'string' && typeof item[1] === 'string') return item[1]

    return item
  }

  // (list-copy lst)
  private listCopy(expr: any[], env: any[]): any[] {
    const [list]: [any[]] = <[any[]]>this.inter.evalArgs(['list'], expr, env)

    return [...list]
  }

  // (last lst)
  private last(expr: any[], env: any[]): any {
    const [list]: [any[]] = <[any[]]>this.inter.evalArgs(['list'], expr, env)

    if (list.length === 0) throw `Error in 'last': Incorrect list structure: ${Printer.stringify(list)}`

    return list[list.length - 1]
  }

  // (take lst k)
  private take(expr: any[], env: any[]): any[] {
    const [list, k]: [any[], number] = <[any[], number]>this.inter.evalArgs(['list', 'number'], expr, env)

    this.assertListIndex('take', k, list.length)

    return list.slice(0, k)
  }

  // (drop lst k)
  private drop(expr: any[], env: any[]): any[] {
    const [list, k]: [any[], number] = <[any[], number]>this.inter.evalArgs(['list', 'number'], expr, env)

    this.assertListIndex('drop', k, list.length)

    return list.slice(k)
  }

  private isEq(obj1: any, obj2: any): boolean {
    return obj1 === obj2 || (Array.isArray(obj1) && obj1.length === 0 && Array.isArray(obj2) && obj2.length === 0)
  }

  private isEqual(obj1: any, obj2: any): boolean {
    return Array.isArray(obj1) || Array.isArray(obj2)
      ? Printer.stringify(obj1) === Printer.stringify(obj2)
      : obj1 === obj2
  }
}
