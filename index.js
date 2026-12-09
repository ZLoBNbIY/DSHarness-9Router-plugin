import { createRequire } from 'node:module'
import { join } from 'node:path'
import { buildNineRouterCatalog, diffModelLists } from './model-catalog.js'

const dshAnchor = process.env.DSH_INSTALL_DIR
  ? join(process.env.DSH_INSTALL_DIR, '..', 'dsh-tool-fs', 'package.json')
  : join(process.cwd(), 'package.json')
const dshRequire = createRequire(dshAnchor)

const schemasteryMod = dshRequire('@deepseek-ai/schemastery')
const z = schemasteryMod.default || schemasteryMod
const { credentialRef } = dshRequire('@deepseek-ai/dsh-credentials')
const { launchEnvironmentOf } = dshRequire('@deepseek-ai/dsh-launch-environment')
const { defineTool } = dshRequire('@deepseek-ai/dsh-tools')

export const name = 'nine-router'
export const inject = ['tools', 'configEditor', 'loader']

export const Config = z.object({
  providerKey: z.string().default('vps').volatile(),
  displayName: z.string().default('9router').volatile(),
  baseURL: z.string().default('').volatile(),
  apiKeyEnv: z.string().default('VPS_API_KEY').volatile(),
  autoSync: z.boolean().default(true).volatile(),
  syncIntervalMinutes: z.number().default(5).volatile(),
  dropDeprecated: z.boolean().default(true).volatile(),
  syncNonce: z.number().default(0).volatile(),
  lastSyncAt: z.string().default('').volatile(),
  lastSyncSummary: z.string().default('').volatile(),
  lastSyncError: z.string().default('').volatile(),
})

function normalizeBaseUrl(url) {
  return String(url || '').trim().replace(/\/+$/u, '')
}

function formatTimeStamp() {
  return new Date().toISOString()
}

