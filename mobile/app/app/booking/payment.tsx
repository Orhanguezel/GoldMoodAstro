import React, { useEffect, useMemo, useRef, useState } from 'react';
import { View, StyleSheet, ActivityIndicator, Pressable, Text, Linking, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, router } from 'expo-router';
import { safeRouterBack } from '@/lib/navigation';
import { WebView } from 'react-native-webview';
import { X, ShieldCheck } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';

import { useAppTheme, type AppTheme } from '@/theme';
import { getPublicWebUrl, siteSettingsApi, ordersApi } from '@/lib/api';
import { classifyPaymentReturn, PAYMENT_SUCCESS_PATTERNS, PAYMENT_FAILURE_PATTERNS } from '@/lib/paymentReturn';

function buildScreenStyles(t: AppTheme) {
  const { colors, font, spacing } = t;
  return StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  safe: { flex: 1 },
  header: {
    height: 64,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
    backgroundColor: colors.surface,
  },
  headerLeft: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  headerTitle: { fontFamily: font.sansBold, fontSize: 14, color: colors.text, letterSpacing: 0.5 },
  closeBtn: { padding: 4 },
  webviewContainer: { flex: 1 },
  loader: { 
    position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, 
    alignItems: 'center', justifyContent: 'center',
    backgroundColor: colors.bg,
    gap: 16
  },
  loaderText: {
    fontFamily: font.sansMedium,
    fontSize: 13,
    color: colors.textMuted,
  },
  shopierPanel: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: spacing.lg, gap: spacing.md },
  shopierBody: { fontFamily: font.sans, fontSize: 14, color: colors.textDim, textAlign: 'center', lineHeight: 22 },
  shopierButton: { minHeight: 48, minWidth: 220, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.lg, backgroundColor: colors.gold, borderRadius: 24 },
  shopierButtonText: { fontFamily: font.sansBold, fontSize: 14, color: colors.ink },
  shopierSecondary: { minHeight: 44, justifyContent: 'center', paddingHorizontal: spacing.lg },
});
}




