import { Platform } from 'react-native';
import {
  GoogleSignin,
  isCancelledResponse,
  isErrorWithCode,
  isSuccessResponse,
  statusCodes,
  type SignInResponse,
} from '@react-native-google-signin/google-signin';
import { supabase } from '@/service/supabase';

const WEB_CLIENT_ID = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID;
const IOS_CLIENT_ID = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID;

let configured = false;

function configureOnce(): void {
  if (configured) return;
  if (!WEB_CLIENT_ID) {
    throw new Error('Missing EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID in frontend/.env');
  }
  GoogleSignin.configure({
    webClientId: WEB_CLIENT_ID,
    ...(IOS_CLIENT_ID ? { iosClientId: IOS_CLIENT_ID } : {}),
  });
  configured = true;
}

export async function signInWithGoogleNative(): Promise<{ cancelled: boolean }> {
  if (Platform.OS === 'web') {
    throw new Error('Native Google Sign-In is not available on web');
  }
  configureOnce();

  if (Platform.OS === 'android') {
    await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
  }

  let response: SignInResponse;
  try {
    response = await GoogleSignin.signIn();
  } catch (error) {
    if (isErrorWithCode(error) && error.code === statusCodes.SIGN_IN_CANCELLED) {
      return { cancelled: true };
    }
    throw error;
  }
  if (isCancelledResponse(response)) return { cancelled: true };

  const idToken = isSuccessResponse(response) ? response.data.idToken : null;
  if (!idToken) throw new Error('Google Sign-In did not return an ID token');

  const { error } = await supabase.auth.signInWithIdToken({
    provider: 'google',
    token: idToken,
  });
  if (error) throw error;

  return { cancelled: false };
}

export async function signOutGoogleNative(): Promise<void> {
  if (Platform.OS === 'web' || !WEB_CLIENT_ID) return;
  // The Supabase session outlives app restarts, so the SDK may not be configured yet
  configureOnce();
  await GoogleSignin.signOut().catch(() => {});
}
