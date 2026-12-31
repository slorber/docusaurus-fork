/**
 * Copyright (c) Facebook, Inc. and its affiliates.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 */

import {describe, expect, it} from 'vitest';
import path from 'node:path';
import {remark} from 'remark';
import directives from 'remark-directive';
import {read} from 'to-vfile';
import plugin from '../index';

async function processFixture(admonitionKeywords: string[]) {
  const file = await read(
    path.join(__dirname, '__fixtures__', 'admonitionTitles.md'),
  );
  return remark()
    .use(directives)
    .use(plugin, {admonitionKeywords})
    .process(file);
}

describe('legacyAdmonitionTitles remark plugin', () => {
  it('throws for titles without brackets, with their replacement', async () => {
    await expect(processFixture(['note', 'tip', 'info', 'warning', 'danger']))
      .rejects.toThrowErrorMatchingInlineSnapshot(`
      [Error: Admonition titles must be wrapped in brackets in file "packages/docusaurus-mdx-loader/src/remark/legacyAdmonitionTitles/__tests__/__fixtures__/admonitionTitles.md"
      - Line 3: use \`:::note[Title]\` instead of \`:::note Title\`
      - Line 9: use \`:::tip[Title **with** \`code\`]\` instead of \`:::tip Title **with** \`code\`\`
      - Line 15: use \`:::info[Title]\` instead of \`:::info Title\`
      - Line 21: use \`:::warning[Title]\` instead of \`:::warning Title\`
      - Line 28: use \`:::danger[Title]\` instead of \`:::danger Title\`
      - Line 30: use \`:::warning[Title of a removed admonition]\` instead of \`:::caution Title of a removed admonition\`
      - Line 40: use \`:::note[Title after a space]{.class}\` instead of \`:::note [Title after a space]{.class}\`
      To keep using titles without brackets, set the \`siteConfig.markdown.mdx1Compat.admonitions\` option to \`true\`.]
    `);
  });

  it('only reports the configured admonitions and the removed ones', async () => {
    await expect(processFixture(['unknown'])).rejects
      .toThrowErrorMatchingInlineSnapshot(`
      [Error: Admonition titles must be wrapped in brackets in file "packages/docusaurus-mdx-loader/src/remark/legacyAdmonitionTitles/__tests__/__fixtures__/admonitionTitles.md"
      - Line 30: use \`:::warning[Title of a removed admonition]\` instead of \`:::caution Title of a removed admonition\`
      - Line 38: use \`:::unknown[Title]\` instead of \`:::unknown Title\`
      To keep using titles without brackets, set the \`siteConfig.markdown.mdx1Compat.admonitions\` option to \`true\`.]
    `);
  });
});
