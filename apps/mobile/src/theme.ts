import { MD3LightTheme } from 'react-native-paper'
import type { OrderStatus } from '@laundry/shared'

export const theme = {
  ...MD3LightTheme,
  colors: {
    ...MD3LightTheme.colors,
    primary: '#1565C0',
    secondary: '#2E7D32',
  },
}

export const statusColors: Record<OrderStatus, { background: string; text: string }> = {
  RECEIVED: { background: '#E3F2FD', text: '#0D47A1' },
  IN_PROGRESS: { background: '#FFF3E0', text: '#E65100' },
  READY: { background: '#E8F5E9', text: '#1B5E20' },
  COMPLETED: { background: '#ECEFF1', text: '#37474F' },
  CANCELLED: { background: '#FFEBEE', text: '#B71C1C' },
}

export const dangerColor = '#B71C1C'
export const successColor = '#1B5E20'
