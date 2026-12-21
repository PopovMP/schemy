'use strict'

const assert = require('assert')
const { describe, it } = require('node:test')
const { Schemy } = require('../assets/js/schemy.js')

const schemy = new Schemy()

describe('Eval basics', function () {
  describe('Built in constants', function () {
    it('digits: 1 → 1', function () {
      assert.strictEqual(schemy.evaluate('1'), 1)
    })
  })

  describe('Number operators', function () {
    it('add: (+ 1 2) → 3', function () {
      assert.strictEqual(schemy.evaluate('(+ 1 2)'), 3)
    })
    it('add: (+ (+ 1 2) 3) → 6', function () {
      assert.strictEqual(schemy.evaluate('(+ (+ 1 2) 3)'), 6)
    })
    it('subtract: (- 3 1) → 2', function () {
      assert.strictEqual(schemy.evaluate('(- 3 1)'), 2)
    })
    it('subtract: (- (+ 3 2) 1) → 4', function () {
      assert.strictEqual(schemy.evaluate('(- (+ 3 2) 1)'), 4)
    })
    it('modulo: (modulo 13 2) → 1', function () {
      assert.strictEqual(schemy.evaluate('(modulo 13 2)'), 1)
    })
    it('modulo: (modulo 14 2) → 0', function () {
      assert.strictEqual(schemy.evaluate('(modulo 14 2)'), 0)
    })
  })

  describe('Eval multiple expressions', function () {
    it('1 2 → 2', function () {
      assert.strictEqual(schemy.evaluate('1 2'), 2)
    })
    it('3 (+ 1 1) → 2', function () {
      assert.strictEqual(schemy.evaluate('3 (+ 1 1)'), 2)
    })
  })

  describe('pair?', function () {
    it(`(pair? (list)) → #f`, function () {
      assert.strictEqual(schemy.evaluate(`(pair? (list))`), false)
    })

    it(`(pair? (list 1)) → #t`, function () {
      assert.strictEqual(schemy.evaluate(`(pair? (list 1))`), true)
    })

    it(`(pair? (cdr '(1))) → #f`, function () {
      assert.strictEqual(schemy.evaluate(`(pair? (cdr '(1)))`), false)
    })

    it(`(pair? (cdr '(1 2))) → #t`, function () {
      assert.strictEqual(schemy.evaluate(`(pair? (cdr '(1 2)))`), true)
    })

    it(`(pair? (cdr (list 1 2))) → #t`, function () {
      assert.strictEqual(schemy.evaluate(`(pair? (cdr (list 1 2)))`), true)
    })
  })

  describe('list?', function () {
    it(`(list? 1) → #f`, function () {
      assert.strictEqual(schemy.evaluate(`(list? 1)`), false)
    })

    it(`(list? '()) → #t`, function () {
      assert.strictEqual(schemy.evaluate(`(list? '())`), true)
    })
  })

  describe('equal?', function () {
    it(`(equal? '(1 2) '(1 2 3)) → #f`, function () {
      assert.strictEqual(schemy.evaluate(`(equal? '(1 2) '(1 2 3))`), false)
    })

    it(`(equal? '(1 2) (cons 1 (cons 2 '()))) → #t`, function () {
      assert.strictEqual(schemy.evaluate(`(equal? '(1 2) (cons 1 (cons 2 '())))`), true)
    })
  })

  describe('not', function () {
    it(`(not '()) → #f`, function () {
      assert.strictEqual(schemy.evaluate(`(not '())`), false)
    })

    it(`(not #f) → #t`, function () {
      assert.strictEqual(schemy.evaluate(`(not #f)`), true)
    })
  })

  describe('String format', function () {
    it('(format "foo: ~S" 3) → "foo: 3"', function () {
      assert.strictEqual(schemy.evaluate(`(format "foo: ~S" 3)`), 'foo: 3')
    })

    it('(format "foo: ~S, bar: ~S" 3 4) → "foo: 3, bar: 4"', function () {
      assert.strictEqual(schemy.evaluate(`(format "foo: ~S, bar: ~S" 3 4)`), 'foo: 3, bar: 4')
    })

    it('(format "~S\\n" (list 1 2 3 4)) →  "(1 2 3 4)\\n"', function () {
      assert.strictEqual(schemy.evaluate(`(format "~S\\n" (list 1 2 3 4))`), '(1 2 3 4)\n')
    })

    it('(format #t "foo ~S" "bar") → unspecified', function () {
      assert.strictEqual(schemy.evaluate(`(format #t "foo ~S" "bar")`), undefined)
    })

    it('(format #t "~S\\n" (list 1 2 3 4)) → unspecified', function () {
      assert.strictEqual(schemy.evaluate(`(format #t "~S\\n" (list 1 2 3 4))`), undefined)
    })

    it('supports ~A, ~%, and ~~ placeholders', function () {
      assert.strictEqual(schemy.evaluate('(format "~A ~S~%~~" 1 2)'), '1 2\n~')
    })
  })

  describe('error', function () {
    it('raises a formatted message', function () {
      assert.strictEqual(schemy.evaluate('(error "boom" 42)'), 'boom 42')
    })

    it('requires at least one argument', function () {
      assert.strictEqual(schemy.evaluate('(error)'), "Error: 'error' requires at least 1 argument. Given: 0 arguments")
    })
  })
})

describe('format validation and printing', function () {
  it('prints with format #t', function () {
    const output = []
    const localSchemy = new Schemy()

    const result = localSchemy.evaluate('(format #t "foo ~S" "bar")', {
      printer: (text) => output.push(text)
    })

    assert.strictEqual(result, undefined)
    assert.deepStrictEqual(output, ['foo "bar"'])
  })

  it('requires a pattern', function () {
    assert.strictEqual(schemy.evaluate('(format)'), "Error: 'format' requires a pattern.")
    assert.strictEqual(schemy.evaluate('(format 1)'), "Error: 'format' requires a pattern.")
  })

  it('requires a string pattern', function () {
    assert.strictEqual(schemy.evaluate('(format 1 2)'), "Error: 'format' requires a string pattern. Given: number 2")
  })

  it('requires enough arguments for placeholders', function () {
    assert.strictEqual(
      schemy.evaluate('(format "~S ~S" 1)'),
      "Error: 'format' has not enough arguments for the pattern."
    )
  })
})
