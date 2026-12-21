'use strict'

const assert = require('assert')
const { describe, it } = require('node:test')
const Schemy = require('../assets/js/schemy.js').Schemy

const schemy = new Schemy()

describe('case', function () {
  it('One clause with number', function () {
    assert.strictEqual(
      schemy.evaluate(`
            (case 1
                ((1 2 3) "ok") )            `),
      'ok'
    )
  })

  it('One clause with expression', function () {
    assert.strictEqual(
      schemy.evaluate(`
            (case (+ 1 2)
                ((1 2 3) "ok") )            `),
      'ok'
    )
  })

  it('do not evaluate datum', function () {
    assert.strictEqual(
      schemy.evaluate(`
            (case 'x
               [(x) "ex"]
               [('x) "quoted ex"]) `),
      'ex'
    )
  })

  it('when there is no match, returns unspecified', function () {
    assert.strictEqual(
      schemy.evaluate(`
            (case 3
                [(2) "ok"])                `),
      undefined
    )
  })

  it('Two clauses', function () {
    assert.strictEqual(
      schemy.evaluate(` 
            (define n 2)
            (define type (case n
	                         [(0 2 4 6 8) "even"]
	                         [(1 3 5 7 9)  "odd"]))
            type                            `),
      'even'
    )
  })

  it('Else', function () {
    assert.strictEqual(
      schemy.evaluate(` 
            (define n "hello")
            (define type (case n
                            [(0 2 4 6 8) "even"]
                            [(1 3 5 7 9)  "odd"]
                            [else "mhm"]))
            type                            `),
      'mhm'
    )
  })

  it('Not a case', function () {
    assert.strictEqual(
      schemy.evaluate(` 
            (define n "hello")
            (define type (case n
                            [(0 2 4 6 8) "even"]
                            [(1 3 5 7 9)  "odd"]))
            type                            `),
      'Error: Cannot set unspecified value to identifier: type.'
    )
  })

  it('multiple expressions', function () {
    assert.strictEqual(
      schemy.evaluate(`
            (case 1
                [(1) 1 2 3])               `),
      3
    )
  })

  it('symbol', function () {
    assert.strictEqual(
      schemy.evaluate(`
            (case 'a
                [(a) "A"])               `),
      'A'
    )
  })

  it('string matches a string datum, not a symbol datum', function () {
    assert.strictEqual(
      schemy.evaluate(`
            (case "a"
                (("a") "A"))               `),
      'A'
    )
    assert.strictEqual(
      schemy.evaluate(`
            (case "a"
                ((a) "A"))               `),
      undefined
    )
  })

  it('match [', function () {
    assert.strictEqual(
      schemy.evaluate(`
            (case "["
                [("[") 3])               `),
      3
    )
  })

  it('match ]', function () {
    assert.strictEqual(
      schemy.evaluate(`
            (case "]"
                [("]") 3])               `),
      3
    )
  })
})

describe('case validation', function () {
  it('string datum', function () {
    assert.strictEqual(schemy.evaluate('(case "a" (("a") "A"))'), 'A')
  })

  it('improper clause', function () {
    assert.strictEqual(schemy.evaluate('(case 1 5)'), "Error: Improper 'case' clause. Given: 5")
  })

  it('datum must be in a list', function () {
    assert.strictEqual(schemy.evaluate('(case 1 (2 "x"))'), "Error: 'case' requires datum to be in a list. Given: 2")
  })

  it('clause requires expressions', function () {
    assert.strictEqual(
      schemy.evaluate('(case 1 ((1)))'),
      "Error: 'case' requires a clause with one or more expressions."
    )
  })
})

describe('case =>', function () {
  it('passes the key to the procedure', function () {
    assert.strictEqual(
      schemy.evaluate(`
        (case 5
          ((1 2) 10)
          ((5) => (lambda (x) (* x 2)))
          (else 0))        `),
      10
    )
  })

  it('else => receives the key', function () {
    assert.strictEqual(
      schemy.evaluate(`
        (case 9
          ((1 2) 10)
          (else => (lambda (x) (+ x 1))))        `),
      10
    )
  })
})
