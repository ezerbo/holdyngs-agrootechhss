import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { ApiError, isMissingRoute, type ApiClient } from '../api/client';

export type ReportOutcome = 'opened' | 'shared' | 'noViewer';

export class ReportUnavailable extends Error {}

/**
 * Downloads the PDF to the cache and opens it in the system viewer (Android intent, iOS
 * Quick Look), falling back to the share sheet.
 *
 * The presigned URL is fetched WITHOUT the Authorization header: S3 rejects a request that
 * carries a second auth mechanism next to the query-string signature.
 */
export async function openReport(api: ApiClient, analysisId: string): Promise<ReportOutcome> {
  let url: string;
  let headers: Record<string, string> | undefined;
  try {
    url = (await api.analyses.reportLink(analysisId)).url;
  } catch (e) {
    if (isMissingRoute(e)) {
      // Older backend without /report-url: follow the 302 endpoint. OkHttp/NSURLSession
      // drop Authorization when the redirect leaves the API host.
      url = api.analyses.reportUrl(analysisId);
      headers = await api.authHeaders();
    } else if (e instanceof ApiError && e.status === 404) {
      throw new ReportUnavailable(e.message);
    } else {
      throw e;
    }
  }

  const file = new File(Paths.cache, `HAGROTECHHS-${analysisId.slice(0, 8)}.pdf`);
  try {
    await File.downloadFileAsync(url, file, { idempotent: true, headers });
  } catch (e) {
    throw new ReportUnavailable(e instanceof Error ? e.message : 'download failed');
  }
  if (!isPdf(file)) {
    file.delete();
    throw new ReportUnavailable('not a PDF');
  }

  if (await File.canPreview(file, { mimeType: 'application/pdf' } as any).catch(() => false)) {
    await File.preview(file, { mimeType: 'application/pdf' });
    return 'opened';
  }
  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(file.uri, { mimeType: 'application/pdf', UTI: 'com.adobe.pdf' });
    return 'shared';
  }
  return 'noViewer';
}

function isPdf(file: File): boolean {
  try {
    const h = file.open();
    const head = h.readBytesSync(4);
    h.close();
    return String.fromCharCode(...head) === '%PDF';
  } catch {
    return true; // can't inspect: let the viewer decide
  }
}
