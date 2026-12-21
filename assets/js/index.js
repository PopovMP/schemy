'use strict'

const SCRATCH_KEY = '__scratch__'
const DEFAULT_TITLE = 'Untitled snippet'
const EMPTY_OUTPUT_MESSAGE = 'Run your code to see the output here.'
const STORAGE_KEYS = {
  drafts: 'schemyDrafts',
  selection: 'schemySelection',
  legacyCode: 'schemeCode'
}

const app = {
  editor: null,
  evalOptions: null,
  view: {},
  schemy: null,
  examples: [],
  drafts: {},
  currentKey: '',
  saveTimer: null,
  toastTimer: null,
  hasOutput: false
}

function initialize() {
  app.view = {
    codeAreaElem: document.getElementById('code-area'),
    buttonRun: document.getElementById('run-button'),
    buttonFormat: document.getElementById('format-button'),
    buttonReset: document.getElementById('reset-button'),
    buttonShare: document.getElementById('share-button'),
    buttonNew: document.getElementById('new-button'),
    buttonCopyOutput: document.getElementById('copy-output-button'),
    buttonClearOutput: document.getElementById('clear-output-button'),
    codeOutputElem: document.getElementById('code-output'),
    outputEmpty: document.getElementById('output-empty'),
    codeExamplesElem: document.getElementById('select-examples'),
    examplesEmpty: document.getElementById('examples-empty'),
    searchInput: document.getElementById('example-search'),
    currentName: document.getElementById('current-example-name'),
    dirtyBadge: document.getElementById('dirty-badge'),
    runningTime: document.getElementById('running-time'),
    toast: document.getElementById('toast')
  }

  app.examples = examplesList
  app.evalOptions = { printer: interpreter_print }
  app.schemy = new Schemy()
  app.drafts = loadDrafts()

  app.editor = SchemyEditor.createEditor(app.view.codeAreaElem, handleCodeChange)

  migrateLegacyCode()
  bindEvents()
  restoreWorkspace()
}

function bindEvents() {
  app.view.buttonRun.addEventListener('click', buttonRun_click)
  app.view.buttonFormat.addEventListener('click', buttonFormat_click)
  app.view.buttonReset.addEventListener('click', buttonReset_click)
  app.view.buttonShare.addEventListener('click', buttonShare_click)
  app.view.buttonNew.addEventListener('click', buttonNew_click)
  app.view.buttonCopyOutput.addEventListener('click', buttonCopyOutput_click)
  app.view.buttonClearOutput.addEventListener('click', buttonClearOutput_click)
  app.view.searchInput.addEventListener('input', () => renderExamples(app.view.searchInput.value))
  document.addEventListener('keydown', document_keydown)
  window.addEventListener('beforeunload', window_beforeUnload)
}

/* Storage */

function readStorage(key) {
  try {
    return window.localStorage.getItem(key)
  } catch {
    return null
  }
}

function writeStorage(key, value) {
  try {
    window.localStorage.setItem(key, value)
  } catch {
    /* storage unavailable */
  }
}

function removeStorage(key) {
  try {
    window.localStorage.removeItem(key)
  } catch {
    /* storage unavailable */
  }
}

function loadDrafts() {
  const raw = readStorage(STORAGE_KEYS.drafts)
  if (!raw) return {}

  try {
    const parsed = JSON.parse(raw)

    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      const drafts = {}

      Object.keys(parsed).forEach((key) => {
        if (typeof parsed[key] === 'string') drafts[key] = parsed[key]
      })

      return drafts
    }
  } catch {
    /* invalid drafts */
  }

  return {}
}

function persistDrafts() {
  writeStorage(STORAGE_KEYS.drafts, JSON.stringify(app.drafts))
}

function persistSelection() {
  writeStorage(STORAGE_KEYS.selection, app.currentKey)
}

function migrateLegacyCode() {
  const raw = readStorage(STORAGE_KEYS.legacyCode)
  if (!raw) return

  removeStorage(STORAGE_KEYS.legacyCode)

  if (Object.keys(app.drafts).length > 0) return

  try {
    const legacyCode = JSON.parse(raw)
    const firstExample = app.examples[0]

    if (typeof legacyCode === 'string' && legacyCode.length > 0 && firstExample && legacyCode !== firstExample.code) {
      app.drafts[firstExample.name] = legacyCode
      persistDrafts()
    }
  } catch {
    /* invalid legacy code */
  }
}

/* Examples and workspace */

function findExample(name) {
  for (let i = 0; i < app.examples.length; i++) {
    if (app.examples[i].name === name) return app.examples[i]
  }
  return null
}

function getExampleCode(name) {
  if (Object.prototype.hasOwnProperty.call(app.drafts, name)) return app.drafts[name]
  const example = findExample(name)
  return example ? example.code : ''
}

