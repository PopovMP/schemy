'use strict'

const assert = require('assert')
const fs = require('node:fs')
const path = require('node:path')
const { describe, it } = require('node:test')

const ROOT = path.join(__dirname, '..')

function editorWordSet(source, constName) {
  const match = new RegExp(`const ${constName} = makeKeywords\\(([\\s\\S]*?)\\)`).exec(source)
  assert.ok(match, `missing ${constName} in editor.mjs`)

  const text = [...match[1].matchAll(/'([^']+)'|"([^"]+)"/g)].map((part) => part[1] || part[2]).join(' ')

  return new Set(text.split(' ').filter(Boolean))
}

function specialFormNames() {
  const source = fs.readFileSync(path.join(ROOT, 'src/interpreter.ts'), 'utf8')
  const block = /specialForms: Record<string, SpecialForm> = \{([\s\S]*?)\n {2}\}/.exec(source)[1]

  return [...block.matchAll(/(?:'([^']+)'|(\w+)): eval/g)].map((match) => match[1] || match[2])
}

function libraryMethodNames() {
  const libDir = path.join(ROOT, 'src/lib')
  const names = []

  for (const file of fs.readdirSync(libDir)) {
    if (!file.endsWith('-lib.ts') || file === 'builtin-lib.ts' || file === 'ext-lib.ts') continue

    const source = fs.readFileSync(path.join(libDir, file), 'utf8')
    const block = /this\.registerMethods\(\{([\s\S]*?)\n {4}\}\)/.exec(source)
    assert.ok(block, `missing registerMethods block in ${file}`)

    for (const match of block[1].matchAll(/(?:'([^']+)'|(\w+)): this\./g)) names.push(match[1] || match[2])
  }

  return names
}

describe('editor keywords', function () {
  const editorSource = fs.readFileSync(path.join(ROOT, 'assets/js/editor.mjs'), 'utf8')

  it('highlights every special form', function () {
    const keywords = editorWordSet(editorSource, 'keywords')
    const missing = specialFormNames().filter((name) => !keywords.has(name))

    assert.deepStrictEqual(missing, [])
  })

  it('completes every library procedure', function () {
    const builtins = editorWordSet(editorSource, 'builtinFunc')
    const missing = libraryMethodNames().filter((name) => !builtins.has(name))

    assert.deepStrictEqual(missing, [])
  })
})
