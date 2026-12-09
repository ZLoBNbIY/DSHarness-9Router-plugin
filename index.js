import { createRequire } from 'node:module'
import { join } from 'node:path'
import { buildNineRouterCatalog, diffModelLists, stripEffortSuffix } from './model-catalog.js'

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
  dashboardPasswordEnv: z.string().default('NINEROUTER_DASHBOARD_PASSWORD').volatile(),
  autoSync: z.boolean().default(true).volatile(),
  syncIntervalMinutes: z.number().default(5).volatile(),
  dropDeprecated: z.boolean().default(true).volatile(),
  syncNonce: z.number().default(0).volatile(),
  lastSyncAt: z.string().default('').volatile(),
  lastSyncSummary: z.string().default('').volatile(),
  lastSyncError: z.string().default('').volatile(),
  quotaCache: z.string().default('').volatile(),
})

function normalizeBaseUrl(url) {
  return String(url || '').trim().replace(/\/+$/u, '')
}

function rootUrlFromBase(baseURL) {
  return normalizeBaseUrl(baseURL).replace(/\/v1(?:beta)?$/iu, '')
}

function formatTimeStamp() {
  return new Date().toISOString()
}

const PROVIDER_TO_PREFIX = {
  antigravity: 'ag',
  'antigravity-weekly': 'ag',
  deepseek: 'ds',
  cloudflare: 'cf',
  'xiaomi-mimo': 'mmf',
  opencode: 'oc',
  'opencode-zen': 'oc',
  'opencode-go': 'oc',
  codex: 'cx',
  claude: 'cc',
  anthropic: 'cc',
  kimi: 'kimi',
  glm: 'glm',
  minimax: 'minimax',
  github: 'gh',
  cursor: 'cu',
}

function clampPct(val) {
  if (typeof val !== 'number' || !Number.isFinite(val)) return null
  return Math.max(0, Math.min(100, Math.round(val)))
}

