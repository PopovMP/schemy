'use strict'

const assert = require('assert')
const { describe, it } = require('node:test')
const Schemy = require('../assets/js/schemy.js').Schemy

const schemy = new Schemy()

describe('and', function () {
  it('no arguments', function () {
    assert.strictEqual(schemy.evaluate('(and)'), true)
  })

  it('one argument', function () {
    assert.strictEqual(schemy.evaluate('(and 5)'), 5)
  })

  it('all truthy returns last', function () {
    assert.strictEqual(schemy.evaluate('(and 1 2 3 4)'), 4)
  })

  it('returns first faulty', function () {
    assert.strictEqual(schemy.evaluate('(and 1 2 #f 4)'), false)
  })

  it('short circuits on false', function () {
    assert.strictEqual(schemy.evaluate('(and #f unbound)'), false)
  })

  it('empty list is truthy', function () {
    assert.deepStrictEqual(schemy.evaluate(`(and '() 5)`), 5)
  })
})

describe('or', function () {
  it('no arguments', function () {
    assert.strictEqual(schemy.evaluate('(or)'), false)
  })

  it('one argument', function () {
    assert.strictEqual(schemy.evaluate('(or 5)'), 5)
  })

  it('returns first truthy', function () {
    assert.strictEqual(schemy.evaluate('(or #f #f 3 4)'), 3)
  })

  it('returns last value when all are faulty', function () {
    assert.strictEqual(schemy.evaluate('(or #f #f)'), false)
  })

  it('short circuits on truthy', function () {
    assert.strictEqual(schemy.evaluate('(or #t unbound)'), true)
  })
})
