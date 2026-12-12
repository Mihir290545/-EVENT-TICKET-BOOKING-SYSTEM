export function setupTestEnv(): void {
  process.env.NODE_ENV = 'test';
  process.env.PORT = '4001';
  process.env.FRONTEND_URL = 'http://localhost:5173';
  process.env.ALLOWED_ORIGINS = 'http://localhost:5173';
  process.env.DATABASE_URL =
    process.env.TEST_DATABASE_URL ??
    'postgresql://vyora_app:vyora_test_pass_2026@localhost:5432/vyora_test?schema=public';
  process.env.JWT_ACCESS_SECRET =
    'test_access_secret_key_that_is_over_32_characters_long_0123456789';
  process.env.JWT_REFRESH_SECRET =
    'test_refresh_secret_key_that_is_over_32_characters_long_0123456789';
  process.env.QR_SIGNING_SECRET =
    'test_qr_signing_secret_key_over_32_characters_long_0123456789';
  process.env.COOKIE_SECURE = 'false';
  process.env.COOKIE_SAME_SITE = 'lax';
}