export default function PaymentScreen() {
  const theme = useAppTheme();
  const { colors } = theme;
  const styles = useMemo(() => buildScreenStyles(theme), [theme]);
  const { t } = useTranslation();

  const { url, provider, orderId } = useLocalSearchParams<{ url?: string | string[]; provider?: string; orderId?: string }>();
  const checkoutUrl = typeof url === 'string' ? url : url?.[0];
  const isShopier = provider === 'shopier';
  const [shopierStatus, setShopierStatus] = useState<'pending' | 'paid' | 'refunded' | 'review'>('pending');
  const [checking, setChecking] = useState(false);
  const handledReturn = useRef(false);
  const [returnPatterns, setReturnPatterns] = useState({
    success: PAYMENT_SUCCESS_PATTERNS,
    failure: PAYMENT_FAILURE_PATTERNS,
  });

  useEffect(() => {
    siteSettingsApi
      .getMobilePaymentReturnPatterns()
      .then(setReturnPatterns)
      .catch(() => {
        setReturnPatterns({
          success: PAYMENT_SUCCESS_PATTERNS,
          failure: PAYMENT_FAILURE_PATTERNS,
        });
      });
  }, []);

  useEffect(() => {
    if (!isShopier || !orderId) return;
    let active = true;
    const refresh = async () => {
      try {
        await ordersApi.checkShopierCheckout(orderId);
        const status = await ordersApi.getCheckoutStatus(orderId);
        if (active && status.payment_status === 'paid') setShopierStatus('paid');
        if (active && status.payment_status === 'refunded') setShopierStatus('refunded');
        if (active && status.shopier_state === 'review') setShopierStatus('review');
      } catch { /* webhook or manual retry can still complete later */ }
    };
    void refresh();
    const timer = setInterval(() => void refresh(), 30_000);
    return () => { active = false; clearInterval(timer); };
  }, [isShopier, orderId]);

  const openShopier = async () => {
    try {
      const target = new URL(checkoutUrl || '');
      if (target.protocol !== 'https:' || !['shopier.com', 'www.shopier.com'].includes(target.hostname)) throw new Error('invalid_checkout_url');
      await Linking.openURL(target.href);
    } catch {
      Alert.alert(t('common.error'), t('payment.shopierOpenError', 'Ödeme sayfası açılamadı. Lütfen tekrar deneyin.'));
    }
  };

  const checkShopier = async () => {
    if (!orderId || checking) return;
    setChecking(true);
    try {
      await ordersApi.checkShopierCheckout(orderId);
      const status = await ordersApi.getCheckoutStatus(orderId);
      if (status.payment_status === 'paid') setShopierStatus('paid');
      if (status.payment_status === 'refunded') setShopierStatus('refunded');
      if (status.shopier_state === 'review') setShopierStatus('review');
    } catch {
      Alert.alert(t('common.error'), t('payment.shopierCheckError', 'Ödeme durumu kontrol edilemedi.'));
    } finally { setChecking(false); }
  };

  const handleNavigationStateChange = (navState: { url?: string }) => {
    const { url: currentUrl } = navState;
    if (!currentUrl || handledReturn.current) return;
    const outcome = classifyPaymentReturn(currentUrl, getPublicWebUrl(), returnPatterns);
    if (!outcome) return;
    handledReturn.current = true;
    if (outcome === 'success') router.replace('/(tabs)/bookings');
    else safeRouterBack();
  };

  return (
    <View style={styles.container}>
      <SafeAreaView style={styles.safe} edges={['top']}>
        
        <View style={styles.header}>
          <View style={styles.headerLeft}>
            <ShieldCheck size={20} color={colors.success} />
            <Text style={styles.headerTitle}>{t('payment.secureTitle', 'Güvenli Ödeme')}</Text>
          </View>
          <Pressable onPress={() => safeRouterBack()} style={styles.closeBtn}>
            <X size={24} color={colors.textMuted} />
          </Pressable>
        </View>

        <View style={styles.webviewContainer}>
          {isShopier ? <View style={styles.shopierPanel}>
            <Text style={styles.shopierBody}>{shopierStatus === 'paid'
              ? t('payment.shopierPaid', 'Ödemeniz onaylandı. Randevunuz hesabınızda görünecek.')
              : shopierStatus === 'refunded'
                ? t('payment.shopierRefunded', 'Bu ödeme iade edildi.')
                : shopierStatus === 'review'
                  ? t('payment.shopierReview', 'Ödeme inceleniyor. Lütfen yeniden ödeme yapmayın; destek ekibiyle iletişime geçin.')
                : t('payment.shopierPending', 'Shopier ödeme sayfasını açın. Ödemeniz onaylanınca durum burada güncellenir.')}</Text>
            {shopierStatus === 'pending' && <>
              <Pressable accessibilityRole="button" accessibilityLabel={t('payment.shopierOpen', 'Shopier ile öde')} onPress={openShopier} style={styles.shopierButton}>
                <Text style={styles.shopierButtonText}>{t('payment.shopierOpen', 'Shopier ile öde')}</Text>
              </Pressable>
              <Pressable accessibilityRole="button" accessibilityLabel={t('payment.shopierCheck', 'Ödemeyi kontrol et')} disabled={checking} onPress={checkShopier} style={styles.shopierSecondary}>
                <Text style={styles.headerTitle}>{t('payment.shopierCheck', 'Ödemeyi kontrol et')}</Text>
              </Pressable>
            </>}
            {shopierStatus === 'paid' && <Pressable accessibilityRole="button" onPress={() => router.replace('/(tabs)/bookings')} style={styles.shopierButton}>
              <Text style={styles.shopierButtonText}>{t('booking.viewBookings', 'Randevularım')}</Text>
            </Pressable>}
          </View> : checkoutUrl ? <WebView
            source={{ uri: checkoutUrl }}
            onNavigationStateChange={handleNavigationStateChange}
            javaScriptEnabled={true}
            domStorageEnabled={true}
            startInLoadingState={true}
            renderLoading={() => (
              <View style={styles.loader}>
                <ActivityIndicator color={colors.gold} size="large" />
                <Text style={styles.loaderText}>{t('payment.loadingSecurePage', 'Güvenli ödeme sayfası yükleniyor...')}</Text>
              </View>
            )}
          /> : <View style={styles.loader}>
            <Text style={styles.loaderText}>{t('common.missingInfo')}</Text>
            <Pressable accessibilityRole="button" onPress={() => router.replace('/(tabs)/bookings')}>
              <Text style={styles.headerTitle}>{t('booking.viewBookings', 'Randevularıma Git')}</Text>
            </Pressable>
          </View>}
        </View>

      </SafeAreaView>
    </View>
  );
}
