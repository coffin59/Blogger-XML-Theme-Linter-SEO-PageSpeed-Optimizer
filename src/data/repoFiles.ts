import readmeContent from '../../README.md?raw';
import licenseContent from '../../LICENSE?raw';
import packageJsonContent from '../../package.json?raw';
import contributingContent from '../../CONTRIBUTING.md?raw';
import ciWorkflowContent from '../../.github/workflows/ci.yml?raw';
import cliContent from '../cli/index.ts?raw';

export interface RepoFileEntry {
  path: string;
  label: string;
  description: string;
  language: string;
  content: string;
  downloadName: string;
  mimeType: string;
}

export const REPO_FILES: RepoFileEntry[] = [
  {
    path: 'README.md',
    label: 'README.md',
    description: 'Badges, feature overview, CLI & programmatic usage, and GitHub Action snippet.',
    language: 'markdown',
    content: readmeContent,
    downloadName: 'README.md',
    mimeType: 'text/markdown;charset=utf-8',
  },
  {
    path: 'package.json',
    label: 'package.json',
    description: 'npm package configuration with bin CLI entry point, exports, and scripts.',
    language: 'json',
    content: packageJsonContent,
    downloadName: 'package.json',
    mimeType: 'application/json;charset=utf-8',
  },
  {
    path: '.github/workflows/ci.yml',
    label: 'ci.yml',
    description: 'GitHub Actions workflow running tests, TypeScript checks, and production build.',
    language: 'yaml',
    content: ciWorkflowContent,
    downloadName: 'ci.yml',
    mimeType: 'text/yaml;charset=utf-8',
  },
  {
    path: 'LICENSE',
    label: 'LICENSE',
    description: 'MIT open-source license.',
    language: 'text',
    content: licenseContent,
    downloadName: 'LICENSE',
    mimeType: 'text/plain;charset=utf-8',
  },
  {
    path: 'CONTRIBUTING.md',
    label: 'CONTRIBUTING.md',
    description: 'Contribution guide and design rules for new audit checks and safe fixes.',
    language: 'markdown',
    content: contributingContent,
    downloadName: 'CONTRIBUTING.md',
    mimeType: 'text/markdown;charset=utf-8',
  },
  {
    path: 'src/cli/index.ts',
    label: 'src/cli/index.ts',
    description: 'Zero-dependency Node.js CLI supporting --fix, --write, --out, --format, and --strict.',
    language: 'typescript',
    content: cliContent,
    downloadName: 'cli.ts',
    mimeType: 'text/typescript;charset=utf-8',
  },
];