function getDefaultCode() {
  if (app.currentKey === SCRATCH_KEY) return ''
  const example = findExample(app.currentKey)
  return example ? example.code : ''
}

function renderExamples(filterText) {
  const query = String(filterText || '')
    .trim()
    .toLowerCase()
  const list = app.view.codeExamplesElem
  let visibleCount = 0

  list.textContent = ''

  app.examples.forEach((example) => {
    if (query && !example.name.toLowerCase().includes(query)) return

    visibleCount++

    const button = document.createElement('button')
    button.type = 'button'
    button.className = 'example-item'
    button.textContent = example.name

    if (example.name === app.currentKey) {
      button.classList.add('active')
      button.setAttribute('aria-current', 'true')
    }

    button.addEventListener('click', () => selectExample(example.name))
    list.appendChild(button)
  })

  app.view.examplesEmpty.hidden = visibleCount !== 0
}

function setCurrentExample(key, code) {
  app.currentKey = key
  app.view.currentName.textContent = key === SCRATCH_KEY ? DEFAULT_TITLE : key
  persistSelection()
  setEditorCode(code)
  renderExamples(app.view.searchInput.value)
  updateDirtyState()
}

function selectExample(name) {
  if (app.currentKey !== name) {
    saveDraft()
    setCurrentExample(name, getExampleCode(name))
    clearOutput()
  }
  app.editor.focus()
}

function selectScratch() {
  saveDraft()
  setCurrentExample(SCRATCH_KEY, app.drafts[SCRATCH_KEY] || '')
  clearOutput()
  app.editor.focus()
}

function restoreWorkspace() {
  const sharedCode = readSharedCode()

  if (sharedCode !== null) {
    app.drafts[SCRATCH_KEY] = sharedCode
    persistDrafts()
    setCurrentExample(SCRATCH_KEY, sharedCode)
    clearOutput()
    showToast('Shared snippet loaded')
    return
  }

  const savedSelection = readStorage(STORAGE_KEYS.selection) || ''
  const savedExample = findExample(savedSelection)

  if (savedSelection === SCRATCH_KEY) {
    setCurrentExample(SCRATCH_KEY, app.drafts[SCRATCH_KEY] || '')
  } else if (savedExample) {
    setCurrentExample(savedExample.name, getExampleCode(savedExample.name))
  } else if (app.examples.length > 0) {
    const firstExample = app.examples[0]
    setCurrentExample(firstExample.name, getExampleCode(firstExample.name))
  }

  clearOutput()
}

function getEditorCode() {
  return app.editor.state.doc.toString()
}

function setEditorCode(code) {
  app.editor.dispatch({
    changes: { from: 0, to: app.editor.state.doc.length, insert: code }
  })
}

function handleCodeChange() {
  updateDirtyState()
  scheduleSave()
}

function scheduleSave() {
  if (app.saveTimer !== null) window.clearTimeout(app.saveTimer)
  app.saveTimer = window.setTimeout(() => {
    app.saveTimer = null
    saveDraft()
  }, 300)
}

function saveDraft() {
  if (!app.editor || !app.currentKey) return

  const code = getEditorCode()

  if (code === getDefaultCode()) delete app.drafts[app.currentKey]
  else app.drafts[app.currentKey] = code

  persistDrafts()
  persistSelection()
}

function updateDirtyState() {
  const isDirty = getEditorCode() !== getDefaultCode()
  app.view.dirtyBadge.hidden = !isDirty
  app.view.buttonReset.disabled = !isDirty
}

/* Running and output */

function runCode(codeText) {
  clearOutput()
  app.view.runningTime.textContent = 'Running...'
  const startTime = window.performance.now()

  try {
    app.schemy.evaluate(codeText, app.evalOptions, (output) => {
      if (typeof output === 'undefined') return
      showOutput(String(output))
    })
  } catch (error) {
    showOutput(String(error), true)
  }

  const elapsed = window.performance.now() - startTime
  app.view.runningTime.textContent = 'Run time: ' + elapsed.toFixed(1) + ' ms'

  if (!app.hasOutput) {
    app.view.outputEmpty.textContent = 'Code ran without output.'
    app.view.outputEmpty.hidden = false
  }
}

function clearOutput() {
  app.view.codeOutputElem.textContent = ''
  app.view.codeOutputElem.classList.remove('error')
  app.view.outputEmpty.textContent = EMPTY_OUTPUT_MESSAGE
  app.view.outputEmpty.hidden = false
  app.hasOutput = false
}

function showOutput(output, forceError) {
  const outputElem = app.view.codeOutputElem
  const text = String(output)
  const isError = forceError === true || /^\s*Error:/.test(text)

  if (isError) outputElem.classList.add('error')

  outputElem.textContent += text
  outputElem.scrollTop = outputElem.scrollHeight
  app.hasOutput = true
  app.view.outputEmpty.hidden = true
}

