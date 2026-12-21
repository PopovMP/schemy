'use strict'

const assert = require('assert')
const { describe, it } = require('node:test')
const Schemy = require('../assets/js/schemy.js').Schemy

const schemy = new Schemy()

describe('core-lib', function () {
  describe('+', function () {
    it('two numbers', function () {
      assert.strictEqual(schemy.evaluate(` (+ 2 3) `), 5)
    })
  })

  describe('-', function () {
    it('two args', function () {
      assert.strictEqual(schemy.evaluate(` (- 8 3) `), 5)
    })
    it('no args', function () {
      assert.strictEqual(schemy.evaluate(` (-) `), "Error: '-' requires 2 arguments. Given: 0 arguments")
    })
    it('three args', function () {
      assert.strictEqual(schemy.evaluate(` (- 8 3 2) `), "Error: '-' requires 2 arguments. Given: 3 arguments")
    })
  })

  describe('*', function () {
    it('two args', function () {
      assert.strictEqual(schemy.evaluate(` (* 2 3) `), 6)
    })
  })

  describe('/', function () {
    it('no args', function () {
      assert.strictEqual(schemy.evaluate(` (/)     `), "Error: '/' requires 2 arguments. Given: 0 arguments")
    })
    it('one arg', function () {
      assert.strictEqual(schemy.evaluate(` (/ 5)   `), "Error: '/' requires 2 arguments. Given: 1 argument")
    })
    it('divide by zero', function () {
      assert.strictEqual(schemy.evaluate(` (/ 5 0) `), "Error: '/' division by zero.")
    })
    it('correct division', function () {
      assert.strictEqual(schemy.evaluate(` (/ 9 3) `), 3)
    })
  })

  describe('modulo', function () {
    it('positive numb', function () {
      assert.strictEqual(schemy.evaluate(` (modulo 10 3) `), 1)
    })
    it('negative numb', function () {
      assert.strictEqual(schemy.evaluate(` (modulo -10.0 3) `), -1)
    })
    it('both args negative', function () {
      assert.strictEqual(schemy.evaluate(` (modulo -10.0 -3) `), -1)
    })
  })

  describe('=', function () {
    it('no args', function () {
      assert.strictEqual(schemy.evaluate(` (=) `), "Error: '=' requires 2 arguments. Given: 0 arguments")
    })
    it('one arg', function () {
      assert.strictEqual(schemy.evaluate(` (= 5) `), "Error: '=' requires 2 arguments. Given: 1 argument")
    })
    it('two different args', function () {
      assert.deepStrictEqual(schemy.evaluate(` (= 2 3) `), false)
    })
    it('two equal args', function () {
      assert.strictEqual(schemy.evaluate(` (= 3 3) `), true)
    })
  })
})

describe('core-lib arithmetic and comparisons', function () {
  describe('+ edge cases', function () {
    it('no args', function () {
      assert.strictEqual(schemy.evaluate('(+)'), 0)
    })

    it('one arg', function () {
      assert.strictEqual(schemy.evaluate('(+ 7)'), 7)
    })

    it('many args', function () {
      assert.strictEqual(schemy.evaluate('(+ 1 2 3 4)'), 10)
    })

    it('requires numbers', function () {
      assert.strictEqual(schemy.evaluate('(+ 1 "a")'), "Error: '+' requires number. Given: string a")
    })
  })

  describe('* edge cases', function () {
    it('no args', function () {
      assert.strictEqual(schemy.evaluate('(*)'), 1)
    })

    it('one arg', function () {
      assert.strictEqual(schemy.evaluate('(* 4)'), 4)
    })

    it('many args', function () {
      assert.strictEqual(schemy.evaluate('(* 2 3 4)'), 24)
    })

    it('requires numbers', function () {
      assert.strictEqual(schemy.evaluate('(* 2 "a")'), "Error: '*' requires number. Given: string a")
    })
  })

  describe('modulo', function () {
    it('divide by zero', function () {
      assert.strictEqual(schemy.evaluate('(modulo 5 0)'), "Error: 'modulo' division by zero.")
    })
  })

  describe('numerical comparisons', function () {
    it('!=', function () {
      assert.strictEqual(schemy.evaluate('(!= 2 3)'), true)
      assert.strictEqual(schemy.evaluate('(!= 3 3)'), false)
    })

    it('>', function () {
      assert.strictEqual(schemy.evaluate('(> 3 2)'), true)
      assert.strictEqual(schemy.evaluate('(> 2 3)'), false)
    })

    it('>=', function () {
      assert.strictEqual(schemy.evaluate('(>= 3 3)'), true)
      assert.strictEqual(schemy.evaluate('(>= 2 3)'), false)
    })

    it('<', function () {
      assert.strictEqual(schemy.evaluate('(< 2 3)'), true)
      assert.strictEqual(schemy.evaluate('(< 3 2)'), false)
    })

    it('<=', function () {
      assert.strictEqual(schemy.evaluate('(<= 3 3)'), true)
      assert.strictEqual(schemy.evaluate('(<= 3 2)'), false)
    })

    it('zero?', function () {
      assert.strictEqual(schemy.evaluate('(zero? 0)'), true)
      assert.strictEqual(schemy.evaluate('(zero? 1)'), false)
    })
  })

  describe('type predicates', function () {
    it('atom?', function () {
      assert.strictEqual(schemy.evaluate('(atom? 1)'), true)
      assert.strictEqual(schemy.evaluate("(atom? '())"), true)
      assert.strictEqual(schemy.evaluate("(atom? '(1))"), false)
    })

    it('boolean?', function () {
      assert.strictEqual(schemy.evaluate('(boolean? #t)'), true)
      assert.strictEqual(schemy.evaluate('(boolean? 1)'), false)
    })

    it('number?', function () {
      assert.strictEqual(schemy.evaluate('(number? 1)'), true)
      assert.strictEqual(schemy.evaluate('(number? "1")'), false)
    })

    it('string?', function () {
      assert.strictEqual(schemy.evaluate('(string? "a")'), true)
      assert.strictEqual(schemy.evaluate('(string? 1)'), false)
    })

    it('null?', function () {
      assert.strictEqual(schemy.evaluate("(null? '())"), true)
      assert.strictEqual(schemy.evaluate("(null? '(1))"), false)
    })

    it('eq?', function () {
      assert.strictEqual(schemy.evaluate("(eq? '() '())"), true)
      assert.strictEqual(schemy.evaluate('(eq? 1 2)'), false)
    })

    it('equal?', function () {
      assert.strictEqual(schemy.evaluate("(equal? '() '())"), true)
      assert.strictEqual(schemy.evaluate("(equal? '(1) '(2))"), false)
    })
  })

  describe('errors', function () {
    it('- requires numbers', function () {
      assert.strictEqual(schemy.evaluate('(- "a" 1)'), "Error: '-' requires number. Given: string a")
    })

    it('= requires numbers', function () {
      assert.strictEqual(schemy.evaluate('(= "a" 1)'), "Error: '=' requires number. Given: string a")
    })

    it('/ requires numbers', function () {
      assert.strictEqual(schemy.evaluate('(/ "a" 1)'), "Error: '/' requires number. Given: string a")
    })
  })
})

