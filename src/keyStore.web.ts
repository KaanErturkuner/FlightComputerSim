// Tarayıcıda Keychain yok: anahtar bu sitenin localStorage'ında durur.
const KEY = 'anthropic_key';
export const KEY_NOTE =
  'Anahtar bu tarayıcıda şifrelenmeden saklanır ve doğrudan Anthropic’e gönderilir. Harcama limiti düşük, yalnız bu uygulama için ayrı bir anahtar kullan; ortak cihazda girme.';
export const getKey = async () => localStorage.getItem(KEY);
export const setKey = async (k: string) => localStorage.setItem(KEY, k);
export const removeKey = async () => localStorage.removeItem(KEY);
