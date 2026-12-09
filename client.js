window.__ModuleLoader__.load({
  id: '@local/dsh-9router',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const { useState, useEffect, useCallback } = React

    const COPY = {
      ru: {
        nav: '9router',
        title: 'Подключение 9router',
        intro: 'Интерактивная настройка шлюза 9router, группировка моделей по усилиям, отображение квот и проверка новых моделей каждые 5 минут.',
        setupBadge: 'Интерактивная установка',
        connectedBadge: 'Подключено',
        step1: '1. Параметры подключения',
        step2: '2. Автосинхронизация и фильтрация',
        baseUrlLabel: 'Эндпоинт (Base URL)',
        baseUrlPlaceholder: 'https://your-domain:20443/r9-.../v1',
        displayNameLabel: 'Название провайдера в интерфейсе',
        providerKeyLabel: 'Ключ маршрута (ID)',
        apiKeyEnvLabel: 'Имя секрета (apiKeyEnv)',
        apiKeyLabel: 'API-ключ',
        apiKeyPlaceholderSet: 'Ключ сохранён (оставьте пустым, чтобы не менять)',
        apiKeyPlaceholderUnset: 'Введите API-ключ для 9router',
        dashPwLabel: 'Пароль панели 9router (для квот)',
        dashPwPlaceholderSet: 'Пароль сохранён (оставьте пустым, чтобы не менять)',
        dashPwPlaceholderUnset: 'Пароль от Dashboard 9router (опционально)',
        keyStatusSet: 'Задан в Credentials',
        keyStatusUnset: 'Не задан',
        autoSyncLabel: 'Автоматически проверять эндпоинт на новые модели и квоты',
        intervalLabel: 'Интервал проверки (мин)',
        dropDeprecatedLabel: 'Скрывать выведенные из эксплуатации модели и дубликаты',
        saveAndSync: 'Подключить и синхронизировать',
        syncing: 'Синхронизация...',
        lastSync: 'Последняя проверка:',
        neverSynced: 'Ещё не выполнялась',
        modelsTitle: 'Подключённые модели и квоты',
        noModels: 'Модели ещё не загружены. Укажите эндпоинт и нажмите «Подключить и синхронизировать».',
        noEffort: 'без усилий',
        savedOk: 'Настройки применены, список моделей и квоты обновлены.',
        errUrl: 'Укажите корректный Base URL (например, https://.../v1)',
        quotaLabel: 'Квота',
        todayLabel: 'сегодня',
      },
      en: {
        nav: '9router',
        title: '9router setup',
        intro: 'Interactive 9router gateway setup, effort grouping, live model quotas, and 5-minute model polling.',
        setupBadge: 'Interactive setup',
        connectedBadge: 'Connected',
        step1: '1. Connection details',
        step2: '2. Auto-sync & filtering',
        baseUrlLabel: 'Endpoint (Base URL)',
        baseUrlPlaceholder: 'https://your-domain:20443/r9-.../v1',
        displayNameLabel: 'Provider display name',
        providerKeyLabel: 'Route key (ID)',
        apiKeyEnvLabel: 'Credential reference (apiKeyEnv)',
        apiKeyLabel: 'API key',
        apiKeyPlaceholderSet: 'Key is stored (leave blank to keep current)',
        apiKeyPlaceholderUnset: 'Enter 9router API key',
        dashPwLabel: '9router Dashboard password (for quotas)',
        dashPwPlaceholderSet: 'Password is stored (leave blank to keep current)',
        dashPwPlaceholderUnset: 'Dashboard password (optional)',
        keyStatusSet: 'Stored in Credentials',
        keyStatusUnset: 'Not configured',
        autoSyncLabel: 'Automatically poll endpoint for new models and quotas',
        intervalLabel: 'Check interval (minutes)',
        dropDeprecatedLabel: 'Filter deprecated models and duplicates',
        saveAndSync: 'Connect & sync now',
        syncing: 'Syncing...',
        lastSync: 'Last sync:',
        neverSynced: 'Not synced yet',
        modelsTitle: 'Active models & quotas',
        noModels: 'No models loaded yet. Enter your endpoint and click "Connect & sync now".',
        noEffort: 'no reasoning',
        savedOk: 'Configuration saved and models synced.',
        errUrl: 'Please enter a valid Base URL (e.g. https://.../v1)',
        quotaLabel: 'Quota',
        todayLabel: 'today',
      },
    }

    const STYLES = `
      .dsh9r-root {
        display: flex;
        flex-direction: column;
        gap: 14px;
        max-width: 720px;
        color: var(--dsw-alias-label-primary);
      }
      .dsh9r-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
      }
      .dsh9r-title {
        margin: 0;
        font-size: 16px;
        line-height: 24px;
        font-weight: 500;
        color: var(--dsw-alias-label-primary);
      }
      .dsh9r-badge {
        font-size: 11px;
        line-height: 16px;
        font-weight: 500;
        padding: 2px 8px;
        border-radius: 999px;
        background: var(--dsw-alias-fill-secondary);
        color: var(--dsw-alias-label-secondary);
        border: 0.5px solid var(--dsw-alias-settings-card-stroke);
      }
      .dsh9r-badge-ok {
        color: var(--dsw-alias-state-success-primary);
      }
      .dsh9r-intro {
        margin: 0;
        font-size: 13px;
        line-height: 20px;
        color: var(--dsw-alias-label-tertiary);
      }
      .dsh9r-card {
        border: 0.5px solid var(--dsw-alias-settings-card-stroke);
        background: var(--dsw-alias-settings-card-fill);
        border-radius: var(--dsw-radius-xl, 12px);
        padding: 14px 16px;
        display: flex;
        flex-direction: column;
        gap: 12px;
      }
      .dsh9r-card-title {
        margin: 0;
        font-size: 13px;
        line-height: 18px;
        font-weight: 600;
        color: var(--dsw-alias-label-primary);
      }
      .dsh9r-grid {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 10px 12px;
      }
      .dsh9r-full {
        grid-column: 1 / -1;
      }
      .dsh9r-field {
        display: flex;
        flex-direction: column;
        gap: 5px;
      }
      .dsh9r-label {
        font-size: 12px;
        line-height: 16px;
        color: var(--dsw-alias-label-secondary);
        display: flex;
        justify-content: space-between;
        align-items: center;
      }
      .dsh9r-input {
        width: 100%;
        box-sizing: border-box;
        padding: 7px 10px;
        font-size: 13px;
        line-height: 18px;
        border-radius: 8px;
        border: 0.5px solid var(--dsw-alias-settings-card-stroke);
        background: var(--dsw-alias-bg-primary, transparent);
        color: var(--dsw-alias-label-primary);
        outline: none;
      }
      .dsh9r-input:focus {
        border-color: var(--dsw-alias-accent-primary, #2d6cdf);
      }
      .dsh9r-check-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        font-size: 13px;
        line-height: 18px;
        color: var(--dsw-alias-label-primary);
      }
      .dsh9r-check-left {
        display: flex;
        align-items: center;
        gap: 8px;
        cursor: pointer;
      }
      .dsh9r-actions {
        display: flex;
        align-items: center;
        gap: 12px;
        flex-wrap: wrap;
      }
      .dsh9r-btn {
        padding: 7px 14px;
        font-size: 13px;
        line-height: 18px;
        font-weight: 500;
        border-radius: 8px;
        border: none;
        cursor: pointer;
        background: var(--dsw-alias-accent-primary, #2d6cdf);
        color: #ffffff;
      }
      .dsh9r-btn:disabled {
        opacity: 0.6;
        cursor: default;
      }
      .dsh9r-status-ok {
        font-size: 12px;
        line-height: 18px;
        color: var(--dsw-alias-state-success-primary);
      }
      .dsh9r-status-err {
        font-size: 12px;
        line-height: 18px;
        color: var(--dsw-alias-state-error-primary, #d93025);
      }
      .dsh9r-status-meta {
        font-size: 12px;
        line-height: 18px;
        color: var(--dsw-alias-label-tertiary);
      }
      .dsh9r-models-list {
        display: flex;
        flex-direction: column;
        gap: 6px;
        max-height: 340px;
        overflow-y: auto;
      }
      .dsh9r-model-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        padding: 6px 8px;
        border-radius: 8px;
        background: var(--dsw-alias-fill-secondary);
        font-size: 12px;
        line-height: 16px;
      }
      .dsh9r-model-name {
        font-weight: 500;
        color: var(--dsw-alias-label-primary);
      }
      .dsh9r-model-id {
        font-size: 11px;
        color: var(--dsw-alias-label-tertiary);
        font-family: monospace;
      }
      .dsh9r-model-tags {
        display: flex;
        align-items: center;
        gap: 6px;
        flex-shrink: 0;
      }
      .dsh9r-tag {
        padding: 2px 6px;
        border-radius: 6px;
        font-size: 11px;
        background: var(--dsw-alias-settings-card-fill);
        border: 0.5px solid var(--dsw-alias-settings-card-stroke);
        color: var(--dsw-alias-label-secondary);
      }
      .dsh9r-q-good { color: var(--dsw-alias-state-success-primary, #1e8e3e); }
      .dsh9r-q-warn { color: var(--dsw-alias-state-warn-label, #e37400); }
      .dsh9r-q-low { color: var(--dsw-alias-state-error-primary, #d93025); }
    `

    function formatCtx(tokens) {
      if (!tokens) return ''
      if (tokens >= 1000000) return `${Math.round(tokens / 100000) / 10}M`
      return `${Math.round(tokens / 1024)}K`
    }

    function formatTokensShort(tokens) {
      if (!tokens) return '0'
      if (tokens >= 1000000) return `${(tokens / 1000000).toFixed(1)}M`
      if (tokens >= 1000) return `${Math.round(tokens / 1000)}K`
      return String(tokens)
    }

    function parseQuotaCache(raw) {
      if (!raw || typeof raw !== 'string') return null
      try {
        return JSON.parse(raw)
      } catch (_) {
        return null
      }
    }

    function resolveModelQuota(modelId, quotaSnap) {
      if (!quotaSnap || typeof quotaSnap !== 'object') return null
      const slash = String(modelId || '').indexOf('/')
      const prefix = slash > 0 ? modelId.slice(0, slash).toLowerCase() : ''
      const shortId = slash > 0 ? modelId.slice(slash + 1) : modelId
      const provData = quotaSnap.providers?.[prefix]
      const modelQuota = provData?.models?.[modelId] || provData?.models?.[shortId]
      const remainingPct = modelQuota?.remainingPct ?? provData?.remainingPct ?? null
      const resetAt = modelQuota?.resetAt ?? provData?.resetAt ?? null
      const usage = quotaSnap.byModel?.[modelId] || null
      if (remainingPct === null && !usage) return null
      return { remainingPct, resetAt, usage }
    }

    function quotaToneClass(pct) {
      if (pct === null || pct === undefined) return ''
      if (pct >= 50) return 'dsh9r-q-good'
      if (pct >= 15) return 'dsh9r-q-warn'
      return 'dsh9r-q-low'
    }

    function quotaToneColor(pct) {
      if (pct === null || pct === undefined) return 'var(--dsw-alias-label-secondary)'
      if (pct >= 50) return 'var(--dsw-alias-state-success-primary, #1e8e3e)'
      if (pct >= 15) return 'var(--dsw-alias-state-warn-label, #e37400)'
      return 'var(--dsw-alias-state-error-primary, #d93025)'
    }

    function NineRouterIcon() {
      return h('svg', {
        width: 16,
        height: 16,
        viewBox: '0 0 36 36',
        fill: 'none',
        'aria-hidden': true,
      },
      h('path', { d: 'M18 9v6M18 21l-6.5 4.5M18 21l6.5 4.5', stroke: 'currentColor', strokeWidth: 2.5, strokeLinecap: 'round' }),
      h('circle', { cx: 18, cy: 18, r: 3.5, fill: 'currentColor' }),
      h('circle', { cx: 18, cy: 7.5, r: 2.6, fill: 'currentColor' }),
      h('circle', { cx: 9.8, cy: 26.5, r: 2.6, fill: 'currentColor' }),
      h('circle', { cx: 26.2, cy: 26.5, r: 2.6, fill: 'currentColor' }),
      )
    }

    return {
      inject: ['slots', 'locale', 'remote', 'remote.settings', 'remote.credentials'],
      apply(ctx) {
        const isRu = () => {
          const lang = String(ctx.locale?.current || navigator.language || 'en').toLowerCase()
          return lang.startsWith('ru')
        }
        const getCopy = () => (isRu() ? COPY.ru : COPY.en)

        // Shared reactive quota state for model selector labels
        let sharedState = { providerKey: 'vps', quotaSnap: null }
        const listeners = new Set()
        const notifyListeners = () => {
          for (const fn of listeners) fn(sharedState)
        }

        async function refreshSharedQuotas() {
          try {
            const desc = await ctx.remote.settings.describe()
            if (!desc?.ok) return
            const nrNs = (desc.value?.namespaces || []).find(n => n.namespace === 'nine-router')
            const nrVal = nrNs?.values || {}
            sharedState = {
              providerKey: nrVal.providerKey || 'vps',
              quotaSnap: parseQuotaCache(nrVal.quotaCache),
            }
            notifyListeners()
          } catch (_) {
            // ignore
          }
        }

        ctx.effect(() => {
          void refreshSharedQuotas()
          const d = ctx.remote.$on('settings/document-updated', () => { void refreshSharedQuotas() })
          return () => d()
        })

        // Inline quota badge in chat model selector
        function ModelQuotaLabel({ provider, model, placement }) {
          const [state, setState] = useState(sharedState)
          useEffect(() => {
            const onUpdate = (next) => setState(next)
            listeners.add(onUpdate)
            return () => listeners.delete(onUpdate)
          }, [])

          const nameText = model?.name || model?.id || ''
          if (!state.quotaSnap || provider?.id !== state.providerKey) {
            return h('span', null, nameText)
          }
          const q = resolveModelQuota(model?.id, state.quotaSnap)
          if (!q || (q.remainingPct === null && !q.usage)) {
            return h('span', null, nameText)
          }

          const t = getCopy()
          const tipParts = []
          if (q.remainingPct !== null) tipParts.push(`${t.quotaLabel}: ${q.remainingPct}%`)
          if (q.resetAt) tipParts.push(`Reset: ${new Date(q.resetAt).toLocaleString()}`)
          if (q.usage) tipParts.push(`${t.todayLabel}: ${q.usage.requests} req, ${formatTokensShort(q.usage.tokens)} tok`)

          const badgeText = q.remainingPct !== null
            ? `${q.remainingPct}%`
            : `${q.usage.requests} req`

          return h('span', {
            style: { display: 'inline-flex', alignItems: 'center', gap: 6, minWidth: 0 },
            title: tipParts.join(' · '),
          },
          h('span', { style: { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } }, nameText),
          h('span', {
            style: {
              fontSize: placement === 'trigger' ? 10 : 11,
              lineHeight: '14px',
              fontWeight: 600,
              padding: '1px 5px',
              borderRadius: 999,
              border: '0.5px solid var(--dsw-alias-settings-card-stroke)',
              background: 'var(--dsw-alias-fill-secondary)',
              color: quotaToneColor(q.remainingPct),
              flexShrink: 0,
            },
          }, badgeText),
          )
        }

        ctx.slots.inject('conversation.input.model.label', () => ctx.slots.register({
          name: 'conversation.input.model.label',
        }, ModelQuotaLabel))

        function NineRouterSection() {
          const t = getCopy()
          const [providerKey, setProviderKey] = useState('vps')
          const [displayName, setDisplayName] = useState('9router')
          const [baseURL, setBaseURL] = useState('')
          const [apiKeyEnv, setApiKeyEnv] = useState('VPS_API_KEY')
          const [apiKeyInput, setApiKeyInput] = useState('')
          const [keyConfigured, setKeyConfigured] = useState(false)
          const [dashPwEnv, setDashPwEnv] = useState('NINEROUTER_DASHBOARD_PASSWORD')
          const [dashPwInput, setDashPwInput] = useState('')
          const [dashPwConfigured, setDashPwConfigured] = useState(false)
          const [autoSync, setAutoSync] = useState(true)
          const [intervalMin, setIntervalMin] = useState(5)
          const [dropDeprecated, setDropDeprecated] = useState(true)
          const [syncNonce, setSyncNonce] = useState(0)
          const [lastSyncAt, setLastSyncAt] = useState('')
          const [lastSyncSummary, setLastSyncSummary] = useState('')
          const [lastSyncError, setLastSyncError] = useState('')
          const [quotaSnap, setQuotaSnap] = useState(null)
          const [models, setModels] = useState([])
          const [revision, setRevision] = useState(undefined)
          const [busy, setBusy] = useState(false)
          const [localMsg, setLocalMsg] = useState('')
          const [localErr, setLocalErr] = useState('')

          const loadState = useCallback(async () => {
            try {
              const desc = await ctx.remote.settings.describe()
              if (!desc?.ok) return
              const namespaces = desc.value?.namespaces || []
              const nrNs = namespaces.find(n => n.namespace === 'nine-router')
              const llmNs = namespaces.find(n => n.namespace === 'llm-pi-ai')

              const nrVal = nrNs?.values || {}
              const pKey = nrVal.providerKey || 'vps'
              const llmProviders = llmNs?.values?.providers || {}
              const llmProv = llmProviders[pKey] || {}

              setRevision(nrNs?.revision)
              setProviderKey(pKey)
              setDisplayName(nrVal.displayName || llmProv.displayName || '9router')
              setBaseURL(nrVal.baseURL || llmProv.baseURL || '')
              const envName = nrVal.apiKeyEnv || llmProv.apiKeyEnv || 'VPS_API_KEY'
              setApiKeyEnv(envName)
              const pwEnvName = nrVal.dashboardPasswordEnv || 'NINEROUTER_DASHBOARD_PASSWORD'
              setDashPwEnv(pwEnvName)
              setAutoSync(nrVal.autoSync !== false)
              setIntervalMin(Number(nrVal.syncIntervalMinutes) || 5)
              setDropDeprecated(nrVal.dropDeprecated !== false)
              setSyncNonce(Number(nrVal.syncNonce) || 0)
              setLastSyncAt(nrVal.lastSyncAt || '')
              setLastSyncSummary(nrVal.lastSyncSummary || '')
              setLastSyncError(nrVal.lastSyncError || '')
              setQuotaSnap(parseQuotaCache(nrVal.quotaCache))
              setModels(Array.isArray(llmProv.models) ? llmProv.models : [])

              if (envName) {
                const cred = await ctx.remote.credentials.describe(envName)
                if (cred?.ok) setKeyConfigured(Boolean(cred.value?.configured))
              }
              if (pwEnvName) {
                const pwCred = await ctx.remote.credentials.describe(pwEnvName)
                if (pwCred?.ok) setDashPwConfigured(Boolean(pwCred.value?.configured))
              }
            } catch (_) {
              // ignore transient describe errors
            }
          }, [])

          useEffect(() => {
            void loadState()
            const d1 = ctx.remote.$on('settings/document-updated', () => { void loadState() })
            const d2 = ctx.remote.$on('credentials/record-updated', () => { void loadState() })
            return () => {
              d1()
              d2()
            }
          }, [loadState])

          const handleSaveAndSync = async (e) => {
            e.preventDefault()
            setLocalMsg('')
            setLocalErr('')
            const cleanUrl = baseURL.trim().replace(/\/+$/u, '')
            if (!cleanUrl || !/^https?:\/\//i.test(cleanUrl)) {
              setLocalErr(t.errUrl)
              return
            }
            setBusy(true)
            try {
              const cleanEnv = apiKeyEnv.trim() || 'VPS_API_KEY'
              if (apiKeyInput.trim()) {
                const credRes = await ctx.remote.credentials.set(cleanEnv, apiKeyInput.trim())
                if (!credRes?.ok) {
                  setLocalErr(credRes?.error?.message || 'Failed to save API key')
                  setBusy(false)
                  return
                }
                setApiKeyInput('')
                setKeyConfigured(true)
              }

              const cleanPwEnv = dashPwEnv.trim() || 'NINEROUTER_DASHBOARD_PASSWORD'
              if (dashPwInput.trim()) {
                const pwRes = await ctx.remote.credentials.set(cleanPwEnv, dashPwInput.trim())
                if (!pwRes?.ok) {
                  setLocalErr(pwRes?.error?.message || 'Failed to save dashboard password')
                  setBusy(false)
                  return
                }
                setDashPwInput('')
                setDashPwConfigured(true)
              }

              const nextNonce = syncNonce + 1
              const ops = [
                { op: 'set', path: ['providerKey'], value: providerKey.trim() || 'vps' },
                { op: 'set', path: ['displayName'], value: displayName.trim() || '9router' },
                { op: 'set', path: ['baseURL'], value: cleanUrl },
                { op: 'set', path: ['apiKeyEnv'], value: cleanEnv },
                { op: 'set', path: ['dashboardPasswordEnv'], value: cleanPwEnv },
                { op: 'set', path: ['autoSync'], value: Boolean(autoSync) },
                { op: 'set', path: ['syncIntervalMinutes'], value: Math.max(1, Number(intervalMin) || 5) },
                { op: 'set', path: ['dropDeprecated'], value: Boolean(dropDeprecated) },
                { op: 'set', path: ['syncNonce'], value: nextNonce },
              ]
              const mutRes = await ctx.remote.settings.mutate('nine-router', ops, revision)
              if (!mutRes?.ok) {
                setLocalErr(mutRes?.error?.message || 'Failed to save configuration')
                setBusy(false)
                return
              }
              setSyncNonce(nextNonce)
              setLocalMsg(t.savedOk)
              setTimeout(() => { void loadState() }, 2000)
            } catch (err) {
              setLocalErr(err?.message || String(err))
            } finally {
              setBusy(false)
            }
          }

          return h('div', { className: 'dsh9r-root' },
            h('style', null, STYLES),
            h('div', { className: 'dsh9r-head' },
              h('h2', { className: 'dsh9r-title' }, t.title),
              h('span', { className: `dsh9r-badge ${models.length > 0 ? 'dsh9r-badge-ok' : ''}` },
                models.length > 0 ? `${t.connectedBadge} (${models.length})` : t.setupBadge),
            ),
            h('p', { className: 'dsh9r-intro' }, t.intro),

            h('form', { className: 'dsh9r-card', onSubmit: handleSaveAndSync },
              h('h3', { className: 'dsh9r-card-title' }, t.step1),
              h('div', { className: 'dsh9r-grid' },
                h('div', { className: 'dsh9r-field dsh9r-full' },
                  h('label', { className: 'dsh9r-label' }, t.baseUrlLabel),
                  h('input', {
                    className: 'dsh9r-input',
                    type: 'url',
                    value: baseURL,
                    placeholder: t.baseUrlPlaceholder,
                    onChange: ev => setBaseURL(ev.target.value),
                  }),
                ),
                h('div', { className: 'dsh9r-field' },
                  h('label', { className: 'dsh9r-label' }, t.displayNameLabel),
                  h('input', {
                    className: 'dsh9r-input',
                    type: 'text',
                    value: displayName,
                    onChange: ev => setDisplayName(ev.target.value),
                  }),
                ),
                h('div', { className: 'dsh9r-field' },
                  h('label', { className: 'dsh9r-label' }, t.providerKeyLabel),
                  h('input', {
                    className: 'dsh9r-input',
                    type: 'text',
                    value: providerKey,
                    onChange: ev => setProviderKey(ev.target.value),
                  }),
                ),
                h('div', { className: 'dsh9r-field' },
                  h('label', { className: 'dsh9r-label' }, t.apiKeyEnvLabel),
                  h('input', {
                    className: 'dsh9r-input',
                    type: 'text',
                    value: apiKeyEnv,
                    onChange: ev => setApiKeyEnv(ev.target.value),
                  }),
                ),
                h('div', { className: 'dsh9r-field' },
                  h('label', { className: 'dsh9r-label' },
                    h('span', null, t.apiKeyLabel),
                    h('span', { className: keyConfigured ? 'dsh9r-status-ok' : 'dsh9r-status-meta' },
                      keyConfigured ? t.keyStatusSet : t.keyStatusUnset),
                  ),
                  h('input', {
                    className: 'dsh9r-input',
                    type: 'password',
                    value: apiKeyInput,
                    placeholder: keyConfigured ? t.apiKeyPlaceholderSet : t.apiKeyPlaceholderUnset,
                    onChange: ev => setApiKeyInput(ev.target.value),
                  }),
                ),
                h('div', { className: 'dsh9r-field dsh9r-full' },
                  h('label', { className: 'dsh9r-label' },
                    h('span', null, t.dashPwLabel),
                    h('span', { className: dashPwConfigured ? 'dsh9r-status-ok' : 'dsh9r-status-meta' },
                      dashPwConfigured ? t.keyStatusSet : t.keyStatusUnset),
                  ),
                  h('input', {
                    className: 'dsh9r-input',
                    type: 'password',
                    value: dashPwInput,
                    placeholder: dashPwConfigured ? t.dashPwPlaceholderSet : t.dashPwPlaceholderUnset,
                    onChange: ev => setDashPwInput(ev.target.value),
                  }),
                ),
              ),

              h('h3', { className: 'dsh9r-card-title', style: { marginTop: 4 } }, t.step2),
              h('div', { className: 'dsh9r-check-row' },
                h('label', { className: 'dsh9r-check-left' },
                  h('input', {
                    type: 'checkbox',
                    checked: autoSync,
                    onChange: ev => setAutoSync(ev.target.checked),
                  }),
                  h('span', null, t.autoSyncLabel),
                ),
                h('div', { style: { display: 'flex', alignItems: 'center', gap: 6 } },
                  h('span', { className: 'dsh9r-status-meta' }, t.intervalLabel),
                  h('input', {
                    className: 'dsh9r-input',
                    type: 'number',
                    min: 1,
                    max: 1440,
                    style: { width: 64 },
                    value: intervalMin,
                    onChange: ev => setIntervalMin(Number(ev.target.value) || 5),
                  }),
                ),
              ),
              h('div', { className: 'dsh9r-check-row' },
                h('label', { className: 'dsh9r-check-left' },
                  h('input', {
                    type: 'checkbox',
                    checked: dropDeprecated,
                    onChange: ev => setDropDeprecated(ev.target.checked),
                  }),
                  h('span', null, t.dropDeprecatedLabel),
                ),
              ),

              h('div', { className: 'dsh9r-actions' },
                h('button', { className: 'dsh9r-btn', type: 'submit', disabled: busy },
                  busy ? t.syncing : t.saveAndSync),
                localErr && h('span', { className: 'dsh9r-status-err' }, localErr),
                !localErr && localMsg && h('span', { className: 'dsh9r-status-ok' }, localMsg),
              ),
              (lastSyncAt || lastSyncSummary || lastSyncError) && h('div', { className: 'dsh9r-status-meta' },
                `${t.lastSync} ${lastSyncAt ? new Date(lastSyncAt).toLocaleString() : t.neverSynced}`,
                lastSyncSummary ? ` — ${lastSyncSummary}` : '',
                lastSyncError ? h('div', { className: 'dsh9r-status-err' }, lastSyncError) : null,
              ),
            ),

            h('div', { className: 'dsh9r-card' },
              h('h3', { className: 'dsh9r-card-title' }, `${t.modelsTitle} (${models.length})`),
              models.length === 0
                ? h('p', { className: 'dsh9r-intro' }, t.noModels)
                : h('div', { className: 'dsh9r-models-list' },
                  models.map(m => {
                    const efforts = m.reasoningEfforts && typeof m.reasoningEfforts === 'object'
                      ? Object.keys(m.reasoningEfforts).join(' · ')
                      : t.noEffort
                    const q = resolveModelQuota(m.id, quotaSnap)
                    return h('div', { className: 'dsh9r-model-row', key: m.id },
                      h('div', null,
                        h('div', { className: 'dsh9r-model-name' }, m.name || m.id),
                        h('div', { className: 'dsh9r-model-id' }, m.id),
                      ),
                      h('div', { className: 'dsh9r-model-tags' },
                        q && q.remainingPct !== null && h('span', {
                          className: `dsh9r-tag ${quotaToneClass(q.remainingPct)}`,
                          title: q.resetAt ? `Reset: ${new Date(q.resetAt).toLocaleString()}` : undefined,
                        }, `${t.quotaLabel}: ${q.remainingPct}%`),
                        q && q.usage && h('span', { className: 'dsh9r-tag' },
                          `${q.usage.requests} req · ${formatTokensShort(q.usage.tokens)} tok`),
                        m.contextWindow && h('span', { className: 'dsh9r-tag' }, formatCtx(m.contextWindow)),
                        h('span', { className: 'dsh9r-tag' }, efforts),
                      ),
                    )
                  }),
                ),
            ),
          )
        }

        ctx.slots.inject('settings.section', () => ctx.slots.register({
          name: 'settings.section',
          id: 'nine-router',
          order: 15,
          label: () => getCopy().nav,
        }, NineRouterSection))

        ctx.slots.inject('settings.section.icon', () => ctx.slots.register({
          name: 'settings.section.icon',
          id: 'nine-router',
          order: 15,
        }, NineRouterIcon))
      },
    }
  },
})