describe('core-lib numeric helpers', function () {
  it('abs', function () {
    assert.strictEqual(schemy.evaluate('(abs -5)'), 5)
    assert.strictEqual(schemy.evaluate('(abs 5)'), 5)
  })

  it('min and max', function () {
    assert.strictEqual(schemy.evaluate('(min 3 1 2)'), 1)
    assert.strictEqual(schemy.evaluate('(max 3 1 2)'), 3)
    assert.strictEqual(schemy.evaluate('(min 4)'), 4)
  })

  it('min and max validation', function () {
    assert.strictEqual(schemy.evaluate('(min)'), "Error: 'min' requires at least 1 argument. Given: 0 arguments")
    assert.strictEqual(schemy.evaluate('(max 1 "a")'), "Error: 'max' requires number. Given: string a")
  })

  it('expt and sqrt', function () {
    assert.strictEqual(schemy.evaluate('(expt 2 10)'), 1024)
    assert.strictEqual(schemy.evaluate('(sqrt 9)'), 3)
  })

  it('sign and parity predicates', function () {
    assert.strictEqual(schemy.evaluate('(even? 4)'), true)
    assert.strictEqual(schemy.evaluate('(even? 3)'), false)
    assert.strictEqual(schemy.evaluate('(odd? 3)'), true)
    assert.strictEqual(schemy.evaluate('(odd? -3)'), true)
    assert.strictEqual(schemy.evaluate('(positive? 1)'), true)
    assert.strictEqual(schemy.evaluate('(negative? -1)'), true)
    assert.strictEqual(schemy.evaluate('(positive? 0)'), false)
  })

  it('quotient and remainder', function () {
    assert.strictEqual(schemy.evaluate('(quotient 7 2)'), 3)
    assert.strictEqual(schemy.evaluate('(quotient -7 2)'), -3)
    assert.strictEqual(schemy.evaluate('(remainder 7 2)'), 1)
    assert.strictEqual(schemy.evaluate('(remainder -7 2)'), -1)
    assert.strictEqual(schemy.evaluate('(quotient 5 0)'), "Error: 'quotient' division by zero.")
    assert.strictEqual(schemy.evaluate('(remainder 5 0)'), "Error: 'remainder' division by zero.")
  })
})

describe('core-lib procedures', function () {
  it('procedure?', function () {
    assert.strictEqual(schemy.evaluate('(procedure? +)'), true)
    assert.strictEqual(schemy.evaluate('(procedure? (lambda () 1))'), true)
    assert.strictEqual(schemy.evaluate('(procedure? 5)'), false)
  })

  it('call-with-values', function () {
    assert.strictEqual(schemy.evaluate('(call-with-values (lambda () (values 3 4)) +)'), 7)
    assert.deepStrictEqual(schemy.evaluate('(call-with-values (lambda () (values 1 2 3)) list)'), [1, 2, 3])
    assert.strictEqual(schemy.evaluate('(call-with-values (lambda () 5) (lambda (x) (* x 2)))'), 10)
  })
})
