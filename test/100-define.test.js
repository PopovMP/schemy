'use strict'

const assert = require('assert')
const { describe, it } = require('node:test')
const Schemy = require('../assets/js/schemy.js').Schemy

const schemy = new Schemy()

describe('define', function () {
  it('(define a 1)', function () {
    assert.strictEqual(
      schemy.evaluate(`
			(define a 1)
			a                 `),
      1
    )
  })

  it('(define a (+ 1 2))', function () {
    assert.strictEqual(
      schemy.evaluate(`
			(define a (+ 1 2))
			a                 `),
      3
    )
  })

  it('(define a (list 1 2))', function () {
    assert.deepStrictEqual(
      schemy.evaluate(`
			(define a (list 1 2))
			a                 `),
      [1, 2]
    )
  })

  it('(define (foo a) a)', function () {
    assert.deepStrictEqual(
      schemy.evaluate(`
			(define (foo a) a)
			(foo 2)            `),
      2
    )
  })

  it('(define (foo) 1 2)', function () {
    assert.deepStrictEqual(
      schemy.evaluate(`
			(define (foo) 1 2)
			(foo)            `),
      2
    )
  })

  it('(define (foo . a) a)', function () {
    assert.deepStrictEqual(
      schemy.evaluate(`
			(define (foo . a) a)
			(foo 1 2)            `),
      [1, 2]
    )
  })

  it('(define (foo h . t) t)', function () {
    assert.deepStrictEqual(
      schemy.evaluate(`
			(define (foo h . t) t)
			(foo 1 2 3)            `),
      [2, 3]
    )
  })
})

describe('define validation', function () {
  it('empty define', function () {
    assert.strictEqual(schemy.evaluate('(define)'), "Error: Improper 'define' syntax. Given: (define)")
  })

  it('non-symbol name', function () {
    assert.strictEqual(schemy.evaluate('(define 5 1)'), "Error: Improper 'define' syntax. Given: (define 5 1)")
  })

  it('procedure name must be a symbol', function () {
    assert.strictEqual(schemy.evaluate('(define (5) 1)'), "Error: Improper 'define' syntax. Given: (define (5) 1)")
  })

  it('cannot define a procedure twice', function () {
    assert.strictEqual(
      schemy.evaluate(`
        (define (f) 1)
        (define (f) 2)
      `),
      'Error: Identifier already defined: f'
    )
  })
})
