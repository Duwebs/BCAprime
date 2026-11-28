/**
 * BCAPrime — Student Telemetry & Admin Observability System
 * Type definitions & event helper for Supabase Telemetry
 * File: lib/telemetry.ts
 */

export type TelemetryStatus = 'attempt' | 'success' | 'failed';

export type TelemetryEventType =
  | 'material_upload'
  | 'subject_add'
  | 'primecode_run'
  | 'search_zero_results'
  | 'pdf_opened'
  | 'mock_test_completed'
  | 'post_created'
  | 'app_runtime_error'
  | 'user_signin'
  | 'user_signout'
  | 'pwa_install'
  | (string & {});

export interface StudentTelemetryRecord {
  id?: number;
  user_id: string | null;
  user_email?: string;
  user_name?: string;
  event_type: TelemetryEventType;
  status: TelemetryStatus;
  error_message?: string | null;
  metadata?: Record<string, any>;
  is_pwa_installed: boolean;
  device_type: 'mobile' | 'tablet' | 'desktop';
  created_at?: string;
}

export interface TelemetrySummary {
  uploads_attempted: number;
  uploads_succeeded: number;
  uploads_failed: number;
  subjects_attempted: number;
  subjects_succeeded: number;
  subjects_failed: number;
  primecode_runs_succeeded: number;
  primecode_runs_failed: number;
  pdfs_read: number;
  is_pwa_installed: boolean;
  auth_state: 'signed_in' | 'signed_out';
  last_active_at: string;
}

export declare function trackEvent(
  eventName: TelemetryEventType,
  statusOrMeta?: TelemetryStatus | Record<string, any>,
  metadata?: Record<string, any>
): void;

export declare function isPwaInstalled(): boolean;
export declare function getDeviceType(): 'mobile' | 'tablet' | 'desktop';
export declare function syncAuthState(state: 'signed_in' | 'signed_out'): Promise<void>;
export declare function initTelemetry(): void;
