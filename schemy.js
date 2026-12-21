#!/usr/bin/env node

'use strict'

const fs = require('node:fs')
const path = require('node:path')
const { Printer, Schemy } = require('./assets/js/schemy.js')

const args = process.argv.slice(2)

function fail(message) {
  process.stderr.write(`${message}\n`)
  process.exitCode = 1
}

if (args.length !== 1) {
  fail('Usage: node schemy.js <script.scm>')
} else {
  const filePath = path.resolve(process.cwd(), args[0])
  let code

  try {
    code = fs.readFileSync(filePath, 'utf8')
  } catch (error) {
    fail(`Cannot read "${args[0]}": ${error.message}`)
  }

  if (code !== undefined) {
    const schemy = new Schemy()

    schemy.evaluate(
      code,
      {
        printer: (text) => process.stdout.write(String(text))
      },
      (result, failed) => {
        if (failed) {
          fail(String(result))
          return
        }

        if (result !== undefined) process.stdout.write(`${Printer.write(result)}\n`)
      }
    )
  }
}
