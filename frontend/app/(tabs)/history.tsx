import React, { useState } from 'react';
import {
  StyleSheet,
  View,
  Text,
  FlatList,
  Pressable,
  ActivityIndicator,
  Alert,
  Platform,
} from 'react-native';
import {
  FileText,
  Lock,
  Package,
  Gauge,
  ChevronRight,
  Download,
  Share2,
  Eye,
} from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { theme } from '@/constants/theme';
import { useApp } from '@/context/AppContext';
import { MaintenanceRecord } from '@/types';
import { formatAction, formatPart } from '@/utils/formatMaintenance';
import {
  PdfReportParams,
  previewMaintenancePdf,
  saveMaintenancePdfToDevice,
  shareMaintenancePdf,
} from '@/utils/pdfReport';
import { AppModal } from '@/components/AppModal';

type ExportAction = 'save' | 'share' | 'preview';
import { VehicleFormModal } from '@/components/VehicleFormModal';
import { EmptyVehicles } from '@/components/EmptyVehicles';
import { LoadErrorCard } from '@/components/LoadErrorCard';

export default function HistoryScreen() {
  const {
    t,
    lang,
    tier,
    openPaywall,
    records,
    alerts,
    distanceUnit,
    vehicles,
    vehiclesLoaded,
    vehiclesError,
    selectedVehicle,
    loadingRecords,
    refreshMaintenance,
  } = useApp();
  const insets = useSafeAreaInsets();
  const [createVisible, setCreateVisible] = useState(false);
  const [exportSheetVisible, setExportSheetVisible] = useState(false);
  const [activeExportAction, setActiveExportAction] = useState<ExportAction | null>(
    null
  );

  const isAndroid = Platform.OS === 'android';

  const handleExportPdf = () => {
    if (tier !== 'premium') {
      openPaywall('pdf');
      return;
    }
    if (!selectedVehicle) return;
    setExportSheetVisible(true);
  };

  const runExportAction = async (action: ExportAction) => {
    if (activeExportAction !== null || !selectedVehicle) return;

    const params: PdfReportParams = {
      vehicle: selectedVehicle,
      records,
      alerts,
      lang,
      distanceUnit,
      shareDialogTitle: t.history.pdfShareTitle,
    };

    setActiveExportAction(action);
    try {
      if (action === 'save') {
        const result = await saveMaintenancePdfToDevice(params);
        // A cancelled folder picker keeps the sheet open without any message
        if (result.saved) {
          setExportSheetVisible(false);
          if (isAndroid) {
            Alert.alert(
              t.history.pdfSavedTitle,
              t.history.pdfSavedMessage.replace('{file}', result.fileName)
            );
          }
        }
      } else if (action === 'share') {
        await shareMaintenancePdf(params);
        setExportSheetVisible(false);
      } else {
        await previewMaintenancePdf(params);
        setExportSheetVisible(false);
      }
    } catch (error) {
      console.error('PDF export failed:', error);
      Alert.alert(t.history.pdfErrorTitle, t.history.pdfErrorMessage);
    } finally {
      setActiveExportAction(null);
    }
  };

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <View style={styles.header}>
        <Text style={styles.title}>{t.history.title}</Text>
        {selectedVehicle && (
          <Text style={styles.subtitle} numberOfLines={1}>
            {selectedVehicle.model}
          </Text>
        )}
      </View>

      {!vehiclesLoaded && (
        <View style={styles.loadingWrap}>
          <ActivityIndicator color={theme.colors.primary[500]} size="large" />
        </View>
      )}

      {vehiclesLoaded && vehicles.length === 0 && vehiclesError && (
        <View style={styles.content}>
          <LoadErrorCard />
        </View>
      )}

      {vehiclesLoaded && vehicles.length === 0 && !vehiclesError && (
        <View style={styles.content}>
          <EmptyVehicles
            subtitle={t.empty.historyNoVehiclesSubtitle}
            onAdd={() => setCreateVisible(true)}
          />
        </View>
      )}

      {vehiclesLoaded && vehicles.length > 0 && (
        <View style={styles.content}>
          {/* PDF export button */}
          <Pressable style={styles.pdfButton} onPress={handleExportPdf}>
            <View style={styles.pdfLeft}>
              <View style={styles.pdfIconWrap}>
                <FileText color={theme.colors.white} size={20} strokeWidth={2} />
              </View>
              <View style={styles.pdfTextWrap}>
                <Text style={styles.pdfTitle}>{t.history.exportPdf}</Text>
                <View style={styles.priceTag}>
                  {tier !== 'premium' && (
                    <Lock
                      color={theme.colors.accent[400]}
                      size={11}
                      strokeWidth={2.4}
                    />
                  )}
                  <Text style={styles.priceText}>
                    {tier === 'premium'
                      ? lang === 'es'
                        ? 'Incluido'
                        : 'Included'
                      : t.history.price}
                  </Text>
                </View>
              </View>
            </View>
            <ChevronRight
              color={theme.colors.white}
              size={20}
              strokeWidth={2}
              opacity={0.7}
            />
          </Pressable>

          {/* Timeline list */}
          <FlatList
            data={records}
            keyExtractor={item => item.id}
            refreshing={loadingRecords}
            onRefresh={refreshMaintenance}
            renderItem={({ item, index }) => (
              <TimelineItem record={item} isLast={index === records.length - 1} />
            )}
            ListEmptyComponent={
              <Text style={styles.emptyText}>
                {lang === 'es'
                  ? 'Aún no hay registros guardados.'
                  : 'No maintenance records yet.'}
              </Text>
            }
            showsVerticalScrollIndicator={false}
            contentContainerStyle={[styles.listContent, { paddingBottom: 110 }]}
            ItemSeparatorComponent={() => (
              <View style={{ height: theme.spacing.sm }} />
            )}
          />
        </View>
      )}

      <AppModal
        visible={exportSheetVisible}
        onClose={() => setExportSheetVisible(false)}
        variant="sheet"
        title={t.history.pdfExportTitle}
        disableClose={activeExportAction !== null}
      >
        {isAndroid && (
          <>
            <ExportRow
              icon={<Download color={theme.colors.primary[500]} size={20} strokeWidth={2} />}
              title={t.history.pdfSaveTitle}
              subtitle={t.history.pdfSaveSubtitle}
              loading={activeExportAction === 'save'}
              disabled={activeExportAction !== null}
              onPress={() => void runExportAction('save')}
            />
            <View style={styles.exportDivider} />
          </>
        )}
        <ExportRow
          icon={<Share2 color={theme.colors.primary[500]} size={20} strokeWidth={2} />}
          title={isAndroid ? t.history.pdfShareAction : t.history.pdfShareFilesAction}
          subtitle={isAndroid ? t.history.pdfShareSubtitle : t.history.pdfShareFilesSubtitle}
          loading={activeExportAction === 'share'}
          disabled={activeExportAction !== null}
          onPress={() => void runExportAction('share')}
        />
        <View style={styles.exportDivider} />
        <ExportRow
          icon={<Eye color={theme.colors.primary[500]} size={20} strokeWidth={2} />}
          title={t.history.pdfPreviewTitle}
          subtitle={t.history.pdfPreviewSubtitle}
          loading={activeExportAction === 'preview'}
          disabled={activeExportAction !== null}
          onPress={() => void runExportAction('preview')}
        />
      </AppModal>

      <VehicleFormModal
        visible={createVisible}
        mode="create"
        onClose={() => setCreateVisible(false)}
      />
    </View>
  );
}

