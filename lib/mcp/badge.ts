import type { ScanResult } from './types';

export interface BadgeState {
  text: string;
  color?: string;
  title: string;
}

export function getBadgeState(result: ScanResult): BadgeState {
  switch (result.status) {
    case 'found':
      return {
        text: 'MCP',
        color: '#167c4a',
        title: 'MCP Server Card detected',
      };
    case 'found-with-warnings':
      return {
        text: '!',
        color: '#b26b00',
        title: 'MCP Server Card detected with warnings',
      };
    default:
      return {
        text: '',
        title: 'No MCP Server Card detected',
      };
  }
}
