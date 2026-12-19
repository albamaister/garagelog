import { Platform } from 'react-native';
import * as Print from 'expo-print';
import { Directory, File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { Language, MaintenanceRecord, Vehicle } from '@/types';
import { AlertStatus, ApiServiceAlert, DistanceUnit } from '@/service/api';
import { formatAction, formatAlertSummary, formatPart } from '@/utils/formatMaintenance';

export interface PdfReportParams {
  vehicle: Vehicle;
  records: MaintenanceRecord[];
  alerts: ApiServiceAlert[];
  lang: Language;
  distanceUnit: DistanceUnit;
  // Localized title of the system share sheet
  shareDialogTitle?: string;
}

const LABELS: Record<
  Language,
  {
    brand: string;
    title: string;
    generatedOn: string;
    vehicle: string;
    odometer: string;
    totalServices: string;
    trackedItems: string;
    preventiveStatus: string;
    part: string;
    status: string;
    detail: string;
    history: string;
    date: string;
    action: string;
    odometerColumn: string;
    noRecords: string;
    footer: string;
    shareTitle: string;
    statuses: Record<Exclude<AlertStatus, 'untracked'>, string>;
  }
> = {
  en: {
    brand: 'GarageLog',
    title: 'Vehicle Maintenance Report',
    generatedOn: 'Generated on',
    vehicle: 'Vehicle',
    odometer: 'Current odometer',
    totalServices: 'Logged services',
    trackedItems: 'Tracked items',
    preventiveStatus: 'Preventive maintenance status',
    part: 'Part',
    status: 'Status',
    detail: 'Detail',
    history: 'Maintenance history',
    date: 'Date',
    action: 'Action',
    odometerColumn: 'Odometer',
    noRecords: 'No maintenance records have been logged yet.',
    footer: 'Generated with GarageLog',
    shareTitle: 'Share maintenance report',
    statuses: { overdue: 'Overdue', due_soon: 'Due soon', ok: 'On track' },
  },
  es: {
    brand: 'GarageLog',
    title: 'Reporte de Mantenimiento Vehicular',
    generatedOn: 'Generado el',
    vehicle: 'Vehículo',
    odometer: 'Odómetro actual',
    totalServices: 'Servicios registrados',
    trackedItems: 'Elementos monitoreados',
    preventiveStatus: 'Estado del mantenimiento preventivo',
    part: 'Pieza',
    status: 'Estado',
    detail: 'Detalle',
    history: 'Historial de mantenimiento',
    date: 'Fecha',
    action: 'Acción',
    odometerColumn: 'Odómetro',
    noRecords: 'Aún no se han registrado mantenimientos.',
    footer: 'Generado con GarageLog',
    shareTitle: 'Compartir reporte de mantenimiento',
    statuses: { overdue: 'Vencido', due_soon: 'Próximo', ok: 'Al día' },
  },
};

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const STYLES = `
  * { box-sizing: border-box; }
  body { font-family: -apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
    color: #111827; margin: 0; padding: 32px; font-size: 12px; line-height: 1.45; }
  .header { display: flex; justify-content: space-between; align-items: flex-end;
    border-bottom: 3px solid #3B5BDB; padding-bottom: 12px; margin-bottom: 20px; }
  .brand { font-size: 22px; font-weight: 800; color: #3B5BDB; letter-spacing: -0.5px; }
  .title { font-size: 16px; font-weight: 700; margin-top: 2px; }
  .date { color: #6B7280; font-size: 11px; text-align: right; }
  .card { background: #F9FAFB; border: 1px solid #E5E7EB; border-radius: 10px;
    padding: 14px 16px; margin-bottom: 22px; }
  .vehicle-name { font-size: 18px; font-weight: 700; margin-bottom: 10px; }
  .stats { display: flex; gap: 12px; }
  .stat { flex: 1; }
  .stat-label { color: #6B7280; font-size: 10px; text-transform: uppercase; letter-spacing: 0.5px; }
  .stat-value { font-size: 14px; font-weight: 700; margin-top: 2px; }
  h2 { font-size: 13px; text-transform: uppercase; letter-spacing: 0.6px; color: #374151;
    margin: 0 0 8px; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 22px; }
  th { text-align: left; font-size: 10px; text-transform: uppercase; letter-spacing: 0.5px;
    color: #6B7280; border-bottom: 2px solid #E5E7EB; padding: 6px 8px; }
  td { padding: 7px 8px; border-bottom: 1px solid #F3F4F6; vertical-align: top; }
  tr { page-break-inside: avoid; }
  .badge { display: inline-block; padding: 2px 8px; border-radius: 999px; font-size: 10px;
    font-weight: 700; white-space: nowrap; }
  .badge-overdue { background: #FEE2E2; color: #B91C1C; }
  .badge-due_soon { background: #FEF3C7; color: #B45309; }
  .badge-ok { background: #DCFCE7; color: #15803D; }
  .notes { color: #6B7280; font-style: italic; font-size: 11px; margin-top: 2px; }
  .empty { text-align: center; color: #6B7280; padding: 18px 8px; }
  .footer { text-align: center; color: #9CA3AF; font-size: 10px; margin-top: 12px; }
`;

function buildHtml({
  vehicle,
  records,
  alerts,
  lang,
  distanceUnit,
}: PdfReportParams): string {
  const l = LABELS[lang];
  const unit = escapeHtml(distanceUnit);

  const generatedDate = new Date().toLocaleDateString(lang, {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  const vehicleName = escapeHtml(`${vehicle.make} ${vehicle.modelName} ${vehicle.year}`);
  const trackedAlerts = alerts.filter(a => a.status !== 'untracked');

  const statusRows = trackedAlerts
    .map(alert => {
      const status = alert.status as Exclude<AlertStatus, 'untracked'>;
      return `<tr>
        <td>${escapeHtml(formatPart(alert.part, lang))}</td>
        <td><span class="badge badge-${status}">${escapeHtml(l.statuses[status])}</span></td>
        <td>${escapeHtml(formatAlertSummary(alert, lang, distanceUnit))}</td>
      </tr>`;
    })
    .join('');

  const statusSection =
    trackedAlerts.length > 0
      ? `<h2>${escapeHtml(l.preventiveStatus)}</h2>
         <table>
           <thead><tr>
             <th>${escapeHtml(l.part)}</th>
             <th>${escapeHtml(l.status)}</th>
             <th>${escapeHtml(l.detail)}</th>
           </tr></thead>
           <tbody>${statusRows}</tbody>
         </table>`
      : '';

  const historyRows =
    records.length > 0
      ? records
          .map(record => {
            const date = new Date(record.date).toLocaleDateString(lang, {
              year: 'numeric',
              month: 'short',
              day: 'numeric',
            });
            const notes = record.notes
              ? `<div class="notes">${escapeHtml(record.notes)}</div>`
              : '';
            return `<tr>
              <td>${escapeHtml(date)}</td>
              <td>${escapeHtml(formatAction(record.action, lang))}${notes}</td>
              <td>${escapeHtml(formatPart(record.part, lang))}</td>
              <td>${escapeHtml(record.mileage.toLocaleString())} ${unit}</td>
            </tr>`;
          })
          .join('')
      : `<tr><td colspan="4" class="empty">${escapeHtml(l.noRecords)}</td></tr>`;

  return `<!DOCTYPE html>
<html lang="${lang}">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <style>${STYLES}</style>
</head>
<body>
  <div class="header">
    <div>
      <div class="brand">${escapeHtml(l.brand)}</div>
      <div class="title">${escapeHtml(l.title)}</div>
    </div>
    <div class="date">${escapeHtml(l.generatedOn)}<br />${escapeHtml(generatedDate)}</div>
  </div>

  <div class="card">
    <div class="vehicle-name">${vehicleName}</div>
    <div class="stats">
      <div class="stat">
        <div class="stat-label">${escapeHtml(l.odometer)}</div>
        <div class="stat-value">${escapeHtml(vehicle.mileage.toLocaleString())} ${unit}</div>
      </div>
      <div class="stat">
        <div class="stat-label">${escapeHtml(l.totalServices)}</div>
        <div class="stat-value">${records.length}</div>
      </div>
      <div class="stat">
        <div class="stat-label">${escapeHtml(l.trackedItems)}</div>
        <div class="stat-value">${trackedAlerts.length} / ${alerts.length}</div>
      </div>
    </div>
  </div>

  ${statusSection}

  <h2>${escapeHtml(l.history)}</h2>
  <table>
    <thead><tr>
      <th>${escapeHtml(l.date)}</th>
      <th>${escapeHtml(l.action)}</th>
      <th>${escapeHtml(l.part)}</th>
      <th>${escapeHtml(l.odometerColumn)}</th>
    </tr></thead>
    <tbody>${historyRows}</tbody>
  </table>

  <div class="footer">${escapeHtml(l.footer)}</div>
</body>
</html>`;
}

// Keeps only letters and digits so the result is always a valid file name segment
function sanitizeFileNamePart(value: string): string {
  return (
    value
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^A-Za-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '') || 'Vehicle'
  );
}

function buildPdfFileName(vehicle: Vehicle): string {
  const make = sanitizeFileNamePart(vehicle.make);
  const model = sanitizeFileNamePart(vehicle.modelName);
  return `GarageLog_${make}_${model}_${vehicle.year}.pdf`;
}

// Renders the report and returns its PDF bytes as base64
async function generatePdfBase64(html: string): Promise<string> {
  const { base64 } = await Print.printToFileAsync({ html, base64: true });
  if (!base64) {
    throw new Error('PDF generation returned no data.');
  }
  return base64;
}

// The folder picker rejects with this code when the user dismisses it
function isPickerCancelled(error: unknown): boolean {
  const err = error as { code?: string; message?: string } | null;
  return (
    err?.code === 'ERR_PICKER_CANCELLED' ||
    /cancel/i.test(err?.message ?? '')
  );
}

// Opens the system share sheet with the PDF (on iOS it includes "Save to Files")
export async function shareMaintenancePdf(params: PdfReportParams): Promise<void> {
  const html = buildHtml(params);

  // Web (or any platform without a share sheet): fall back to the print dialog
  if (Platform.OS === 'web' || !(await Sharing.isAvailableAsync())) {
    await Print.printAsync({ html });
    return;
  }

  // expo-print writes to an unscoped cache folder that Android's share sheet is not
  // allowed to read (e.g. in Expo Go). Take the bytes it returns and write them into
  // the app's own cache instead, which also gives the file a readable name.
  const base64 = await generatePdfBase64(html);

  const targetFile = new File(Paths.cache, buildPdfFileName(params.vehicle));
  // overwrite: true replaces the previous export of the same vehicle without throwing
  targetFile.create({ overwrite: true });
  await targetFile.write(base64, { encoding: 'base64' });

  await Sharing.shareAsync(targetFile.uri, {
    mimeType: 'application/pdf',
    UTI: 'com.adobe.pdf',
    dialogTitle: params.shareDialogTitle ?? LABELS[params.lang].shareTitle,
  });
}

// Saves the PDF into a folder the user picks (Android) without going through a share sheet
export async function saveMaintenancePdfToDevice(
  params: PdfReportParams
): Promise<{ saved: boolean; fileName: string }> {
  const fileName = buildPdfFileName(params.vehicle);

  if (Platform.OS === 'web') {
    await Print.printAsync({ html: buildHtml(params) });
    return { saved: true, fileName };
  }

  if (Platform.OS !== 'android') {
    // iOS: the share sheet already offers "Save to Files"
    await shareMaintenancePdf(params);
    return { saved: true, fileName };
  }

  // Ask for the destination first so a cancelled picker costs no PDF generation
  let directory: Directory;
  try {
    directory = await Directory.pickDirectoryAsync();
  } catch (error) {
    if (isPickerCancelled(error)) {
      return { saved: false, fileName };
    }
    throw error;
  }

  const base64 = await generatePdfBase64(buildHtml(params));

  // The picked folder is a SAF content:// URI; the provider keeps existing files and
  // may rename a duplicate instead of overwriting it
  const file = directory.createFile(fileName, 'application/pdf');
  await file.write(base64, { encoding: 'base64' });

  return { saved: true, fileName };
}

// Opens the system print/preview dialog so the report can be inspected before sharing
export async function previewMaintenancePdf(params: PdfReportParams): Promise<void> {
  await Print.printAsync({ html: buildHtml(params) });
}
