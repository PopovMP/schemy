'use strict'

const assert = require('assert')
const { describe, it } = require('node:test')
const Schemy = require('../assets/js/schemy.js').Schemy

const schemy = new Schemy()

describe('do', function () {
  it('no body', function () {
    assert.strictEqual(
      schemy.evaluate(`
				(do ([a 0 (+ a 1)])
					((= a 5) a))
		`),
      5
    )
  })

  it('no steps', function () {
    assert.strictEqual(
      schemy.evaluate(`
				(do ([a 0])
					((= a 5) a)
					(set! a (+ a 1)))
		`),
      5
    )
  })

  it('multiple return expressions', function () {
    assert.strictEqual(
      schemy.evaluate(`
				(do ([a 0 (+ a 1)])
					((= a 5)
						(+ 2 3)
						42
						 a))
		`),
      5
    )
  })

  it('no return expressions', function () {
    assert.strictEqual(
      schemy.evaluate(`
				(do ([a 0 (+ a 1)])
					((= a 5)))
		`),
      undefined
    )
  })

  it('make reversed range', function () {
    assert.deepStrictEqual(
      schemy.evaluate(`
		(do ([i 0 (+ i 1)]
			 [lst '() (cons i lst)])
		    ((= i 5) lst))
		`),
      [4, 3, 2, 1, 0]
    )
  })

  it('sum list', function () {
    assert.strictEqual(
      schemy.evaluate(`
			(let ([x '(1 3 5 7 9)])
				(do ([x x (cdr x)]
					 [sum 0 (+ sum (car x))])
					((null? x) sum)))
		`),
      25
    )
  })
})

describe('do validation and semantics', function () {
  it('steps are evaluated simultaneously', function () {
    assert.deepStrictEqual(
      schemy.evaluate(`
        (do ([a 1 b]
             [b 2 a])
            ((= a 2) (list a b)))
      `),
      [2, 1]
    )
  })

  it('inits are evaluated outside the do bindings', function () {
    assert.strictEqual(
      schemy.evaluate(`
        (define a 10)
        (do ([a 1]
             [b a])
            ((= a 1) b))
      `),
      10
    )
  })

  it('requires bindings', function () {
    assert.strictEqual(schemy.evaluate('(do 5 ((#t) 1))'), "Error: Improper 'do' bindings. Given: 5")
  })

  it('improper binding', function () {
    assert.strictEqual(schemy.evaluate('(do ([a]) ((#t) 1))'), "Error: Improper 'do' binding. Given: (a)")
  })

  it('binding with too many elements', function () {
    assert.strictEqual(schemy.evaluate('(do ([a 1 2 3]) ((#t) 1))'), "Error: Improper 'do' binding. Given: (a 1 2 3)")
  })

  it('missing test clause', function () {
    assert.strictEqual(schemy.evaluate('(do ([a 1]))'), "Error: Improper 'do' syntax. Given: (do ((a 1)))")
  })

  it('test clause cannot be empty', function () {
    assert.strictEqual(schemy.evaluate('(do ([a 1]) ())'), "Error: Improper 'do' test clause. Given: ()")
  })
})
