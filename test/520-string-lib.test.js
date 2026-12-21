'use strict'

const assert = require('assert')
const { describe, it } = require('node:test')
const Schemy = require('../assets/js/schemy.js').Schemy

const schemy = new Schemy()

describe('string-lib', function () {
  describe('string', function () {
    it('evaluates a string argument', function () {
      assert.strictEqual(schemy.evaluate('(string "hello")'), 'hello')
    })

    it('requires one argument', function () {
      assert.strictEqual(schemy.evaluate('(string)'), "Error: 'string' requires 1 argument. Given: 0")
      assert.strictEqual(schemy.evaluate('(string "a" "b")'), "Error: 'string' requires 1 argument. Given: 2")
    })

    it('requires a string argument', function () {
      assert.strictEqual(schemy.evaluate('(string 1)'), "Error: 'string' requires string. Given: number 1")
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

    it('converts non-string arguments', function () {
      assert.strictEqual(schemy.evaluate('(string-append "a" 1)'), 'a1')
    })
  })

  describe('string-length', function () {
    it('empty string', function () {
      assert.strictEqual(schemy.evaluate('(string-length "")'), 0)
    })

    it('non-empty string', function () {
      assert.strictEqual(schemy.evaluate('(string-length "hello")'), 5)
    })

    it('requires a string', function () {
      assert.strictEqual(
        schemy.evaluate('(string-length 5)'),
        "Error: 'string-length' requires string. Given: number 5"
      )
    })
  })

  describe('string->number', function () {
    it('integer', function () {
      assert.strictEqual(schemy.evaluate('(string->number "42")'), 42)
    })

    it('negative decimal', function () {
      assert.strictEqual(schemy.evaluate('(string->number "-3.5")'), -3.5)
    })

    it('invalid number gives NaN', function () {
      assert.ok(Number.isNaN(schemy.evaluate('(string->number "abc")')))
    })
  })

  describe('case conversion', function () {
    it('uppercase', function () {
      assert.strictEqual(schemy.evaluate('(string->uppercase "Hello")'), 'HELLO')
    })

    it('downcase', function () {
      assert.strictEqual(schemy.evaluate('(string->downcase "Hello")'), 'hello')
    })
  })

  describe('string indexing and conversion', function () {
    it('substring', function () {
      assert.strictEqual(schemy.evaluate('(substring "hello" 1 4)'), 'ell')
      assert.strictEqual(schemy.evaluate('(substring "hello" 0 5)'), 'hello')
      assert.strictEqual(schemy.evaluate('(substring "hello" 3 2)'), "Error in 'substring': Index out of range: 3 2")
    })

    it('string-ref', function () {
      assert.strictEqual(schemy.evaluate('(string-ref "hello" 1)'), 'e')
      assert.strictEqual(schemy.evaluate('(string-ref "hello" 5)'), "Error in 'string-ref': Index out of range: 5")
    })

    it('string->list and list->string', function () {
      assert.deepStrictEqual(schemy.evaluate('(string->list "abc")'), ['a', 'b', 'c'])
      assert.strictEqual(schemy.evaluate('(list->string (list "a" "b" "c"))'), 'abc')
      assert.strictEqual(schemy.evaluate('(list->string (quote ("a" "b")))'), 'ab')
      assert.strictEqual(
        schemy.evaluate('(list->string (list "a" 1))'),
        "Error: 'list->string' requires a list of strings. Given: (a 1)"
      )
    })
  })

  describe('string comparison', function () {
    it('string=?', function () {
      assert.strictEqual(schemy.evaluate('(string=? "a" "a")'), true)
      assert.strictEqual(schemy.evaluate('(string=? "a" "b")'), false)
    })

    it('string<? and string>?', function () {
      assert.strictEqual(schemy.evaluate('(string<? "a" "b")'), true)
      assert.strictEqual(schemy.evaluate('(string>? "b" "a")'), true)
    })

    it('string-ci=?', function () {
      assert.strictEqual(schemy.evaluate('(string-ci=? "Hello" "hello")'), true)
    })
  })

  describe('string utilities', function () {
    it('string-split and string-join', function () {
      assert.deepStrictEqual(schemy.evaluate('(string-split "a,b,c" ",")'), ['a', 'b', 'c'])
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
