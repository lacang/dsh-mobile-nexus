/**
 * dsh-mobile-nexus — Client module (runs inside the full desktop DSH page).
 *
 * It is loaded by DSH's own client module loader on every page. All behavior is
 * gated on the Nexus native bridge (WKScriptMessageHandler named `nexusDsh`) or
 * a user agent containing the `NexusDSH` token, so an ordinary desktop browser
 * sees no side effects.
 *
 * Responsibilities:
 *  - turn the dsh-mobile dedicated mobile layout into the full desktop entry;
 *  - apply a desktop-sized viewport for the App;
 *  - expose the native WebView bridge (window.NexusDsh + Android-compatible
 *    window.__DSH_MOBILE_NATIVE__ / window.dshMobileNative);
 *  - send blob:/data: downloads through the native files.save.* protocol.
 */
window.__ModuleLoader__.load({
  id: 'dsh-mobile-nexus',
  factory() {
    const PLUGIN_VERSION = '0.1.0'
    const FULL_UI_ENTRY = '/?frontend=stock'
    const SAVE_CHUNK_BYTES = 256 * 1024
    const DEFAULT_TIMEOUT_MS = 60 * 1000
    const ACTIVITY_TIMEOUT_MS = 10 * 60 * 1000

    function nexusHandler() {
      return window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.nexusDsh
    }

    function isNexus() {
      const handler = nexusHandler()
      if (handler && typeof handler.postMessage === 'function') return true
      const ua = typeof navigator !== 'undefined' && typeof navigator.userAgent === 'string' ? navigator.userAgent : ''
      return /(?:^|[^A-Za-z])NexusDSH(?:[^A-Za-z]|$)/u.test(ua)
    }

    function nativeCapabilities() {
      const list = window.__NEXUS_DSH_NATIVE_CAPABILITIES__
      if (!Array.isArray(list)) return []
      return list.filter(item => typeof item === 'string')
    }

    function hasCapability(action) {
      return nativeCapabilities().includes(action)
    }

    function base64Of(bytes) {
      let binary = ''
      const step = 0x8000
      for (let index = 0; index < bytes.length; index += step) {
        binary += String.fromCharCode.apply(null, bytes.subarray(index, index + step))
      }
      return btoa(binary)
    }

    function showToast(text) {
      try {
        const existing = document.querySelector('[data-nexus-toast]')
        if (existing) existing.remove()
        const node = document.createElement('div')
        node.dataset.nexusToast = 'true'
        node.setAttribute('role', 'status')
        node.textContent = text
        node.style.cssText = [
          'position:fixed', 'left:50%', 'bottom:max(24px, env(safe-area-inset-bottom))',
          'transform:translateX(-50%)', 'z-index:2147483647', 'max-width:80vw',
          'padding:10px 16px', 'border-radius:999px', 'background:rgba(20,20,20,.88)',
          'color:#fff', 'font:14px/1.4 -apple-system,BlinkMacSystemFont,sans-serif',
          'pointer-events:none', 'text-align:center',
        ].join(';')
        document.body.appendChild(node)
        setTimeout(() => node.remove(), 2600)
      } catch {
        // Feedback is best effort.
      }
    }

    function installBridge() {
      const pending = new Map()
      let sequence = 0

      function nextRequestId() {
        try {
          if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID()
        } catch {
          // Fall through to the counter.
        }
        sequence += 1
        return 'nexus-' + Date.now().toString(36) + '-' + sequence.toString(36) + '-' + Math.random().toString(36).slice(2, 10)
      }

      function postNative(message) {
        const handler = nexusHandler()
        if (!handler || typeof handler.postMessage !== 'function') return false
        try {
          handler.postMessage(message)
          return true
        } catch {
          return false
        }
      }

      function bridgeError(code, message) {
        const error = new Error(message || code)
        error.code = code
        return error
      }

      function invoke(action, input, options) {
        const opts = options && typeof options === 'object' ? options : {}
        const signal = opts.signal
        return new Promise((resolve, reject) => {
          if (typeof action !== 'string' || action === '') {
            reject(bridgeError('bad_message', 'action must be a non-empty string'))
            return
          }
          if (signal && signal.aborted) {
            reject(bridgeError('cancelled', 'native request was cancelled'))
            return
          }
          const requestId = nextRequestId()
          const waitsForActivity = action === 'files.pick' || action === 'camera.capture' || action === 'files.save.finish'
          const timeoutMs = typeof opts.timeoutMs === 'number' && opts.timeoutMs > 0
            ? opts.timeoutMs
            : waitsForActivity ? ACTIVITY_TIMEOUT_MS : DEFAULT_TIMEOUT_MS
          const cleanup = () => {
            if (signal) signal.removeEventListener('abort', onAbort)
          }
          const onAbort = () => {
            const item = pending.get(requestId)
            if (!item) return
            pending.delete(requestId)
            clearTimeout(item.timer)
            cleanup()
            postNative({ version: 1, event: 'request.cancel', requestId, action })
            reject(bridgeError('cancelled', 'native request was cancelled'))
          }
          const timer = setTimeout(() => {
            const item = pending.get(requestId)
            if (!item) return
            pending.delete(requestId)
            cleanup()
            reject(bridgeError('timeout', 'native capability timed out'))
          }, timeoutMs)
          pending.set(requestId, { resolve, reject, timer, cleanup })
          if (signal) signal.addEventListener('abort', onAbort, { once: true })
          if (!postNative({ version: 1, requestId, action, input: input === undefined ? {} : input })) {
            pending.delete(requestId)
            clearTimeout(timer)
            cleanup()
            reject(bridgeError('unavailable', 'native bridge is unavailable'))
          }
        })
      }

      function deliver(raw) {
        let message = raw
        if (typeof raw === 'string') {
          try {
            message = JSON.parse(raw)
          } catch {
            return
          }
        }
        if (!message || typeof message !== 'object') return
        if (typeof message.event === 'string') {
          try {
            window.dispatchEvent(new CustomEvent('nexus-dsh-event', { detail: message }))
          } catch {
            // Ignore event delivery failures.
          }
          return
        }
        const item = pending.get(message.requestId)
        if (!item) return
        pending.delete(message.requestId)
        clearTimeout(item.timer)
        item.cleanup()
        if (message.ok === true) item.resolve(message.value)
        else item.reject(bridgeError(typeof message.code === 'string' ? message.code : 'failed', typeof message.message === 'string' ? message.message : 'native request failed'))
      }

      window.__nexusDshReceive = deliver

      window.NexusDsh = Object.freeze({
        version: PLUGIN_VERSION,
        invoke,
        capabilities: () => Promise.resolve(nativeCapabilities()),
        notify: (event, payload) => postNative(Object.assign({ version: 1, event }, payload && typeof payload === 'object' ? payload : {})),
        receive: deliver,
        hasCapability,
      })

      // Compatibility layer for dsh-mobile's own native capability calls.
      const compatBridge = {
        onmessage: null,
        postMessage(raw) {
          let request
          try {
            request = JSON.parse(typeof raw === 'string' ? raw : JSON.stringify(raw))
          } catch {
            return
          }
          if (!request || typeof request !== 'object') return
          if (typeof request.event === 'string') {
            postNative({ version: 1, event: request.event, requestId: request.requestId })
            return
          }
          const respond = message => {
            try {
              if (typeof compatBridge.onmessage === 'function') compatBridge.onmessage(JSON.stringify(message))
            } catch {
              // Ignore.
            }
          }
          invoke(request.action, request.input, { timeoutMs: ACTIVITY_TIMEOUT_MS }).then(
            value => respond({ version: 1, requestId: request.requestId, ok: true, value }),
            error => respond({ version: 1, requestId: request.requestId, ok: false, code: error && error.code ? error.code : 'failed', message: error && error.message ? error.message : 'native request failed' }),
          )
        },
      }
      if (!window.dshMobileNative || typeof window.dshMobileNative.postMessage !== 'function') {
        window.dshMobileNative = compatBridge
      }
      if (window.__DSH_MOBILE_NATIVE__ === undefined) {
        window.__DSH_MOBILE_NATIVE__ = {
          capabilities: () => Promise.resolve(nativeCapabilities()),
          invoke: (action, input, options) => invoke(action, input, options),
        }
      }

      // Dispatch a ready event for code that waits for the bridge.
      try {
        window.dispatchEvent(new Event('dsh-mobile-native-ready'))
      } catch {
        // Ignore.
      }
    }

    function applyDesktopViewport() {
      let width = 1280
      try {
        const param = new URLSearchParams(location.search).get('nexusWidth')
        const override = typeof window.__NEXUS_DSH_VIEWPORT__ === 'number' ? window.__NEXUS_DSH_VIEWPORT__ : Number(param)
        if (Number.isFinite(override) && override >= 320 && override <= 4096) width = Math.round(override)
      } catch {
        // Keep the default.
      }
      const content = `width=${width}, minimum-scale=0.2, maximum-scale=5, user-scalable=yes, viewport-fit=cover`
      try {
        let meta = document.querySelector('meta[name="viewport"]')
        if (!meta) {
          meta = document.createElement('meta')
          meta.setAttribute('name', 'viewport')
          ;(document.head || document.documentElement).appendChild(meta)
        }
        if (meta.getAttribute('content') !== content) meta.setAttribute('content', content)
        document.documentElement.dataset.nexusViewportWidth = String(width)
        document.documentElement.dataset.nexusDsh = 'true'
      } catch {
        // Viewport adjustment is best effort.
      }
    }

    function sanitizeFilename(raw) {
      const name = typeof raw === 'string' ? raw.trim().replace(/[\\/:*?"<>|\u0000-\u001f]/gu, '_') : ''
      return name === '' || name === '.' || name === '..' ? 'download' : name.slice(0, 180)
    }

    async function saveBlob(blob, filename) {
      if (!hasCapability('files.save')) return 'unsupported'
      if (blob.size > 160 * 1024 * 1024) return 'too-large'
      let id
      try {
        const begin = await invoke('files.save.begin', {
          name: sanitizeFilename(filename),
          mime: blob.type || 'application/octet-stream',
          bytes: blob.size,
        })
        if (!begin || begin.ok === false || typeof begin.id !== 'string' || begin.id === '') return 'failed'
        id = begin.id
      } catch {
        return 'failed'
      }
      try {
        const bytes = new Uint8Array(await blob.arrayBuffer())
        for (let offset = 0; offset < bytes.length; offset += SAVE_CHUNK_BYTES) {
          const chunk = bytes.subarray(offset, offset + SAVE_CHUNK_BYTES)
          const ack = await invoke('files.save.append', { id, offset, data: base64Of(chunk) }, { timeoutMs: ACTIVITY_TIMEOUT_MS })
          if (!ack || ack.ok === false || ack.nextOffset !== offset + chunk.length) throw new Error('append rejected')
        }
        const done = await invoke('files.save.finish', { id }, { timeoutMs: ACTIVITY_TIMEOUT_MS })
        return done && done.ok === true ? 'saved' : 'failed'
      } catch {
        try { await invoke('files.save.cancel', { id }) } catch { /* ignore */ }
        return 'failed'
      }
    }

    function installDownloadInterceptor() {
      if (!hasCapability('files.save')) return
      document.addEventListener('click', event => {
        if (event.defaultPrevented || !event.isTrusted) return
        const target = event.target
        if (!(target instanceof Element)) return
        const anchor = target.closest('a[download]')
        if (!anchor) return
        const href = anchor.getAttribute('href') || ''
        if (!/^(?:blob:|data:)/u.test(href)) return
        if (!hasCapability('files.save')) return
        event.preventDefault()
        const filename = anchor.getAttribute('download') || 'download'
        // Start fetching synchronously so a same-tick URL.revokeObjectURL does not race us.
        let responsePromise
        try {
          responsePromise = window.fetch(anchor.href)
        } catch {
          showToast('保存失败 / Save failed')
          return
        }
        showToast('保存中… / Saving…')
        responsePromise
          .then(response => {
            if (!response.ok) throw new Error('fetch failed')
            return response.blob()
          })
          .then(blob => saveBlob(blob, filename))
          .then(result => {
            if (result === 'saved') showToast('已保存 / Saved')
            else if (result === 'too-large') showToast('文件过大 / File too large')
            else if (result === 'unsupported') showToast('未更新 App / App does not support saving')
            else showToast('保存失败 / Save failed')
          })
          .catch(() => showToast('保存失败 / Save failed'))
      }, true)
    }

    function installNexusBridge() {
      if (window.__NEXUS_DSH_INSTALLED__) return
      if (!isNexus()) return

      // The dsh-mobile dedicated mobile layout is never the Nexus entry: switch to
      // the full desktop frontend exactly once (guard against a redirect loop).
      if (window.__DSH_MOBILE_FRONTEND__ === 'dedicated') {
        try {
          if (sessionStorage.getItem('nexus-dsh-stock-redirect') !== '1') {
            sessionStorage.setItem('nexus-dsh-stock-redirect', '1')
            location.replace(location.origin + FULL_UI_ENTRY)
            return
          }
        } catch {
          location.replace(location.origin + FULL_UI_ENTRY)
          return
        }
      } else {
        try { sessionStorage.removeItem('nexus-dsh-stock-redirect') } catch { /* ignore */ }
      }

      window.__NEXUS_DSH_INSTALLED__ = true
      installBridge()
      applyDesktopViewport()
      installDownloadInterceptor()

      // Re-apply after DSH's boot finishes in case it rewrites the viewport meta.
      try {
        requestAnimationFrame(() => applyDesktopViewport())
        setTimeout(applyDesktopViewport, 500)
      } catch {
        // Ignore.
      }
    }

    return {
      inject: [],
      apply() {
        try {
          installNexusBridge()
        } catch {
          // Never let the companion module break the desktop UI.
        }
      },
    }
  },
})
