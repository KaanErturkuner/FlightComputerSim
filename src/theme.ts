import { Platform } from 'react-native';
export const C = {
  bg: '#1B1F22', panel: '#272D31', line: '#3A4247', text: '#F0F1EE', dim: '#A9B1B5',
  amber: '#F5B52E', red: '#B3261E', bad: '#FF8A7A', good: '#8FD18B', ink: '#16181A',
};
export const FONT = Platform.select({ ios: 'Avenir Next', default: 'sans-serif' });
