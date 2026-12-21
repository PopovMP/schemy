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
})