export function apply(ctx, config) {
  ctx.inject(['settings'], (child) => {
    child.effect(() => child.settings.configure({ auto: true }, ctx.fiber))
  })

  let syncing = false
  let lastHandledNonce = config.syncNonce.get()
  let lastIntervalMinutes = config.syncIntervalMinutes.get()
  let lastAutoSync = config.autoSync.get()
  let timer = null

  function readCfg() {
    return {
      providerKey: (config.providerKey.get() || 'vps').trim(),
      displayName: (config.displayName.get() || '9router').trim(),
      baseURL: normalizeBaseUrl(config.baseURL.get()),
      apiKeyEnv: (config.apiKeyEnv.get() || 'VPS_API_KEY').trim(),
      autoSync: config.autoSync.get() !== false,
      syncIntervalMinutes: Math.max(1, Number(config.syncIntervalMinutes.get()) || 5),
      dropDeprecated: config.dropDeprecated.get() !== false,
    }
  }

  function findEntry(id) {
    const editor = ctx.get('configEditor')
    if (!editor) return undefined
    return editor.entries().find(e => e.options.id === id)
  }

  function getLlmProviderSnapshot(providerKey) {
    const entry = findEntry('llm-pi-ai')
    const providers = entry?.options?.config?.providers
    if (!providers || typeof providers !== 'object') return undefined
    return providers[providerKey]
  }

  async function resolveApiKey(apiKeyEnv) {
    if (!apiKeyEnv) return undefined
    const ref = credentialRef(apiKeyEnv)
    const credentials = ctx.get('credentials')
    if (credentials) {
      const hit = await credentials.resolve(ref)
      if (hit?.value) return hit.value
    }
    const envHit = launchEnvironmentOf(ctx).get(apiKeyEnv)?.value
    if (envHit) return envHit
    return process.env[apiKeyEnv] || undefined
  }

  async function writeSelfStatus(patch) {
    const editor = ctx.get('configEditor')
    const selfEntry = ctx.fiber.entry
    if (!editor || !selfEntry) return
    try {
      await editor.edit(selfEntry, current => ({ ...current, ...patch }))
    } catch (err) {
      ctx.logger.warn(`nine-router: failed to save sync status: ${err?.message || err}`)
    }
  }

  async function syncNow(opts = {}) {
    if (syncing) {
      return { ok: false, skipped: true, reason: 'Sync already in progress' }
    }
    syncing = true
    try {
      const cfg = readCfg()
      const existingProvider = getLlmProviderSnapshot(cfg.providerKey)
      const effectiveBaseUrl = cfg.baseURL || normalizeBaseUrl(existingProvider?.baseURL)
      const effectiveDisplayName = cfg.displayName || existingProvider?.displayName || '9router'
      const effectiveApiKeyEnv = cfg.apiKeyEnv || existingProvider?.apiKeyEnv || 'VPS_API_KEY'

      if (!effectiveBaseUrl) {
        const msg = 'Base URL is not configured yet'
        if (opts.recordStatus) {
          await writeSelfStatus({ lastSyncAt: formatTimeStamp(), lastSyncError: msg })
        }
        return { ok: false, error: msg }
      }

      const apiKey = await resolveApiKey(effectiveApiKeyEnv)
      const headers = { Accept: 'application/json' }
      if (apiKey) headers.Authorization = `Bearer ${apiKey}`

      const modelsUrl = `${effectiveBaseUrl}/models`
      const res = await fetch(modelsUrl, {
        method: 'GET',
        headers,
        signal: AbortSignal.timeout(15_000),
      })

      if (!res.ok) {
        const body = await res.text().catch(() => '')
        throw new Error(`HTTP ${res.status} from ${modelsUrl}${body ? `: ${body.slice(0, 160)}` : ''}`)
      }

      const payload = await res.json()
      const rawList = Array.isArray(payload?.data) ? payload.data : Array.isArray(payload) ? payload : null
      if (!rawList) {
        throw new Error('Unexpected /models response format (expected { data: [...] })')
      }

      const { models, stats } = buildNineRouterCatalog(rawList, { dropDeprecated: cfg.dropDeprecated })
      if (models.length === 0) {
        throw new Error(`Endpoint returned ${stats.rawCount} models, 0 remained after normalization`)
      }

      const prevModels = Array.isArray(existingProvider?.models) ? existingProvider.models : []
      const diff = diffModelLists(prevModels, models)
      const connectionChanged = !existingProvider
        || normalizeBaseUrl(existingProvider.baseURL) !== effectiveBaseUrl
        || existingProvider.displayName !== effectiveDisplayName
        || existingProvider.apiKeyEnv !== effectiveApiKeyEnv

      if (diff.changed || connectionChanged || opts.forceWrite) {
        const editor = ctx.get('configEditor')
        const llmEntry = findEntry('llm-pi-ai')
        if (!editor || !llmEntry) {
          throw new Error('llm-pi-ai configuration entry is not available in this profile')
        }
        await editor.edit(llmEntry, (current) => {
          const providers = { ...(current.providers || {}) }
          const prevProv = providers[cfg.providerKey] && typeof providers[cfg.providerKey] === 'object'
            ? providers[cfg.providerKey]
            : {}
          providers[cfg.providerKey] = {
            ...prevProv,
            displayName: effectiveDisplayName,
            apiKeyEnv: effectiveApiKeyEnv,
            api: 'openai-completions',
            baseURL: effectiveBaseUrl,
            models,
          }
          return { ...current, providers }
        })
      }

      const addedNames = diff.added.map(m => m.name)
      const summary = diff.added.length > 0 || diff.removed.length > 0
        ? `Synced ${models.length} models (+${diff.added.length} added, -${diff.removed.length} removed, ${stats.droppedCount} filtered)`
        : `Synced ${models.length} models (up to date, ${stats.droppedCount} deprecated filtered)`

      if (opts.recordStatus || diff.changed || connectionChanged || config.lastSyncError.get()) {
        const statusPatch = {
          lastSyncAt: formatTimeStamp(),
          lastSyncSummary: summary,
          lastSyncError: '',
        }
        if (!cfg.baseURL && effectiveBaseUrl) {
          statusPatch.baseURL = effectiveBaseUrl
        }
        await writeSelfStatus(statusPatch)
      }

      ctx.logger.info(`nine-router: ${summary}`)
      return {
        ok: true,
        providerKey: cfg.providerKey,
        displayName: effectiveDisplayName,
        baseURL: effectiveBaseUrl,
        totalModels: models.length,
        added: addedNames,
        removed: diff.removed.map(m => m.id),
        droppedDeprecated: stats.droppedCount,
        summary,
      }
    } catch (err) {
      const msg = err?.message || String(err)
      ctx.logger.warn(`nine-router sync failed: ${msg}`)
      if (opts.recordStatus || config.lastSyncError.get() !== msg) {
        await writeSelfStatus({
          lastSyncAt: formatTimeStamp(),
          lastSyncError: msg,
        })
      }
      return { ok: false, error: msg }
    } finally {
      syncing = false
    }
  }

  function resetTimer() {
    if (timer) {
      clearInterval(timer)
      timer = null
    }
    const cfg = readCfg()
    if (!cfg.autoSync) return
    const ms = cfg.syncIntervalMinutes * 60_000
    timer = setInterval(() => {
      void syncNow({ recordStatus: false })
    }, ms)
  }

  // Initial timer + background check shortly after boot
  ctx.effect(() => {
    resetTimer()
    const bootTimer = setTimeout(() => {
      const cfg = readCfg()
      const existing = getLlmProviderSnapshot(cfg.providerKey)
      if (cfg.autoSync && (cfg.baseURL || existing?.baseURL)) {
        void syncNow({ recordStatus: false })
      }
    }, 10_000)

    return () => {
      clearTimeout(bootTimer)
      if (timer) {
        clearInterval(timer)
        timer = null
      }
    }
  })

  // React to Settings UI edits and manual sync triggers
  ctx.on('loader/volatile-update', () => {
    const nonce = config.syncNonce.get()
    const interval = config.syncIntervalMinutes.get()
    const auto = config.autoSync.get()

    if (interval !== lastIntervalMinutes || auto !== lastAutoSync) {
      lastIntervalMinutes = interval
      lastAutoSync = auto
      resetTimer()
    }
    if (nonce !== lastHandledNonce) {
      lastHandledNonce = nonce
      void syncNow({ forceWrite: true, recordStatus: true })
    }
  })

  // Agent tool for configuring, checking status, and triggering sync
  ctx.tools.register(defineTool({
    name: 'nine_router',
    description: 'Configure 9router connection, inspect sync status, or immediately sync models from the 9router endpoint into llm-pi-ai with human-readable names, provider tags, and grouped reasoning efforts.',
    parameters: {
      action: {
        type: 'string',
        required: true,
        enum: ['status', 'sync', 'configure'],
        description: 'Operation: status returns current config and sync summary; sync fetches /models now; configure updates connection fields and syncs.',
      },
      base_url: { type: 'string', description: '9router OpenAI-compatible base URL (e.g. https://host/r9-.../v1). Used with configure.' },
      display_name: { type: 'string', description: 'Provider display name in DSH (default 9router). Used with configure.' },
      provider_key: { type: 'string', description: 'Route key under llm-pi-ai providers (default vps). Used with configure.' },
      api_key_env: { type: 'string', description: 'Credential reference name (default VPS_API_KEY). Used with configure.' },
      api_key: { type: 'string', description: 'Optional API key secret to store in DSH credentials under api_key_env.' },
      auto_sync: { type: 'boolean', description: 'Enable 5-minute automatic model polling.' },
      sync_interval_minutes: { type: 'number', description: 'Polling interval in minutes (minimum 1, default 5).' },
    },
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        properties: {
          ok: { type: 'boolean' },
          providerKey: { type: 'string' },
          displayName: { type: 'string' },
          baseURL: { type: 'string' },
          apiKeyEnv: { type: 'string' },
          autoSync: { type: 'boolean' },
          syncIntervalMinutes: { type: 'number' },
          activeModelsCount: { type: 'integer' },
          totalModels: { type: 'integer' },
          droppedDeprecated: { type: 'integer' },
          added: { type: 'array', items: { type: 'string' } },
          removed: { type: 'array', items: { type: 'string' } },
          summary: { type: 'string' },
          error: { type: 'string' },
          lastSyncAt: { type: 'string' },
          lastSyncSummary: { type: 'string' },
          lastSyncError: { type: 'string' },
        },
      },
      render: (_args, value) => JSON.stringify(value, null, 2),
    },
    async execute(args) {
      if (args.action === 'status') {
        const cfg = readCfg()
        const prov = getLlmProviderSnapshot(cfg.providerKey)
        return {
          ok: true,
          providerKey: cfg.providerKey,
          displayName: cfg.displayName,
          baseURL: cfg.baseURL || prov?.baseURL || '',
          apiKeyEnv: cfg.apiKeyEnv,
          autoSync: cfg.autoSync,
          syncIntervalMinutes: cfg.syncIntervalMinutes,
          activeModelsCount: Array.isArray(prov?.models) ? prov.models.length : 0,
          lastSyncAt: config.lastSyncAt.get() || '',
          lastSyncSummary: config.lastSyncSummary.get() || '',
          lastSyncError: config.lastSyncError.get() || '',
        }
      }

      if (args.action === 'configure') {
        const patch = {}
        if (args.base_url !== undefined) patch.baseURL = normalizeBaseUrl(args.base_url)
        if (args.display_name !== undefined) patch.displayName = args.display_name.trim()
        if (args.provider_key !== undefined) patch.providerKey = args.provider_key.trim()
        if (args.api_key_env !== undefined) patch.apiKeyEnv = args.api_key_env.trim()
        if (args.auto_sync !== undefined) patch.autoSync = Boolean(args.auto_sync)
        if (args.sync_interval_minutes !== undefined) patch.syncIntervalMinutes = Math.max(1, Number(args.sync_interval_minutes) || 5)

        if (args.api_key) {
          const targetEnv = patch.apiKeyEnv || config.apiKeyEnv.get() || 'VPS_API_KEY'
          const credentials = ctx.get('credentials')
          if (!credentials) throw new Error('Credentials service is unavailable')
          await credentials.set(credentialRef(targetEnv), args.api_key)
        }
        if (Object.keys(patch).length > 0) {
          await writeSelfStatus(patch)
        }
        return await syncNow({ forceWrite: true, recordStatus: true })
      }

      return await syncNow({ forceWrite: true, recordStatus: true })
    },
  }))

  // Optional slash command /9router
  ctx.inject(['commands'], (child) => {
    child.commands.register({
      name: '9router',
      description: 'Sync 9router models now or show connection status',
      handler: async () => {
        const res = await syncNow({ forceWrite: true, recordStatus: true })
        return {
          ok: res.ok,
          message: res.ok ? res.summary : `9router sync failed: ${res.error}`,
        }
      },
    })
  })
}