function ExportRow({
  icon,
  title,
  subtitle,
  loading,
  disabled,
  onPress,
}: {
  icon: React.ReactNode;
  title: string;
  subtitle: string;
  loading: boolean;
  disabled: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      style={[styles.exportRow, disabled && !loading && styles.exportRowDisabled]}
      onPress={onPress}
      disabled={disabled}
    >
      <View style={styles.exportIconWrap}>{icon}</View>
      <View style={styles.exportTextWrap}>
        <Text style={styles.exportRowTitle}>{title}</Text>
        <Text style={styles.exportRowSubtitle}>{subtitle}</Text>
      </View>
      {loading && <ActivityIndicator color={theme.colors.primary[500]} size="small" />}
    </Pressable>
  );
}

function TimelineItem({
  record,
  isLast,
}: {
  record: MaintenanceRecord;
  isLast: boolean;
}) {
  const { lang, distanceUnit } = useApp();
  const dateObj = new Date(record.date);
  const day = dateObj.getDate().toString().padStart(2, '0');
  const month = dateObj
    .toLocaleDateString(lang, { month: 'short' })
    .toUpperCase();

  return (
    <View style={styles.timelineItem}>
      {/* Date badge */}
      <View style={styles.dateColumn}>
        <View style={styles.dateBadge}>
          <Text style={styles.dateDay}>{day}</Text>
          <Text style={styles.dateMonth}>{month}</Text>
        </View>
        {!isLast && <View style={styles.timelineLine} />}
      </View>

      {/* Record card */}
      <View style={styles.recordCard}>
        <Text style={styles.recordAction}>
          {formatAction(record.action, lang)}
        </Text>
        <View style={styles.recordDetails}>
          <View style={styles.detailRow}>
            <Package color={theme.colors.gray400} size={13} strokeWidth={2} />
            <Text style={styles.detailText}>
              {formatPart(record.part, lang)}
            </Text>
          </View>
          <View style={styles.detailRow}>
            <Gauge color={theme.colors.gray400} size={13} strokeWidth={2} />
            <Text style={styles.detailText}>
              {record.mileage.toLocaleString()} {distanceUnit}
            </Text>
          </View>
          {record.notes && (
            <Text style={styles.recordNotes}>{record.notes}</Text>
          )}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.colors.background,
  },
  header: {
    paddingHorizontal: theme.spacing.lg,
    paddingTop: theme.spacing.md,
    paddingBottom: theme.spacing.sm,
  },
  title: {
    fontFamily: theme.typography.fontFamily.bold,
    fontSize: theme.typography.fontSize.xxl,
    color: theme.colors.gray900,
    letterSpacing: -0.5,
  },
  subtitle: {
    fontFamily: theme.typography.fontFamily.regular,
    fontSize: theme.typography.fontSize.sm,
    color: theme.colors.gray500,
    marginTop: 2,
  },
  loadingWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: {
    flex: 1,
    paddingHorizontal: theme.spacing.lg,
  },
  pdfButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: theme.spacing.md + 2,
    paddingVertical: theme.spacing.md,
    borderRadius: theme.radius.lg,
    backgroundColor: theme.colors.primary[500],
    marginBottom: theme.spacing.lg,
    ...theme.shadows.md,
  },
  exportRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.md,
    paddingVertical: theme.spacing.md,
  },
  exportRowDisabled: {
    opacity: 0.5,
  },
  exportIconWrap: {
    width: 42,
    height: 42,
    borderRadius: theme.radius.md,
    backgroundColor: theme.colors.primary[50],
    alignItems: 'center',
    justifyContent: 'center',
  },
  exportTextWrap: {
    flex: 1,
    gap: 2,
  },
  exportRowTitle: {
    fontFamily: theme.typography.fontFamily.semibold,
    fontSize: theme.typography.fontSize.md,
    color: theme.colors.gray900,
  },
  exportRowSubtitle: {
    fontFamily: theme.typography.fontFamily.regular,
    fontSize: theme.typography.fontSize.sm,
    color: theme.colors.gray500,
  },
  exportDivider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: theme.colors.gray200,
  },
  pdfLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.md,
    flex: 1,
  },
  pdfIconWrap: {
    width: 40,
    height: 40,
    borderRadius: theme.radius.md,
    backgroundColor: 'rgba(255,255,255,0.15)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pdfTextWrap: {
    flex: 1,
    gap: 3,
  },
  pdfTitle: {
    fontFamily: theme.typography.fontFamily.semibold,
    fontSize: theme.typography.fontSize.sm,
    color: theme.colors.white,
    flexWrap: 'wrap',
  },
  priceTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(255,255,255,0.15)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: theme.radius.full,
    alignSelf: 'flex-start',
  },
  priceText: {
    fontFamily: theme.typography.fontFamily.bold,
    fontSize: 11,
    color: theme.colors.accent[400],
  },
  listContent: {
    paddingBottom: theme.spacing.xxl + 20,
  },
  emptyText: {
    textAlign: 'center',
    color: theme.colors.gray500,
    marginTop: 32,
  },
  timelineItem: {
    flexDirection: 'row',
    gap: theme.spacing.md,
  },
  dateColumn: {
    alignItems: 'center',
    width: 52,
  },
  dateBadge: {
    width: 52,
    height: 52,
    borderRadius: theme.radius.md,
    backgroundColor: theme.colors.white,
    alignItems: 'center',
    justifyContent: 'center',
    ...theme.shadows.sm,
  },
  dateDay: {
    fontFamily: theme.typography.fontFamily.bold,
    fontSize: 18,
    color: theme.colors.gray900,
  },
  dateMonth: {
    fontFamily: theme.typography.fontFamily.medium,
    fontSize: 10,
    color: theme.colors.gray500,
    marginTop: -2,
  },
  timelineLine: {
    width: 2,
    flex: 1,
    backgroundColor: theme.colors.gray200,
    marginTop: 4,
    marginBottom: 4,
  },
  recordCard: {
    flex: 1,
    backgroundColor: theme.colors.white,
    borderRadius: theme.radius.lg,
    paddingHorizontal: theme.spacing.md,
    paddingVertical: theme.spacing.md,
    ...theme.shadows.sm,
  },
  recordAction: {
    fontFamily: theme.typography.fontFamily.semibold,
    fontSize: theme.typography.fontSize.md,
    color: theme.colors.gray900,
    marginBottom: theme.spacing.sm,
  },
  recordDetails: {
    gap: 5,
  },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  detailText: {
    fontFamily: theme.typography.fontFamily.regular,
    fontSize: theme.typography.fontSize.xs,
    color: theme.colors.gray600,
  },
  recordNotes: {
    fontFamily: theme.typography.fontFamily.regular,
    fontSize: theme.typography.fontSize.xs,
    color: theme.colors.gray400,
    fontStyle: 'italic',
    marginTop: 3,
  },
});