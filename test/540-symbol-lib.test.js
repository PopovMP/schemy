'use strict'

const assert = require('assert')
const { describe, it } = require('node:test')
const { Schemy, SchemeSymbol, Printer } = require('../assets/js/schemy.js')

const schemy = new Schemy()
const sym = (name) => SchemeSymbol.intern(name)

describe('symbol-lib', function () {
  describe('symbol predicates and equality', function () {
    it('symbol?', function () {
      assert.strictEqual(schemy.evaluate("(symbol? 'a)"), true)
      assert.strictEqual(schemy.evaluate('(symbol? "a")'), false)
      assert.strictEqual(schemy.evaluate('(symbol? #\\a)'), false)
      assert.strictEqual(schemy.evaluate('(symbol? 1)'), false)
    })

    it('symbol=?', function () {
      assert.strictEqual(schemy.evaluate("(symbol=? 'a 'a)"), true)
      assert.strictEqual(schemy.evaluate("(symbol=? 'a 'b)"), false)
      assert.strictEqual(schemy.evaluate("(symbol=? 'a 'a 'a)"), true)
    })

    it('symbol=? requires symbols and two arguments', function () {
      assert.strictEqual(
        schemy.evaluate("(symbol=? 'a)"),
        "Error: 'symbol=?' requires at least 2 arguments. Given: 1 argument"
      )
      assert.strictEqual(schemy.evaluate('(symbol=? "a" \'a)'), "Error: 'symbol=?' requires symbol. Given: string a")
    })
  })

  describe('symbol conversions', function () {
    it('symbol->string', function () {
      assert.strictEqual(schemy.evaluate("(symbol->string 'hello)"), 'hello')
      assert.strictEqual(schemy.evaluate('(symbol->string (string->symbol "hello world"))'), 'hello world')
    })

    it('string->symbol', function () {
      assert.strictEqual(schemy.evaluate('(string->symbol "hello")'), sym('hello'))
      assert.strictEqual(schemy.evaluate('(symbol? (string->symbol "hello"))'), true)
    })

    it('symbols are interned', function () {
      assert.strictEqual(schemy.evaluate('(eq? (string->symbol "abc") \'abc)'), true)
      assert.strictEqual(schemy.evaluate('(eqv? (string->symbol "abc") \'abc)'), true)
    })

    it('conversions require the right types', function () {
      assert.strictEqual(
        schemy.evaluate('(symbol->string "a")'),
        "Error: 'symbol->string' requires symbol. Given: string a"
      )
      assert.strictEqual(
        schemy.evaluate("(string->symbol 'a)"),
        "Error: 'string->symbol' requires string. Given: symbol a"
      )
    })
  })

  describe('symbol and string separation', function () {
    it('symbols are not strings or procedures', function () {
      assert.strictEqual(schemy.evaluate("(string? 'a)"), false)
      assert.strictEqual(schemy.evaluate("(procedure? '+)"), false)
      assert.strictEqual(schemy.evaluate('(procedure? +)'), true)
    })

    it('quoted symbols round-trip through printing', function () {
      const value = sym('hello world')
      assert.strictEqual(Printer.write(value), '|hello world|')
      assert.strictEqual(schemy.evaluate('(symbol->string (quote |hello world|))'), 'hello world')
    })

    it('string->symbol with unusual names prints readably', function () {
      assert.strictEqual(schemy.evaluate('(symbol->string (string->symbol "a b"))'), 'a b')
      assert.strictEqual(schemy.evaluate('(symbol? (quote |a b|))'), true)
    })
  })
})
