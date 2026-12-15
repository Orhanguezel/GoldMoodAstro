'use client';

import { useAdminT } from './useAdminT';
import { Button } from '@/components/ui/button';
import {
  useGetAiConnectionAdminQuery,
  useTestAiConnectionAdminMutation,
} from '@/integrations/endpoints/admin/ai_billing_admin.endpoints';

export function AiConnection() {
  const t = useAdminT('admin.chat');
  const { data: connection, isLoading, isError } = useGetAiConnectionAdminQuery();
  const [test, result] = useTestAiConnectionAdminMutation();
  const model = connection?.data.model;

  return (
    <div className="flex flex-wrap items-start justify-between gap-3 rounded-lg border border-border p-4">
      <div className="space-y-1">
        <p className="font-medium">{t('settings.connectionTitle')}</p>
        <p className="text-sm text-muted-foreground">
          {isLoading ? t('settings.loading') : isError ? t('settings.connectionUnavailable') :
            model ? `OpenAI · ${model}` : t('settings.connectionUnconfigured')}
        </p>
        <p className="text-sm text-muted-foreground" role="status">
          {result.isSuccess ? t('settings.connectionSuccess') : result.isError ? t('settings.connectionFailure') : null}
        </p>
      </div>
      <Button variant="outline" type="button" disabled={!model || result.isLoading} onClick={() => void test()}>
        {result.isLoading ? t('settings.connectionTesting') : t('settings.connectionTest')}
      </Button>
    </div>
  );
}
