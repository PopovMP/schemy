class ListLib extends BuiltinLib {
  constructor(interpreter: Interpreter) {
    super(interpreter)

    this.registerMethods({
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
    })
  }

  // (list expr*)
  private list(expr: Expr[], env: Env): any[] {
    if (expr.length === 1) return []

    return this.inter.mapExprList(expr.slice(1), env)
  }

  // (cons expr1 expr2)
  private cons(expr: Expr[], env: Env): any[] {
    const [obj1, obj2] = this.inter.evalArgs<[any, any]>(['any', 'any'], expr, env)
    if (!Array.isArray(obj2)) return [obj1, obj2]

    const result: any[] = new Array(obj2.length + 1)
    result[0] = obj1
    for (let i: number = 0; i < obj2.length; ++i) result[i + 1] = obj2[i]

    return result
  }

  // (car expr)
  private car(expr: Expr[], env: Env): any | any[] {
    const [obj]: any[] = <[any[]]>this.inter.evalArgs(['list'], expr, env)

    if (!Array.isArray(obj) || obj.length === 0) throw `Error in 'car': Incorrect list structure: ${Printer.write(obj)}`

    return obj[0]
  }

  // (cdr expr)
  private cdr(expr: Expr[], env: Env): any | any[] {
    const [obj]: any[] = <[any[]]>this.inter.evalArgs(['list'], expr, env)

    if (!Array.isArray(obj) || obj.length === 0) throw `Error in 'cdr': Incorrect list structure: ${Printer.write(obj)}`

    return obj.slice(1)
  }

  // (caar expr)
  private caar(expr: Expr[], env: Env): any | any[] {
    const [obj]: any[] = <[any[]]>this.inter.evalArgs(['list'], expr, env)

    if (!Array.isArray(obj) || !Array.isArray(obj[0]) || obj[0].length === 0)
      throw `Error in 'caar': Incorrect list structure: ${Printer.write(obj)}`

    return obj[0][0]
  }

  // (cdar expr)
  private cdar(expr: Expr[], env: Env): any | any[] {
    const [obj]: any[] = <[any[]]>this.inter.evalArgs(['list'], expr, env)

    if (!Array.isArray(obj) || !Array.isArray(obj[0]) || obj[0].length === 0)
      throw `Error in 'cdar': Incorrect list structure: ${Printer.write(obj)}`

    return obj[0].slice(1)
  }

  // (cadr expr)
  private cadr(expr: Expr[], env: Env): any | any[] {
    const [obj]: any[] = <[any[]]>this.inter.evalArgs(['list'], expr, env)

    if (!Array.isArray(obj) || obj.length < 2) throw `Error in 'cadr': Incorrect list structure: ${Printer.write(obj)}`

    return obj[1]
  }

  // (cddr expr)
  private cddr(expr: Expr[], env: Env): any | any[] {
    const [obj]: any[] = <[any[]]>this.inter.evalArgs(['list'], expr, env)

    if (!Array.isArray(obj) || obj.length < 2) throw `Error in 'cddr': Incorrect list structure: ${Printer.write(obj)}`

    return obj.slice(2)
  }

  // (caddr expr)
  private caddr(expr: Expr[], env: Env): any | any[] {
    const [obj]: any[] = <[any[]]>this.inter.evalArgs(['list'], expr, env)

    if (!Array.isArray(obj) || obj.length < 3) throw `Error in 'caddr': Incorrect list structure: ${Printer.write(obj)}`

    return obj[2]
  }

  // (cadddr expr)
  private cadddr(expr: Expr[], env: Env): any | any[] {
    const [obj]: any[] = <[any[]]>this.inter.evalArgs(['list'], expr, env)

    if (!Array.isArray(obj) || obj.length < 4)
      throw `Error in 'cadddr': Incorrect list structure: ${Printer.write(obj)}`

    return obj[3]
  }

  // (caddddr expr)
  private caddddr(expr: Expr[], env: Env): any | any[] {
    const [obj]: any[] = <[any[]]>this.inter.evalArgs(['list'], expr, env)

    if (!Array.isArray(obj) || obj.length < 5)
      throw `Error in 'caddddr': Incorrect list structure: ${Printer.write(obj)}`

    return obj[4]
  }

  // (append list ... last)
  private append(expr: Expr[], env: Env): any {
    if (expr.length === 1) return []

    const items: any[] = this.inter.mapExprList(expr.slice(1), env)
    if (items.length === 1) return items[0]

    // Validate all lists except the last argument before allocating the result.
    for (let i: number = 0; i < items.length - 1; ++i) {
      if (!Array.isArray(items[i]))
        throw `Error: 'append' requires list. Given: ${typeName(items[i])} ${Printer.display(items[i])}`
    }

    let prefixLength: number = 0
    for (let i: number = 0; i < items.length - 1; ++i) prefixLength += items[i].length

    const last: any = items[items.length - 1]
    if (prefixLength === 0) return last

    // Copy each part exactly once instead of repeatedly concatenating arrays.
    const result: any[] = new Array(prefixLength + (Array.isArray(last) ? last.length : 1))
    let index: number = 0

    for (let i: number = 0; i < items.length - 1; ++i) for (const item of items[i]) result[index++] = item

    if (Array.isArray(last)) for (const item of last) result[index++] = item
    else result[index] = last

    return result
  }

  // (length expr)
  private length(expr: Expr[], env: Env): number {
    const [list]: any[] = <[any[]]>this.inter.evalArgs(['list'], expr, env)

    return list.length
  }

  // (reverse expr)
  private reverse(expr: Expr[], env: Env): any[] {
    const [list]: any[] = <[any[]]>this.inter.evalArgs(['list'], expr, env)

    return [...list].reverse()
  }

  // (make-list size fill)
  private makeList(expr: Expr[], env: Env): any[] {
    const [size, fill] = this.inter.evalArgs<[number, any]>(['number', 'any'], expr, env)

    if (!Number.isInteger(size) || size < 0)
      throw `Error: 'make-list' requires a non-negative integer size. Given: ${size}`

    return new Array(size).fill(fill)
  }

  private assertListIndex(form: string, k: number, max: number): void {
    if (!Number.isInteger(k) || k < 0 || k > max) throw `Error in '${form}': Index out of range: ${k}`
  }

  // (list-tail list k)
  private listTail(expr: Expr[], env: Env): any[] {
    const [lst, k]: [any[], number] = <[any[], number]>this.inter.evalArgs(['list', 'number'], expr, env)

    this.assertListIndex('list-tail', k, lst.length)

    return lst.slice(k)
  }

  // (list-ref list k)
  private listRef(expr: Expr[], env: Env): any {
    const [lst, k]: [any[], number] = <[any[], number]>this.inter.evalArgs(['list', 'number'], expr, env)

    this.assertListIndex('list-ref', k, lst.length - 1)

    return lst[k]
  }

  // (map proc lst1 lst2 ...)
  private map(expr: Expr[], env: Env): any[] {
    const lists: any[][] = this.evalLists('map', expr, env)
    const length: number = lists[0].length
    if (length === 0) return []

    const proc: any = this.inter.evalProcExpr(expr[1], env)
    const result: any[] = []

    for (let i: number = 0; i < length; ++i) {
      const args: any[] = lists.map((list: any[]): any => this.inter.literalExpr(list[i]))
      result.push(this.inter.evalExpr([proc, ...args], env))
    }

    return result
  }

  // (for-each proc lst1 lst2 ...)
  private forEach(expr: Expr[], env: Env): void {
    const lists: any[][] = this.evalLists('for-each', expr, env)
    const length: number = lists[0].length
    if (length === 0) return

    const proc: any = this.inter.evalProcExpr(expr[1], env)

    for (let i: number = 0; i < length; ++i) {
      const args: any[] = lists.map((list: any[]): any => this.inter.literalExpr(list[i]))
      this.inter.evalExpr([proc, ...args], env)
    }
  }

  private evalLists(form: string, expr: Expr[], env: Env): any[][] {
    if (expr.length < 3) {
      const given: number = expr.length - 1
      const givenText: string = given === 1 ? '1 argument' : `${given} arguments`
      throw `Error: '${form}' requires 2 arguments. Given: ${givenText}`
    }

    const lists: any[][] = []

    for (let i: number = 2; i < expr.length; ++i) {
      const list: any = this.inter.evalExpr(expr[i], env)

      if (!Array.isArray(list))
        throw `Error: '${form}' requires a list. Given: ${typeName(list)} ${Printer.display(list)}`

      lists.push(list)
    }

    const length: number = lists[0].length
    if (lists.some((list: any[]): boolean => list.length !== length))
      throw `Error: '${form}' requires lists of equal length.`

    return lists
  }

  // (filter proc lst)
  private filter(expr: Expr[], env: Env): any[] {
    this.inter.assertArity(expr, 2, 0)

    const list: any = this.inter.evalExpr(expr[2], env)

    if (!Array.isArray(list)) throw `Error: 'filter' requires a list. Given: ${typeName(list)} ${Printer.display(list)}`
    if (list.length === 0) return []

    const proc: any = this.inter.evalProcExpr(expr[1], env)
    const result: any[] = []

    for (const item of list) {
      const itemExpr: any = this.inter.literalExpr(item)
      if (this.inter.isTrue(this.inter.evalExpr([proc, itemExpr], env))) result.push(item)
    }

    return result
  }

  // (member obj lst)
  private member(expr: Expr[], env: Env): any {
    const [obj, list]: [any, any[]] = <[any, any[]]>this.inter.evalArgs(['any', 'list'], expr, env)

    for (let i: number = 0; i < list.length; ++i) if (valueEqual(obj, list[i])) return list.slice(i)

    return false
  }

  // (memq obj lst)
  private memq(expr: Expr[], env: Env): any {
    const [obj, list]: [any, any[]] = <[any, any[]]>this.inter.evalArgs(['any', 'list'], expr, env)

    for (let i: number = 0; i < list.length; ++i) if (valueEq(obj, list[i])) return list.slice(i)

    return false
  }

  // (assoc key alist)
  private assoc(expr: Expr[], env: Env): any {
    const [key, alist]: [any, any[]] = <[any, any[]]>this.inter.evalArgs(['any', 'list'], expr, env)

    for (const entry of alist) if (Array.isArray(entry) && entry.length > 0 && valueEqual(entry[0], key)) return entry

    return false
  }

  // (assq key alist)
  private assq(expr: Expr[], env: Env): any {
    const [key, alist]: [any, any[]] = <[any, any[]]>this.inter.evalArgs(['any', 'list'], expr, env)

    for (const entry of alist) if (Array.isArray(entry) && entry.length > 0 && valueEq(entry[0], key)) return entry

    return false
  }

  // (list-copy lst)
  private listCopy(expr: Expr[], env: Env): any[] {
    const [list]: [any[]] = <[any[]]>this.inter.evalArgs(['list'], expr, env)

    return [...list]
  }

  // (last lst)
  private last(expr: Expr[], env: Env): any {
    const [list]: [any[]] = <[any[]]>this.inter.evalArgs(['list'], expr, env)

    if (list.length === 0) throw `Error in 'last': Incorrect list structure: ${Printer.write(list)}`

    return list[list.length - 1]
  }

  // (take lst k)
  private take(expr: Expr[], env: Env): any[] {
    const [list, k]: [any[], number] = <[any[], number]>this.inter.evalArgs(['list', 'number'], expr, env)

    this.assertListIndex('take', k, list.length)

    return list.slice(0, k)
  }

  // (drop lst k)
  private drop(expr: Expr[], env: Env): any[] {
    const [list, k]: [any[], number] = <[any[], number]>this.inter.evalArgs(['list', 'number'], expr, env)

    this.assertListIndex('drop', k, list.length)

    return list.slice(k)
  }
}
