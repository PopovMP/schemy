'use strict'

const assert = require('assert')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { spawnSync } = require('node:child_process')
const { after, describe, it } = require('node:test')

const cliPath = path.resolve(__dirname, '../schemy.js')
const tempDirs = []

function runCli(args, options = {}) {
  return spawnSync(process.execPath, [cliPath, ...args], {
    cwd: options.cwd,
    encoding: 'utf8'
  })
}

function writeScript(contents) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'schemy-cli-'))
  const filePath = path.join(dir, 'script.scm')

  tempDirs.push(dir)
  fs.writeFileSync(filePath, contents, 'utf8')
  return filePath
}

after(function () {
  for (const dir of tempDirs) fs.rmSync(dir, { recursive: true, force: true })
})

describe('CLI', function () {
  it('evaluates a script file and prints its result', function () {
    const filePath = writeScript('(define answer 40)\n(+ answer 2)\n')
    const child = runCli(['script.scm'], { cwd: path.dirname(filePath) })

    assert.strictEqual(child.status, 0)
    assert.strictEqual(child.stdout, '42\n')
    assert.strictEqual(child.stderr, '')
  })

  it('preserves Scheme output without printing an unspecified result', function () {
    const filePath = writeScript('(display "Hello, ")\n(display "Scheme!")\n(newline)\n')
    const child = runCli([filePath])

    assert.strictEqual(child.status, 0)
    assert.strictEqual(child.stdout, 'Hello, Scheme!\r\n')
    assert.strictEqual(child.stderr, '')
  })

  it('prints evaluation errors and exits unsuccessfully', function () {
    const filePath = writeScript('(+ 1 "two")')
    const child = runCli([filePath])

    assert.strictEqual(child.status, 1)
    assert.strictEqual(child.stdout, '')
    assert.match(child.stderr, /^Error: '\+' requires number\./)
  })

  it('reports unreadable files and exits unsuccessfully', function () {
    const child = runCli(['missing-script.scm'])

    assert.strictEqual(child.status, 1)
    assert.strictEqual(child.stdout, '')
    assert.match(child.stderr, /^Cannot read "missing-script\.scm":/)
  })

  it('requires one script path', function () {
    const child = runCli([])

    assert.strictEqual(child.status, 1)
    assert.strictEqual(child.stdout, '')
    assert.strictEqual(child.stderr, 'Usage: node schemy.js <script.scm>\n')
  })
})
