/**
 * Pure model catalog normalization for 9router endpoints.
 * Groups effort-suffixed variants, filters deprecated/duplicate entries,
 * assigns context windows, and formats human-readable names with upstream provider labels.
 */

const EFFORT_SUFFIX_RE = /^(.*?)-(off|minimal|low|medium|high|xhigh|max|none)$/i
const EFFORT_ORDER = ['off', 'minimal', 'low', 'medium', 'high', 'xhigh', 'max']

const DEPRECATED_EXACT = new Set([
  'ag/claude-sonnet-4-6',
  'ag/claude-opus-4-6-thinking',
  'ag/gpt-oss-120b',
  'ds/deepseek-v4-pro',
  'ds/deepseek-v4.1-flash',
  'ds/deepseek-v4-flash',
  'ds/deepseek-v4-flash-vision-exp',
  'cf/@cf/meta/llama-3.3-70b-instruct-fp8-fast',
  'cf/@cf/mistralai/mistral-small-3.1-24b-instruct',
  'cf/@cf/deepseek-ai/deepseek-v4.1-flash-1017',
  'cf/@cf/openai/gpt-oss-120b',
  'cf/@cf/openai/gpt-oss-20b',
  'oc/mimo-v2.6-flash-free',
  'oc/deepseek-v4.1-flash-free',
  'oc/jev-1.13-free',
  'oc/subq-savant-1.4-free',
])

const DEPRECATED_PATTERNS = [
  /^ag\/gemini-3\.[678](?:-|$)/i,
  /^ag\/claude-(?:sonnet|opus)-4-[0-6](?:-|$)/i,
  /^ds\/deepseek-v4(?:\.1)?-(?:flash|pro)(?:-|$)/i,
]

const KNOWN_NAMES = {
  'ag/gemini-4-hydrogen': 'Gemini 4 Hydrogen',
  'ag/gemini-4-carbon': 'Gemini 4 Carbon',
  'ag/gemini-4-argon': 'Gemini 4 Argon',
  'ag/gemini-4-neon': 'Gemini 4 Neon',
  'ag/gemini-3.1-pro': 'Gemini 3.1 Pro',
  'ag/gemini-pro-agent': 'Gemini Pro Agent',
  'ag/claude-sonnet-5-5': 'Claude Sonnet 5.5',
  'ag/claude-opus-5-5': 'Claude Opus 5.5',
  'ds/deepseek-chat': 'DeepSeek Chat',
  'ds/deepseek-reasoner': 'DeepSeek Reasoner',
  'cf/@cf/meta/llama-3.1-8b-instruct-awq': 'Llama 3.1 8B Instruct AWQ',
  'cf/@cf/meta/llama-4-scout-17b-16e-instruct': 'Llama 4 Scout 17B 16E',
  'cf/@cf/google/gemma-4-26b-a4b-it': 'Gemma 4 26B A4B',
  'cf/@cf/moonshotai/kimi-k2.5': 'Kimi K2.5',
  'cf/@cf/zai-org/glm-4.7-flash': 'GLM 4.7 Flash',
  'cf/@cf/zai-org/glm-5.3': 'GLM 5.3',
  'cf/@cf/qwen/qwen2.5-coder-32b-instruct': 'Qwen2.5 Coder 32B',
  'cf/@cf/qwen/qwen3.8-27b': 'Qwen 3.8 27B',
  'mmf/mimo-auto': 'MiMo Auto',
  'oc/big-pickle': 'Big Pickle',
  'oc/iceman-free': 'Iceman',
  'oc/flint-40b-free': 'Flint 40B',
  'oc/nemotron-3.5-super-vl-free': 'Nemotron 3.5 Super VL',
  'oc/nemotron-3.5-lightning-free': 'Nemotron 3.5 Lightning',
  'oc/hy4-flash-free': 'HY4 Flash',
  'oc/seaglass-alpha-free': 'Seaglass Alpha',
  'oc/muse-ember-1.1-free': 'Muse Ember 1.1',
}

