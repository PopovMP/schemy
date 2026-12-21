'use strict'

const assert = require('assert')
const { describe, it } = require('node:test')
const { Schemy, Parser, SchemeSymbol } = require('../assets/js/schemy.js')

const schemy = new Schemy()
const parser = new Parser()
const sym = (name) => SchemeSymbol.intern(name)

describe('quote', function () {
  it('(quote a) -> a', function () {
    assert.strictEqual(schemy.evaluate(` (quote a) `), sym('a'))
  })

  it('(quote 1) -> 1', function () {
    assert.strictEqual(schemy.evaluate(` (quote 1) `), 1)
  })

  it('(quote "a") -> "a"', function () {
    assert.strictEqual(schemy.evaluate(` (quote "a") `), 'a')
  })

  it('(quote #\\a) -> #\\a', function () {
    assert.strictEqual(schemy.evaluate(` (quote #\\a) `).value, 'a')
  })

  it('(quote (a 1)) -> (a 1)', function () {
    assert.deepStrictEqual(schemy.evaluate(` (quote (a 1)) `), [sym('a'), 1])
  })

  it('(quote (list a 1)) -> (list a 1)', function () {
    assert.deepStrictEqual(schemy.evaluate(` (quote (list a 1)) `), [sym('list'), sym('a'), 1])
  })
})

describe("' quote abbreviation", function () {
  it("'a -> a", function () {
    assert.strictEqual(schemy.evaluate(`'a`), sym('a'))
  })

  it(" 'a -> a", function () {
    assert.strictEqual(schemy.evaluate(` 'a `), sym('a'))
  })

  it(" ''a -> (quote a)", function () {
    assert.deepStrictEqual(schemy.evaluate(` ''a `), [sym('quote'), sym('a')])
  })

  it(" (cons 'a '()) -> (a)", function () {
    assert.deepStrictEqual(schemy.evaluate(` (cons 'a '()) `), [sym('a')])
  })

  it(" (cons 'a 'b) -> (a  b)", function () {
    assert.deepStrictEqual(schemy.evaluate(` (cons 'a 'b) `), [sym('a'), sym('b')])
  })

  it(" '(a) -> (a)", function () {
    assert.deepStrictEqual(schemy.evaluate(` '(a) `), [sym('a')])
  })

  it(" ''(a) -> (a)", function () {
    assert.deepStrictEqual(schemy.evaluate(` ''(a) `), [sym('quote'), [sym('a')]])
  })

  it(" '(a b 1) -> '(a b 1)", function () {
    assert.deepStrictEqual(schemy.evaluate(` '(a b 1) `), [sym('a'), sym('b'), 1])
  })

  it(" '(a 'b 1) -> '(a 'b 1)", function () {
    assert.deepStrictEqual(schemy.evaluate(` '(a 'b 1) `), [sym('a'), [sym('quote'), sym('b')], 1])
  })
})

describe('nested quote abbrev', function () {
  it("'('(1))", function () {
    assert.deepStrictEqual(schemy.evaluate(` '('(1)) `), [[sym('quote'), [1]]])
  })

  it("'('(1) 2) text", function () {
    assert.strictEqual(
      parser.expandListAbbreviation(parser.tokenize(` '('(1) 2) `), "'", 'quote').join(' '),
      '( quote ( ( quote ( 1 ) ) 2 ) )'
    )
  })

  it("'('(1 2 3) 2) text", function () {
    assert.strictEqual(
      parser.expandListAbbreviation(parser.tokenize(` '('(1 2 3) 2) `), "'", 'quote').join(' '),
      '( quote ( ( quote ( 1 2 3 ) ) 2 ) )'
    )
  })

  it("'('(1) 2)", function () {
    assert.deepStrictEqual(schemy.evaluate(` '('(1) 2) `), [[sym('quote'), [1]], 2])
  })

  it("'('(1 2 3) 2)", function () {
    assert.deepStrictEqual(schemy.evaluate(` '('(1 2 3) 2) `), [[sym('quote'), [1, 2, 3]], 2])
  })

  it("'(1 '(2 '(3)) 4)", function () {
    assert.deepStrictEqual(schemy.evaluate(` '(1 '(2 '(3)) 4) `), [1, [sym('quote'), [2, [sym('quote'), [3]]]], 4])
  })
})

describe('quote validation', function () {
  it('requires one argument', function () {
    assert.strictEqual(schemy.evaluate('(quote)'), "Error: 'quote' requires 1 argument. Given: 0")
  })

  it('rejects extra arguments', function () {
    assert.strictEqual(schemy.evaluate('(quote a b)'), "Error: 'quote' requires 1 argument. Given: 2")
  })

  it('quotes empty list', function () {
    assert.deepStrictEqual(schemy.evaluate('(quote ())'), [])
  })
})
