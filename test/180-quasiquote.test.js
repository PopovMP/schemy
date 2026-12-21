'use strict'

const assert = require('assert')
const { describe, it } = require('node:test')
const { Schemy, SchemeSymbol } = require('../assets/js/schemy.js')

const schemy = new Schemy()
const sym = (name) => SchemeSymbol.intern(name)

describe('quasiquote', function () {
  it('atom', function () {
    assert.strictEqual(schemy.evaluate('`a'), sym('a'))
  })

  it('number', function () {
    assert.strictEqual(schemy.evaluate('`1'), 1)
  })

  it('empty list', function () {
    assert.deepStrictEqual(schemy.evaluate('`()'), [])
  })

  it('list', function () {
    assert.deepStrictEqual(schemy.evaluate('`(a b 1)'), [sym('a'), sym('b'), 1])
  })

  it('nested list', function () {
    assert.deepStrictEqual(schemy.evaluate('`(a (b c) 1)'), [sym('a'), [sym('b'), sym('c')], 1])
  })

  it('unquote expression', function () {
    assert.deepStrictEqual(schemy.evaluate('`(a ,(+ 1 2) b)'), [sym('a'), 3, sym('b')])
  })

  it('unquote variable', function () {
    assert.deepStrictEqual(
      schemy.evaluate(`
        (define x 10)
        \`(a ,x)
      `),
      [sym('a'), 10]
    )
  })

  it('unquote in nested list', function () {
    assert.deepStrictEqual(schemy.evaluate('(quasiquote (a (b ,(+ 1 2))))'), [sym('a'), [sym('b'), 3]])
  })

  it('unquote-splicing', function () {
    assert.deepStrictEqual(schemy.evaluate('`(a ,@(list 1 2) b)'), [sym('a'), 1, 2, sym('b')])
  })

  it('unquote-splicing empty list', function () {
    assert.deepStrictEqual(schemy.evaluate("`(a ,@'() b)"), [sym('a'), sym('b')])
  })

  it('unquote-splicing at the end', function () {
    assert.deepStrictEqual(schemy.evaluate('`(a ,@(list 1 2))'), [sym('a'), 1, 2])
  })

  it('unquote-splicing requires a list', function () {
    assert.strictEqual(schemy.evaluate('`(a ,@5)'), "Error: 'unquote-splicing' requires a list. Given: number 5")
  })

  it('unquote-splicing requires a list context', function () {
    assert.strictEqual(schemy.evaluate('`,@(list 1 2)'), "Error: 'unquote-splicing' requires a list context.")
  })

  it('nested quasiquote keeps unquote', function () {
    assert.deepStrictEqual(
      schemy.evaluate(`
        (define x 10)
        (define y 20)
        \`(a \`(b ,x) ,y)
      `),
      [sym('a'), [sym('quasiquote'), [sym('b'), [sym('unquote'), sym('x')]]], 20]
    )
  })

  it('quoted data is not evaluated', function () {
    assert.deepStrictEqual(schemy.evaluate('`(a "b" c)'), [sym('a'), 'b', sym('c')])
  })

  it('quotes symbols, strings and chars as distinct types', function () {
    assert.deepStrictEqual(schemy.evaluate('`(a "b" #\\c)'), [sym('a'), 'b', schemy.evaluate('#\\c')])
  })

  it('requires one argument', function () {
    assert.strictEqual(schemy.evaluate('(quasiquote)'), "Error: 'quasiquote' requires 1 argument. Given: 0")
  })

  it('rejects extra arguments', function () {
    assert.strictEqual(schemy.evaluate('(quasiquote a b)'), "Error: 'quasiquote' requires 1 argument. Given: 2")
  })
})
