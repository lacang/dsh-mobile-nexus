import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import vm from 'node:vm'
import { apply, capabilities, describeInstance } from '../index.js'

function harness() {
  const routes = []
  const effects = []
  const ctx = {
    inject(names, callback) {
      assert.deepEqual(names, ['webServer'])
      callback({
        effect(fn) { effects.push(fn()) },
        webServer: {
          register(route) {
            routes.push(route)
            return () => {}
          },
        },
      })
    },
  }
  apply(ctx)
  return { routes, dispose: effects[0] }
}

function mockResponse() {
  return {
    status: undefined,
    headers: undefined,
    body: undefined,
    writeHead(status, headers) { this.status = status; this.headers = headers },
    end(body) { this.body = body },
  }
}

function makeState() {
  const home = mkdtempSync(join(tmpdir(), 'nexus-state-'))
  const state = join(home, 'mobile-access')
  mkdirSync(join(state, 'remote', 'origin', 'config'), { recursive: true })
  mkdirSync(join(home, 'profiles', 'desktop', 'node_modules', 'dsh-mobile'), { recursive: true })
  writeFileSync(join(state, 'installation-id'), 'a'.repeat(64) + '\n')
  writeFileSync(join(state, 'remote', 'provider.json'), JSON.stringify({ version: 1, provider: 'origin' }))
  writeFileSync(join(state, 'remote', 'origin', 'control.json'), JSON.stringify({ version: 1, enabled: true }))
  writeFileSync(join(state, 'remote', 'origin', 'config', 'settings.json'), JSON.stringify({ version: 1, publicOrigin: 'https://example.test', listenPort: 3444 }))
  writeFileSync(join(home, 'profiles', 'desktop', 'node_modules', 'dsh-mobile', 'package.json'), JSON.stringify({ name: 'dsh-mobile', version: '0.9.18' }))
  return home
}

test('registers the full-desktop entry and metadata routes', () => {
  const { routes, dispose } = harness()
  assert.deepEqual(routes.map(route => route.path).sort(), [
    '/api/nexus-dsh/capabilities',
    '/api/nexus-dsh/instance',
    '/nexus-app',
  ])
  assert.ok(routes.every(route => route.kind === 'exact'))
  assert.ok(routes.every(route => route.auth === 'required'))
  assert.equal(typeof dispose, 'function')
})

test('GET /nexus-app redirects to the stock desktop frontend', () => {
  const { routes } = harness()
  const route = routes.find(item => item.path === '/nexus-app')
  const response = mockResponse()
  route.handler({ method: 'GET' }, response)
  assert.equal(response.status, 302)
  assert.equal(response.headers.Location, '/?frontend=stock')
  assert.equal(response.headers['Cache-Control'], 'no-store')

  const rejected = mockResponse()
  route.handler({ method: 'POST' }, rejected)
  assert.equal(rejected.status, 405)
})

test('capabilities advertise the stock UI and nexusDsh bridge', () => {
  const { routes } = harness()
  const route = routes.find(item => item.path === '/api/nexus-dsh/capabilities')
  const response = mockResponse()
  route.handler({ method: 'GET' }, response)
  assert.equal(response.status, 200)
  const body = JSON.parse(response.body.toString('utf8'))
  assert.equal(body.fullUi, true)
  assert.equal(body.uiMode, 'stock')
  assert.equal(body.entry, '/?frontend=stock')
  assert.equal(body.bridge.messageHandler, 'nexusDsh')
  assert.ok(body.requires.bridgeActions.includes('files.save'))
  assert.deepEqual(capabilities().bridge.jsApi, 'window.NexusDsh')
})

