'use strict'

const assert = require('assert')
const { describe, it } = require('node:test')
const Schemy = require('../assets/js/schemy.js').Schemy

const schemy = new Schemy()

describe('let', function () {
  it('(let () 5)', function () {
    assert.strictEqual(
      schemy.evaluate(`
				(let () 5)
		`),
      5
    )
  })

  it('(let ([a 5]) a)', function () {
    assert.strictEqual(
      schemy.evaluate(`
				(let ([a 5]) a)
		`),
      5
    )
  })

  it('(let ([a 5] [b a]) b) ; Exception', function () {
    assert.strictEqual(
      schemy.evaluate(`
				(let ([a 5] [b a]) b)
		`),
      'Error: Unbound identifier: a'
    )
  })
})

describe('let*', function () {
  it('(let* () 5)', function () {
    assert.strictEqual(
      schemy.evaluate(`
			(let* () 5)
		`),
      5
    )
  })

  it('(let* ([a 5]) a)', function () {
    assert.strictEqual(
      schemy.evaluate(`
			(let* ([a 5]) a)
		`),
      5
    )
  })

  it('(let* ([a 5] [b a]) b)', function () {
    assert.strictEqual(
      schemy.evaluate(`
			(let* ([a 5] [b a]) b)
		`),
      5
    )
  })
})

describe('letrec', function () {
  it('(letrec () 5)', function () {
    assert.strictEqual(
      schemy.evaluate(`
			(letrec () 5)
		`),
      5
    )
  })

  it('(letrec ([a 5]) a)', function () {
    assert.strictEqual(
      schemy.evaluate(`
			(letrec ([a 5]) a)
		`),
      5
    )
  })

  it('(letrec ([a 5] [b a]) b) ; Exception', function () {
    assert.strictEqual(
      schemy.evaluate(`
				(letrec ([a 5] [b a]) b)
		`),
      'Error: Unspecified value of identifier: a'
    )
  })

  it('Mutual recursion', function () {
    assert.strictEqual(
      schemy.evaluate(`
			(letrec
			    ([even? (lambda (n)
			                (if (= n 0)
			                     #t
			                     (odd? (- n 1))))]
			     [odd? (lambda (n)
			               (if (= n 0)
			                   #f
			                   (even? (- n 1))))])
			    (even? 87))
		`),
      false
    )
  })

  it('mixed binding => Exception', function () {
    assert.strictEqual(
      schemy.evaluate(`
			(letrec ([a 5] [b a]) b)
		`),
      'Error: Unspecified value of identifier: a'
    )
  })
})

describe('letrec*', function () {
  it('letrec* example', function () {
    assert.strictEqual(
      schemy.evaluate(`
			(letrec* ([p (lambda (x)
                             (+ 1 (q (- x 1))))]
                      [q (lambda (y)
                             (if (zero? y)
                                 0
                                 (+ 1 (p (- y 1)))))]
                      [x (p 5)]
                      [y     x])
                     y)
		`),
      5
    )
  })
})

describe('named let', function () {
  it('no bindings', function () {
    assert.strictEqual(
      schemy.evaluate(`
			(let foo () 5)
		`),
      5
    )
  })

  it('one binding', function () {
    assert.strictEqual(
      schemy.evaluate(`
			(let foo ([a 5]) a)
		`),
      5
    )
  })

  it('two bindings with recursion', function () {
    assert.strictEqual(
      schemy.evaluate(`
			(let foo ([n 5] [acc 0])
			    (if (> n 0)
			        (foo (- n 1) (+ acc n))
			         acc))
		`),
      15
    )
  })

  it('three bindings with recursion', function () {
    assert.deepStrictEqual(
      schemy.evaluate(`
		    (let loop ([nums '(1 -4 5 2 -3 0 -12 6 8 -2)]
		               [pos  '()]
		               [neg  '()])
		      (if (pair? nums)
		          (if (>= (car nums) 0)
		              (loop (cdr nums)
		                    (cons (car nums) pos)
		                    neg)
		              (loop (cdr nums)
		                    pos
		                    (cons (car nums) neg)))
		          (list pos neg))) 
		`),
      [
        [8, 6, 0, 2, 5, 1],
        [-2, -12, -3, -4]
      ]
    )
  })
})

describe('let validation', function () {
  it('improper bindings', function () {
    assert.strictEqual(schemy.evaluate('(let a 5)'), "Error: Improper 'let' bindings. Given: a")
  })

  it('binding without value', function () {
    assert.strictEqual(schemy.evaluate('(let ([a]) a)'), "Error: Improper 'let' binding. Given: (a)")
  })

  it('non-symbol binding name', function () {
    assert.strictEqual(schemy.evaluate('(let ([5 1]) 5)'), "Error: Improper 'let' binding. Given: (5 1)")
  })

  it('missing body', function () {
    assert.strictEqual(schemy.evaluate('(let ([a 1]))'), "Error: Improper 'let' syntax. Missing body.")
  })

  it('let* improper binding', function () {
    assert.strictEqual(schemy.evaluate('(let* ([a]) a)'), "Error: Improper 'let*' binding. Given: (a)")
  })

  it('letrec improper binding', function () {
    assert.strictEqual(schemy.evaluate('(letrec ([a]) a)'), "Error: Improper 'letrec' binding. Given: (a)")
  })

  it('named let missing body', function () {
    assert.strictEqual(schemy.evaluate('(let loop ([a 1]))'), "Error: Improper named 'let' syntax. Missing body.")
  })

  it('named let improper binding', function () {
    assert.strictEqual(schemy.evaluate('(let loop ([a]) a)'), "Error: Improper 'let' binding. Given: (a)")
  })
})