function extractQuotaFromUsagePayload(data) {
  if (!data || typeof data !== 'object') return null

  const directPct = data.remainingPercentage ?? data.remainingPercent ?? data.percentRemaining
  if (typeof directPct === 'number') {
    return {
      remainingPct: clampPct(directPct),
      resetAt: data.resetAt || data.resetTime || data.resetsAt || null,
      models: {},
    }
  }

  const usedPct = data.usedPercentage ?? data.percentage ?? data.usedPercent
  if (typeof usedPct === 'number') {
    return {
      remainingPct: clampPct(100 - usedPct),
      resetAt: data.resetAt || data.resetTime || data.resetsAt || null,
      models: {},
    }
  }

  if (typeof data.remaining === 'number' && typeof data.limit === 'number' && data.limit > 0) {
    return {
      remainingPct: clampPct((data.remaining / data.limit) * 100),
      resetAt: data.resetAt || data.resetTime || null,
      models: {},
    }
  }

  const models = {}
  const pctValues = []
  let earliestReset = null

  const collections = [data.quotas, data.models, data.buckets, data.windows]
  for (const col of collections) {
    if (!col) continue
    const entries = Array.isArray(col)
      ? col.map((item, idx) => [item?.model || item?.id || item?.name || String(idx), item])
      : typeof col === 'object'
        ? Object.entries(col)
        : []
    for (const [mKey, val] of entries) {
      if (!val || typeof val !== 'object') continue
      // Skip empty credit balances (e.g. Balance (USD) with total: 0 when Balance (CNY) is used)
      if (val.isCreditBalance && (val.total === 0 || val.limit === 0)) continue

      let pct = val.remainingPercentage ?? val.remainingPercent ?? val.percentRemaining
      if (typeof pct !== 'number' && typeof val.usedPercentage === 'number') pct = 100 - val.usedPercentage
      if (typeof pct !== 'number' && typeof val.percentage === 'number') pct = 100 - val.percentage
      if (typeof pct !== 'number' && typeof val.remaining === 'number' && typeof val.limit === 'number' && val.limit > 0) {
        pct = (val.remaining / val.limit) * 100
      }
      if (typeof pct === 'number' && Number.isFinite(pct)) {
        const rounded = clampPct(pct)
        pctValues.push(rounded)
        const resetAt = val.resetAt || val.resetTime || val.resetsAt || null
        if (resetAt && (!earliestReset || resetAt < earliestReset)) earliestReset = resetAt

        const { baseId } = stripEffortSuffix(mKey)
        const prevM = models[baseId]
        // Keep best available remainingPct across effort variants/accounts
        if (!prevM || rounded > prevM.remainingPct) {
          models[baseId] = { remainingPct: rounded, resetAt }
        }
      }
    }
  }

  if (pctValues.length > 0) {
    const bestPct = Math.max(...pctValues)
    return { remainingPct: bestPct, resetAt: earliestReset, models }
  }
  return null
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
  let cachedDashboardCookie = ''

  function readCfg() {
    return {
      providerKey: (config.providerKey.get() || 'vps').trim(),
      displayName: (config.displayName.get() || '9router').trim(),
      baseURL: normalizeBaseUrl(config.baseURL.get()),
      apiKeyEnv: (config.apiKeyEnv.get() || 'VPS_API_KEY').trim(),
      dashboardPasswordEnv: (config.dashboardPasswordEnv.get() || 'NINEROUTER_DASHBOARD_PASSWORD').trim(),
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

  async function resolveSecret(envName) {
    if (!envName) return undefined
    const ref = credentialRef(envName)
    const credentials = ctx.get('credentials')
    if (credentials) {
      const hit = await credentials.resolve(ref)
      if (hit?.value) return hit.value
    }
    const envHit = launchEnvironmentOf(ctx).get(envName)?.value
    if (envHit) return envHit
    return process.env[envName] || undefined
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

  async function loginDashboard(rootUrl, apiKey, password) {
    const headers = { 'Content-Type': 'application/json' }
    if (apiKey) headers.Authorization = `Bearer ${apiKey}`
    const res = await fetch(`${rootUrl}/api/auth/login`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ password }),
      signal: AbortSignal.timeout(10_000),
    })
    if (!res.ok) {
      throw new Error(`Dashboard login failed (HTTP ${res.status})`)
    }
    const setCookies = typeof res.headers.getSetCookie === 'function'
      ? res.headers.getSetCookie()
      : [res.headers.get('set-cookie')].filter(Boolean)
    const cookiePairs = setCookies
      .map(c => String(c).split(';')[0].trim())
      .filter(Boolean)
    if (cookiePairs.length === 0) {
      throw new Error('Dashboard login succeeded but returned no session cookie')
    }
    cachedDashboardCookie = cookiePairs.join('; ')
    return cachedDashboardCookie
  }

  async function dashboardFetchJson(rootUrl, path, apiKey, password) {
    if (!cachedDashboardCookie) {
      await loginDashboard(rootUrl, apiKey, password)
    }
    const doFetch = () => {
      const headers = { Accept: 'application/json', Cookie: cachedDashboardCookie }
      if (apiKey) headers.Authorization = `Bearer ${apiKey}`
      return fetch(`${rootUrl}${path}`, { headers, signal: AbortSignal.timeout(10_000) })
    }
    let res = await doFetch()
    if (res.status === 401) {
      cachedDashboardCookie = ''
      await loginDashboard(rootUrl, apiKey, password)
      res = await doFetch()
    }
    if (!res.ok) {
      throw new Error(`HTTP ${res.status} on ${path}`)
    }
    return res.json()
  }

const STATS_PROVIDER_TO_PREFIX = {
  antigravity: 'ag',
  deepseek: 'ds',
  'cloudflare-ai': 'cf',
  cloudflare: 'cf',
  'xiaomi-mimo': 'mmf',
  opencode: 'oc',
  'opencode-zen': 'oc',
  'opencode-go': 'oc',
}

function normalizeStatsModelKey(rawKey) {
  const m = /^(.*?)\s*\(([^)]+)\)\s*$/u.exec(String(rawKey || '').trim())
  if (!m) return stripEffortSuffix(String(rawKey || '').trim()).baseId
  const rawModel = m[1].trim()
  const prov = m[2].trim().toLowerCase()
  const prefix = STATS_PROVIDER_TO_PREFIX[prov] || prov
  const { baseId } = stripEffortSuffix(rawModel)
  return baseId.startsWith(`${prefix}/`) ? baseId : `${prefix}/${baseId}`
}

  async function fetchQuotaSnapshot(effectiveBaseUrl, apiKey, dashboardPassword) {
    const rootUrl = rootUrlFromBase(effectiveBaseUrl)
    if (!rootUrl || !dashboardPassword) return null

    const [clientsPayload, statsPayload] = await Promise.all([
      dashboardFetchJson(rootUrl, '/api/providers/client', apiKey, dashboardPassword).catch(() => null),
      dashboardFetchJson(rootUrl, '/api/usage/stats?period=today', apiKey, dashboardPassword).catch(() => null),
    ])

    const byModel = {}
    const statsModels = statsPayload?.byModel || statsPayload?.models || []
    if (Array.isArray(statsModels)) {
      for (const item of statsModels) {
        if (!item?.model) continue
        const key = normalizeStatsModelKey(item.model)
        const prev = byModel[key] || { requests: 0, tokens: 0, cost: 0 }
        const tok = Number(item.tokens) || ((Number(item.promptTokens) || 0) + (Number(item.completionTokens) || 0))
        byModel[key] = {
          requests: prev.requests + (Number(item.requests) || 0),
          tokens: prev.tokens + tok,
          cost: prev.cost + (Number(item.cost) || 0),
        }
      }
    } else if (statsModels && typeof statsModels === 'object') {
      for (const [mId, item] of Object.entries(statsModels)) {
        if (!item || typeof item !== 'object') continue
        const key = normalizeStatsModelKey(mId)
        const prev = byModel[key] || { requests: 0, tokens: 0, cost: 0 }
        const tok = Number(item.tokens) || ((Number(item.promptTokens) || 0) + (Number(item.completionTokens) || 0))
        byModel[key] = {
          requests: prev.requests + (Number(item.requests) || 0),
          tokens: prev.tokens + tok,
          cost: prev.cost + (Number(item.cost) || 0),
        }
      }
    }

    const connections = Array.isArray(clientsPayload?.connections)
      ? clientsPayload.connections
      : Array.isArray(clientsPayload) ? clientsPayload : []

    const activeConns = connections.filter(c => c?.id && c.isActive !== false && !c.disabled).slice(0, 20)
    const providers = {}

    await Promise.all(activeConns.map(async (conn) => {
      try {
        const usage = await dashboardFetchJson(rootUrl, `/api/usage/${encodeURIComponent(conn.id)}`, apiKey, dashboardPassword)
        const parsed = extractQuotaFromUsagePayload(usage)
        if (!parsed) return
        const provId = String(conn.provider || '').toLowerCase()
        const prefix = PROVIDER_TO_PREFIX[provId] || provId
        const prev = providers[prefix] || { provider: provId, remainingPct: null, resetAt: null, models: {} }
        const mergedModels = { ...prev.models }
        for (const [mKey, mVal] of Object.entries(parsed.models || {})) {
          const cur = mergedModels[mKey]
          if (!cur || mVal.remainingPct > cur.remainingPct) {
            mergedModels[mKey] = mVal
          }
        }
        const bestPct = parsed.remainingPct !== null && (prev.remainingPct === null || parsed.remainingPct > prev.remainingPct)
          ? parsed.remainingPct
          : prev.remainingPct
        providers[prefix] = {
          provider: provId,
          remainingPct: bestPct,
          resetAt: parsed.resetAt || prev.resetAt,
          models: mergedModels,
        }
      } catch (_) {
        // ignore single connection quota errors
      }
    }))

    return {
      updatedAt: formatTimeStamp(),
      providers,
      byModel,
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

      const apiKey = await resolveSecret(effectiveApiKeyEnv)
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

      let quotaJson = config.quotaCache.get()
      let quotaUpdated = false
      let quotaErrorNote = ''
      const dashPw = await resolveSecret(cfg.dashboardPasswordEnv)
      if (dashPw) {
        try {
          const snap = await fetchQuotaSnapshot(effectiveBaseUrl, apiKey, dashPw)
          if (snap) {
            const nextJson = JSON.stringify(snap)
            const prevComparable = quotaJson ? JSON.stringify({ ...JSON.parse(quotaJson), updatedAt: '' }) : ''
            const nextComparable = JSON.stringify({ ...snap, updatedAt: '' })
            if (prevComparable !== nextComparable || opts.recordStatus) {
              quotaJson = nextJson
              quotaUpdated = true
            }
          }
        } catch (qErr) {
          quotaErrorNote = ` (quota: ${qErr?.message || qErr})`
          ctx.logger.warn(`nine-router quota fetch failed: ${qErr?.message || qErr}`)
        }
      }

      const addedNames = diff.added.map(m => m.name)
      const summary = (diff.added.length > 0 || diff.removed.length > 0
        ? `Synced ${models.length} models (+${diff.added.length} added, -${diff.removed.length} removed, ${stats.droppedCount} filtered)`
        : `Synced ${models.length} models (up to date, ${stats.droppedCount} deprecated filtered)`) + quotaErrorNote

      if (opts.recordStatus || diff.changed || connectionChanged || quotaUpdated || config.lastSyncError.get()) {
        const statusPatch = {
          lastSyncAt: formatTimeStamp(),
          lastSyncSummary: summary,
          lastSyncError: '',
        }
        if (quotaUpdated) statusPatch.quotaCache = quotaJson
        if (!cfg.baseURL && effectiveBaseUrl) statusPatch.baseURL = effectiveBaseUrl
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

  function checkVolatileChanges() {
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
  }

  ctx.effect(() => {
    resetTimer()
    const bootTimer = setTimeout(() => {
      const cfg = readCfg()
      const existing = getLlmProviderSnapshot(cfg.providerKey)
      if (cfg.autoSync && (cfg.baseURL || existing?.baseURL)) {
        void syncNow({ recordStatus: true })
      }
    }, 3_000)

    const nonceWatch = setInterval(checkVolatileChanges, 1_500)

    return () => {
      clearTimeout(bootTimer)
      clearInterval(nonceWatch)
      if (timer) {
        clearInterval(timer)
        timer = null
      }
    }
  })

  ctx.on('loader/volatile-update', checkVolatileChanges)

  ctx.tools.register(defineTool({
    name: 'nine_router',
    description: 'Configure 9router connection, inspect sync status and quotas, or immediately sync models from the 9router endpoint into llm-pi-ai.',
    parameters: {
      action: {
        type: 'string',
        required: true,
        enum: ['status', 'sync', 'configure'],
        description: 'Operation: status returns config, sync summary and quotas; sync fetches /models and quotas now; configure updates settings and syncs.',
      },
      base_url: { type: 'string', description: '9router OpenAI-compatible base URL (e.g. https://host/r9-.../v1). Used with configure.' },
      display_name: { type: 'string', description: 'Provider display name in DSH (default 9router). Used with configure.' },
      provider_key: { type: 'string', description: 'Route key under llm-pi-ai providers (default vps). Used with configure.' },
      api_key_env: { type: 'string', description: 'Credential reference name (default VPS_API_KEY). Used with configure.' },
      api_key: { type: 'string', description: 'Optional API key secret to store in DSH credentials under api_key_env.' },
      dashboard_password: { type: 'string', description: 'Optional 9router dashboard password to store in DSH credentials for quota polling.' },
      auto_sync: { type: 'boolean', description: 'Enable 5-minute automatic model polling.' },
      sync_interval_minutes: { type: 'number', description: 'Polling interval in minutes (minimum 1, default 5).' },
    },
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        properties: {
          ok: { type: 'boolean' },
          skipped: { type: 'boolean' },
          reason: { type: 'string' },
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
      render: (_args, value) => [{ type: 'text', text: JSON.stringify(value, null, 2) }],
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

        const credentials = ctx.get('credentials')
        if (args.api_key) {
          const targetEnv = patch.apiKeyEnv || config.apiKeyEnv.get() || 'VPS_API_KEY'
          if (!credentials) throw new Error('Credentials service is unavailable')
          await credentials.set(credentialRef(targetEnv), args.api_key)
        }
        if (args.dashboard_password) {
          const pwEnv = config.dashboardPasswordEnv.get() || 'NINEROUTER_DASHBOARD_PASSWORD'
          if (!credentials) throw new Error('Credentials service is unavailable')
          await credentials.set(credentialRef(pwEnv), args.dashboard_password)
        }
        if (Object.keys(patch).length > 0) {
          await writeSelfStatus(patch)
        }
        return await syncNow({ forceWrite: true, recordStatus: true })
      }

      return await syncNow({ forceWrite: true, recordStatus: true })
    },
  }))

  ctx.inject(['commands'], (child) => {
    child.commands.register({
      name: '9router',
      description: 'Sync 9router models and quotas now',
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
