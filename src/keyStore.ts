import * as SecureStore from 'expo-secure-store';

const KEY = 'anthropic_key';
export const KEY_NOTE = 'Anahtar yalnızca bu telefonun Anahtar Zinciri’nde saklanır ve doğrudan Anthropic’e gönderilir.';
export const getKey = () => SecureStore.getItemAsync(KEY);
export const setKey = (k: string) => SecureStore.setItemAsync(KEY, k, { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY });
export const removeKey = () => SecureStore.deleteItemAsync(KEY);