test('instance metadata is read-only and never exposes tokens', () => {
  const previous = process.env.DSH_HOME
  const home = makeState()
  process.env.DSH_HOME = home
  try {
    const view = describeInstance()
    assert.equal(view.instanceId, 'a'.repeat(64))
    assert.deepEqual(view.mobilePlugin, { installed: true, version: '0.9.18' })
    assert.deepEqual(view.remote, { provider: 'origin', enabled: true, publicOrigin: 'https://example.test' })
    assert.equal(view.ui.entry, '/?frontend=stock')
    assert.equal(JSON.stringify(view).includes('token'), false)
    assert.equal(JSON.stringify(view).includes('pair'), false)

    const { routes } = harness()
    const route = routes.find(item => item.path === '/api/nexus-dsh/instance')
    const response = mockResponse()
    route.handler({ method: 'GET' }, response)
    assert.equal(response.status, 200)
    assert.equal(JSON.parse(response.body.toString('utf8')).ui.mode, 'stock')
  } finally {
    if (previous === undefined) delete process.env.DSH_HOME
    else process.env.DSH_HOME = previous
  }
})

function loadClient({ nexus = true, dedicated = false } = {}) {
  const source = readFileSync(new URL('../client.js', import.meta.url), 'utf8')
  const messages = []
  const replaced = []
  const session = new Map()
  const elements = []
  const sandbox = {
    console,
    setTimeout,
    clearTimeout,
    URLSearchParams,
    Event: class Event { constructor(type) { this.type = type } },
    CustomEvent: class CustomEvent { constructor(type, init) { this.type = type; this.detail = init && init.detail } },
    navigator: { userAgent: nexus ? 'Mozilla/5.0 NexusDSH' : 'Mozilla/5.0 Safari' },
    location: {
      search: '',
      origin: 'https://example.test',
      replace: value => replaced.push(value),
    },
    sessionStorage: {
      getItem: key => session.has(key) ? session.get(key) : null,
      setItem: (key, value) => session.set(key, String(value)),
      removeItem: key => session.delete(key),
    },
    crypto: { randomUUID: () => 'req-' + (messages.length + 1) },
    requestAnimationFrame: fn => fn(),
    dispatchEvent() {},
    fetch: () => Promise.reject(new Error('unexpected fetch')),
  }
  sandbox.window = sandbox
  sandbox.document = {
    querySelector: () => null,
    createElement: () => ({
      dataset: {},
      style: {},
      attributes: {},
      setAttribute() {},
      getAttribute() { return null },
      appendChild() {},
      remove() {},
    }),
    addEventListener() {},
    head: { appendChild() {} },
    documentElement: { dataset: {}, appendChild() {} },
    body: { appendChild() {} },
  }
  if (dedicated) sandbox.__DSH_MOBILE_FRONTEND__ = 'dedicated'
  if (nexus) {
    sandbox.webkit = {
      messageHandlers: {
        nexusDsh: { postMessage(message) { messages.push(message) } },
      },
    }
  }
  let definition
  sandbox.__ModuleLoader__ = { load(value) { definition = value } }
  vm.createContext(sandbox)
  vm.runInContext(source, sandbox)
  assert.equal(definition.id, 'dsh-mobile-nexus')
  const module = definition.factory(() => ({}))
  module.apply()
  return { sandbox, messages, replaced, session, elements }
}

test('client module is inert in an ordinary browser', () => {
  const { sandbox, messages } = loadClient({ nexus: false })
  assert.equal(sandbox.NexusDsh, undefined)
  assert.equal(sandbox.__NEXUS_DSH_INSTALLED__, undefined)
  assert.equal(messages.length, 0)
})

test('client module installs the bridge and receives native replies', async () => {
  const { sandbox, messages } = loadClient()
  assert.equal(sandbox.NexusDsh.version, '0.1.0')
  assert.equal(sandbox.document.documentElement.dataset.nexusDsh, 'true')
  assert.equal(typeof sandbox.__nexusDshReceive, 'function')

  const promise = sandbox.NexusDsh.invoke('files.save.begin', { name: 'a.txt', mime: 'text/plain', bytes: 3 })
  assert.equal(messages.length, 1)
  assert.equal(messages[0].action, 'files.save.begin')
  assert.equal(messages[0].version, 1)
  sandbox.__nexusDshReceive({ version: 1, requestId: messages[0].requestId, ok: true, value: { ok: true, id: 'save-1' } })
  assert.deepEqual(await promise, { ok: true, id: 'save-1' })
})

test('client module upgrades the dedicated mobile layout to the stock desktop entry', () => {
  const { replaced } = loadClient({ dedicated: true })
  assert.deepEqual(replaced, ['https://example.test/?frontend=stock'])
})
