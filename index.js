/**
 * dsh-mobile-nexus — Host half.
 *
 * Companion bundle for the Nexus (天枢) iPhone App. It does not replace or fork
 * `dsh-mobile`: pairing, sessions and remote channels stay owned by dsh-mobile.
 * This plugin adds the full desktop-frontend entry alias and read-only metadata
 * used by the App for pairing/multi-instance presentation.
 *
 * Routes (all require the normal DSH authentication; nothing here is anonymous):
 *   GET /nexus-app                    -> 302 to /?frontend=stock
 *   GET /api/nexus-dsh/capabilities   -> feature/bridge contract for the App
 *   GET /api/nexus-dsh/instance       -> non-secret instance/mobile state
 */
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { homedir, hostname } from 'node:os'
import { join } from 'node:path'

export const name = 'dsh-mobile-nexus'
export const inject = []

const PLUGIN_VERSION = '0.1.0'
const SCHEMA_VERSION = 1
const FULL_UI_ENTRY = '/?frontend=stock'
const FULL_UI_ALIAS = '/nexus-app'
const BRIDGE_ACTIONS = [
  'files.pick',
  'camera.capture',
  'files.save',
  'files.share',
  'share',
  'clipboard.read',
  'clipboard.write',
  'notification.notify',
  'notification.settings',
  'notification.background.get',
  'notification.background.set',
]

function dshHome() {
  return process.env.DSH_HOME && process.env.DSH_HOME.trim() !== ''
    ? process.env.DSH_HOME
    : join(homedir(), '.dsh')
}

function stateDir() {
  return join(dshHome(), 'mobile-access')
}

function readJson(file) {
  try {
    return JSON.parse(readFileSync(file, 'utf8'))
  } catch {
    return undefined
  }
}

function readText(file) {
  try {
    return readFileSync(file, 'utf8').trim()
  } catch {
    return undefined
  }
}

function readMobilePlugin() {
  const candidates = []
  if (process.env.DSH_PROFILE_DIR) {
    candidates.push(join(process.env.DSH_PROFILE_DIR, 'node_modules', 'dsh-mobile', 'package.json'))
  }
  try {
    for (const profile of readdirSync(join(dshHome(), 'profiles'))) {
      candidates.push(join(dshHome(), 'profiles', profile, 'node_modules', 'dsh-mobile', 'package.json'))
    }
  } catch {
    // No profiles directory: treat as not installed.
  }
  for (const candidate of candidates) {
    const pkg = readJson(candidate)
    if (pkg !== undefined && typeof pkg.version === 'string') {
      return { installed: true, version: pkg.version }
    }
  }
  return { installed: false, version: null }
}

function readRemote(remoteDir) {
  const provider = readJson(join(remoteDir, 'provider.json'))?.provider
  if (typeof provider !== 'string') return { provider: null, enabled: null, publicOrigin: null }
  const controlFile = provider === 'tailscale'
    ? join(remoteDir, 'control.json')
    : join(remoteDir, provider, 'control.json')
  const control = readJson(controlFile)
  const enabled = typeof control?.enabled === 'boolean' ? control.enabled : null
  let publicOrigin = null
  if (provider === 'origin') {
    const value = readJson(join(remoteDir, 'origin', 'config', 'settings.json'))?.publicOrigin
    if (typeof value === 'string' && /^https:\/\//u.test(value)) publicOrigin = value
  }
  return { provider, enabled, publicOrigin }
}

/** Build the safe instance view. Never includes tokens, pairing codes or device records. */
export function describeInstance(env = process.env) {
  const state = stateDir()
  const remote = join(state, 'remote')
  const installationId = readText(join(state, 'installation-id'))
  const instanceId = installationId !== undefined && /^[a-f0-9]{64}$/u.test(installationId)
    ? installationId
    : null
  const setup = readJson(join(state, 'setup.json'))
  const lanControl = readJson(join(state, 'control.json'))
  return {
    schemaVersion: SCHEMA_VERSION,
    plugin: 'dsh-mobile-nexus',
    pluginVersion: PLUGIN_VERSION,
    instanceId,
    displayName: hostname(),
    mobilePlugin: readMobilePlugin(),
    remote: readRemote(remote),
    lan: {
      configured: setup !== undefined,
      enabled: typeof lanControl?.enabled === 'boolean' ? lanControl.enabled : null,
    },
    ui: {
      mode: 'stock',
      entry: FULL_UI_ENTRY,
      alias: FULL_UI_ALIAS,
    },
  }
}

export function capabilities() {
  return {
    schemaVersion: SCHEMA_VERSION,
    plugin: 'dsh-mobile-nexus',
    pluginVersion: PLUGIN_VERSION,
    fullUi: true,
    uiMode: 'stock',
    entry: FULL_UI_ENTRY,
    entryAlias: FULL_UI_ALIAS,
    requires: {
      dshMobile: '>=0.9.18',
      bridgeActions: BRIDGE_ACTIONS.slice(),
    },
    supportedRemoteChannels: ['tailscale', 'origin', 'frp', 'cloudflared', 'cpolar', 'iroh'],
    bridge: {
      messageHandler: 'nexusDsh',
      jsApi: 'window.NexusDsh',
      androidCompat: 'window.__DSH_MOBILE_NATIVE__',
      receiveFunction: 'window.__nexusDshReceive',
      requiredActions: BRIDGE_ACTIONS.slice(),
    },
  }
}

function sendJson(response, status, value) {
  const body = Buffer.from(JSON.stringify(value))
  response.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'Content-Length': body.byteLength,
  })
  response.end(body)
}

export function apply(ctx) {
  ctx.inject(['webServer'], (host) => {
    host.effect(() => {
      const routes = [
        {
          kind: 'exact',
          path: FULL_UI_ALIAS,
          auth: 'required',
          handler: (request, response) => {
            if (request.method !== 'GET' && request.method !== 'HEAD') {
              response.writeHead(405, { 'Allow': 'GET, HEAD', 'Cache-Control': 'no-store' })
              response.end()
              return
            }
            response.writeHead(302, {
              'Location': FULL_UI_ENTRY,
              'Cache-Control': 'no-store',
              'Referrer-Policy': 'no-referrer',
            })
            response.end()
          },
        },
        {
          kind: 'exact',
          path: '/api/nexus-dsh/capabilities',
          auth: 'required',
          handler: (request, response) => {
            if (request.method !== 'GET' && request.method !== 'HEAD') {
              response.writeHead(405, { 'Allow': 'GET, HEAD', 'Cache-Control': 'no-store' })
              response.end()
              return
            }
            sendJson(response, 200, capabilities())
          },
        },
        {
          kind: 'exact',
          path: '/api/nexus-dsh/instance',
          auth: 'required',
          handler: (request, response) => {
            if (request.method !== 'GET' && request.method !== 'HEAD') {
              response.writeHead(405, { 'Allow': 'GET, HEAD', 'Cache-Control': 'no-store' })
              response.end()
              return
            }
            sendJson(response, 200, describeInstance())
          },
        },
      ]
      const disposers = routes.map(route => host.webServer.register(route))
      return () => {
        for (const dispose of disposers) {
          try { dispose() } catch { /* already disposed */ }
        }
      }
    }, 'dsh-mobile-nexus: http routes')
  })
}
