// Push notifications need Firebase set up inside the Android app (google-services.json in the APK build).
// Without it, registering for push crashes the whole app on Android, and no page code can catch that.
// So push setup stays OFF unless the site setting NEXT_PUBLIC_PUSH_ENABLED is exactly "true".
export const pushEnabled = (value: string | undefined = process.env.NEXT_PUBLIC_PUSH_ENABLED): boolean => value === 'true';
