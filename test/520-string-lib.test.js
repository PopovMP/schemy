'use strict'

const assert = require('assert')
const { describe, it } = require('node:test')
const { Schemy, SchemeChar } = require('../assets/js/schemy.js')

const schemy = new Schemy()
const chr = (text) => new SchemeChar(text.codePointAt(0))

describe('string-lib', function () {
  describe('string', function () {
    it('constructs a string from no characters', function () {
      assert.strictEqual(schemy.evaluate('(string)'), '')
    })

    it('constructs a string from characters', function () {
      assert.strictEqual(schemy.evaluate('(string #\\h #\\e #\\l #\\l #\\o)'), 'hello')
    })

    it('requires character arguments', function () {
      assert.strictEqual(schemy.evaluate('(string "a")'), "Error: 'string' requires char. Given: string a")
      assert.strictEqual(schemy.evaluate('(string 1)'), "Error: 'string' requires char. Given: number 1")
    })
  })

  describe('make-string', function () {
    it('makes a string filled with a char', function () {
      assert.strictEqual(schemy.evaluate('(make-string 3 #\\x)'), 'xxx')
    })

    it('fills with space by default', function () {
      assert.strictEqual(schemy.evaluate('(make-string 2)'), '  ')
    })

    it('validates the size', function () {
      assert.strictEqual(
        schemy.evaluate('(make-string -1 #\\x)'),
        "Error: 'make-string' requires a non-negative integer size. Given: -1"
      )
      assert.strictEqual(
        schemy.evaluate('(make-string 2.5 #\\x)'),
        "Error: 'make-string' requires a non-negative integer size. Given: 2.5"
      )
    })
  })

  describe('string-append', function () {
    it('no arguments', function () {
      assert.strictEqual(schemy.evaluate('(string-append)'), '')
    })

    it('one argument', function () {
      assert.strictEqual(schemy.evaluate('(string-append "a")'), 'a')
    })

    it('multiple arguments', function () {
      assert.strictEqual(schemy.evaluate('(string-append "a" "b" "c")'), 'abc')
    })

    it('requires string arguments', function () {
      assert.strictEqual(
        schemy.evaluate('(string-append "a" 1)'),
        "Error: 'string-append' requires string. Given: number 1"
      )
    })
  })

  describe('string-length', function () {
    it('empty string', function () {
      assert.strictEqual(schemy.evaluate('(string-length "")'), 0)
    })

    it('non-empty string', function () {
      assert.strictEqual(schemy.evaluate('(string-length "hello")'), 5)
    })

    it('counts code points', function () {
      assert.strictEqual(schemy.evaluate('(string-length "hé😀")'), 3)
    })

    it('requires a string', function () {
      assert.strictEqual(
        schemy.evaluate('(string-length 5)'),
        "Error: 'string-length' requires string. Given: number 5"
      )
    })
  })

  describe('string->number and number->string', function () {
    it('integer', function () {
      assert.strictEqual(schemy.evaluate('(string->number "42")'), 42)
    })

    it('negative decimal', function () {
      assert.strictEqual(schemy.evaluate('(string->number "-3.5")'), -3.5)
    })

    it('invalid number gives #f', function () {
      assert.strictEqual(schemy.evaluate('(string->number "abc")'), false)
    })

    it('supports radix prefixes and explicit radix', function () {
      assert.strictEqual(schemy.evaluate('(string->number "#x10")'), 16)
      assert.strictEqual(schemy.evaluate('(string->number "ff" 16)'), 255)
      assert.strictEqual(schemy.evaluate('(string->number "101" 2)'), 5)
    })

    it('number->string', function () {
      assert.strictEqual(schemy.evaluate('(number->string 42)'), '42')
      assert.strictEqual(schemy.evaluate('(number->string 255 16)'), 'ff')
    })
  })

  describe('case conversion', function () {
    it('uppercase', function () {
      assert.strictEqual(schemy.evaluate('(string->uppercase "Hello")'), 'HELLO')
      assert.strictEqual(schemy.evaluate('(string-upcase "Hello")'), 'HELLO')
    })

    it('downcase', function () {
      assert.strictEqual(schemy.evaluate('(string->downcase "Hello")'), 'hello')
      assert.strictEqual(schemy.evaluate('(string-downcase "Hello")'), 'hello')
    })
  })

  describe('string indexing and conversion', function () {
    it('substring uses code point indexes', function () {
      assert.strictEqual(schemy.evaluate('(substring "hello" 1 4)'), 'ell')
      assert.strictEqual(schemy.evaluate('(substring "hello" 0 5)'), 'hello')
      assert.strictEqual(schemy.evaluate('(substring "a😀b" 1 2)'), '😀')
      assert.strictEqual(schemy.evaluate('(substring "hello" 3 2)'), "Error in 'substring': Index out of range: 3 2")
    })

    it('string-ref returns a char', function () {
      assert.deepStrictEqual(schemy.evaluate('(string-ref "hello" 1)'), chr('e'))
      assert.strictEqual(schemy.evaluate('(char? (string-ref "hello" 1))'), true)
      assert.strictEqual(schemy.evaluate('(string-ref "hello" 5)'), "Error in 'string-ref': Index out of range: 5")
    })

    it('string->list returns chars and list->string accepts chars', function () {
      assert.deepStrictEqual(schemy.evaluate('(string->list "abc")'), [chr('a'), chr('b'), chr('c')])
      assert.deepStrictEqual(schemy.evaluate('(string->list "a😀b" 1 2)'), [chr('😀')])
      assert.strictEqual(schemy.evaluate('(string-copy "a😀b" 1 2)'), '😀')
      assert.strictEqual(schemy.evaluate('(list->string (list #\\a #\\b #\\c))'), 'abc')
      assert.strictEqual(schemy.evaluate("(list->string '(#\\a #\\b))"), 'ab')
      assert.strictEqual(
        schemy.evaluate('(list->string (list #\\a 1))'),
        "Error: 'list->string' requires char. Given: number 1"
      )
    })
  })

  describe('string comparison', function () {
    it('string=?', function () {
      assert.strictEqual(schemy.evaluate('(string=? "a" "a")'), true)
      assert.strictEqual(schemy.evaluate('(string=? "a" "b")'), false)
      assert.strictEqual(schemy.evaluate('(string=? "a" "a" "a")'), true)
    })

    it('string<?, string>?, string<=?, string>=?', function () {
      assert.strictEqual(schemy.evaluate('(string<? "a" "b")'), true)
      assert.strictEqual(schemy.evaluate('(string>? "b" "a")'), true)
      assert.strictEqual(schemy.evaluate('(string<=? "a" "a")'), true)
      assert.strictEqual(schemy.evaluate('(string>=? "a" "a")'), true)
      assert.strictEqual(schemy.evaluate('(string<? "a" "b" "c")'), true)
    })

    it('case-insensitive comparisons', function () {
      assert.strictEqual(schemy.evaluate('(string-ci=? "Hello" "hello")'), true)
      assert.strictEqual(schemy.evaluate('(string-ci=? "Hello" "world")'), false)
      assert.strictEqual(schemy.evaluate('(string-ci<? "a" "B")'), true)
      assert.strictEqual(schemy.evaluate('(string-ci>=? "A" "a")'), true)
    })
  })

  describe('string utilities', function () {
    it('string-split and string-join', function () {
      assert.deepStrictEqual(schemy.evaluate('(string-split "a,b,c" ",")'), ['a', 'b', 'c'])
      assert.deepStrictEqual(schemy.evaluate('(string-split "ab" "")'), ['a', 'b'])
      assert.strictEqual(schemy.evaluate('(string-join (list "a" "b" "c") "-")'), 'a-b-c')
      assert.strictEqual(schemy.evaluate('(string-join (quote ("a" "b")) "-")'), 'a-b')
    })

    it('string-trim', function () {
      assert.strictEqual(schemy.evaluate('(string-trim "  hello  ")'), 'hello')
    })

    it('starts-with? and ends-with?', function () {
      assert.strictEqual(schemy.evaluate('(starts-with? "hello" "he")'), true)
      assert.strictEqual(schemy.evaluate('(starts-with? "hello" "lo")'), false)
      assert.strictEqual(schemy.evaluate('(ends-with? "hello" "lo")'), true)
    })
  })
})
