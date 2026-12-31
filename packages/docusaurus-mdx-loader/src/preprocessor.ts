/**
 * Copyright (c) Facebook, Inc. and its affiliates.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 */

import {
  escapeMarkdownHeadingIds,
  unwrapMdxCodeBlocks,
  admonitionTitleToDirectiveLabel,
} from '@docusaurus/utils';
import {normalizeAdmonitionOptions} from './remark/admonitions';
import type {Options} from './options';

type PreprocessedContent = {
  content: string;
  // Undefined when legacy titles are explicitly enabled or disabled
  deprecatedAdmonitionTitleLines?: number[];
};

/**
 * Preprocess the string before passing it to MDX
 * This is not particularly recommended but makes it easier to upgrade to MDX 2
 */
export default function preprocessContent({
  fileContent: initialFileContent,
  filePath,
  markdownConfig,
  admonitions,
}: {
  fileContent: string;
  filePath: string;
  markdownConfig: Options['markdownConfig'];
  admonitions: Options['admonitions'] | undefined;
}): PreprocessedContent {
  let fileContent = initialFileContent;
  if (markdownConfig.preprocessor) {
    fileContent = markdownConfig.preprocessor({
      fileContent,
      filePath,
    });
  }
  fileContent = unwrapMdxCodeBlocks(fileContent);
  if (markdownConfig.mdx1Compat.headingIds) {
    fileContent = escapeMarkdownHeadingIds(fileContent);
  }
  if (markdownConfig.mdx1Compat.admonitions === false || !admonitions) {
    return {content: fileContent};
  }

  const {keywords} = normalizeAdmonitionOptions(admonitions);
  const content = admonitionTitleToDirectiveLabel(fileContent, keywords);

  // TODO Docusaurus v5: disable legacy admonition titles by default
  const isDeprecated = markdownConfig.mdx1Compat.admonitions === undefined;
  return {
    content,
    deprecatedAdmonitionTitleLines: isDeprecated
      ? getTitledLines({before: fileContent, after: content})
      : undefined,
  };
}

function getTitledLines({
  before,
  after,
}: {
  before: string;
  after: string;
}): number[] {
  if (before === after) {
    return [];
  }
  const linesBefore = before.split('\n');
  return after.split('\n').flatMap((line, index) => {
    // A trailing space after ":::note" is rewritten to an empty label
    const hasTitle = !line.trimEnd().endsWith('[]');
    return line !== linesBefore[index] && hasTitle ? [index + 1] : [];
  });
}