const KNOWN_CONTEXT_WINDOWS = {
  'ag/gemini-4-hydrogen': 1048576,
  'ag/gemini-4-carbon': 1048576,
  'ag/gemini-4-argon': 1048576,
  'ag/gemini-4-neon': 1048576,
  'ag/gemini-3.1-pro': 1048576,
  'ag/gemini-pro-agent': 1048576,
  'ag/claude-sonnet-5-5': 1000000,
  'ag/claude-opus-5-5': 1000000,
  'ds/deepseek-chat': 128000,
  'ds/deepseek-reasoner': 128000,
  'cf/@cf/meta/llama-3.1-8b-instruct-awq': 128000,
  'cf/@cf/meta/llama-4-scout-17b-16e-instruct': 131072,
  'cf/@cf/google/gemma-4-26b-a4b-it': 262144,
  'cf/@cf/moonshotai/kimi-k2.5': 262144,
  'cf/@cf/zai-org/glm-4.7-flash': 131072,
  'cf/@cf/zai-org/glm-5.3': 1000000,
  'cf/@cf/qwen/qwen2.5-coder-32b-instruct': 32768,
  'cf/@cf/qwen/qwen3.8-27b': 262144,
  'mmf/mimo-auto': 262144,
  'oc/big-pickle': 200000,
  'oc/iceman-free': 262144,
  'oc/flint-40b-free': 262144,
  'oc/nemotron-3.5-super-vl-free': 1048576,
  'oc/nemotron-3.5-lightning-free': 262144,
  'oc/hy4-flash-free': 1048576,
  'oc/seaglass-alpha-free': 1048576,
  'oc/muse-ember-1.1-free': 1048576,
}

const KNOWN_DEFAULT_REASONING = {
  'ds/deepseek-reasoner': { low: 'low', medium: 'medium', high: 'high' },
  'cf/@cf/moonshotai/kimi-k2.5': { low: 'low', medium: 'medium', high: 'high' },
  'cf/@cf/zai-org/glm-5.3': { low: 'low', medium: 'medium', high: 'high' },
  'cf/@cf/qwen/qwen3.8-27b': { low: 'low', medium: 'medium', high: 'high' },
}

const PROVIDER_PREFIXES = {
  ag: 'Antigravity',
  ds: 'DeepSeek',
  cf: 'Cloudflare',
  mmf: 'MiMo',
  oc: 'OpenCode',
  or: 'OpenRouter',
  groq: 'Groq',
  ant: 'Anthropic',
  anthropic: 'Anthropic',
  oai: 'OpenAI',
  openai: 'OpenAI',
  gem: 'Google',
  google: 'Google',
  xai: 'xAI',
  mistral: 'Mistral',
}

const UPPER_TOKENS = new Set(['gpt', 'glm', 'vl', 'awq', 'fp8', 'fp16', 'it', 'ai', 'hy4', 'r1', 'o1', 'o3', 'o4'])

function titleToken(token) {
  const lower = token.toLowerCase()
  if (UPPER_TOKENS.has(lower)) return lower.toUpperCase()
  if (lower === 'deepseek') return 'DeepSeek'
  if (lower === 'mimo') return 'MiMo'
  if (lower === 'qwen') return 'Qwen'
  if (lower === 'qwen2.5') return 'Qwen2.5'
  if (lower === 'openai') return 'OpenAI'
  if (/^\d+[bkme]\d*$/i.test(lower) || /^a\d+b$/i.test(lower)) return lower.toUpperCase()
  if (/^\d+(?:\.\d+)+$/.test(lower)) return lower
  return lower.charAt(0).toUpperCase() + lower.slice(1)
}

export function detectProviderLabel(id) {
  const slash = id.indexOf('/')
  if (slash <= 0) return '9router'
  const prefix = id.slice(0, slash).toLowerCase()
  const base = PROVIDER_PREFIXES[prefix] || (prefix.charAt(0).toUpperCase() + prefix.slice(1))
  if (prefix === 'oc' && /-free$/i.test(id)) return 'OpenCode, Free'
  return base
}

export function humanizeModelName(baseId) {
  const provider = detectProviderLabel(baseId)
  if (KNOWN_NAMES[baseId]) {
    return `${KNOWN_NAMES[baseId]} (${provider})`
  }
  let slug = baseId
  if (slug.startsWith('cf/@cf/')) {
    const parts = slug.slice('cf/@cf/'.length).split('/')
    slug = parts.length > 1 ? parts.slice(1).join('-') : parts[0]
  } else if (slug.includes('/')) {
    slug = slug.slice(slug.indexOf('/') + 1)
  }
  slug = slug.replace(/-free$/i, '').replace(/-it$/i, '')

  // Collapse Claude 5-5 style version numbers to 5.5
  slug = slug.replace(/^(claude-(?:sonnet|opus|haiku))-(\d+)-(\d+)$/i, '$1-$2.$3')

  const tokens = slug.split(/[-_]+/).filter(Boolean)
  const label = tokens.map(titleToken).join(' ')
  return `${label || baseId} (${provider})`
}

