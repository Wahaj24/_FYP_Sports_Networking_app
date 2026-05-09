import { createClient } from '@supabase/supabase-js';
import { Platform } from 'react-native';

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL;
const supabaseAnonKey =
  process.env.EXPO_PUBLIC_SUPABASE_KEY ?? process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseAnonKey) {
  throw new Error(
    'Missing Supabase env vars. Set EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_KEY (or EXPO_PUBLIC_SUPABASE_ANON_KEY).'
  );
}

let storage: any | undefined = undefined;
// Only require AsyncStorage on native (non-web) platforms to avoid
// running code that accesses `window` during web bundling/Node execution.
if (Platform && Platform.OS !== 'web') {
  try {
    // use require to avoid importing at module-evaluation time for web
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const AsyncStorage = require('@react-native-async-storage/async-storage').default;
    storage = AsyncStorage;
  } catch (e) {
    storage = undefined;
  }
}

export const supabase = createClient(
  supabaseUrl,
  supabaseAnonKey,
  storage
    ? {
        auth: {
          storage,
          autoRefreshToken: true,
          persistSession: true,
          detectSessionInUrl: false,
        },
      }
    : undefined
);
