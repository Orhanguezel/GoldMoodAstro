// =============================================================
// FILE: src/app/(main)/admin/(admin)/chat/components/ChatSettingsPanel.tsx
// Chat & AI Support Settings Panel
// Chat settings
// =============================================================

'use client';

import * as React from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Save } from 'lucide-react';
import { toast } from 'sonner';

import { useAdminLocales } from '@/app/(main)/admin/_components/common/useAdminLocales';
import { useAdminT } from '@/app/(main)/admin/_components/common/useAdminT';
import { AiConnection } from '@/app/(main)/admin/_components/common/AiConnection';
import {
  useListSiteSettingsAdminQuery,
  useUpdateSiteSettingAdminMutation,
} from '@/integrations/hooks';

// ─── Setting keys ────────────────────────────────────────────

const CHAT_KEYS = [
  'chat_ai_enabled',
  'chat_widget_enabled',
  'chat_ai_default_provider',
  'chat_ai_provider_order',
  'chat_ai_system_prompt',
  'chat_ai_offer_url',
  'chat_ai_groq_model',
  'chat_ai_openai_model',
  'chat_ai_anthropic_model',
] as const;

type ChatKey = (typeof CHAT_KEYS)[number];

const CHAT_BOOL_KEYS = new Set<ChatKey>([
  'chat_ai_enabled',
  'chat_widget_enabled',
]);

type ChatSettingsModel = Record<ChatKey, string>;

const defaults: ChatSettingsModel = {
  chat_ai_enabled: 'true',
  chat_widget_enabled: 'true',
  chat_ai_default_provider: 'auto',
  chat_ai_provider_order: 'anthropic,groq,openai',
  chat_ai_system_prompt: '',
  chat_ai_offer_url: '',
  chat_ai_groq_model: 'llama-3.3-70b-versatile',
  chat_ai_openai_model: '',
  chat_ai_anthropic_model: 'claude-haiku-4-5-20251001',
};

// ─── Helpers ─────────────────────────────────────────────────

const toBoolish = (v: unknown): boolean => {
  if (typeof v === 'boolean') return v;
  if (typeof v === 'number') return v !== 0;
  if (typeof v === 'string') {
    const s = v.trim().toLowerCase();
    return s === '1' || s === 'true' || s === 'yes' || s === 'on';
  }
  return false;
};

const boolToDb = (b: boolean): 'true' | 'false' => (b ? 'true' : 'false');

function WelcomeMessageField({ locale, label, draft, onChange }: {
  locale: string;
  label: string;
  draft?: string;
  onChange: (value: string) => void;
}) {
  const { currentData, isLoading } = useListSiteSettingsAdminQuery({ keys: ['chat_ai_welcome_message'], locale });
  const value = currentData?.find((row) => row.locale === locale)?.value;
  return (
    <div className="space-y-1">
      <Label htmlFor={`chat-welcome-${locale}`}>{label}</Label>
      <Textarea
        id={`chat-welcome-${locale}`}
        rows={2}
        disabled={isLoading}
        value={draft ?? String(value ?? '')}
        onChange={(e) => onChange(e.target.value)}
      />
    </div>
  );
}

