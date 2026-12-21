'use strict'

const assert = require('assert')
const { describe, it } = require('node:test')
const { Schemy, SchemeSymbol } = require('../assets/js/schemy.js')

const schemy = new Schemy()
const sym = (name) => SchemeSymbol.intern(name)

describe('let-values', function () {
  it('one binding line', function () {
    assert.strictEqual(
      schemy.evaluate(`
			(let-values ([(a b) (values 3 4)])
			    (+ a b))
        `),
      7
    )
  })

  it('one binding lines', function () {
    assert.strictEqual(
      schemy.evaluate(`
			(let-values ([(a b) (values 10 7)]
			             [(c d) (values 12 8)])
			    (* (- a b) (- c d)))
        `),
      12
    )
  })
})

describe('let*-values', function () {
  it('one binding line', function () {
    assert.deepStrictEqual(
      schemy.evaluate(`
            (let ([a 'a] [b 'b] [x 'x] [y 'y])
                 (let*-values ([(a b) (values x y)]
                               [(x y) (values a b)])
                     (list a b x y)))
        `),
      [sym('x'), sym('y'), sym('x'), sym('y')]
    )
  })
})

describe('let-values validation', function () {
  it('value expressions are evaluated in the outer environment', function () {
    assert.strictEqual(
      schemy.evaluate(`
        (let-values ([(a) (values 1)]
                     [(b) (values a)])
          b)
      `),
      'Error: Unbound identifier: a'
    )
  })

  it('does not see bindings from the same let-values', function () {
    assert.strictEqual(
      schemy.evaluate(`
        (let ([a 10])
          (let-values ([(a) (values 1)]
                       [(b) (values a)])
            b))
      `),
      10
    )
  })

  it('let*-values sees previous bindings', function () {
    assert.strictEqual(
      schemy.evaluate(`
        (let*-values ([(a) (values 1)]
                      [(b) (values a)])
          b)
      `),
      1
    )
  })

  it('let-values shadows outer names', function () {
    assert.strictEqual(
      schemy.evaluate(`
        (let ([a 1])
          (let-values ([(a b) (values 2 3)])
            (+ a b)))
      `),
      5
    )
  })

  it('zero formals', function () {
    assert.strictEqual(
      schemy.evaluate(`
        (let-values ([() (values)])
          7)
      `),
      7
    )
  })

  it('let-values requires multiple values', function () {
    assert.strictEqual(schemy.evaluate(`(let-values ([(a) 5]) a)`), "Error: Multiple values required in 'let-values'")
  })

  it('let*-values requires multiple values', function () {
    assert.strictEqual(schemy.evaluate(`(let*-values ([(a) 5]) a)`), "Error: Multiple values required in 'let*-values'")
  })

  it('let-values values count mismatch', function () {
    assert.strictEqual(
      schemy.evaluate(`(let-values ([(a b) (values 1)]) a)`),
      'Error: Values count does not match. Required: 2, got: 1'
    )
  })

  it('let*-values values count mismatch', function () {
    assert.strictEqual(
      schemy.evaluate(`(let*-values ([(a b) (values 1)]) a)`),
      'Error: Values count does not match. Required: 2, got: 1'
    )
  })

  it('let-values improper binding', function () {
    assert.strictEqual(schemy.evaluate(`(let-values ([(a)]) a)`), "Error: Improper 'let-values' binding. Given: ((a))")
  })

  it('let-values non-symbol formal', function () {
    assert.strictEqual(
      schemy.evaluate(`(let-values ([(5) (values 1)]) 5)`),
      "Error: Improper 'let-values' binding. Given: ((5) (values 1))"
    )
  })
})
