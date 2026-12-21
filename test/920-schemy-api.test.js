'use strict'

const assert = require('assert')
const { describe, it } = require('node:test')
const { Schemy } = require('../assets/js/schemy.js')

describe('Schemy API', function () {
  it('uses a custom printer', function () {
    const output = []
    const schemy = new Schemy()

    const result = schemy.evaluate('(display "hi") (newline) (format #t "~S" 42)', {
      printer: (text) => output.push(text)
    })

    assert.strictEqual(result, undefined)
    assert.deepStrictEqual(output, ['hi', '\r\n', '42'])
  })

  it('optionally limits libraries', function () {
    const schemy = new Schemy()

    assert.strictEqual(schemy.evaluate('(+ 1 2)', { libs: ['core-lib'] }), 3)
    assert.strictEqual(schemy.evaluate('(list 1)', { libs: ['core-lib'] }), 'Error: Unbound identifier: list')
  })

  it('unknown library', function () {
    const schemy = new Schemy()

    assert.strictEqual(schemy.evaluate('1', { libs: ['no-such-lib'] }), 'Error: Unknown lib: no-such-lib')
  })

  it('supports extension functions and context', function () {
    const schemy = new Schemy()
    const options = {
      extContext: { factor: 3 },
      extFunctions: {
        scale(n) {
          return n * this.factor
        }
      }
    }

    assert.strictEqual(schemy.evaluate('(scale 5)', options), 15)
  })

  it('calls the callback with the result', function () {
    const schemy = new Schemy()
    let received

    const returned = schemy.evaluate('(+ 1 2)', {}, (value) => (received = value))

    assert.strictEqual(returned, undefined)
    assert.strictEqual(received, 3)
  })

  it('calls the callback with an error', function () {
    const schemy = new Schemy()
    let received
    let failed

    const returned = schemy.evaluate('(+ 1', {}, (value, error) => {
      received = value
      failed = error
    })

    assert.strictEqual(returned, undefined)
    assert.strictEqual(received, 'Non-matching round braces!')
    assert.strictEqual(failed, true)
  })

  it('keeps definitions local to one evaluate call', function () {
    const schemy = new Schemy()

    assert.strictEqual(schemy.evaluate('(define a 1) a'), 1)
    assert.strictEqual(schemy.evaluate('a'), 'Error: Unbound identifier: a')
  })

  it('evaluates parsed code', function () {
    const schemy = new Schemy()

    assert.strictEqual(schemy.evaluate('(eval (parse "(+ 1 2)"))'), 3)
  })

  it('eval does not duplicate libraries', function () {
    const schemy = new Schemy()

    const result = schemy.evaluate(`
      (define x '((+ 1 2)))
      (list (eval x) (eval x) (eval x))
    `)

    assert.deepStrictEqual(result, [3, 3, 3])
  })
})
