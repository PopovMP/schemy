'use strict'

const assert = require('assert')
const { describe, it } = require('node:test')
const Schemy = require('../assets/js/schemy.js').Schemy

const schemy = new Schemy()

describe('define-values', function () {
  it('define one value', function () {
    assert.strictEqual(
      schemy.evaluate(`
			(define-values (a) (values 42))
			a
        `),
      42
    )
  })

  it('define two values', function () {
    assert.strictEqual(
      schemy.evaluate(`
			(define-values (a b) (values 3 4))
			(+ a b)
        `),
      7
    )
  })

  it('define three values', function () {
    assert.strictEqual(
      schemy.evaluate(`
			(define-values (a b c) (values 3 4 5))
			(- (* a b) c)
        `),
      7
    )
  })
})

describe('define-values validation', function () {
  it('zero values', function () {
    assert.strictEqual(
      schemy.evaluate(`
        (define-values () (values))
        42
      `),
      42
    )
  })

  it('non-values expression', function () {
    assert.strictEqual(schemy.evaluate(`(define-values (a) 5)`), "Error: Multiple values required in 'define-values'")
  })

  it('too few values', function () {
    assert.strictEqual(
      schemy.evaluate(`(define-values (a b) (values 1))`),
      'Error: Values count does not match. Required: 2, got: 1'
    )
  })

  it('too many values', function () {
    assert.strictEqual(
      schemy.evaluate(`(define-values (a) (values 1 2))`),
      'Error: Values count does not match. Required: 1, got: 2'
    )
  })

  it('improper syntax', function () {
    assert.strictEqual(
      schemy.evaluate(`(define-values a (values 1))`),
      "Error: Improper 'define-values' syntax. Given: (define-values a (values 1))"
    )
  })

  it('non-symbol formal', function () {
    assert.strictEqual(
      schemy.evaluate(`(define-values (5) (values 1))`),
      "Error: Improper 'define-values' syntax. Given: (define-values (5) (values 1))"
    )
  })

  it('duplicate formal', function () {
    assert.strictEqual(schemy.evaluate(`(define-values (a a) (values 1 2))`), 'Error: Identifier already defined: a')
  })
})
