import type { ToolConfig } from '@itsjust/core';

const toolConfig = {
  id: 'regex-visualizer-and-tester',
  name: 'Regex Visualizer & Tester',
  description:
    'An interactive regular expression visualizer and live testing suite for developers. Type a pattern, watch it match in real time, inspect groups, and share state via URL.',
  version: '1.0.0',
  exportFormats: ['json', 'png', 'jpeg', 'webp', 'pdf'],
  features: {
    export: true,
    autoSave: true,
    undoRedo: true,
    sidebar: true,
    statusBar: true,
    darkMode: true,
  },
  theme: {
    accent: '#10b981',
    accentHover: '#059669',
    accentSubtle: 'rgba(16, 185, 129, 0.12)',
    brand: 'Regex Visualizer & Tester',
    icon: '🔍',
  },
  shortcuts: [
    {
      title: 'Regex Visualizer & Tester',
      shortcuts: [
        { keys: 'U', label: 'Undo', description: 'undo the last state change' },
        { keys: 'R', label: 'Redo', description: 'redo the last undone state change' },
        { keys: 'C', label: 'Copy matches', description: 'copy all matches to the clipboard' },
        { keys: 'M', label: 'Matches view', description: 'show the match list' },
        { keys: 'G', label: 'Groups view', description: 'show the capture group table' },
        { keys: 'F', label: 'Focus pattern', description: 'move focus to the pattern input' },
      ],
    },
  ],
} satisfies ToolConfig;

export default toolConfig;
