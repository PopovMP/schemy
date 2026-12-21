'use strict'

const assert = require('assert')
const { describe, it } = require('node:test')
const { Schemy, SchemeSymbol } = require('../assets/js/schemy.js')

const schemy = new Schemy()
const sym = (name) => SchemeSymbol.intern(name)

describe('list lib', function () {
  describe('(append lst1 lst2)', function () {
    it('given two lists, gets a correct list', function () {
      assert.deepStrictEqual(
        schemy.evaluate(`
				(append '(1 2) '(3 4))
			`),
        [1, 2, 3, 4]
      )
    })

    it('given two nested lists, gets a correct list', function () {
      assert.deepStrictEqual(
        schemy.evaluate(`
				(append '((1 2) (3 4))
				        '((5 6) (7 8)))
        	`),
        [
          [1, 2],
          [3, 4],
          [5, 6],
          [7, 8]
        ]
      )
    })
  })

  describe('(list a b c)', function () {
    it('given two lists, gets a correct list', function () {
      assert.deepStrictEqual(
        schemy.evaluate(`
				(list '(1 2) '(3 4))
			`),
        [
          [1, 2],
          [3, 4]
        ]
      )
    })
  })

  describe('(make-list size fill)', function () {
    it('given size and fill, gets a correct list', function () {
      assert.deepStrictEqual(
        schemy.evaluate(`
				(make-list 4 2)
			`),
        [2, 2, 2, 2]
      )
    })
  })

  describe('(map f lst)', function () {
    it('given func and list, gets a correct result', function () {
      assert.deepStrictEqual(
        schemy.evaluate(`
				(map (lambda (x) (/ x 2))
				     '(2 4 6 8))
			`),
        [1, 2, 3, 4]
      )
    })
  })

  describe('(list-tail lst pos)', function () {
    it('given a list and a pos, gets elements of the list after the pos', function () {
      assert.deepStrictEqual(
        schemy.evaluate(`
				(list-tail '(2 4 6 8 9) 3)
			`),
        [8, 9]
      )
    })
  })
})

describe('list lib edge cases', function () {
  describe('accessors', function () {
    it('cdar', function () {
      assert.deepStrictEqual(schemy.evaluate('(cdar (list (list 1 2 3) 4))'), [2, 3])
    })

    it('cddr', function () {
      assert.deepStrictEqual(schemy.evaluate('(cddr (list 1 2 3 4))'), [3, 4])
    })

    it('caddddr', function () {
      assert.strictEqual(schemy.evaluate('(caddddr (list 1 2 3 4 5))'), 5)
    })

    it('car of empty list', function () {
      assert.strictEqual(schemy.evaluate('(car (list))'), "Error in 'car': Incorrect list structure: ()")
    })

    it('caar of flat list', function () {
      assert.strictEqual(schemy.evaluate('(caar (list 1 2))'), "Error in 'caar': Incorrect list structure: (1 2)")
    })

    it('cadr of short list', function () {
      assert.strictEqual(schemy.evaluate('(cadr (list 1))'), "Error in 'cadr': Incorrect list structure: (1)")
    })
  })

  describe('append edge cases', function () {
    it('no arguments', function () {
      assert.deepStrictEqual(schemy.evaluate('(append)'), [])
    })

    it('one list', function () {
      assert.deepStrictEqual(schemy.evaluate("(append '(1 2))"), [1, 2])
    })

    it('three lists', function () {
      assert.deepStrictEqual(schemy.evaluate("(append '(1) '(2) '(3 4))"), [1, 2, 3, 4])
    })

    it('requires a list before the last argument', function () {
      assert.strictEqual(schemy.evaluate(`(append "a" '(1))`), "Error: 'append' requires list. Given: string a")
    })
  })

  describe('make-list validation', function () {
    it('empty list', function () {
      assert.deepStrictEqual(schemy.evaluate('(make-list 0 1)'), [])
    })

    it('negative size', function () {
      assert.strictEqual(
        schemy.evaluate('(make-list -1 2)'),
        "Error: 'make-list' requires a non-negative integer size. Given: -1"
      )
    })

    it('non-integer size', function () {
      assert.strictEqual(
        schemy.evaluate('(make-list 2.5 2)'),
        "Error: 'make-list' requires a non-negative integer size. Given: 2.5"
      )
    })

    it('boolean fill', function () {
      assert.deepStrictEqual(schemy.evaluate('(make-list 3 #t)'), [true, true, true])
    })
  })

  describe('list-tail validation', function () {
    it('position equal to length', function () {
      assert.deepStrictEqual(schemy.evaluate("(list-tail '(1 2) 2)"), [])
    })

    it('position out of range', function () {
      assert.strictEqual(schemy.evaluate("(list-tail '(1 2) 3)"), "Error in 'list-tail': Index out of range: 3")
    })

    it('negative position', function () {
      assert.strictEqual(schemy.evaluate("(list-tail '(1 2) -1)"), "Error in 'list-tail': Index out of range: -1")
    })
  })

  describe('list-ref', function () {
    it('first item', function () {
      assert.strictEqual(schemy.evaluate("(list-ref '(1 2 3) 0)"), 1)
    })

    it('last item', function () {
      assert.strictEqual(schemy.evaluate("(list-ref '(1 2 3) 2)"), 3)
    })

    it('out of range', function () {
      assert.strictEqual(schemy.evaluate("(list-ref '(1 2) 2)"), "Error in 'list-ref': Index out of range: 2")
    })

    it('negative position', function () {
      assert.strictEqual(schemy.evaluate("(list-ref '(1 2) -1)"), "Error in 'list-ref': Index out of range: -1")
    })
  })

  describe('reverse', function () {
    it('reverses a list', function () {
      assert.deepStrictEqual(schemy.evaluate("(reverse '(1 2 3))"), [3, 2, 1])
    })

    it('empty list', function () {
      assert.deepStrictEqual(schemy.evaluate("(reverse '())"), [])
    })
  })

  describe('map errors', function () {
    it('requires two arguments', function () {
      assert.strictEqual(schemy.evaluate('(map identity)'), "Error: 'map' requires 2 arguments. Given: 1 argument")
    })

    it('requires a list', function () {
      assert.strictEqual(schemy.evaluate('(map identity 5)'), "Error: 'map' requires a list. Given: number 5")
    })

    it('empty list', function () {
      assert.deepStrictEqual(schemy.evaluate('(map identity (list))'), [])
    })

    it('maps over multiple lists', function () {
      assert.deepStrictEqual(schemy.evaluate("(map + '(1 2 3) '(10 20 30))"), [11, 22, 33])
    })

    it('requires equal length lists', function () {
      assert.strictEqual(schemy.evaluate("(map + '(1 2) '(10 20 30))"), "Error: 'map' requires lists of equal length.")
    })
  })
})