export function inferContextWindow(baseId, rawItem) {
  const rawCtx = rawItem?.context_length ?? rawItem?.context_window ?? rawItem?.contextWindow
  if (typeof rawCtx === 'number' && Number.isFinite(rawCtx) && rawCtx >= 1024) {
    return Math.floor(rawCtx)
  }
  if (KNOWN_CONTEXT_WINDOWS[baseId]) return KNOWN_CONTEXT_WINDOWS[baseId]
  const lower = baseId.toLowerCase()
  if (lower.includes('gemini-')) return 1048576
  if (lower.includes('claude-')) return 1000000
  if (lower.includes('glm-5')) return 1000000
  if (lower.includes('deepseek-')) return 128000
  if (lower.includes('qwen2.5-coder')) return 32768
  if (lower.includes('llama-3.1')) return 128000
  if (lower.includes('llama-4')) return 131072
  if (lower.includes('qwen3') || lower.includes('kimi-') || lower.includes('gemma-4')) return 262144
  return 131072
}

export function isDeprecatedModel(rawId, rawItem) {
  if (rawItem && (rawItem.deprecated === true || rawItem.status === 'deprecated' || rawItem.status === 'retired' || rawItem.status === 'inactive')) {
    return true
  }
  const match = EFFORT_SUFFIX_RE.exec(rawId)
  const baseId = match ? match[1] : rawId
  if (DEPRECATED_EXACT.has(rawId) || DEPRECATED_EXACT.has(baseId)) return true
  return DEPRECATED_PATTERNS.some(re => re.test(baseId) || re.test(rawId))
}

export function stripEffortSuffix(rawId) {
  const match = EFFORT_SUFFIX_RE.exec(rawId)
  if (!match) return { baseId: rawId, effort: null }
  return { baseId: match[1], effort: match[2].toLowerCase() }
}

/**
 * Normalize an array of raw OpenAI /models items into DSH `llm-pi-ai` model entries.
 * @param {Array<{id: string, context_length?: number, context_window?: number, deprecated?: boolean, status?: string}>} rawList
 * @param {{ dropDeprecated?: boolean }} [options]
 */
export function buildNineRouterCatalog(rawList, options = {}) {
  const dropDeprecated = options.dropDeprecated !== false
  const groups = new Map()
  let droppedCount = 0

  for (const item of rawList) {
    if (!item || typeof item.id !== 'string') continue
    const rawId = item.id.trim()
    if (!rawId) continue
    if (dropDeprecated && isDeprecatedModel(rawId, item)) {
      droppedCount += 1
      continue
    }
    const { baseId, effort } = stripEffortSuffix(rawId)
    let group = groups.get(baseId)
    if (!group) {
      group = {
        baseId,
        rawItem: item,
        efforts: new Set(),
        hasBare: false,
      }
      groups.set(baseId, group)
    }
    if (effort === null) {
      group.hasBare = true
      group.rawItem = item
    } else {
      group.efforts.add(effort)
    }
  }

  const models = []
  for (const group of groups.values()) {
    const { baseId, rawItem, efforts } = group
    let reasoningEfforts = false

    const activeEfforts = [...efforts].filter(e => e !== 'none' && e !== 'off')
    if (activeEfforts.length > 0) {
      const map = {}
      for (const level of EFFORT_ORDER) {
        if (efforts.has(level)) {
          map[level] = level === 'off' ? null : level
        }
      }
      if (efforts.has('none') && map.off === undefined) {
        map.off = null
      }
      reasoningEfforts = map
    } else if (KNOWN_DEFAULT_REASONING[baseId]) {
      reasoningEfforts = { ...KNOWN_DEFAULT_REASONING[baseId] }
    } else if (/(?:reasoner|thinking)/i.test(baseId)) {
      reasoningEfforts = { low: 'low', medium: 'medium', high: 'high' }
    }

    models.push({
      id: baseId,
      name: humanizeModelName(baseId),
      contextWindow: inferContextWindow(baseId, rawItem),
      reasoningEfforts,
    })
  }

  return {
    models,
    stats: {
      rawCount: rawList.length,
      normalizedCount: models.length,
      droppedCount,
    },
  }
}

export function diffModelLists(prevModels = [], nextModels = []) {
  const prevMap = new Map(prevModels.map(m => [m.id, m]))
  const nextMap = new Map(nextModels.map(m => [m.id, m]))
  const added = []
  const removed = []
  let changed = false

  for (const [id, next] of nextMap) {
    const prev = prevMap.get(id)
    if (!prev) {
      added.push(next)
      changed = true
    } else if (
      prev.name !== next.name
      || prev.contextWindow !== next.contextWindow
      || JSON.stringify(prev.reasoningEfforts ?? false) !== JSON.stringify(next.reasoningEfforts ?? false)
    ) {
      changed = true
    }
  }
  for (const [id, prev] of prevMap) {
    if (!nextMap.has(id)) {
      removed.push(prev)
      changed = true
    }
  }
  return { changed, added, removed }
}
