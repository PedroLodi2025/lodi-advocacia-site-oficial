export interface R2HttpMetadata {
  contentType?: string;
  cacheControl?: string;
  contentLanguage?: string;
  contentDisposition?: string;
}

export interface R2ObjectLike {
  body?: ReadableStream<Uint8Array>;
  httpMetadata?: R2HttpMetadata;
  customMetadata?: Record<string, string>;
  etag?: string;
}

export interface R2PutOptions {
  httpMetadata?: R2HttpMetadata;
  customMetadata?: Record<string, string>;
}

export interface R2BucketLike {
  head(key: string): Promise<R2ObjectLike | null>;
  get(key: string): Promise<R2ObjectLike | null>;
  put(key: string, value: ArrayBuffer | Uint8Array, options?: R2PutOptions): Promise<R2ObjectLike | null | void>;
}

export interface MediaWorkerEnv {
  MEDIA_BUCKET?: R2BucketLike;
  MEDIA_API_ENABLED?: string;
  EDITORIAL_ENVIRONMENT?: string;
  PREVIEW_SITE_ORIGIN?: string;
  PREVIEW_MEDIA_ORIGIN?: string;
  FIREBASE_PROJECT_ID?: string;
  FIREBASE_JWKS_URL?: string;
  FIRESTORE_API_BASE_URL?: string;
  FIRESTORE_DATABASE_ID?: string;
  ALLOWED_ORIGINS?: string;
  ADMIN_EMERGENCY_BLOCK_UIDS?: string;
  UPLOAD_RATE_LIMIT?: string;
  UPLOAD_RATE_WINDOW_SECONDS?: string;
  FIREBASE_CLOCK_SKEW_SECONDS?: string;
  JWKS_CACHE_TTL_SECONDS?: string;
}

export interface VerifiedFirebaseToken {
  uid: string;
  claims: Record<string, unknown>;
}

export interface WorkerDependencies {
  fetchImpl?: typeof fetch;
  now?: () => number;
}
