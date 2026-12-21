'use strict'

const assert = require('assert')
const { describe, it } = require('node:test')
const { Schemy, SchemeChar, SchemeSymbol } = require('../assets/js/schemy.js')

const schemy = new Schemy()
const chr = (text) => new SchemeChar(text.codePointAt(0))
const sym = (name) => SchemeSymbol.intern(name)

describe('char-lib', function () {
  describe('character comparison', function () {
    it('char=?', function () {
      assert.strictEqual(schemy.evaluate('(char=? #\\a #\\a)'), true)
      assert.strictEqual(schemy.evaluate('(char=? #\\a #\\b)'), false)
      assert.strictEqual(schemy.evaluate('(char=? #\\a #\\a #\\a)'), true)
    })

    it('ordering comparisons', function () {
      assert.strictEqual(schemy.evaluate('(char<? #\\a #\\b)'), true)
      assert.strictEqual(schemy.evaluate('(char<? #\\b #\\a)'), false)
      assert.strictEqual(schemy.evaluate('(char>? #\\b #\\a)'), true)
      assert.strictEqual(schemy.evaluate('(char<=? #\\a #\\a)'), true)
      assert.strictEqual(schemy.evaluate('(char>=? #\\a #\\a)'), true)
      assert.strictEqual(schemy.evaluate('(char<? #\\a #\\b #\\c)'), true)
    })

    it('case-insensitive comparisons', function () {
      assert.strictEqual(schemy.evaluate('(char-ci=? #\\A #\\a)'), true)
      assert.strictEqual(schemy.evaluate('(char-ci<? #\\A #\\b)'), true)
      assert.strictEqual(schemy.evaluate('(char-ci>? #\\b #\\A)'), true)
      assert.strictEqual(schemy.evaluate('(char-ci<=? #\\A #\\a)'), true)
      assert.strictEqual(schemy.evaluate('(char-ci>=? #\\a #\\A)'), true)
    })

    it('requires at least two chars', function () {
      assert.strictEqual(
        schemy.evaluate('(char=? #\\a)'),
        "Error: 'char=?' requires at least 2 arguments. Given: 1 argument"
      )
      assert.strictEqual(schemy.evaluate('(char=? #\\a "a")'), "Error: 'char=?' requires char. Given: string a")
    })
  })

  describe('character conversions', function () {
    it('char->integer and integer->char', function () {
      assert.strictEqual(schemy.evaluate('(char->integer #\\A)'), 65)
      assert.strictEqual(schemy.evaluate('(char->integer #\\x1f600)'), 0x1f600)
      assert.deepStrictEqual(schemy.evaluate('(integer->char 66)'), chr('B'))
      assert.deepStrictEqual(schemy.evaluate('(integer->char #x1f600)'), chr('😀'))
    })

    it('char->string', function () {
      assert.strictEqual(schemy.evaluate('(char->string #\\a)'), 'a')
    })

    it('validates codepoints', function () {
      assert.strictEqual(schemy.evaluate('(integer->char -1)'), 'Error: Invalid character code point: -1')
      assert.strictEqual(schemy.evaluate('(integer->char 1114112)'), 'Error: Invalid character code point: 1114112')
    })
  })

  describe('character case and classification', function () {
    it('char-upcase and char-downcase', function () {
      assert.deepStrictEqual(schemy.evaluate('(char-upcase #\\a)'), chr('A'))
      assert.deepStrictEqual(schemy.evaluate('(char-downcase #\\A)'), chr('a'))
      assert.deepStrictEqual(schemy.evaluate('(char-upcase #\\1)'), chr('1'))
    })

    it('classification predicates', function () {
      assert.strictEqual(schemy.evaluate('(char-alphabetic? #\\a)'), true)
      assert.strictEqual(schemy.evaluate('(char-alphabetic? #\\1)'), false)
      assert.strictEqual(schemy.evaluate('(char-numeric? #\\1)'), true)
      assert.strictEqual(schemy.evaluate('(char-whitespace? #\\space)'), true)
      assert.strictEqual(schemy.evaluate('(char-upper-case? #\\A)'), true)
      assert.strictEqual(schemy.evaluate('(char-lower-case? #\\a)'), true)
    })
  })

  describe('character type separation', function () {
    it('char? and equality', function () {
      assert.strictEqual(schemy.evaluate('(char? #\\a)'), true)
      assert.strictEqual(schemy.evaluate('(char? "a")'), false)
      assert.strictEqual(schemy.evaluate("(char? 'a)"), false)
      assert.strictEqual(schemy.evaluate('(eqv? #\\a #\\a)'), true)
      assert.strictEqual(schemy.evaluate('(equal? #\\a #\\a)'), true)
      assert.strictEqual(schemy.evaluate('(eq? #\\a #\\b)'), false)
    })

    it('symbols and chars are distinct', function () {
      assert.strictEqual(schemy.evaluate('(symbol? #\\a)'), false)
      assert.strictEqual(schemy.evaluate('(char? (string->symbol "a"))'), false)
      assert.notStrictEqual(schemy.evaluate('#\\a'), sym('a'))
    })
  })
})