export default function ChatSettingsPanel() {
  const t = useAdminT('admin.chat');
  const { localeOptions, defaultLocaleFromDb, coerceLocale } = useAdminLocales();
  const { data: rows, isError } = useListSiteSettingsAdminQuery({ keys: [...CHAT_KEYS], locale: '*' });
  const [updateSetting] = useUpdateSiteSettingAdminMutation();
  const [saving, setSaving] = React.useState(false);

  const [model, setModel] = React.useState<ChatSettingsModel>(defaults);
  const [welcomeByLocale, setWelcomeByLocale] = React.useState<Record<string, string>>({});
  const [initialized, setInitialized] = React.useState(false);

  React.useEffect(() => {
    if (!rows || initialized) return;

    const m: ChatSettingsModel = { ...defaults };

    for (const { key, value } of rows) {
      const field = key as ChatKey;
      if (!CHAT_KEYS.includes(field)) continue;
      m[field] = CHAT_BOOL_KEYS.has(field) ? boolToDb(toBoolish(value)) : String(value ?? '');
    }

    setModel(m);
    setInitialized(true);
  }, [rows, initialized]);

  const setDbFlag = (key: ChatKey, v: boolean) => {
    setModel((prev) => ({ ...prev, [key]: boolToDb(v) }));
  };

  const setStr = (key: ChatKey, v: string) => {
    setModel((prev) => ({ ...prev, [key]: v }));
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await Promise.all([
        ...CHAT_KEYS.map((key) => updateSetting({ key, locale: '*', value: model[key] }).unwrap()),
        ...Object.entries(welcomeByLocale).map(([locale, value]) => updateSetting({
          key: 'chat_ai_welcome_message',
          locale,
          value: value.trim(),
        }).unwrap()),
      ]);
      setWelcomeByLocale({});
      toast.success(t('settings.saved'));
    } catch (e) {
      console.error(e);
      toast.error(t('settings.saveError'));
    } finally {
      setSaving(false);
    }
  };

  if (!initialized) {
    return <div className="py-8 text-sm text-muted-foreground">{t(isError ? 'settings.loadError' : 'settings.loading')}</div>;
  }

  return (
    <div className="space-y-4">
      {/* General */}
      <Card>
        <CardHeader>
          <CardTitle className="text-sm">{t('settings.generalTitle')}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center justify-between rounded-lg border border-border p-3">
            <div>
              <Label className="text-sm font-medium">{t('settings.aiEnabled')}</Label>
              <p className="text-xs text-muted-foreground">{t('settings.aiEnabledDesc')}</p>
            </div>
            <Switch
              checked={toBoolish(model.chat_ai_enabled)}
              onCheckedChange={(v: boolean) => setDbFlag('chat_ai_enabled', v)}
            />
          </div>

          <div className="flex items-center justify-between rounded-lg border border-border p-3">
            <div>
              <Label className="text-sm font-medium">{t('settings.widgetEnabled')}</Label>
              <p className="text-xs text-muted-foreground">{t('settings.widgetEnabledDesc')}</p>
            </div>
            <Switch
              checked={toBoolish(model.chat_widget_enabled)}
              onCheckedChange={(v: boolean) => setDbFlag('chat_widget_enabled', v)}
            />
          </div>

          <div className="space-y-1">
            <Label>{t('settings.defaultProvider')}</Label>
            <Select
              value={model.chat_ai_default_provider === 'grok' ? 'groq' : model.chat_ai_default_provider}
              onValueChange={(v) => setStr('chat_ai_default_provider', v)}
            >
              <SelectTrigger className="w-[200px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="auto">Auto</SelectItem>
                <SelectItem value="openai">OpenAI</SelectItem>
                <SelectItem value="anthropic">Anthropic</SelectItem>
                <SelectItem value="groq">Groq</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1">
            <Label>{t('settings.providerOrder')}</Label>
            <Input
              value={model.chat_ai_provider_order}
              onChange={(e) => setStr('chat_ai_provider_order', e.target.value)}
              placeholder="openai,groq,anthropic"
            />
            <p className="text-xs text-muted-foreground">{t('settings.providerOrderDesc')}</p>
          </div>

          <div className="space-y-1">
            <Label>{t('settings.offerUrl')}</Label>
            <Input
              value={model.chat_ai_offer_url}
              onChange={(e) => setStr('chat_ai_offer_url', e.target.value)}
              placeholder="https://example.com/{locale}/offer"
            />
            <p className="text-xs text-muted-foreground">{t('settings.offerUrlDesc')}</p>
          </div>
        </CardContent>
      </Card>

      {/* AI Providers */}
      <Card>
        <CardHeader>
          <CardTitle className="text-sm">{t('settings.providersTitle')}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <AiConnection />
          <div className="grid gap-3 md:grid-cols-3">
            {([
              ['OpenAI', 'chat_ai_openai_model', t('settings.defaultOpenAiModel')],
              ['Groq', 'chat_ai_groq_model', defaults.chat_ai_groq_model],
              ['Anthropic', 'chat_ai_anthropic_model', defaults.chat_ai_anthropic_model],
            ] as const).map(([provider, key, placeholder]) => (
              <div key={key} className="space-y-1">
                <Label htmlFor={key}>{provider}</Label>
                <Input
                  id={key}
                  value={model[key]}
                  onChange={(e) => setStr(key, e.target.value)}
                  placeholder={placeholder}
                  className="font-mono text-xs"
                />
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* System Prompt */}
      <Card>
        <CardHeader>
          <CardTitle className="text-sm">{t('settings.systemPromptTitle')}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-1">
          <Textarea
            rows={5}
            value={model.chat_ai_system_prompt}
            onChange={(e) => setStr('chat_ai_system_prompt', e.target.value)}
            placeholder={t('settings.systemPromptPlaceholder')}
          />
          <p className="text-xs text-muted-foreground">{t('settings.systemPromptDesc')}</p>
        </CardContent>
      </Card>

      {/* Welcome Messages */}
      <Card>
        <CardHeader>
          <CardTitle className="text-sm">{t('settings.welcomeTitle')}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {(localeOptions.length ? localeOptions : [{ value: coerceLocale('', defaultLocaleFromDb), label: 'Default' }])
            .filter((opt) => !!opt.value)
            .map((opt) => (
              <WelcomeMessageField
                key={opt.value}
                locale={opt.value}
                label={opt.label || opt.value.toUpperCase()}
                draft={welcomeByLocale[opt.value]}
                onChange={(value) => setWelcomeByLocale((prev) => ({ ...prev, [opt.value]: value }))}
              />
            ))}
        </CardContent>
      </Card>

      {/* Save button */}
      <div className="flex justify-end">
        <Button onClick={handleSave} disabled={saving} className="gap-2">
          <Save className="h-4 w-4" />
          {saving ? t('settings.saving') : t('settings.save')}
        </Button>
      </div>
    </div>
  );
}
