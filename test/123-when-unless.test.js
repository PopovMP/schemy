'use strict'

const assert = require('assert')
const { describe, it } = require('node:test')
const Schemy = require('../assets/js/schemy.js').Schemy

const schemy = new Schemy()

describe('when', function () {
  it('returns the last expression value', function () {
    assert.strictEqual(schemy.evaluate('(when #t 5)'), 5)
  })

  it('evaluates multiple expressions in order', function () {
    assert.strictEqual(schemy.evaluate('(when #t 1 2 3)'), 3)
  })

  it('skips body when false', function () {
    assert.strictEqual(schemy.evaluate('(when #f 5)'), undefined)
  })

  it('does not evaluate skipped side effects', function () {
    assert.strictEqual(
      schemy.evaluate(`
        (define a 1)
        (when #f (set! a 2))
        a
      `),
      1
    )
  })

  it('definitions stay in the when scope', function () {
    assert.strictEqual(
      schemy.evaluate(`
        (begin
          (when #t (define a 1))
          a)
      `),
      'Error: Unbound identifier: a'
    )
  })

  it('returns a closure with its scope', function () {
    assert.strictEqual(schemy.evaluate('((when #t (define a 7) (lambda () a)))'), 7)
  })

  it('empty', function () {
    assert.strictEqual(schemy.evaluate('(when)'), "Error: Empty 'when'")
  })

  it('empty body', function () {
    assert.strictEqual(schemy.evaluate('(when #t)'), "Error: Empty 'when' body")
  })
})

describe('unless', function () {
  it('returns the last expression value', function () {
    assert.strictEqual(schemy.evaluate('(unless #f 5)'), 5)
  })

  it('evaluates multiple expressions in order', function () {
    assert.strictEqual(schemy.evaluate('(unless #f 1 2 3)'), 3)
  })

  it('skips body when true', function () {
    assert.strictEqual(schemy.evaluate('(unless #t 5)'), undefined)
  })

  it('does not evaluate skipped side effects', function () {
    assert.strictEqual(
      schemy.evaluate(`
        (define a 1)
        (unless #t (set! a 2))
        a
      `),
      1
    )
  })

  it('returns a closure with its scope', function () {
    assert.strictEqual(schemy.evaluate('((unless #f (define a 8) (lambda () a)))'), 8)
  })

  it('empty', function () {
    assert.strictEqual(schemy.evaluate('(unless)'), "Error: Empty 'unless'")
  })

  it('empty body', function () {
    assert.strictEqual(schemy.evaluate('(unless #f)'), "Error: Empty 'unless' body")
  })
})