function interpreter_print(output) {
  showOutput(output)
}

/* Actions */

function buttonRun_click(event) {
  event.preventDefault()
  runCode(getEditorCode())
}

function buttonFormat_click(event) {
  event.preventDefault()
  const changed = SchemyEditor.formatCode(app.editor)
  showToast(changed ? 'Code formatted' : 'Code is already formatted')
  app.editor.focus()
}

function buttonReset_click(event) {
  event.preventDefault()

  if (app.currentKey === SCRATCH_KEY) {
    delete app.drafts[SCRATCH_KEY]
    setEditorCode('')
  } else {
    const example = findExample(app.currentKey)
    if (!example) return
    delete app.drafts[app.currentKey]
    setEditorCode(example.code)
  }

  persistDrafts()
  clearOutput()
  updateDirtyState()
  showToast('Code reset')
  app.editor.focus()
}

function buttonShare_click(event) {
  event.preventDefault()
  const baseUrl = window.location.origin + window.location.pathname
  const url = baseUrl + '#code=' + encodeCode(getEditorCode())

  copyText(url).then((ok) => showToast(ok ? 'Link copied to clipboard' : 'Could not copy the link'))
}

function buttonNew_click(event) {
  event.preventDefault()
  selectScratch()
}

function buttonCopyOutput_click(event) {
  event.preventDefault()
  const text = app.view.codeOutputElem.textContent

  if (!text) {
    showToast('Nothing to copy')
    return
  }

  copyText(text).then((ok) => showToast(ok ? 'Output copied' : 'Could not copy output'))
}

function buttonClearOutput_click(event) {
  event.preventDefault()
  clearOutput()
}

/* Keyboard shortcuts */

function document_keydown(event) {
  const key = event.key.toLowerCase()

  if (event.ctrlKey && key === 'l') {
    // "Ctrl" + "L" - inserts λ
    event.preventDefault()
    insertTextInEditor('λ')
  } else if ((event.ctrlKey && key === 'r') || (event.ctrlKey && event.key === 'Enter') || event.key === 'F5') {
    // "Ctrl" + "R", "Ctrl" + "Enter", or F5 - run
    event.preventDefault()
    runCode(getEditorCode())
  } else if (event.ctrlKey && key === 'k') {
    // "Ctrl" + "K" - clear output
    event.preventDefault()
    clearOutput()
  }
}

function insertTextInEditor(str) {
  app.editor.dispatch(app.editor.state.replaceSelection(str))
  app.editor.focus()
}

/* Sharing */

function encodeCode(code) {
  const bytes = new TextEncoder().encode(code)
  let binary = ''

  bytes.forEach((byte) => {
    binary += String.fromCharCode(byte)
  })

  return encodeURIComponent(window.btoa(binary))
}

function decodeCode(encoded) {
  const binary = window.atob(decodeURIComponent(encoded))
  const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0))
  return new TextDecoder().decode(bytes)
}

function readSharedCode() {
  const hash = window.location.hash

  if (!hash.startsWith('#code=')) return null

  try {
    const code = decodeCode(hash.slice('#code='.length))
    window.history.replaceState(null, '', window.location.pathname + window.location.search)
    return code
  } catch {
    window.history.replaceState(null, '', window.location.pathname + window.location.search)
    showToast('Could not load the shared link')
    return null
  }
}

function copyText(text) {
  const clipboard = window.navigator.clipboard

  if (clipboard && typeof clipboard.writeText === 'function') {
    return clipboard
      .writeText(text)
      .then(() => true)
      .catch(() => copyTextFallback(text))
  }

  return Promise.resolve(copyTextFallback(text))
}

function copyTextFallback(text) {
  try {
    const textArea = document.createElement('textarea')
    textArea.value = text
    textArea.setAttribute('readonly', '')
    textArea.style.position = 'fixed'
    textArea.style.opacity = '0'
    document.body.appendChild(textArea)
    textArea.select()
    const ok = document.execCommand('copy')
    document.body.removeChild(textArea)
    return ok
  } catch {
    return false
  }
}

function showToast(message) {
  const toast = app.view.toast
  toast.textContent = message
  toast.classList.add('visible')

  if (app.toastTimer !== null) window.clearTimeout(app.toastTimer)

  app.toastTimer = window.setTimeout(() => {
    toast.classList.remove('visible')
    app.toastTimer = null
  }, 2200)
}

function window_beforeUnload() {
  if (app.saveTimer !== null) {
    window.clearTimeout(app.saveTimer)
    app.saveTimer = null
  }

  saveDraft()
}
