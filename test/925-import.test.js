'use strict'

const assert = require('assert')
const fs = require('node:fs')
const http = require('node:http')
const { after, before, describe, it } = require('node:test')
const { Schemy } = require('../assets/js/schemy.js')

const STORAGE_FILE = './schemy-local-storage/storage.json'
const LIB_CODE = `(define lib-value 41)\n(define (lib-add x) (+ x lib-value))\n`
const usedUrls = []

function evaluateAsync(code, options) {
  const schemy = new Schemy()

  return new Promise((resolve) => {
    schemy.evaluate(code, options || {}, resolve)
  })
}

function createLibraryServer() {
  return http.createServer((request, response) => {
    if (request.url.startsWith('/my-lib.scm')) {
      response.setHeader('Content-Type', 'text/plain')
      response.end(LIB_CODE)
      return
    }

    response.statusCode = 404
    response.end('not found')
  })
}

async function startServer(server) {
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  return `http://127.0.0.1:${server.address().port}`
}

async function stopServer(server) {
  await new Promise((resolve) => {
    server.close(resolve)
    server.closeAllConnections?.()
  })
}

function removeStoredEntries() {
  if (!fs.existsSync(STORAGE_FILE)) return

  const storage = JSON.parse(fs.readFileSync(STORAGE_FILE, 'utf8'))

  for (const url of usedUrls) delete storage[url]

  if (Object.keys(storage).length === 0) fs.rmSync(STORAGE_FILE, { force: true })
  else fs.writeFileSync(STORAGE_FILE, JSON.stringify(storage, null, 2), 'utf8')
}

describe('import', function () {
  let server
  let baseUrl

  before(async function () {
    server = createLibraryServer()
    baseUrl = await startServer(server)
  })

  after(async function () {
    await stopServer(server)
    removeStoredEntries()
  })

  it('requires a callback', function () {
    const schemy = new Schemy()
    const result = schemy.evaluate(`(import (my-lib http://example.com/my-lib.scm))`)

    assert.strictEqual(result, "Error: 'import' requires a callback.")
  })

  it('reports improper syntax', async function () {
    const result = await evaluateAsync('(import bad)')

    assert.match(result, /^Error: Improper 'import' syntax/)
  })

  it('loads a library from a URL and makes its definitions available', async function () {
    const url = `${baseUrl}/my-lib.scm`
    usedUrls.push(url)

    const result = await evaluateAsync(`(import (my-lib ${url})) (lib-add 1)`)

    assert.strictEqual(result, 42)
  })

  it('accepts the library URL as a string literal', async function () {
    const url = `${baseUrl}/my-lib.scm?v=2`
    usedUrls.push(url)

    const result = await evaluateAsync(`(import (my-lib "${url}")) (lib-add 1)`)

    assert.strictEqual(result, 42)
  })

  it('uses the cached library when the server is gone', async function () {
    const cacheServer = createLibraryServer()
    const cacheUrl = await startServer(cacheServer)
    const url = `${cacheUrl}/my-lib.scm`
    usedUrls.push(url)

    const first = await evaluateAsync(`(import (my-lib ${url})) (lib-add 1)`)
    assert.strictEqual(first, 42)

    await stopServer(cacheServer)

    const second = await evaluateAsync(`(import (my-lib ${url})) (lib-add 1)`)
    assert.strictEqual(second, 42)
  })

  it('passes fetch errors to the callback', async function () {
    const url = `${baseUrl}/missing.scm`
    usedUrls.push(url)

    const result = await evaluateAsync(`(import (my-lib ${url})) 1`)

    assert.strictEqual(result, `Error: GET: ${url}, status code: 404`)
  })
})