describe('list lib higher-order and search functions', function () {
  it('filter', function () {
    assert.deepStrictEqual(schemy.evaluate("(filter odd? '(1 2 3 4))"), [1, 3])
    assert.deepStrictEqual(schemy.evaluate('(filter string? (list "a" 1 "b"))'), ['a', 'b'])
  })

  it('for-each', function () {
    const output = []
    const localSchemy = new Schemy()

    const result = localSchemy.evaluate("(for-each display '(1 2 3))", {
      printer: (text) => output.push(text)
    })

    assert.strictEqual(result, undefined)
    assert.deepStrictEqual(output, ['1', '2', '3'])
  })

  it('member and memq', function () {
    assert.deepStrictEqual(schemy.evaluate("(member 2 '(1 2 3))"), [2, 3])
    assert.strictEqual(schemy.evaluate("(member 9 '(1 2 3))"), false)
    assert.deepStrictEqual(schemy.evaluate("(memq 'b '(a b c))"), [sym('b'), sym('c')])
    assert.deepStrictEqual(schemy.evaluate('(member "b" (quote ("a" "b" "c")))'), ['b', 'c'])
  })

  it('assoc and assq', function () {
    assert.deepStrictEqual(schemy.evaluate("(assoc 'b '((a 1) (b 2)))"), [sym('b'), 2])
    assert.strictEqual(schemy.evaluate("(assoc 'z '((a 1) (b 2)))"), false)
    assert.deepStrictEqual(schemy.evaluate("(assq 'b '((a 1) (b 2)))"), [sym('b'), 2])
  })

  it('map returns closures that keep their captured scope', function () {
    assert.deepStrictEqual(
      schemy.evaluate(`
        (define fs (map (lambda (x) (lambda () x)) '(1 2 3)))
        (map (lambda (f) (f)) fs)
      `),
      [1, 2, 3]
    )
  })

  it('evaluates the procedure expression once', function () {
    assert.deepStrictEqual(
      schemy.evaluate(`
        (define calls 0)
        (define make-proc (lambda () (begin (set! calls (+ calls 1)) (lambda (x) (* x 2)))))
        (define mapped (map (make-proc) '(1 2 3)))
        (define mapped-calls calls)
        (set! calls 0)
        (define filtered (filter (make-proc) '(1 2 3)))
        (define filtered-calls calls)
        (set! calls 0)
        (for-each (make-proc) '(1 2 3))
        (list mapped mapped-calls filtered filtered-calls calls)
      `),
      [[2, 4, 6], 1, [1, 2, 3], 1, 1]
    )
  })

  it('append copies its inputs without mutating them', function () {
    assert.deepStrictEqual(
      schemy.evaluate(`
        (define a '(1 2))
        (define b '(3 4))
        (define c (append a b))
        (list c a b)
      `),
      [
        [1, 2, 3, 4],
        [1, 2],
        [3, 4]
      ]
    )
  })

  it('list-copy, last, take and drop', function () {
    assert.deepStrictEqual(schemy.evaluate("(list-copy '(1 2 3))"), [1, 2, 3])
    assert.strictEqual(schemy.evaluate("(last '(1 2 3))"), 3)
    assert.deepStrictEqual(schemy.evaluate("(take '(1 2 3) 2)"), [1, 2])
    assert.deepStrictEqual(schemy.evaluate("(drop '(1 2 3) 1)"), [2, 3])
    assert.strictEqual(schemy.evaluate("(last '())"), "Error in 'last': Incorrect list structure: ()")
    assert.strictEqual(schemy.evaluate("(take '(1 2 3) 4)"), "Error in 'take': Index out of range: 4")
  })
})
